export interface ProjectElement {
  id: string;
  type: "image" | "video" | "audio" | "caption" | "effect";
  subType?: "voice" | "bgm" | "overlay" | null;
  name?: string;
  start: number;
  end: number;
  sourceStart?: number;
  sourceEnd?: number;
  url?: string;
  text?: string;
  track?: string;
  volume?: number;
  transitionType?: string;
  transitionDuration?: number;
  fx?: string;
  style?: Record<string, string | number | [number, number]>;
  audioConfig?: {
    fadeIn?: number;
    fadeOut?: number;
  };
  config?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface Project {
  id: string;
  name: string;
  path?: string;
  script?: string;
  aspectRatio?: string;
  elements: ProjectElement[];
  config?: Record<string, unknown>;
  [key: string]: unknown;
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
  imageSearch: {
    providerId: string;
    model: string;
  };
  musicSearch: {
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
  reason: string;
  duration?: number | null;
  width?: number | null;
  height?: number | null;
  suggestedStart: number;
  suggestedEnd: number;
  suggestedTrack: "image" | "audio";
  status: "suggested" | "accepted" | "rejected" | "invalid";
  validationError?: string;
  contentType?: string;
}
