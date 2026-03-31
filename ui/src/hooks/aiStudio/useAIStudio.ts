import { useEffect, useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../../api";
import { generateId } from "../../constants";
import { useI18n } from "../../i18n";
import type {
  AICaptionRewriteItem,
  AIReferenceGenerationJob,
  AIImageReference,
  AISuggestion,
  Project,
  ProjectAsset,
  ProjectElement,
  ProjectUpdateOptions,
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
import { filesToUploads } from "../../utils/uploads";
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
  applyProjectUpdate: (
    updater: (prev: Project) => Project,
    options?: ProjectUpdateOptions,
  ) => void;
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

const EMPTY_AI_SERIES_REFERENCES = {
  sceneReferencesEnabled: false,
  characterReferencesEnabled: false,
  sceneReferences: [] as AIImageReference[],
  characterReferences: [] as AIImageReference[],
};

function readAiSeriesReferences(project: Project | null) {
  const rawValue = project?.config?.aiSeriesReferences;
  if (!rawValue || typeof rawValue !== "object") {
    return {
      ...EMPTY_AI_SERIES_REFERENCES,
      sceneReferences: [],
      characterReferences: [],
    };
  }
  const next = rawValue as Partial<{
    sceneReferencesEnabled: boolean;
    characterReferencesEnabled: boolean;
    sceneReferences: AIImageReference[];
    characterReferences: AIImageReference[];
  }>;
  return {
    sceneReferencesEnabled: next.sceneReferencesEnabled === true,
    characterReferencesEnabled: next.characterReferencesEnabled === true,
    sceneReferences: Array.isArray(next.sceneReferences)
      ? next.sceneReferences
      : [],
    characterReferences: Array.isArray(next.characterReferences)
      ? next.characterReferences
      : [],
  };
}

function resolveSetStateAction(
  currentValue: boolean,
  nextValue: SetStateAction<boolean>,
) {
  return typeof nextValue === "function" ? nextValue(currentValue) : nextValue;
}

function buildReferenceFromAsset(
  asset: ProjectAsset,
  role: "scene" | "character",
): AIImageReference {
  return {
    assetId: asset.id,
    path: asset.path,
    name: asset.name,
    role,
    characterName: role === "character" ? "" : null,
  };
}

function upsertReferences(
  existingReferences: AIImageReference[],
  incomingReferences: AIImageReference[],
) {
  const byAssetId = new Map(
    existingReferences.map((item) => [item.assetId, item]),
  );
  for (const item of incomingReferences) {
    const previous = byAssetId.get(item.assetId);
    byAssetId.set(item.assetId, {
      ...previous,
      ...item,
    });
  }
  return Array.from(byAssetId.values());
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
  const [referenceGenerationJobs, setReferenceGenerationJobs] = useState<
    AIReferenceGenerationJob[]
  >([]);
  const [isCaptionRewriteRunning, setIsCaptionRewriteRunning] = useState(false);
  const [captionRewriteStatusMessage, setCaptionRewriteStatusMessage] =
    useState("");
  const [isCaptionGenerating, setIsCaptionGenerating] = useState(false);
  const [captionStatusMessage, setCaptionStatusMessage] = useState("");
  const [extractSourcePath, setExtractSourcePath] = useState("");
  const [extractSourceName, setExtractSourceName] = useState("");

  const aiSeriesReferences = useMemo(
    () => readAiSeriesReferences(project),
    [project],
  );
  const sceneReferencesEnabled = aiSeriesReferences.sceneReferencesEnabled;
  const characterReferencesEnabled =
    aiSeriesReferences.characterReferencesEnabled;
  const sceneReferences = aiSeriesReferences.sceneReferences;
  const characterReferences = aiSeriesReferences.characterReferences;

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

  function updateAiSeriesReferences(
    updater: (
      current: ReturnType<typeof readAiSeriesReferences>,
    ) => ReturnType<typeof readAiSeriesReferences>,
  ) {
    applyProjectUpdate((prev) => {
      const currentReferences = readAiSeriesReferences(prev);
      return {
        ...prev,
        config: {
          ...prev.config,
          aiSeriesReferences: updater(currentReferences),
        },
      };
    });
  }

  function setSceneReferencesEnabled(nextValue: SetStateAction<boolean>) {
    updateAiSeriesReferences((current) => ({
      ...current,
      sceneReferencesEnabled: resolveSetStateAction(
        current.sceneReferencesEnabled,
        nextValue,
      ),
    }));
  }

  function setCharacterReferencesEnabled(nextValue: SetStateAction<boolean>) {
    updateAiSeriesReferences((current) => ({
      ...current,
      characterReferencesEnabled: resolveSetStateAction(
        current.characterReferencesEnabled,
        nextValue,
      ),
    }));
  }

  function addReferencesFromAssets(
    role: "scene" | "character",
    assets: ProjectAsset[],
  ) {
    if (assets.length === 0) {
      return;
    }
    updateAiSeriesReferences((current) => {
      const nextReferences = assets.map((asset) =>
        buildReferenceFromAsset(asset, role),
      );
      return role === "scene"
        ? {
            ...current,
            sceneReferencesEnabled: true,
            sceneReferences: upsertReferences(
              current.sceneReferences,
              nextReferences,
            ),
          }
        : {
            ...current,
            characterReferencesEnabled: true,
            characterReferences: upsertReferences(
              current.characterReferences,
              nextReferences,
            ),
          };
    });
  }

  function addReferenceAssetIds(
    role: "scene" | "character",
    assetIds: string[],
  ) {
    const projectAssets = project?.assets ?? [];
    addReferencesFromAssets(
      role,
      projectAssets.filter(
        (asset) => asset.kind === "image" && assetIds.includes(asset.id),
      ),
    );
  }

  function removeReference(role: "scene" | "character", assetId: string) {
    updateAiSeriesReferences((current) =>
      role === "scene"
        ? {
            ...current,
            sceneReferences: current.sceneReferences.filter(
              (item) => item.assetId !== assetId,
            ),
          }
        : {
            ...current,
            characterReferences: current.characterReferences.filter(
              (item) => item.assetId !== assetId,
            ),
          },
    );
  }

  function updateCharacterReferenceName(
    assetId: string,
    characterName: string,
  ) {
    updateAiSeriesReferences((current) => ({
      ...current,
      characterReferences: current.characterReferences.map((item) =>
        item.assetId === assetId ? { ...item, characterName } : item,
      ),
    }));
  }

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

  async function uploadImageReferences(
    role: "scene" | "character",
    files: File[],
  ) {
    if (!project || files.length === 0) {
      return;
    }
    const uploads = await filesToUploads(files);
    const result = await pyApi.addProjectUploads(uploads, project);
    if (!result.success || !result.data) {
      throw new Error(
        result.error ?? t("Could not upload files into project assets"),
      );
    }
    applyProjectUpdate((prev) => {
      const nextProject = upsertProjectAssets(prev, result.data ?? []);
      const currentReferences = readAiSeriesReferences(nextProject);
      const importedImageAssets = (result.data ?? []).filter(
        (asset): asset is ProjectAsset => asset.kind === "image",
      );
      return {
        ...nextProject,
        config: {
          ...nextProject.config,
          aiSeriesReferences:
            role === "scene"
              ? {
                  ...currentReferences,
                  sceneReferencesEnabled: true,
                  sceneReferences: upsertReferences(
                    currentReferences.sceneReferences,
                    importedImageAssets.map((asset) =>
                      buildReferenceFromAsset(asset, "scene"),
                    ),
                  ),
                }
              : {
                  ...currentReferences,
                  characterReferencesEnabled: true,
                  characterReferences: upsertReferences(
                    currentReferences.characterReferences,
                    importedImageAssets.map((asset) =>
                      buildReferenceFromAsset(asset, "character"),
                    ),
                  ),
                },
        },
      };
    });
  }

  async function startReferenceImageGeneration(
    role: "scene" | "character",
    prompt: string,
  ) {
    if (!project) {
      throw new Error(t("Open a project before generating reference images."));
    }
    const promptText = prompt.trim();
    if (!promptText) {
      throw new Error(t("Please enter a prompt for the reference image."));
    }
    const result = await pyApi.startReferenceImageGeneration(
      role,
      promptText,
      project,
      aspectRatio,
    );
    if (!result.success || !result.jobId) {
      throw new Error(
        result.error ?? t("Could not start the reference image job."),
      );
    }
    const jobId = result.jobId;
    setReferenceGenerationJobs((prev) => [
      ...prev.filter((item) => item.jobId !== jobId),
      {
        jobId,
        role,
        prompt: promptText,
        status: "queued",
      },
    ]);
  }

  async function cancelReferenceImageGeneration(jobId: string) {
    const result = await pyApi.cancelReferenceImageGeneration(jobId);
    if (!result.success) {
      throw new Error(
        result.error ?? t("Could not cancel the reference image job."),
      );
    }
  }

  function dismissReferenceGenerationJob(jobId: string) {
    setReferenceGenerationJobs((prev) =>
      prev.filter((item) => item.jobId !== jobId),
    );
  }

  useEffect(() => {
    function onReferenceJobStarted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail.jobId !== "string") {
        return;
      }
      const jobId = detail.jobId;
      const role = detail.role === "character" ? "character" : "scene";
      const prompt = typeof detail.prompt === "string" ? detail.prompt : "";
      setReferenceGenerationJobs((prev) => [
        ...prev.filter((item) => item.jobId !== jobId),
        {
          jobId,
          role,
          prompt,
          status: "queued",
        },
      ]);
    }

    function onReferenceJobProgress(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail.jobId !== "string") {
        return;
      }
      setReferenceGenerationJobs((prev) =>
        prev.map((item) =>
          item.jobId === detail.jobId
            ? {
                ...item,
                status: "generating",
              }
            : item,
        ),
      );
    }

    function onReferenceJobCompleted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (
        !detail ||
        typeof detail.jobId !== "string" ||
        !detail.asset ||
        typeof detail.asset !== "object"
      ) {
        return;
      }
      const role = detail.role === "character" ? "character" : "scene";
      const asset = detail.asset as ProjectAsset;
      applyProjectUpdate((prev) => {
        const nextProject = upsertProjectAssets(prev, [asset]);
        const currentReferences = readAiSeriesReferences(nextProject);
        return {
          ...nextProject,
          config: {
            ...nextProject.config,
            aiSeriesReferences:
              role === "scene"
                ? {
                    ...currentReferences,
                    sceneReferencesEnabled: true,
                    sceneReferences: upsertReferences(
                      currentReferences.sceneReferences,
                      [buildReferenceFromAsset(asset, "scene")],
                    ),
                  }
                : {
                    ...currentReferences,
                    characterReferencesEnabled: true,
                    characterReferences: upsertReferences(
                      currentReferences.characterReferences,
                      [buildReferenceFromAsset(asset, "character")],
                    ),
                  },
          },
        };
      });
      setReferenceGenerationJobs((prev) =>
        prev.filter((item) => item.jobId !== detail.jobId),
      );
    }

    function onReferenceJobCancelled(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail.jobId !== "string") {
        return;
      }
      setReferenceGenerationJobs((prev) =>
        prev.filter((item) => item.jobId !== detail.jobId),
      );
    }

    function onReferenceJobFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || typeof detail.jobId !== "string") {
        return;
      }
      const error = String(
        detail.error ?? t("Reference image generation failed"),
      );
      setReferenceGenerationJobs((prev) =>
        prev.map((item) =>
          item.jobId === detail.jobId
            ? {
                ...item,
                status: "failed",
                error,
              }
            : item,
        ),
      );
    }

    window.addEventListener(
      "easy-video-editor:reference-image-job-started",
      onReferenceJobStarted,
    );
    window.addEventListener(
      "easy-video-editor:reference-image-job-progress",
      onReferenceJobProgress,
    );
    window.addEventListener(
      "easy-video-editor:reference-image-job-completed",
      onReferenceJobCompleted,
    );
    window.addEventListener(
      "easy-video-editor:reference-image-job-cancelled",
      onReferenceJobCancelled,
    );
    window.addEventListener(
      "easy-video-editor:reference-image-job-failed",
      onReferenceJobFailed,
    );

    return () => {
      window.removeEventListener(
        "easy-video-editor:reference-image-job-started",
        onReferenceJobStarted,
      );
      window.removeEventListener(
        "easy-video-editor:reference-image-job-progress",
        onReferenceJobProgress,
      );
      window.removeEventListener(
        "easy-video-editor:reference-image-job-completed",
        onReferenceJobCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:reference-image-job-cancelled",
        onReferenceJobCancelled,
      );
      window.removeEventListener(
        "easy-video-editor:reference-image-job-failed",
        onReferenceJobFailed,
      );
    };
  }, [applyProjectUpdate, t]);

  async function requestCloseAiFeature() {
    if (
      activeAiFeature === "image" &&
      referenceGenerationJobs.some(
        (item) => item.status === "queued" || item.status === "generating",
      )
    ) {
      alert(
        t(
          "A reference image is still generating. Cancel it first before closing this panel.",
        ),
      );
      return;
    }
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
        setCaptionRewriteItems(
          res.items.map((item, index) => ({
            ...item,
            sourceCaptionId: selectedCaptionElements[index]?.id,
          })),
        );
        resetCaptionRewriteState();
        return;
      }

      if (task === "image") {
        const promptText = imagePromptDraft.trim();
        if (!promptText) {
          throw new Error("Không có caption để tạo prompt ảnh.");
        }
        if (sceneReferencesEnabled && sceneReferences.length === 0) {
          throw new Error("Vui lòng chọn ít nhất 1 ảnh bối cảnh.");
        }
        if (characterReferencesEnabled && characterReferences.length === 0) {
          throw new Error("Vui lòng chọn ít nhất 1 ảnh nhân vật.");
        }
        const imageReferences = [
          ...(sceneReferencesEnabled ? sceneReferences : []),
          ...(characterReferencesEnabled ? characterReferences : []),
        ].map((item) => ({
          ...item,
          characterName:
            item.role === "character"
              ? item.characterName?.trim() || null
              : null,
        }));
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
          imageReferences,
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
    const acceptedMinStart = Math.min(...accepted.map((item) => item.start));
    const selectedMinStart =
      selectedCaptionElements.length > 0
        ? Math.min(...selectedCaptionElements.map((item) => item.start))
        : 0;
    const timeOffset =
      selectedCaptionElements.length > 0 && acceptedMinStart < selectedMinStart
        ? selectedMinStart - acceptedMinStart
        : 0;
    const captionElements: ProjectElement[] = accepted.map((item) => ({
      id: generateId("caption"),
      type: "caption",
      name: `Caption ${(item.start + timeOffset).toFixed(1)}s`,
      text: item.text,
      start: item.start + timeOffset,
      end: item.end + timeOffset,
      trackId,
      style: sourceStyle,
    }));
    applyProjectUpdate(
      (prev) => ({
        ...prev,
        elements: [...prev.elements, ...captionElements],
        config: {
          ...prev.config,
          timelineTracks: timelineTracks as any,
        },
      }),
      { history: "push" },
    );
    closeAiFeature();
  }

  return {
    activeAiFeature,
    addReferenceAssetIds,
    aiSuggestions,
    aiTaskError,
    cancelAndCloseImageFeature: () =>
      cancelAndCloseImageFeature(closeAiFeature),
    canRewriteCaptions,
    cancelExtractTask,
    cancelReferenceImageGeneration,
    cancelVoiceTask,
    captionRewriteItems,
    captionRewriteScriptDraft,
    captionRewriteStatusMessage,
    captionRewriteSrtDraft,
    captionStatusMessage,
    characterReferences,
    characterReferencesEnabled,
    closeAiFeature,
    extractSourceName,
    extractSourcePath,
    extractStatusMessage,
    handleAITask,
    handleAcceptAllCaptionRewriteItems,
    handleAcceptAllSuggestions,
    handleCancelImageGeneration,
    handleCancelImageItem,
    handleCaptionRewriteStatusChange,
    handleCloseImageConfirmCancel,
    handleImportCaptionRewriteItems,
    handleImportSuggestions,
    handleRejectAllCaptionRewriteItems,
    handleRejectAllSuggestions,
    handleRetryImageItem,
    handleSelectExtractSource,
    handleSuggestionStatusChange,
    imageGenerationItems,
    imageGenerationJobId,
    imageGenerationPhase,
    imagePromptDraft,
    imageSummaryFailedItems,
    isAudioSelected,
    isCaptionGenerating,
    isCaptionRewriteRunning,
    isExtractRunning,
    isImageGenerating,
    isProcessingAI,
    isVoiceGenerating,
    openAiFeature,
    pendingCloseAfterCancel,
    dismissReferenceGenerationJob,
    referenceGenerationJobs,
    refillCaptionRewriteDrafts,
    removeReference,
    requestCloseAiFeature,
    reviewTask,
    sceneReferences,
    sceneReferencesEnabled,
    setAiTaskError,
    setAudioGenParams,
    setCaptionParams,
    setCaptionRewriteScriptDraft,
    setCaptionRewriteSrtDraft,
    setCharacterReferencesEnabled,
    setImagePromptDraft,
    setSceneReferencesEnabled,
    showCloseImageConfirm,
    startReferenceImageGeneration,
    updateCharacterReferenceName,
    uploadImageReferences,
    voiceStatusMessage,
  };
}
