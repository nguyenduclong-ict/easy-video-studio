import type {
  ElementTransition,
  Project,
  ProjectAsset,
  ProjectElement,
  TimelineTrack,
  TrackKind,
} from "../types";

export const DEFAULT_STILL_DURATION = 5;
export const DEFAULT_TRANSITION_DURATION = 1;
export const DEFAULT_CAPTION_DURATION = 3;

const LEGACY_TRANSITION_MATCH_WINDOW = 0.1;

function normalizeDuration(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : fallback;
}

function normalizeTransitionConfig(
  value: unknown,
): ElementTransition | null | undefined {
  if (value == null) {
    return value as null | undefined;
  }
  if (typeof value !== "object") {
    return null;
  }
  const candidate = value as Record<string, unknown>;
  const type = typeof candidate.type === "string" ? candidate.type : "";
  if (!type || type === "none") {
    return null;
  }
  return {
    type,
    duration: normalizeDuration(
      candidate.duration,
      DEFAULT_TRANSITION_DURATION,
    ),
  };
}

function isMediaElement(
  element: ProjectElement,
): element is ProjectElement & { type: "image" | "video" | "audio" } {
  return (
    element.type === "image" ||
    element.type === "video" ||
    element.type === "audio"
  );
}

function isVisualElement(
  element: ProjectElement,
): element is ProjectElement & { type: "image" | "video" } {
  return element.type === "image" || element.type === "video";
}

function normalizeAssetPath(path: string) {
  return path.trim().replace(/\\/g, "/").toLowerCase();
}

function ensureProjectAsset(
  assets: ProjectAsset[],
  assetsByPath: Map<string, ProjectAsset>,
  element: ProjectElement & { type: "image" | "video" | "audio" },
) {
  const rawPath = typeof element.url === "string" ? element.url.trim() : "";
  if (!rawPath) {
    return element;
  }
  const normalizedPath = normalizeAssetPath(rawPath);
  let asset = assetsByPath.get(normalizedPath);
  if (!asset) {
    asset = {
      id: `asset-${element.id}`,
      kind: element.type,
      name: element.name ?? rawPath.split(/[\\/]/).pop() ?? "asset",
      path: rawPath,
      duration:
        element.type === "audio" || element.type === "video"
          ? normalizeDuration(
              element.originalDuration,
              element.end - element.start,
            )
          : undefined,
      sourceKey: `legacy:${normalizedPath}`,
    };
    assets.push(asset);
    assetsByPath.set(normalizedPath, asset);
  }
  return {
    ...element,
    assetId: asset.id,
    url: asset.path,
  };
}

function assignLegacyTransition(
  visuals: ProjectElement[],
  transitionElement: ProjectElement,
) {
  const type =
    typeof transitionElement.transitionType === "string"
      ? transitionElement.transitionType
      : "";
  if (!type || type === "none") {
    return;
  }
  const transition = {
    type,
    duration: normalizeDuration(
      transitionElement.transitionDuration,
      transitionElement.end - transitionElement.start ||
        DEFAULT_TRANSITION_DURATION,
    ),
  } satisfies ElementTransition;
  const startMatch = visuals.find(
    (element) =>
      Math.abs(element.start - transitionElement.start) <=
      LEGACY_TRANSITION_MATCH_WINDOW,
  );
  if (startMatch) {
    startMatch.transitionStart = transition;
    return;
  }
  const endMatch = visuals.find(
    (element) =>
      Math.abs(element.end - transitionElement.end) <=
      LEGACY_TRANSITION_MATCH_WINDOW,
  );
  if (endMatch) {
    endMatch.transitionEnd = transition;
  }
}

export function getElementTrackKind(
  element: ProjectElement,
): Exclude<TrackKind, null> {
  if (element.type === "image" || element.type === "video") {
    return "visual";
  }
  if (element.type === "audio") {
    return "audio";
  }
  return "caption";
}

export function createEmptyTrack(idFactory: () => string): TimelineTrack {
  return {
    id: idFactory(),
    kind: null,
    enabled: true,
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
      enabled: track.enabled !== false,
      kind:
        track.kind === "visual" ||
        track.kind === "audio" ||
        track.kind === "caption"
          ? track.kind
          : null,
    }));
  const existingAssets = Array.isArray(project.assets) ? project.assets : [];
  const assets = existingAssets
    .filter(
      (asset): asset is ProjectAsset =>
        Boolean(asset?.id) &&
        (asset.kind === "image" ||
          asset.kind === "video" ||
          asset.kind === "audio") &&
        typeof asset.path === "string" &&
        asset.path.trim().length > 0,
    )
    .map((asset) => ({ ...asset, path: asset.path.trim() }));
  const assetsByPath = new Map(
    assets.map((asset) => [normalizeAssetPath(asset.path), asset] as const),
  );
  const visuals: ProjectElement[] = [];
  const legacyTransitions: ProjectElement[] = [];
  const elements: ProjectElement[] = [];

  for (const element of project.elements) {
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
    nextElement.transitionStart =
      normalizeTransitionConfig(nextElement.transitionStart) ??
      (typeof nextElement.transitionType === "string" &&
      nextElement.transitionType !== "none"
        ? {
            type: nextElement.transitionType,
            duration: normalizeDuration(
              nextElement.transitionDuration,
              DEFAULT_TRANSITION_DURATION,
            ),
          }
        : null);
    nextElement.transitionEnd =
      normalizeTransitionConfig(nextElement.transitionEnd) ?? null;
    delete nextElement.sourceStart;
    delete nextElement.sourceEnd;
    delete nextElement.transitionType;
    delete nextElement.transitionDuration;
    delete nextElement.track;

    if (nextElement.type === "effect" && nextElement.subType === "transition") {
      legacyTransitions.push(nextElement);
      continue;
    }
    if (nextElement.type === "effect") {
      continue;
    }
    const withAsset = isMediaElement(nextElement)
      ? ensureProjectAsset(assets, assetsByPath, nextElement)
      : nextElement;
    elements.push(withAsset);
    if (isVisualElement(withAsset)) {
      visuals.push(withAsset);
    }
  }

  for (const transition of legacyTransitions) {
    assignLegacyTransition(visuals, transition);
  }

  const kindTrackMap = new Map<Exclude<TrackKind, null>, string>();
  for (const element of elements) {
    const kind = getElementTrackKind(element);
    let trackId = element.trackId;

    if (trackId) {
      const track = tracks.find((item) => item.id === trackId);
      if (!track) {
        tracks.push({ id: trackId, kind, enabled: true });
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
          tracks.push({ id: trackId, kind, enabled: true });
        }
        kindTrackMap.set(kind, trackId);
      }
    }

    element.trackId = trackId;
  }

  const usedTrackIds = new Set(
    elements.map((element) => element.trackId).filter(Boolean),
  );
  const normalizedTracks: TimelineTrack[] = tracks.map((track) => {
    const assignedElement = elements.find(
      (element) => element.trackId === track.id,
    );
    return {
      id: track.id,
      enabled: track.enabled !== false,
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
        enabled: true,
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
    assets,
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
