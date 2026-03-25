// =============================================================================
// DATA TYPES
// =============================================================================

export interface ProjectElement {
  id: string;
  type: "image" | "video" | "audio" | "caption" | "effect";
  name?: string;
  start: number;
  end: number;
  src?: string;
  text?: string;
  track?: string;
  volume?: number;
  style?: Record<string, string | number>;
  [key: string]: any;
}

export interface Project {
  id: string;
  name: string;
  path?: string;
  script?: string;
  sourceVideo?: string;
  aspectRatio?: string;
  elements: ProjectElement[];
  config?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface RecentProject {
  id: string;
  name: string;
  path: string;
}
