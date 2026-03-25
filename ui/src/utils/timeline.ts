import type {
  Project,
  ProjectElement,
  TimelineTrack,
  TrackKind,
} from "../types";

export const DEFAULT_STILL_DURATION = 5;
export const DEFAULT_TRANSITION_DURATION = 1;
export const DEFAULT_CAPTION_DURATION = 3;

export function getElementTrackKind(
  element: ProjectElement,
): Exclude<TrackKind, null> {
  if (element.type === "image" || element.type === "video") {
    return "visual";
  }
  if (element.type === "audio") {
    return "audio";
  }
  if (element.type === "caption") {
    return "caption";
  }
  return "transition";
}

export function createEmptyTrack(idFactory: () => string): TimelineTrack {
  return {
    id: idFactory(),
    kind: null,
  };
}

export function normalizeProjectTimeline(
  project: Project,
  idFactory: () => string,
): Project {
  const rawTracks = Array.isArray(project.config?.timelineTracks)
    ? project.config.timelineTracks
    : [];
  const tracks: TimelineTrack[] = rawTracks
    .filter((track): track is TimelineTrack => Boolean(track?.id))
    .map((track) => ({
      id: track.id,
      kind: track.kind ?? null,
    }));
  const elements = project.elements.map((element) => {
    const nextElement = { ...element };
    if (
      typeof nextElement.trimStart !== "number" &&
      typeof nextElement.sourceStart === "number"
    ) {
      nextElement.trimStart = nextElement.sourceStart;
    }
    if (
      typeof nextElement.trimEnd !== "number" &&
      typeof nextElement.sourceEnd === "number"
    ) {
      nextElement.trimEnd = nextElement.sourceEnd;
    }
    if (
      typeof nextElement.originalDuration !== "number" &&
      typeof nextElement.duration === "number"
    ) {
      nextElement.originalDuration = nextElement.duration;
    }
    delete nextElement.sourceStart;
    delete nextElement.sourceEnd;
    return nextElement;
  });
  const kindTrackMap = new Map<Exclude<TrackKind, null>, string>();

  for (const element of elements) {
    const kind = getElementTrackKind(element);
    let trackId = element.trackId;

    if (trackId) {
      const track = tracks.find((item) => item.id === trackId);
      if (!track) {
        tracks.push({ id: trackId, kind });
      } else if (track.kind === null || track.kind === kind) {
        track.kind = kind;
      } else {
        trackId = undefined;
      }
    }

    if (!trackId) {
      trackId = kindTrackMap.get(kind);
      if (!trackId) {
        const sameKindTrack = tracks.find((item) => item.kind === kind);
        const reusableTrack = tracks.find((item) => item.kind === null);
        if (sameKindTrack) {
          trackId = sameKindTrack.id;
        } else if (reusableTrack) {
          reusableTrack.kind = kind;
          trackId = reusableTrack.id;
        } else {
          trackId = idFactory();
          tracks.push({ id: trackId, kind });
        }
        kindTrackMap.set(kind, trackId);
      }
    }

    element.trackId = trackId;
  }

  const usedTrackIds = new Set(
    elements.map((element) => element.trackId).filter(Boolean),
  );
  const normalizedTracks = tracks.map((track) => {
    const assignedElement = elements.find(
      (element) => element.trackId === track.id,
    );
    return {
      id: track.id,
      kind: assignedElement ? getElementTrackKind(assignedElement) : null,
    };
  });

  for (const trackId of usedTrackIds) {
    if (!normalizedTracks.some((track) => track.id === trackId)) {
      const assignedElement = elements.find(
        (element) => element.trackId === trackId,
      );
      normalizedTracks.push({
        id: trackId as string,
        kind: assignedElement ? getElementTrackKind(assignedElement) : null,
      });
    }
  }

  if (normalizedTracks.length === 0) {
    normalizedTracks.push(createEmptyTrack(idFactory));
  } else if (normalizedTracks[normalizedTracks.length - 1]?.kind !== null) {
    normalizedTracks.push(createEmptyTrack(idFactory));
  }

  return {
    ...project,
    elements,
    config: {
      ...project.config,
      timelineTracks: normalizedTracks,
    },
  };
}

export function ensureTimelineTrack(
  project: Project,
  trackId: string,
  kind: Exclude<TrackKind, null>,
  idFactory: () => string,
): Project {
  const timelineTracks = Array.isArray(project.config?.timelineTracks)
    ? project.config.timelineTracks
    : [];
  const nextTracks = timelineTracks.map((track) =>
    track.id === trackId ? { ...track, kind } : track,
  );
  const updated = {
    ...project,
    config: {
      ...project.config,
      timelineTracks:
        nextTracks.length > 0 ? nextTracks : [{ id: trackId, kind }],
    },
  };
  return normalizeProjectTimeline(updated, idFactory);
}

export function getTrackItems(
  project: Project,
  trackId: string,
  draftElement: ProjectElement | null,
) {
  return project.elements
    .filter((element) => element.trackId === trackId)
    .map((element) =>
      draftElement && draftElement.id === element.id ? draftElement : element,
    );
}
