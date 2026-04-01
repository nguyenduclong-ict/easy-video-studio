import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../../api";
import { generateId } from "../../constants";
import { useI18n } from "../../i18n";
import type { Project, ProjectAsset, ProjectElement } from "../../types";
import {
  translateBackendEventError,
  translateBackendEventMessage,
} from "../../utils/backendEvents";
import { pickEmptyTrackForKind } from "./shared";

const EXTRACT_STAGE_MESSAGES: Record<string, string> = {
  starting: "Preparing script extraction...",
  "extracting-audio": "Extracting audio from the selected video...",
  transcribing: "Transcribing speech...",
};

const VOICE_STAGE_MESSAGES: Record<string, string> = {
  starting: "Preparing voice-over generation...",
  generating: "Generating voice-over file...",
};

interface UseBackgroundAudioJobsOptions {
  applyProjectUpdate: (updater: (prev: Project) => Project) => void;
  currentTime: number;
  projectPath?: string;
  setActiveAiFeature: (feature: "voice" | null) => void;
  setAiTaskError: (error: string | null) => void;
  setProject: Dispatch<SetStateAction<Project | null>>;
}

export function useBackgroundAudioJobs({
  applyProjectUpdate,
  currentTime,
  projectPath,
  setActiveAiFeature,
  setAiTaskError,
  setProject,
}: UseBackgroundAudioJobsOptions) {
  const { t } = useI18n();
  const [extractJobId, setExtractJobId] = useState<string | null>(null);
  const [extractStatusMessage, setExtractStatusMessage] = useState("");
  const [isExtractRunning, setIsExtractRunning] = useState(false);
  const [voiceJobId, setVoiceJobId] = useState<string | null>(null);
  const [voiceStatusMessage, setVoiceStatusMessage] = useState("");
  const [isVoiceGenerating, setIsVoiceGenerating] = useState(false);

  const extractJobIdRef = useRef<string | null>(null);
  const voiceJobIdRef = useRef<string | null>(null);
  const voiceInsertTimeRef = useRef(currentTime);
  const voiceInsertVolumeRef = useRef(100);

  useEffect(() => {
    extractJobIdRef.current = extractJobId;
  }, [extractJobId]);

  useEffect(() => {
    voiceJobIdRef.current = voiceJobId;
  }, [voiceJobId]);

  function resetExtractState() {
    setExtractJobId(null);
    setExtractStatusMessage("");
    setIsExtractRunning(false);
  }

  function resetVoiceState() {
    setVoiceJobId(null);
    setVoiceStatusMessage("");
    setIsVoiceGenerating(false);
  }

  useEffect(() => {
    function onExtractProgress(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== extractJobIdRef.current) {
        return;
      }
      setIsExtractRunning(true);
      setExtractStatusMessage(
        translateBackendEventMessage(
          detail,
          t,
          "Extracting script from the selected file...",
          EXTRACT_STAGE_MESSAGES,
        ),
      );
      setAiTaskError(null);
    }

    function onExtractCompleted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== extractJobIdRef.current) {
        return;
      }
      const text = String(detail.text ?? "");
      setProject((prev) =>
        prev
          ? {
              ...prev,
              script: (text || prev.script) ?? "",
            }
          : null,
      );
      setActiveAiFeature(null);
      setAiTaskError(null);
      resetExtractState();
    }

    function onExtractCancelled(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== extractJobIdRef.current) {
        return;
      }
      resetExtractState();
      setAiTaskError(t("Script extraction was cancelled."));
    }

    function onExtractFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== extractJobIdRef.current) {
        return;
      }
      resetExtractState();
      setAiTaskError(
        translateBackendEventError(
          detail,
          t,
          "Could not extract script from the selected file.",
        ),
      );
    }

    window.addEventListener(
      "easy-video-editor:extract-job-progress",
      onExtractProgress,
    );
    window.addEventListener(
      "easy-video-editor:extract-job-completed",
      onExtractCompleted,
    );
    window.addEventListener(
      "easy-video-editor:extract-job-cancelled",
      onExtractCancelled,
    );
    window.addEventListener(
      "easy-video-editor:extract-job-failed",
      onExtractFailed,
    );

    return () => {
      window.removeEventListener(
        "easy-video-editor:extract-job-progress",
        onExtractProgress,
      );
      window.removeEventListener(
        "easy-video-editor:extract-job-completed",
        onExtractCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:extract-job-cancelled",
        onExtractCancelled,
      );
      window.removeEventListener(
        "easy-video-editor:extract-job-failed",
        onExtractFailed,
      );
    };
  }, [setActiveAiFeature, setAiTaskError, setProject, t]);

  useEffect(() => {
    function onVoiceProgress(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== voiceJobIdRef.current) {
        return;
      }
      setIsVoiceGenerating(true);
      setVoiceStatusMessage(
        translateBackendEventMessage(
          detail,
          t,
          "Generating voice-over file...",
          VOICE_STAGE_MESSAGES,
        ),
      );
      setAiTaskError(null);
    }

    function onVoiceCompleted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== voiceJobIdRef.current) {
        return;
      }
      const voicePath = String(detail.path ?? "");
      if (!voicePath) {
        resetVoiceState();
        setAiTaskError(t("Did not receive the generated voice-over file."));
        return;
      }
      const duration = Number(detail.duration ?? 5) || 5;
      const insertTime = voiceInsertTimeRef.current;
      const insertVolume = voiceInsertVolumeRef.current;
      applyProjectUpdate((prev) => {
        const { trackId, timelineTracks } = pickEmptyTrackForKind(
          prev,
          "audio",
        );
        const newAudio: ProjectElement = {
          id: generateId("el"),
          type: "audio",
          subType: "voice",
          name: String(detail.filename ?? "Voice.mp3"),
          start: insertTime,
          end: insertTime + duration,
          originalDuration: duration,
          trimStart: 0,
          trimEnd: duration,
          volume: insertVolume,
          trackId,
          assetId: `asset-${generateId("tts")}`,
          url: voicePath,
        };
        return {
          ...prev,
          assets: [
            ...(prev.assets ?? []),
            {
              id: newAudio.assetId!,
              kind: "audio",
              name: newAudio.name ?? "Voice.mp3",
              path: voicePath,
              duration,
              sourceKey: `tts:${voicePath}`,
            } satisfies ProjectAsset,
          ],
          elements: [...prev.elements, newAudio],
          config: {
            ...prev.config,
            timelineTracks,
          },
        };
      });
      setActiveAiFeature(null);
      setAiTaskError(null);
      resetVoiceState();
    }

    function onVoiceCancelled(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== voiceJobIdRef.current) {
        return;
      }
      resetVoiceState();
      setAiTaskError(t("Voice-over generation was cancelled."));
    }

    function onVoiceFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== voiceJobIdRef.current) {
        return;
      }
      resetVoiceState();
      setAiTaskError(
        translateBackendEventError(
          detail,
          t,
          "Could not generate voice-over from the current script.",
        ),
      );
    }

    window.addEventListener(
      "easy-video-editor:voice-job-progress",
      onVoiceProgress,
    );
    window.addEventListener(
      "easy-video-editor:voice-job-completed",
      onVoiceCompleted,
    );
    window.addEventListener(
      "easy-video-editor:voice-job-cancelled",
      onVoiceCancelled,
    );
    window.addEventListener(
      "easy-video-editor:voice-job-failed",
      onVoiceFailed,
    );

    return () => {
      window.removeEventListener(
        "easy-video-editor:voice-job-progress",
        onVoiceProgress,
      );
      window.removeEventListener(
        "easy-video-editor:voice-job-completed",
        onVoiceCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:voice-job-cancelled",
        onVoiceCancelled,
      );
      window.removeEventListener(
        "easy-video-editor:voice-job-failed",
        onVoiceFailed,
      );
    };
  }, [applyProjectUpdate, setActiveAiFeature, setAiTaskError, t]);

  async function cancelExtractTask() {
    const jobId = extractJobIdRef.current;
    if (!jobId) {
      resetExtractState();
      return;
    }
    setExtractStatusMessage(t("Cancelling script extraction..."));
    const res = await pyApi.cancelExtractScriptJob(jobId);
    if (!res.success) {
      setAiTaskError(res.error ?? t("Could not cancel script extraction."));
    }
  }

  async function cancelVoiceTask() {
    const jobId = voiceJobIdRef.current;
    if (!jobId) {
      resetVoiceState();
      return;
    }
    setVoiceStatusMessage(t("Cancelling voice-over generation..."));
    const res = await pyApi.cancelVoiceGenerationJob(jobId);
    if (!res.success) {
      setAiTaskError(res.error ?? t("Could not cancel voice-over generation."));
    }
  }

  async function startExtractTask(
    inputPath: string,
    language: string,
    model: string,
  ) {
    resetExtractState();
    setIsExtractRunning(true);
    setExtractStatusMessage(t("Preparing script extraction..."));
    const res = await pyApi.startExtractScriptJob(inputPath, language, model);
    if (!res.success || !res.jobId) {
      throw new Error(res.error ?? t("Could not start script extraction."));
    }
    setExtractJobId(res.jobId);
  }

  async function startVoiceTask(
    scriptText: string,
    voice: string,
    speed: string,
    pitch: number,
    volume: number,
  ) {
    resetVoiceState();
    setIsVoiceGenerating(true);
    setVoiceStatusMessage(t("Preparing voice-over generation..."));
    voiceInsertTimeRef.current = currentTime;
    voiceInsertVolumeRef.current = Math.max(0, Math.min(volume, 150));
    const res = await pyApi.startVoiceGenerationJob(
      scriptText,
      voice,
      speed,
      pitch,
      projectPath ? `${projectPath}/assets/audio` : undefined,
    );
    if (!res.success || !res.jobId) {
      throw new Error(res.error ?? t("Voice generation failed"));
    }
    setVoiceJobId(res.jobId);
  }

  return {
    cancelExtractTask,
    cancelVoiceTask,
    extractSourceState: {
      extractJobId,
      extractStatusMessage,
      isExtractRunning,
    },
    resetExtractState,
    resetVoiceState,
    startExtractTask,
    startVoiceTask,
    voiceState: {
      isVoiceGenerating,
      voiceJobId,
      voiceStatusMessage,
    },
  };
}
