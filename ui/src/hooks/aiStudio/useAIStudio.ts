import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../../api";
import { generateId } from "../../constants";
import { useI18n } from "../../i18n";
import type {
  Project,
  ProjectElement,
  ProjectUpdateOptions,
  RuntimeFeature,
} from "../../types";
import { createDefaultCaptionStyle } from "../../utils/captions";
import { getElementAssetPath } from "../../utils/projectAssets";
import { pickEmptyTrackForKind } from "./shared";
import { useBackgroundAudioJobs } from "./useBackgroundAudioJobs";
import {
  defaultCaptionSplitParams,
  type AiFeature,
  type AudioGenParams,
  type CaptionParams,
  type CaptionSplitParams,
} from "./appShared";

interface UseAIStudioOptions {
  applyProjectUpdate: (
    updater: (prev: Project) => Project,
    options?: ProjectUpdateOptions,
  ) => void;
  audioGenParams: AudioGenParams;
  captionParams: CaptionParams;
  currentTime: number;
  project: Project | null;
  selectedElementData: ProjectElement | undefined;
  selectedIds: string[];
  setAudioGenParams: Dispatch<SetStateAction<AudioGenParams>>;
  setCaptionParams: Dispatch<SetStateAction<CaptionParams>>;
  setProject: Dispatch<SetStateAction<Project | null>>;
  prepareRuntime?: (
    feature: RuntimeFeature,
    modelName?: string,
  ) => Promise<void>;
}

