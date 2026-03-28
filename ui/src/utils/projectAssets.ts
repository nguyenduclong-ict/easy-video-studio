import type { Project, ProjectAsset, ProjectElement } from "../types";
import { DEFAULT_STILL_DURATION } from "./timeline";

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"]);

export function inferAssetKindFromPath(path: string) {
  const normalized = path.toLowerCase();
  const ext = normalized.slice(normalized.lastIndexOf("."));
  if (IMAGE_EXTS.has(ext)) return "image" as const;
  if (VIDEO_EXTS.has(ext)) return "video" as const;
  if (AUDIO_EXTS.has(ext)) return "audio" as const;
  return null;
}

export function getProjectAssetById(
  project: Project | null | undefined,
  assetId: string | undefined,
) {
  if (!project || !assetId) {
    return undefined;
  }
  return (project.assets ?? []).find((asset) => asset.id === assetId);
}

export function getElementAssetPath(
  project: Project | null | undefined,
  element: ProjectElement | null | undefined,
) {
  if (!element) {
    return undefined;
  }
  const linkedAsset = getProjectAssetById(project, element.assetId);
  return linkedAsset?.path ?? element.url;
}

export function upsertProjectAssets(
  project: Project,
  incomingAssets: ProjectAsset[],
): Project {
  const existing = Array.isArray(project.assets) ? project.assets : [];
  const byId = new Map(existing.map((asset) => [asset.id, asset]));
  for (const asset of incomingAssets) {
    byId.set(asset.id, asset);
  }
  return {
    ...project,
    assets: Array.from(byId.values()),
  };
}

export function removeProjectAssetRecord(
  project: Project,
  assetId: string,
): Project {
  return {
    ...project,
    assets: (project.assets ?? []).filter((asset) => asset.id !== assetId),
  };
}

export function countAssetUsage(project: Project, assetId: string) {
  return project.elements.filter((element) => element.assetId === assetId)
    .length;
}

export function createTimelineElementFromAsset(
  asset: ProjectAsset,
  options: {
    id: string;
    start: number;
    trackId: string;
    subType?: ProjectElement["subType"];
  },
): ProjectElement {
  const duration =
    asset.kind === "audio" || asset.kind === "video"
      ? typeof asset.duration === "number" && asset.duration > 0
        ? asset.duration
        : DEFAULT_STILL_DURATION
      : DEFAULT_STILL_DURATION;
  return {
    id: options.id,
    type: asset.kind,
    subType: options.subType,
    name: asset.name,
    assetId: asset.id,
    url: asset.path,
    start: options.start,
    end: options.start + duration,
    trackId: options.trackId,
    originalDuration:
      asset.kind === "audio" || asset.kind === "video" ? duration : undefined,
    trimStart: asset.kind === "audio" || asset.kind === "video" ? 0 : undefined,
    trimEnd:
      asset.kind === "audio" || asset.kind === "video" ? duration : undefined,
    volume: asset.kind === "audio" || asset.kind === "video" ? 100 : undefined,
  };
}
