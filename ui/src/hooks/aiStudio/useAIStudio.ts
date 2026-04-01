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
import type { AiFeature, AudioGenParams, CaptionParams } from "./appShared";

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
    setIsProcessingAI(task === "caption");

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
    isCaptionGenerating,
    isExtractRunning,
    isProcessingAI,
    isVoiceGenerating,
    openAiFeature,
    requestCloseAiFeature: closeAiFeature,
    setAiTaskError,
    setAudioGenParams,
    setCaptionParams,
    voiceStatusMessage,
  };
}
