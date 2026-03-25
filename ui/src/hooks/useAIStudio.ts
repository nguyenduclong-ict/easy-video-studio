import { useMemo, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../api";
import { generateId } from "../constants";
import type { AISuggestion, Project, ProjectElement } from "../types";
import type { AiGenConfig, AudioGenParams, CaptionParams } from "./appShared";

interface UseAIStudioOptions {
  aiGenConfig: AiGenConfig;
  applyProjectUpdate: (updater: (prev: Project) => Project) => void;
  audioGenParams: AudioGenParams;
  captionParams: CaptionParams;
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
  applyProjectUpdate,
  audioGenParams,
  captionParams,
  currentTime,
  project,
  selectedElementData,
  selectedIds,
  setAiGenConfig,
  setAudioGenParams,
  setCaptionParams,
  setProject,
}: UseAIStudioOptions) {
  const [isAssetGenModalOpen, setIsAssetGenModalOpen] = useState(false);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);
  const [reviewTask, setReviewTask] = useState<"image" | "audio" | null>(null);
  const [aiTaskError, setAiTaskError] = useState<string | null>(null);

  const isAudioSelected = useMemo(
    () => selectedIds.length === 1 && selectedElementData?.type === "audio",
    [selectedElementData, selectedIds],
  );

  function resetSuggestionReview() {
    setAiSuggestions([]);
    setReviewTask(null);
  }

  function handleCloseAIStudio() {
    setIsAssetGenModalOpen(false);
    resetSuggestionReview();
    setAiTaskError(null);
  }

  async function handleSelectSourceVideo(showError = true) {
    const res = await pyApi.selectSourceVideo();
    if (!res.success || !res.path) {
      if (showError && res.error && res.error !== "Cancelled") {
        alert(res.error);
      }
      return null;
    }
    return res.path;
  }

  function handleOpenAIStudio() {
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
    setIsAssetGenModalOpen(true);
  }

  async function handleAITask(
    task: "extract" | "caption" | "image" | "audio" | "voice",
  ) {
    if (!project) return;
    setAiTaskError(null);
    if (task !== "image" && task !== "audio") {
      setIsAssetGenModalOpen(false);
    }
    setIsProcessingAI(true);

    try {
      if (task === "voice") {
        if (!project.script?.trim()) {
          throw new Error(
            "Please enter a script before generating voice-over.",
          );
        }
        const res = await pyApi.runTTS(
          project.script,
          audioGenParams.voice,
          audioGenParams.speed,
          audioGenParams.pitch,
          project.path ? `${project.path}/assets/audio` : undefined,
        );
        if (!res.success || !res.path) {
          throw new Error(res.error ?? "Voice generation failed");
        }
        const newAudio: ProjectElement = {
          id: generateId("el"),
          type: "audio",
          subType: "voice",
          name: res.filename ?? "Voice.mp3",
          start: currentTime,
          end: currentTime + (res.duration ?? 5),
          originalDuration: res.duration ?? 5,
          trimStart: 0,
          trimEnd: res.duration ?? 5,
          volume: 100,
          url: res.path,
        };
        applyProjectUpdate((prev) => ({
          ...prev,
          elements: [...prev.elements, newAudio],
        }));
        return;
      }

      if (task === "extract") {
        const selectedPath = await handleSelectSourceVideo(false);
        if (!selectedPath) {
          throw new Error("Bạn chưa chọn file đầu vào.");
        }
        const res = await pyApi.runSTT(
          selectedPath,
          captionParams.language,
          "auto",
          false,
          captionParams.model,
        );
        if (!res.success) {
          throw new Error(res.error ?? "Could not extract script");
        }
        setProject((prev) =>
          prev
            ? {
                ...prev,
                script: res.text ?? prev.script ?? "",
              }
            : null,
        );
        return;
      }

      if (task === "caption") {
        const selectedAudio = project.elements.find(
          (element) =>
            element.id === selectedIds[0] && element.type === "audio",
        );
        if (!selectedAudio?.url) {
          throw new Error("Select one audio track before generating captions.");
        }
        const res = await pyApi.runSTT(
          selectedAudio.url,
          captionParams.language,
          "audio",
          true,
          captionParams.model,
        );
        if (!res.success || !res.segments) {
          throw new Error(res.error ?? "Caption generation failed");
        }
        const captionElements: ProjectElement[] = res.segments.map(
          (segment) => ({
            id: generateId("caption"),
            type: "caption",
            name: `Caption ${segment.start.toFixed(1)}s`,
            text: segment.text,
            start: selectedAudio.start + segment.start,
            end: selectedAudio.start + segment.end,
            style: {
              position: "bottom",
              color: "#FFFFFF",
              fontSize: 42,
            },
          }),
        );
        applyProjectUpdate((prev) => ({
          ...prev,
          elements: [...prev.elements, ...captionElements],
        }));
        return;
      }

      if (!project.script?.trim()) {
        throw new Error("Please enter a script before running AI search.");
      }

      const res =
        task === "image"
          ? await pyApi.searchImages(project.script, aiGenConfig.targetDuration)
          : await pyApi.searchMusic(project.script, aiGenConfig.targetDuration);
      if (!res.success || !res.suggestions) {
        throw new Error(res.error ?? "AI search failed");
      }

      setAiSuggestions(res.suggestions);
      setReviewTask(task);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      setIsProcessingAI(false);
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
  }

  function handleAcceptAllSuggestions() {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.status === "invalid"
          ? suggestion
          : { ...suggestion, status: "accepted" },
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
  }

  async function handleImportSuggestions() {
    if (!project) return;
    const accepted = aiSuggestions.filter((item) => item.status === "accepted");
    if (accepted.length === 0) {
      alert("No accepted suggestions to import.");
      return;
    }

    setIsProcessingAI(true);
    try {
      const res = await pyApi.downloadSuggestedAssets(accepted, project);
      if (!res.success || !res.importedElements) {
        throw new Error(res.error ?? "Import failed");
      }
      const importedElements = res.importedElements.map((element) => ({
        ...element,
        id: generateId("el"),
        originalDuration:
          (element.type === "audio" || element.type === "video") &&
          typeof element.originalDuration !== "number"
            ? typeof element.duration === "number"
              ? element.duration
              : element.end - element.start
            : element.originalDuration,
        trimStart:
          (element.type === "audio" || element.type === "video") &&
          typeof element.trimStart !== "number"
            ? 0
            : element.trimStart,
        trimEnd:
          element.type === "audio" || element.type === "video"
            ? typeof element.trimEnd === "number"
              ? element.trimEnd
              : (typeof element.trimStart === "number"
                  ? element.trimStart
                  : 0) +
                (element.end - element.start)
            : element.trimEnd,
      }));
      applyProjectUpdate((prev) => ({
        ...prev,
        elements: [...prev.elements, ...importedElements],
      }));
      resetSuggestionReview();
      setIsAssetGenModalOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      setIsProcessingAI(false);
    }
  }

  return {
    aiSuggestions,
    aiTaskError,
    handleAITask,
    handleAcceptAllSuggestions,
    handleCloseAIStudio,
    handleImportSuggestions,
    handleOpenAIStudio,
    handleRejectAllSuggestions,
    handleSuggestionStatusChange,
    isAssetGenModalOpen,
    isAudioSelected,
    isProcessingAI,
    reviewTask,
    setAiTaskError,
    setAudioGenParams,
    setCaptionParams,
  };
}
