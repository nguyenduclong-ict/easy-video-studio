import type { FeatureConfig, TrackKind } from "../types";

export interface AudioGenParams {
  voice: string;
  speed: string;
  pitch: number;
}

export interface CaptionParams {
  language: string;
  model: string;
}

export interface AiGenConfig {
  targetDuration: number;
}

export type AiFeature = "extract" | "caption" | "image" | "audio" | "voice";

export interface DragPreviewState {
  trackId: string;
  start: number;
  end: number;
  valid: boolean;
}

export interface DragAvatarState {
  x: number;
  y: number;
}

export interface SnapGuideState {
  time: number;
  active: boolean;
}

export interface SnapComputationResult {
  snappedTime: number;
  snapped: boolean;
  guideTime: number | null;
}

export interface TrackContextMenuState {
  x: number;
  y: number;
  trackId: string;
  time: number;
  kind: TrackKind;
}

export const emptyFeatureConfig = (): FeatureConfig => ({
  imageSearch: { providerId: "", model: "" },
  musicSearch: { providerId: "", model: "" },
});

export const defaultAudioGenParams: AudioGenParams = {
  voice: "vi-VN-HoaiMyNeural",
  speed: "1",
  pitch: 0,
};

export const defaultCaptionParams: CaptionParams = {
  language: "vi-VN",
  model: "small",
};

export const defaultAiGenConfig: AiGenConfig = {
  targetDuration: 30,
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;

export function parseAiDefaults(rawDefaults: unknown) {
  const defaults = asRecord(rawDefaults);
  const tts = asRecord(defaults?.tts);
  const caption = asRecord(defaults?.caption);
  const whisper = asRecord(defaults?.whisper);
  const imageSearch = asRecord(defaults?.imageSearch);

  return {
    audioGenParams: {
      voice:
        typeof tts?.voice === "string" && tts.voice.trim()
          ? tts.voice
          : defaultAudioGenParams.voice,
      speed:
        typeof tts?.speed === "string" && tts.speed.trim()
          ? tts.speed
          : defaultAudioGenParams.speed,
      pitch:
        typeof tts?.pitch === "number" && Number.isFinite(tts.pitch)
          ? tts.pitch
          : defaultAudioGenParams.pitch,
    },
    captionParams: {
      language:
        typeof caption?.language === "string" && caption.language.trim()
          ? caption.language
          : defaultCaptionParams.language,
      model:
        typeof caption?.model === "string" && caption.model.trim()
          ? caption.model
          : typeof whisper?.model === "string" && whisper.model.trim()
            ? whisper.model
            : defaultCaptionParams.model,
    },
    aiGenConfig: {
      targetDuration:
        typeof imageSearch?.targetDuration === "number" &&
        Number.isFinite(imageSearch.targetDuration) &&
        imageSearch.targetDuration > 0
          ? imageSearch.targetDuration
          : defaultAiGenConfig.targetDuration,
    },
  };
}
