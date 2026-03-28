import { generateId } from "../../constants";
import type {
  AIImageGenerationItem,
  Project,
  TimelineTrack,
  TrackKind,
} from "../../types";
import { captionsToSrt } from "../../utils/captions";

export type ImageGenerationPhase =
  | "idle"
  | "summarizing"
  | "generating"
  | "cancelling";

export interface ImageSummaryFailure {
  index: number;
  error: string;
}

export function getCaptionElements(
  project: Project,
  selectedIds: string[],
  mode: "selected" | "all",
) {
  const captions = project.elements
    .filter((element) => element.type === "caption")
    .sort((a, b) => a.start - b.start);
  if (mode === "all") {
    return captions;
  }
  const selectedCaptions = captions.filter((caption) =>
    selectedIds.includes(caption.id),
  );
  return selectedCaptions.length > 0 ? selectedCaptions : captions;
}

export function buildImagePromptSource(
  project: Project,
  selectedIds: string[],
) {
  const selectedCaptionSrt = captionsToSrt(
    getCaptionElements(project, selectedIds, "selected").map((caption) => ({
      start: caption.start,
      end: caption.end,
      text: caption.text ?? "",
    })),
  ).trim();
  if (selectedCaptionSrt) {
    return selectedCaptionSrt;
  }
  return project.script?.trim() ?? "";
}

export function pickEmptyTrackForKind(
  project: Project,
  kind: Exclude<TrackKind, null>,
): {
  trackId: string;
  timelineTracks: TimelineTrack[];
} {
  const timelineTracks = Array.isArray(project.config?.timelineTracks)
    ? [...project.config.timelineTracks]
    : [];

  const emptyTrack = timelineTracks.find((track) => {
    if (track.kind !== null) {
      return false;
    }
    return !project.elements.some((element) => element.trackId === track.id);
  });

  if (emptyTrack) {
    return {
      trackId: emptyTrack.id,
      timelineTracks: timelineTracks.map((track) =>
        track.id === emptyTrack.id ? { ...track, kind } : track,
      ),
    };
  }

  const trackId = generateId("track");
  return {
    trackId,
    timelineTracks: [...timelineTracks, { id: trackId, kind, enabled: true }],
  };
}

export function pickCaptionTrackForRewrite(project: Project) {
  const timelineTracks = Array.isArray(project.config?.timelineTracks)
    ? [...project.config.timelineTracks]
    : [];
  const lastNonEmptyTrackIndex = timelineTracks.reduce(
    (lastIndex, track, index) => {
      const hasElements = project.elements.some(
        (element) => element.trackId === track.id,
      );
      return hasElements ? index : lastIndex;
    },
    -1,
  );
  const reusableTrack = timelineTracks.find(
    (track, index) =>
      index > lastNonEmptyTrackIndex &&
      track.kind === null &&
      !project.elements.some((element) => element.trackId === track.id),
  );

  if (reusableTrack) {
    return {
      trackId: reusableTrack.id,
      timelineTracks: timelineTracks.map((track) =>
        track.id === reusableTrack.id
          ? { ...track, kind: "caption", enabled: true }
          : track,
      ),
    };
  }

  const trackId = generateId("track");
  return {
    trackId,
    timelineTracks: [
      ...timelineTracks,
      { id: trackId, kind: "caption", enabled: true },
    ],
  };
}

export function normalizeImageGenerationItem(
  raw: Record<string, unknown>,
): AIImageGenerationItem {
  return {
    id: String(raw.id ?? generateId("image-brief")),
    description: String(raw.description ?? ""),
    coveredSegments: Array.isArray(raw.coveredSegments)
      ? raw.coveredSegments
          .filter((value): value is number => typeof value === "number")
          .map((value) => value)
      : null,
    suggestedStart: Number(raw.suggestedStart ?? 0) || 0,
    suggestedEnd: Number(raw.suggestedEnd ?? 0) || 0,
    generationState:
      raw.generationState === "generating" ||
      raw.generationState === "done" ||
      raw.generationState === "failed" ||
      raw.generationState === "cancelled"
        ? raw.generationState
        : "queued",
    suggestion: null,
    error: null,
  };
}