export function useAIStudio({
  applyProjectUpdate,
  audioGenParams,
  captionParams,
  currentTime,
  project,
  selectedElementData,
  selectedIds,
  setAudioGenParams,
  setCaptionParams,
  setProject,
  prepareRuntime,
}: UseAIStudioOptions) {
  const { t } = useI18n();
  const [activeAiFeature, setActiveAiFeature] = useState<AiFeature | null>(
    null,
  );
  const [aiTaskError, setAiTaskError] = useState<string | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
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
      (project?.elements ?? []).filter(
        (element) =>
          selectedIds.includes(element.id) && element.type === "caption",
      ),
    [project?.elements, selectedIds],
  );
  const isCaptionSelection = selectedCaptionElements.length > 0;
  const [captionSplitParams, setCaptionSplitParams] =
    useState<CaptionSplitParams>(defaultCaptionSplitParams);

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

  function resetCaptionGenerationState() {
    setIsCaptionGenerating(false);
    setCaptionStatusMessage("");
  }

  function closeAiFeature() {
    void cancelExtractTask();
    void cancelVoiceTask();
    setActiveAiFeature(null);
    resetCaptionGenerationState();
    resetExtractState();
    resetVoiceState();
    setAiTaskError(null);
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

  function openAiFeature(feature: AiFeature) {
    if (feature !== "extract") {
      resetExtractState();
    }
    if (feature !== "voice") {
      resetVoiceState();
    }
    if (feature !== "caption") {
      resetCaptionGenerationState();
    }
    setActiveAiFeature(feature);
    setAiTaskError(null);
  }

  async function handleAITask(task: AiFeature) {
    if (!project) {
      return;
    }

    setAiTaskError(null);
    setIsProcessingAI(task === "caption" || task === "caption_split");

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
          audioGenParams.volume,
          audioGenParams.generateCaptions,
        );
        return;
      }

      if (task === "extract") {
        const selectedPath = extractSourcePath.trim();
        if (!selectedPath) {
          throw new Error(t("Please choose an input audio or video file."));
        }
        await prepareRuntime?.("stt", captionParams.model);
        await startExtractTask(
          selectedPath,
          captionParams.language,
          captionParams.model,
        );
        return;
      }
      if (task === "caption_split") {
        if (!selectedCaptionElements.length) {
          throw new Error(t("Select one or more caption items first."));
        }

        const maxWords = Math.max(
          1,
          Math.round(Number(captionSplitParams.maxWords) || 0),
        );
        const maxChars = Math.max(
          1,
          Math.round(Number(captionSplitParams.maxChars) || 0),
        );

        const captionResults = await Promise.all(
          selectedCaptionElements.map(async (caption) => {
            const sourceText = String(caption.text ?? "").trim();
            if (!sourceText) {
              return [caption] satisfies ProjectElement[];
            }
            const splitRes = await pyApi.splitCaptions(
              [{ start: caption.start, end: caption.end, text: sourceText }],
              maxWords,
              maxChars,
            );
            if (!splitRes.success || !Array.isArray(splitRes.captions)) {
              throw new Error(splitRes.error ?? t("Caption generation failed"));
            }
            const nextCaptionParts: ProjectElement[] = [];
            splitRes.captions.forEach((segment, index) => {
              const text = String(segment.text ?? "").trim();
              if (!text) {
                return;
              }
              nextCaptionParts.push({
                ...caption,
                id: generateId("caption"),
                name:
                  index === 0
                    ? caption.name
                    : `Caption ${Math.max(segment.start, 0).toFixed(1)}s`,
                start: Math.max(segment.start, 0),
                end: Math.max(segment.end, segment.start + 0.001),
                text,
                style: caption.style ?? createDefaultCaptionStyle(),
              });
            });
            return nextCaptionParts;
          }),
        );

        const replacementElements = captionResults.flat();
        const selectedCaptionIds = new Set(
          selectedCaptionElements.map((item) => item.id),
        );
        applyProjectUpdate((prev) => ({
          ...prev,
          elements: [
            ...prev.elements.filter((item) => !selectedCaptionIds.has(item.id)),
            ...replacementElements,
          ],
        }));
        closeAiFeature();
        return;
      }

      const selectedAudio = project.elements.find(
        (element) => element.id === selectedIds[0] && element.type === "audio",
      );
      const audioPath = getElementAssetPath(project, selectedAudio);
      if (!selectedAudio || !audioPath) {
        throw new Error(
          t("Select one audio track before generating captions."),
        );
      }

      await prepareRuntime?.("stt", captionParams.model);
      setIsCaptionGenerating(true);
      setCaptionStatusMessage(
        t("Generating captions from the selected audio..."),
      );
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
      const captionElements: ProjectElement[] = res.segments.map((segment) => ({
        id: generateId("caption"),
        type: "caption",
        name: `Caption ${segment.start.toFixed(1)}s`,
        text: segment.text,
        start: selectedAudio.start + segment.start,
        end: selectedAudio.start + segment.end,
        trackId,
        style: createDefaultCaptionStyle(),
      }));
      applyProjectUpdate((prev) => ({
        ...prev,
        elements: [...prev.elements, ...captionElements],
        config: {
          ...prev.config,
          timelineTracks,
        },
      }));
      closeAiFeature();
    } catch (err) {
      if (task === "extract") {
        resetExtractState();
      }
      if (task === "voice") {
        resetVoiceState();
      }
      if (task === "caption") {
        resetCaptionGenerationState();
      }
      if (task === "caption_split") {
        resetCaptionGenerationState();
      }
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      setIsProcessingAI(false);
    }
  }

  return {
    activeAiFeature,
    aiTaskError,
    cancelExtractTask,
    cancelVoiceTask,
    captionStatusMessage,
    closeAiFeature,
    extractSourceName,
    extractSourcePath,
    extractStatusMessage,
    handleAITask,
    handleSelectExtractSource,
    isAudioSelected,
    isCaptionSelection,
    isCaptionGenerating,
    isExtractRunning,
    isProcessingAI,
    isVoiceGenerating,
    openAiFeature,
    requestCloseAiFeature: closeAiFeature,
    setAiTaskError,
    setAudioGenParams,
    setCaptionParams,
    captionSplitParams,
    setCaptionSplitParams,
    voiceStatusMessage,
  };
}
