export type TrackKind = "visual" | "audio" | "caption" | null;

export interface TimelineTrack {
  id: string;
  kind: TrackKind;
  enabled?: boolean;
}

export interface ElementTransition {
  type: string;
  duration: number;
}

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

export interface ProjectElement {
  id: string;
  type: "image" | "video" | "audio" | "caption" | "effect";
  subType?: "voice" | "bgm" | "overlay" | "transition" | null;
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
  fx?: string;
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
    timelineTracks?: TimelineTrack[];
  };
  [key: string]: unknown;
}

export interface LibraryAsset {
  id: string;
  kind: "image" | "video" | "audio";
  name: string;
  path: string;
  createdAt?: string;
  duration?: number;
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
