export type TrackKind = "visual" | "audio" | "caption" | "effect" | null;

export interface TimelineTrack {
  id: string;
  kind: TrackKind;
  enabled?: boolean;
}

export interface ElementTransition {
  type: string;
  duration: number;
}

export type VisualEffectType =
  | "blackwhite"
  | "invert"
  | "mirror_x"
  | "mirror_y"
  | "gamma"
  | "painting"
  | "noise"
  | "shake"
  | "float";

export interface ElementStyle {
  layout?: {
    xPct: number;
    yPct: number;
    widthPct?: number;
    heightPct?: number;
  };
  backgroundMode?: "box" | "per-line";
  backgroundPaddingX?: number;
  backgroundPaddingY?: number;
  backgroundRadius?: number;
  position?: "center" | "top" | "bottom" | "left" | "right" | [number, number];
  size?: [number, number] | number;
  opacity?: number;
  color?: string;
  fontSize?: number;
  fontFamily?: string;
  fontStyle?: "normal" | "italic";
  fontWeight?: number;
  shadowBlur?: number;
  shadowColor?: string;
  shadowEnabled?: boolean;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  strokeColor?: string;
  strokeEnabled?: boolean;
  strokeWidth?: number;
  backgroundEnabled?: boolean;
  backgroundColor?: string;
  backgroundWrap?: boolean;
  textEffect?: "full" | "word-by-word";
  textAlign?: "left" | "center" | "right";
}

export interface ProjectAsset {
  id: string;
  kind: "image" | "video" | "audio";
  name: string;
  path: string;
  createdAt?: string;
  duration?: number;
  sourceKey?: string;
}

export interface AISeriesReferenceConfig {
  sceneReferencesEnabled: boolean;
  characterReferencesEnabled: boolean;
  sceneReferences: AIImageReference[];
  characterReferences: AIImageReference[];
}

export interface ProjectElement {
  id: string;
  type: "image" | "video" | "audio" | "caption" | "effect";
  subType?: "voice" | "bgm" | "overlay" | "transition" | "visual-effect" | null;
  name?: string;
  start: number;
  end: number;
  trackId?: string;
  trimStart?: number;
  trimEnd?: number;
  originalDuration?: number;
  assetId?: string;
  url?: string;
  text?: string;
  track?: string;
  volume?: number;
  transitionType?: string;
  transitionDuration?: number;
  transitionStart?: ElementTransition | null;
  transitionEnd?: ElementTransition | null;
  effectType?: VisualEffectType | null;
  params?: Record<string, unknown>;
  style?: ElementStyle;
  audioConfig?: {
    fadeIn?: number;
    fadeOut?: number;
  };
  config?: Record<string, unknown> & {
    mute?: boolean;
  };
  [key: string]: unknown;
}

export interface Project {
  id: string;
  name: string;
  path?: string;
  script?: string;
  aspectRatio?: string;
  elements: ProjectElement[];
  assets?: ProjectAsset[];
  config?: Record<string, unknown> & {
    aiSeriesReferences?: AISeriesReferenceConfig;
    timelineTracks?: TimelineTrack[];
  };
  [key: string]: unknown;
}

export type ProjectUpdateHistoryMode = "push" | "skip";

export interface ProjectUpdateOptions {
  history?: ProjectUpdateHistoryMode;
}

export interface LibraryAsset {
  id: string;
  kind: "image" | "video" | "audio";
  name: string;
  path: string;
  createdAt?: string;
  duration?: number;
}

export interface ExportSettings {
  audioBitrate: "128k" | "192k" | "320k";
  codec: "h264";
  fileName: string;
  fps: 24 | 30 | 60;
  format: "mp4" | "mov";
  includeAudio: boolean;
  outputDirectory: string;
  quality: "draft" | "balanced" | "high";
  resolution:
    | "720x1280"
    | "1080x1920"
    | "1440x2560"
    | "1280x720"
    | "1920x1080"
    | "2560x1440"
    | "720x720"
    | "1080x1080"
    | "1440x1440"
    | "864x1080"
    | "1080x1350"
    | "1440x1800";
}

export interface TtsVoiceOption {
  displayName: string;
  friendlyName?: string;
  gender?: string;
  locale?: string;
  shortName: string;
}

export interface RecentProject {
  id: string;
  name: string;
  path: string;
  projectFilePath?: string;
  lastOpenedAt?: string;
}

export interface ProviderConfig {
  id: string;
  name: string;
  type: "openai" | "googleai";
  models: string[];
  apiKeys: string;
  endpoint: string;
}

export interface FeatureConfig {
  imageSummary: {
    providerId: string;
    model: string;
  };
  imageGeneration: {
    providerId: string;
    model: string;
  };
  captionRewrite: {
    providerId: string;
    model: string;
  };
}

export interface AISuggestion {
  id: string;
  kind: "image" | "audio";
  title: string;
  url: string;
  thumbnailUrl?: string | null;
  sourceName?: string | null;
  sourcePageUrl?: string | null;
  license?: string | null;
  description: string;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  visualBrief?: string | null;
  coveredSegments?: number[] | null;
  moodTags?: string[] | null;
  suggestedStart: number;
  suggestedEnd: number;
  suggestedTrack: "image" | "audio";
  status: "suggested" | "accepted" | "rejected" | "invalid";
  validationError?: string;
  contentType?: string;
  tempDir?: string | null;
}

export interface AICaptionRewriteItem {
  id: string;
  start: number;
  end: number;
  text: string;
  status: "suggested" | "accepted" | "rejected";
  sourceCaptionId?: string;
}

export interface AIImageGenerationItem {
  id: string;
  description: string;
  coveredSegments?: number[] | null;
  suggestedStart: number;
  suggestedEnd: number;
  generationState: "queued" | "generating" | "done" | "failed" | "cancelled";
  suggestion?: AISuggestion | null;
  error?: string | null;
}

export type ImageReferenceRole = "scene" | "character";

export interface AIImageReference {
  assetId: string;
  path: string;
  name: string;
  role: ImageReferenceRole;
  characterName?: string | null;
}

export interface AIReferenceGenerationJob {
  jobId: string;
  role: ImageReferenceRole;
  prompt: string;
  status: "queued" | "generating" | "completed" | "failed" | "cancelled";
  asset?: ProjectAsset | null;
  error?: string | null;
}
