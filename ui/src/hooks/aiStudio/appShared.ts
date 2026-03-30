import type { FeatureConfig, TrackKind } from "../../types";

export interface AudioGenParams {
  voice: string;
  speed: string;
  pitch: number;
}

export interface CaptionParams {
  language: string;
  model: string;
}

export interface CaptionRewriteConfig {
  additionalPrompt: string;
}

export interface AiGenConfig {
  targetDuration: number;
  desiredImageCountEnabled: boolean;
  desiredImageCountMin: number;
  desiredImageCountMax: number;
  imageParallelism: number;
  outputLanguage: string;
  additionalDescription: string;
}

export interface EditorLayoutSettings {
  sidebarWidth: number;
  inspectorWidth: number;
}

export interface ExportDefaults {
  outputDirectory: string;
}

export type UiLanguage = "en" | "vi";

export type AiFeature =
  | "extract"
  | "caption"
  | "image"
  | "voice"
  | "captionRewrite";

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

export const emptyFeatureConfig = (): FeatureConfig => ({
  imageSummary: { providerId: "", model: "" },
  imageGeneration: { providerId: "", model: "" },
  captionRewrite: { providerId: "", model: "" },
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

export const defaultCaptionRewriteConfig: CaptionRewriteConfig = {
  additionalPrompt: "",
};

export const defaultAiGenConfig: AiGenConfig = {
  targetDuration: 30,
  desiredImageCountEnabled: false,
  desiredImageCountMin: 3,
  desiredImageCountMax: 8,
  imageParallelism: 2,
  outputLanguage: "",
  additionalDescription: "",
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

export function parseAiDefaults(rawDefaults: unknown) {
  const defaults = asRecord(rawDefaults);
  const tts = asRecord(defaults?.tts);
  const caption = asRecord(defaults?.caption);
  const whisper = asRecord(defaults?.whisper);
  const imageSearch = asRecord(defaults?.imageSearch);
  const captionRewrite = asRecord(defaults?.captionRewrite);
  const editorLayout = asRecord(defaults?.editorLayout);
  const exportDefaults = asRecord(defaults?.export);
  const ui = asRecord(defaults?.ui);
  const rawDesiredImageCount =
    typeof imageSearch?.desiredImageCount === "number" &&
    Number.isFinite(imageSearch.desiredImageCount)
      ? Math.min(50, Math.max(1, Math.round(imageSearch.desiredImageCount)))
      : null;
  const parsedDesiredMin =
    typeof imageSearch?.desiredImageCountMin === "number" &&
    Number.isFinite(imageSearch.desiredImageCountMin)
      ? Math.min(50, Math.max(1, Math.round(imageSearch.desiredImageCountMin)))
      : (rawDesiredImageCount ?? defaultAiGenConfig.desiredImageCountMin);
  const parsedDesiredMax =
    typeof imageSearch?.desiredImageCountMax === "number" &&
    Number.isFinite(imageSearch.desiredImageCountMax)
      ? Math.min(50, Math.max(1, Math.round(imageSearch.desiredImageCountMax)))
      : (rawDesiredImageCount ?? defaultAiGenConfig.desiredImageCountMax);
  const desiredImageCountMin = Math.min(parsedDesiredMin, parsedDesiredMax);
  const desiredImageCountMax = Math.max(parsedDesiredMin, parsedDesiredMax);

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
    captionRewriteConfig: {
      additionalPrompt:
        typeof captionRewrite?.additionalPrompt === "string"
          ? captionRewrite.additionalPrompt
          : defaultCaptionRewriteConfig.additionalPrompt,
    },
    aiGenConfig: {
      targetDuration:
        typeof imageSearch?.targetDuration === "number" &&
        Number.isFinite(imageSearch.targetDuration) &&
        imageSearch.targetDuration > 0
          ? imageSearch.targetDuration
          : defaultAiGenConfig.targetDuration,
      desiredImageCountEnabled:
        typeof imageSearch?.desiredImageCountEnabled === "boolean"
          ? imageSearch.desiredImageCountEnabled
          : defaultAiGenConfig.desiredImageCountEnabled,
      desiredImageCountMin,
      desiredImageCountMax,
      imageParallelism:
        typeof imageSearch?.imageParallelism === "number" &&
        Number.isFinite(imageSearch.imageParallelism) &&
        imageSearch.imageParallelism > 0
          ? imageSearch.imageParallelism
          : defaultAiGenConfig.imageParallelism,
      outputLanguage:
        typeof imageSearch?.outputLanguage === "string"
          ? imageSearch.outputLanguage
          : defaultAiGenConfig.outputLanguage,
      additionalDescription:
        typeof imageSearch?.additionalDescription === "string"
          ? imageSearch.additionalDescription
          : defaultAiGenConfig.additionalDescription,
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
