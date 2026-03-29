import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../../api";
import { generateId } from "../../constants";
import { useI18n } from "../../i18n";
import type {
  AICaptionRewriteItem,
  AISuggestion,
  Project,
  ProjectElement,
} from "../../types";
import {
  captionsToSrt,
  createDefaultCaptionStyle,
  mergeCaptionStyle,
} from "../../utils/captions";
import {
  getElementAssetPath,
  upsertProjectAssets,
} from "../../utils/projectAssets";
import {
  buildImagePromptSource,
  pickCaptionTrackForRewrite,
  pickEmptyTrackForKind,
} from "./shared";
import { useBackgroundAudioJobs } from "./useBackgroundAudioJobs";
import { useImageGenerationState } from "./useImageGenerationState";
import type {
  AiFeature,
  AiGenConfig,
  AudioGenParams,
  CaptionParams,
  CaptionRewriteConfig,
} from "./appShared";

interface UseAIStudioOptions {
  aiGenConfig: AiGenConfig;
  aspectRatio: string;
  applyProjectUpdate: (updater: (prev: Project) => Project) => void;
  audioGenParams: AudioGenParams;
  captionParams: CaptionParams;
  captionRewriteConfig: CaptionRewriteConfig;
  currentTime: number;
  project: Project | null;
  selectedElementData: ProjectElement | undefined;
  selectedIds: string[];
  setAiGenConfig: Dispatch<SetStateAction<AiGenConfig>>;
  setAudioGenParams: Dispatch<SetStateAction<AudioGenParams>>;
  setCaptionParams: Dispatch<SetStateAction<CaptionParams>>;
  setProject: Dispatch<SetStateAction<Project | null>>;
}

