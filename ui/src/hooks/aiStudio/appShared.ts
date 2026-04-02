import type { TrackKind } from "../../types";

export interface AudioGenParams {
  voice: string;
  speed: string;
  pitch: number;
  volume: number;
  generateCaptions: boolean;
}

export interface CaptionParams {
  language: string;
  model: string;
}

export interface CaptionSplitParams {
  maxWords: number;
  maxChars: number;
}

export interface EditorLayoutSettings {
  sidebarWidth: number;
  inspectorWidth: number;
}

export interface ExportDefaults {
  outputDirectory: string;
}

export type UiLanguage = "en" | "vi";

export type AiFeature = "extract" | "caption" | "voice" | "caption_split";

export interface DragPreviewState {
  trackId: string | null;
  start: number;
  end: number;
  valid: boolean;
  insertIndex?: number | null;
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

export const defaultAudioGenParams: AudioGenParams = {
  voice: "vi-VN-HoaiMyNeural",
  speed: "1",
  pitch: 0,
  volume: 100,
  generateCaptions: false,
};

export const defaultCaptionParams: CaptionParams = {
  language: "vi-VN",
  model: "small",
};

export const defaultCaptionSplitParams: CaptionSplitParams = {
  maxWords: 10,
  maxChars: 72,
};

export const defaultEditorLayout: EditorLayoutSettings = {
  sidebarWidth: 380,
  inspectorWidth: 300,
};

export const defaultUiLanguage: UiLanguage = "en";
export const defaultExportDefaults: ExportDefaults = {
  outputDirectory: "",
};

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : null;

const clampNumber = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function parseAiDefaults(rawDefaults: unknown) {
  const defaults = asRecord(rawDefaults);
  const tts = asRecord(defaults?.tts);
  const caption = asRecord(defaults?.caption);
  const whisper = asRecord(defaults?.whisper);
  const editorLayout = asRecord(defaults?.editorLayout);
  const exportDefaults = asRecord(defaults?.export);
  const ui = asRecord(defaults?.ui);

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
      volume:
        typeof tts?.volume === "number" && Number.isFinite(tts.volume)
          ? clampNumber(tts.volume, 0, 150)
          : defaultAudioGenParams.volume,
      generateCaptions:
        typeof tts?.generateCaptions === "boolean"
          ? tts.generateCaptions
          : defaultAudioGenParams.generateCaptions,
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
    editorLayout: {
      sidebarWidth:
        typeof editorLayout?.sidebarWidth === "number" &&
        Number.isFinite(editorLayout.sidebarWidth) &&
        editorLayout.sidebarWidth > 0
          ? editorLayout.sidebarWidth
          : defaultEditorLayout.sidebarWidth,
      inspectorWidth:
        typeof editorLayout?.inspectorWidth === "number" &&
        Number.isFinite(editorLayout.inspectorWidth) &&
        editorLayout.inspectorWidth > 0
          ? editorLayout.inspectorWidth
          : defaultEditorLayout.inspectorWidth,
    },
    exportDefaults: {
      outputDirectory:
        typeof exportDefaults?.outputDirectory === "string"
          ? exportDefaults.outputDirectory
          : defaultExportDefaults.outputDirectory,
    },
    uiLanguage: ui?.language === "vi" ? "vi" : defaultUiLanguage,
  };
}