export function useAIStudio({
  aiGenConfig,
  aspectRatio,
  applyProjectUpdate,
  audioGenParams,
  captionParams,
  captionRewriteConfig,
  currentTime,
  project,
  selectedElementData,
  selectedIds,
  setAiGenConfig,
  setAudioGenParams,
  setCaptionParams,
  setProject,
}: UseAIStudioOptions) {
  const { t } = useI18n();
  const [activeAiFeature, setActiveAiFeature] = useState<AiFeature | null>(
    null,
  );
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);
  const [reviewTask, setReviewTask] = useState<"image" | null>(null);
  const [aiTaskError, setAiTaskError] = useState<string | null>(null);
  const [imagePromptDraft, setImagePromptDraft] = useState("");
  const [captionRewriteScriptDraft, setCaptionRewriteScriptDraft] =
    useState("");
  const [captionRewriteSrtDraft, setCaptionRewriteSrtDraft] = useState("");
  const [captionRewriteItems, setCaptionRewriteItems] = useState<
    AICaptionRewriteItem[]
  >([]);
  const [isCaptionRewriteRunning, setIsCaptionRewriteRunning] = useState(false);
  const [captionRewriteStatusMessage, setCaptionRewriteStatusMessage] =
    useState("");
  const [isCaptionGenerating, setIsCaptionGenerating] = useState(false);
  const [captionStatusMessage, setCaptionStatusMessage] = useState("");
  const [extractSourcePath, setExtractSourcePath] = useState("");
  const [extractSourceName, setExtractSourceName] = useState("");

  const isAudioSelected = useMemo(
    () => selectedIds.length === 1 && selectedElementData?.type === "audio",
    [selectedElementData, selectedIds],
  );
  const selectedCaptionElements = useMemo(
    () =>
      (project?.elements ?? [])
        .filter(
          (element) =>
            element.type === "caption" && selectedIds.includes(element.id),
        )
        .sort((a, b) => a.start - b.start),
    [project?.elements, selectedIds],
  );
  const canRewriteCaptions = Boolean(
    project?.script?.trim() && selectedCaptionElements.length > 0,
  );

  const {
    cancelAndCloseImageFeature,
    handleCancelImageGeneration,
    handleCancelImageItem,
    handleRetryImageItem,
    imageGenerationItems,
    imageGenerationJobId,
    imageGenerationPhase,
    imageSummaryFailedItems,
    isImageGenerating,
    pendingCloseAfterCancel,
    resetImageGenerationState,
    setImageGenerationItems,
    setImageGenerationJobId,
    setImageGenerationPhase,
    setShowCloseImageConfirm,
    showCloseImageConfirm,
  } = useImageGenerationState({
    setActiveAiFeature,
    setAiSuggestions,
    setAiTaskError,
    setReviewTask,
  });

  const {
    cancelExtractTask,
    cancelVoiceTask,
    extractSourceState: { extractStatusMessage, isExtractRunning },
    resetExtractState,
    resetVoiceState,
    startExtractTask,
    startVoiceTask,
    voiceState: { isVoiceGenerating, voiceStatusMessage },
  } = useBackgroundAudioJobs({
    applyProjectUpdate,
    currentTime,
    projectPath: project?.path,
    setActiveAiFeature,
    setAiTaskError,
    setProject,
  });

  function resetSuggestionReview() {
    setAiSuggestions([]);
    setReviewTask(null);
  }

  function resetCaptionRewriteReview() {
    setCaptionRewriteItems([]);
  }

  function resetCaptionRewriteState() {
    setIsCaptionRewriteRunning(false);
    setCaptionRewriteStatusMessage("");
  }

  function resetCaptionGenerationState() {
    setIsCaptionGenerating(false);
    setCaptionStatusMessage("");
  }

  function closeAiFeature() {
    void cancelExtractTask();
    void cancelVoiceTask();
    setActiveAiFeature(null);
    resetSuggestionReview();
    resetCaptionRewriteReview();
    resetCaptionRewriteState();
    resetImageGenerationState();
    resetCaptionGenerationState();
    resetExtractState();
    resetVoiceState();
    setAiTaskError(null);
  }

  async function cleanupImageGenerationJob(jobId: string | null) {
    if (!jobId) {
      return;
    }
    const cleanupRes = await pyApi.cleanupImageGeneration(jobId);
    if (!cleanupRes.success) {
      throw new Error(
        cleanupRes.error ?? t("Could not clean up the image generation job."),
      );
    }
  }

  async function handleSelectExtractSource() {
    const res = await pyApi.selectSourceVideo();
    if (!res.success || !res.path) {
      if (res.error && res.error !== "Cancelled") {
        alert(res.error);
      }
      return;
    }
    setExtractSourcePath(res.path);
    setExtractSourceName(res.name ?? res.path);
  }

  function refillCaptionRewriteDrafts() {
    if (!project) {
      return;
    }
    setCaptionRewriteScriptDraft(project.script?.trim() ?? "");
    setCaptionRewriteSrtDraft(
      captionsToSrt(
        selectedCaptionElements.map((caption) => ({
          start: caption.start,
          end: caption.end,
          text: caption.text ?? "",
        })),
      ),
    );
  }

  function openAiFeature(feature: AiFeature) {
    if (selectedIds.length === 1 && selectedElementData?.type === "audio") {
      const targetDuration = Math.max(
        1,
        Number(
          (selectedElementData.end - selectedElementData.start).toFixed(1),
        ),
      );
      setAiGenConfig((prev) => ({
        ...prev,
        targetDuration,
      }));
    }
    if (project) {
      if (feature === "image") {
        setImagePromptDraft(buildImagePromptSource(project, selectedIds));
      }
      if (feature === "captionRewrite") {
        refillCaptionRewriteDrafts();
      }
    }
    if (feature !== "extract") {
      resetExtractState();
    }
    if (feature !== "voice") {
      resetVoiceState();
    }
    if (feature !== "captionRewrite") {
      resetCaptionRewriteState();
    }
    if (feature !== "caption") {
      resetCaptionGenerationState();
    }
    setActiveAiFeature(feature);
    setAiTaskError(null);
    resetSuggestionReview();
    resetCaptionRewriteReview();
    resetImageGenerationState();
  }

  async function requestCloseAiFeature() {
    if (
      activeAiFeature === "image" &&
      (imageGenerationPhase === "summarizing" ||
        imageGenerationPhase === "generating" ||
        imageGenerationPhase === "cancelling")
    ) {
      if (imageGenerationPhase !== "cancelling") {
        setShowCloseImageConfirm(true);
      }
      return;
    }
    if (activeAiFeature === "image" && imageGenerationJobId) {
      try {
        await cleanupImageGenerationJob(imageGenerationJobId);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setAiTaskError(message);
        alert(message);
        return;
      }
    }
    closeAiFeature();
  }

  function handleCloseImageConfirmCancel() {
    setShowCloseImageConfirm(false);
  }

  async function handleAITask(task: AiFeature) {
    if (!project) return;
    setAiTaskError(null);
    const shouldBlockUi =
      task !== "image" &&
      task !== "extract" &&
      task !== "voice" &&
      task !== "caption";
    if (shouldBlockUi) {
      setIsProcessingAI(true);
    }
    try {
      if (task === "voice") {
        if (!project.script?.trim()) {
          throw new Error(
            t("Please enter a script before generating voice-over."),
          );
        }
        await startVoiceTask(
          project.script,
          audioGenParams.voice,
          audioGenParams.speed,
          audioGenParams.pitch,
        );
        return;
      }

      if (task === "extract") {
        const selectedPath = extractSourcePath.trim();
        if (!selectedPath) {
          throw new Error("Bạn chưa chọn file đầu vào.");
        }
        await startExtractTask(
          selectedPath,
          captionParams.language,
          captionParams.model,
        );
        return;
      }

      if (task === "caption") {
        const selectedAudio = project.elements.find(
          (element) =>
            element.id === selectedIds[0] && element.type === "audio",
        );
        const audioPath = getElementAssetPath(project, selectedAudio);
        if (!selectedAudio || !audioPath) {
          throw new Error(
            t("Select one audio track before generating captions."),
          );
        }
        setIsCaptionGenerating(true);
        setCaptionStatusMessage("Đang tạo phụ đề từ audio đã chọn...");
        const res = await pyApi.runSTT(
          audioPath,
          captionParams.language,
          "audio",
          true,
          captionParams.model,
        );
        if (!res.success || !res.segments) {
          throw new Error(res.error ?? t("Caption generation failed"));
        }
        const { trackId, timelineTracks } = pickEmptyTrackForKind(
          project,
          "caption",
        );
        const captionElements: ProjectElement[] = res.segments.map(
          (segment) => ({
            id: generateId("caption"),
            type: "caption",
            name: `Caption ${segment.start.toFixed(1)}s`,
            text: segment.text,
            start: selectedAudio.start + segment.start,
            end: selectedAudio.start + segment.end,
            trackId,
            style: createDefaultCaptionStyle(),
          }),
        );
        applyProjectUpdate((prev) => ({
          ...prev,
          elements: [...prev.elements, ...captionElements],
          config: {
            ...prev.config,
            timelineTracks,
          },
        }));
        closeAiFeature();
        return;
      }

      if (task === "captionRewrite") {
        const scriptText = captionRewriteScriptDraft.trim();
        const captionSrt = captionRewriteSrtDraft.trim();
        if (!scriptText) {
          throw new Error("Không có kịch bản để chỉnh lại phụ đề.");
        }
        if (!captionSrt) {
          throw new Error("Không có caption đã chọn để chỉnh lại.");
        }
        setIsCaptionRewriteRunning(true);
        setCaptionRewriteStatusMessage(
          "Đang chỉnh lại phụ đề theo kịch bản...",
        );
        const res = await pyApi.rewriteCaptions(
          scriptText,
          captionSrt,
          captionRewriteConfig.additionalPrompt.trim() || null,
        );
        if (!res.success || !res.items || res.items.length === 0) {
          throw new Error(res.error ?? t("Caption rewrite failed"));
        }
        setCaptionRewriteItems(res.items);
        resetCaptionRewriteState();
        return;
      }

      if (task === "image") {
        const promptText = imagePromptDraft.trim();
        if (!promptText) {
          throw new Error("Không có caption để tạo prompt ảnh.");
        }
        resetSuggestionReview();
        resetImageGenerationState();
        setImageGenerationPhase("summarizing");
        const res = await pyApi.startImageGeneration(
          promptText,
          aiGenConfig.targetDuration,
          aspectRatio,
          aiGenConfig.desiredImageCountEnabled
            ? aiGenConfig.desiredImageCountMin
            : null,
          aiGenConfig.desiredImageCountEnabled
            ? aiGenConfig.desiredImageCountMax
            : null,
          aiGenConfig.outputLanguage.trim() || null,
          aiGenConfig.additionalDescription.trim() || null,
          aiGenConfig.imageParallelism,
        );
        if (!res.success || !res.jobId) {
          throw new Error(res.error ?? t("Image generation failed"));
        }
        setImageGenerationJobId(res.jobId);
        setImageGenerationItems([]);
        setReviewTask("image");
        setActiveAiFeature("image");
        return;
      }
    } catch (err) {
      if (task === "extract") {
        resetExtractState();
      }
      if (task === "voice") {
        resetVoiceState();
      }
      if (task === "captionRewrite") {
        resetCaptionRewriteState();
      }
      if (task === "caption") {
        resetCaptionGenerationState();
      }
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      if (shouldBlockUi) {
        setIsProcessingAI(false);
      }
    }
  }

  function handleSuggestionStatusChange(
    suggestionId: string,
    status: "accepted" | "rejected",
  ) {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.id === suggestionId ? { ...suggestion, status } : suggestion,
      ),
    );
    setImageGenerationItems((prev) =>
      prev.map((item) =>
        item.suggestion?.id === suggestionId
          ? {
              ...item,
              suggestion: item.suggestion
                ? { ...item.suggestion, status }
                : item.suggestion,
            }
          : item,
      ),
    );
  }

  function handleCaptionRewriteStatusChange(
    itemId: string,
    status: "accepted" | "rejected",
  ) {
    setCaptionRewriteItems((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, status } : item)),
    );
  }

  function handleAcceptAllSuggestions() {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.status === "invalid"
          ? suggestion
          : { ...suggestion, status: "accepted" },
      ),
    );
    setImageGenerationItems((prev) =>
      prev.map((item) =>
        item.suggestion && item.suggestion.status !== "invalid"
          ? {
              ...item,
              suggestion: { ...item.suggestion, status: "accepted" },
            }
          : item,
      ),
    );
  }

  function handleRejectAllSuggestions() {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.status === "invalid"
          ? suggestion
          : { ...suggestion, status: "rejected" },
      ),
    );
    setImageGenerationItems((prev) =>
      prev.map((item) =>
        item.suggestion && item.suggestion.status !== "invalid"
          ? {
              ...item,
              suggestion: { ...item.suggestion, status: "rejected" },
            }
          : item,
      ),
    );
  }

  function handleAcceptAllCaptionRewriteItems() {
    setCaptionRewriteItems((prev) =>
      prev.map((item) => ({ ...item, status: "accepted" })),
    );
  }

  function handleRejectAllCaptionRewriteItems() {
    setCaptionRewriteItems((prev) =>
      prev.map((item) => ({ ...item, status: "rejected" })),
    );
  }

  async function handleImportSuggestions() {
    if (!project) return;
    const accepted = aiSuggestions.filter((item) => item.status === "accepted");
    if (accepted.length === 0) {
      alert(t("No accepted suggestions to import."));
      return;
    }

    setIsProcessingAI(true);
    try {
      const res = await pyApi.downloadSuggestedAssets(accepted, project);
      if (!res.success || !res.importedElements) {
        throw new Error(res.error ?? t("Import failed"));
      }
      const importedElementsPayload = res.importedElements;
      applyProjectUpdate((prev) => {
        const { trackId, timelineTracks } = pickEmptyTrackForKind(
          prev,
          "visual",
        );
        const importedElements = importedElementsPayload.map((element) => ({
          ...element,
          id: generateId("el"),
          trackId,
        }));
        const nextProject = upsertProjectAssets(prev, res.importedAssets ?? []);
        return {
          ...nextProject,
          elements: [...nextProject.elements, ...importedElements],
          config: {
            ...nextProject.config,
            timelineTracks,
          },
        };
      });
      if (imageGenerationJobId) {
        await cleanupImageGenerationJob(imageGenerationJobId);
      }
      if (imageGenerationJobId && isImageGenerating) {
        setAiSuggestions((prev) =>
          prev.map((item) =>
            accepted.some((acceptedItem) => acceptedItem.id === item.id)
              ? { ...item, status: "rejected" }
              : item,
          ),
        );
        setImageGenerationItems((prev) =>
          prev.map((item) =>
            item.suggestion &&
            accepted.some(
              (acceptedItem) => acceptedItem.id === item.suggestion?.id,
            )
              ? {
                  ...item,
                  suggestion: { ...item.suggestion, status: "rejected" },
                }
              : item,
          ),
        );
      } else {
        closeAiFeature();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      setIsProcessingAI(false);
    }
  }

  function handleImportCaptionRewriteItems() {
    if (!project) return;
    const accepted = captionRewriteItems.filter(
      (item) => item.status === "accepted",
    );
    if (accepted.length === 0) {
      alert(t("No accepted captions to import."));
      return;
    }
    const { trackId, timelineTracks } = pickCaptionTrackForRewrite(project);
    const sourceStyle = mergeCaptionStyle(
      selectedCaptionElements[0]?.style,
      selectedElementData?.type === "caption"
        ? selectedElementData.style
        : undefined,
    );
    const captionElements: ProjectElement[] = accepted.map((item) => ({
      id: generateId("caption"),
      type: "caption",
      name: `Caption ${item.start.toFixed(1)}s`,
      text: item.text,
      start: item.start,
      end: item.end,
      trackId,
      style: sourceStyle,
    }));
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: [...prev.elements, ...captionElements],
      config: {
        ...prev.config,
        timelineTracks: timelineTracks as any,
      },
    }));
    closeAiFeature();
  }

  return {
    activeAiFeature,
    aiSuggestions,
    aiTaskError,
    cancelAndCloseImageFeature: () =>
      cancelAndCloseImageFeature(closeAiFeature),
    canRewriteCaptions,
    captionRewriteItems,
    captionRewriteStatusMessage,
    captionRewriteScriptDraft,
    captionRewriteSrtDraft,
    closeAiFeature,
    handleAITask,
    handleAcceptAllCaptionRewriteItems,
    handleAcceptAllSuggestions,
    handleCancelImageGeneration,
    handleCancelImageItem,
    handleRetryImageItem,
    handleCaptionRewriteStatusChange,
    handleCloseImageConfirmCancel,
    handleImportCaptionRewriteItems,
    handleImportSuggestions,
    handleRejectAllCaptionRewriteItems,
    handleRejectAllSuggestions,
    handleSelectExtractSource,
    handleSuggestionStatusChange,
    isExtractRunning,
    isVoiceGenerating,
    imageGenerationItems,
    imageGenerationJobId,
    imageGenerationPhase,
    imageSummaryFailedItems,
    imagePromptDraft,
    isAudioSelected,
    isImageGenerating,
    isCaptionRewriteRunning,
    isProcessingAI,
    openAiFeature,
    pendingCloseAfterCancel,
    requestCloseAiFeature,
    refillCaptionRewriteDrafts,
    reviewTask,
    cancelExtractTask,
    captionStatusMessage,
    cancelVoiceTask,
    extractStatusMessage,
    extractSourceName,
    extractSourcePath,
    isCaptionGenerating,
    setAiTaskError,
    setAudioGenParams,
    setCaptionParams,
    setCaptionRewriteScriptDraft,
    setCaptionRewriteSrtDraft,
    setImagePromptDraft,
    voiceStatusMessage,
    showCloseImageConfirm,
  };
}
