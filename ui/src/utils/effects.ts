import { generateId } from "../constants";
import type { ProjectElement, TimelineTrack, VisualEffectType } from "../types";

export { type VisualEffectType } from "../types";

export interface VisualEffectParamDefinition {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

const VISUAL_EFFECT_TYPE_SET = new Set<VisualEffectType>([
  "blackwhite",
  "invert",
  "mirror_x",
  "mirror_y",
  "gamma",
  "painting",
  "noise",
  "shake",
  "float",
]);

export const VISUAL_EFFECT_OPTIONS = [
  { label: "Black & White", value: "blackwhite" },
  { label: "Invert", value: "invert" },
  { label: "Mirror X", value: "mirror_x" },
  { label: "Mirror Y", value: "mirror_y" },
  { label: "Gamma", value: "gamma" },
  { label: "Painting", value: "painting" },
  { label: "Noise", value: "noise" },
  { label: "Shake", value: "shake" },
  { label: "Float", value: "float" },
] as const;

const VISUAL_EFFECT_PARAM_DEFINITIONS: Record<
  VisualEffectType,
  readonly VisualEffectParamDefinition[]
> = {
  blackwhite: [],
  invert: [],
  mirror_x: [],
  mirror_y: [],
  gamma: [],
  painting: [],
  noise: [],
  shake: [
    {
      key: "amplitude",
      label: "Amplitude",
      min: 0,
      max: 40,
      step: 0.5,
      defaultValue: 8,
    },
    {
      key: "speed",
      label: "Speed",
      min: 0.1,
      max: 20,
      step: 0.1,
      defaultValue: 7,
    },
  ],
  float: [
    {
      key: "amplitudeX",
      label: "Width",
      min: 0,
      max: 80,
      step: 0.5,
      defaultValue: 12,
    },
    {
      key: "amplitudeY",
      label: "Height",
      min: 0,
      max: 80,
      step: 0.5,
      defaultValue: 8,
    },
    {
      key: "speed",
      label: "Speed",
      min: 0.1,
      max: 10,
      step: 0.1,
      defaultValue: 1.4,
    },
  ],
};

export function isVisualEffectType(value: unknown): value is VisualEffectType {
  return (
    typeof value === "string" &&
    VISUAL_EFFECT_TYPE_SET.has(value as VisualEffectType)
  );
}

export function isVisualEffectElement(
  element: ProjectElement | null | undefined,
): element is ProjectElement & {
  type: "effect";
  subType: "visual-effect";
  effectType: VisualEffectType;
} {
  return Boolean(
    element &&
    element.type === "effect" &&
    element.subType === "visual-effect" &&
    isVisualEffectType(element.effectType),
  );
}

export function isVisualTargetElement(
  element: ProjectElement | null | undefined,
): element is ProjectElement & { type: "image" | "video" } {
  return Boolean(
    element && (element.type === "image" || element.type === "video"),
  );
}

export function getElementDuration(
  element: Pick<ProjectElement, "start" | "end">,
) {
  return Math.max(element.end - element.start, 0);
}

export function createDefaultEffectParams(type: VisualEffectType) {
  return Object.fromEntries(
    VISUAL_EFFECT_PARAM_DEFINITIONS[type].map((definition) => [
      definition.key,
      definition.defaultValue,
    ]),
  );
}

export function getVisualEffectParamDefinitions(type: VisualEffectType) {
  return VISUAL_EFFECT_PARAM_DEFINITIONS[type];
}

export function createVisualEffectElement(options: {
  effectType: VisualEffectType;
  start: number;
  end: number;
  trackId?: string;
  targetElementId?: string | null;
  params?: Record<string, unknown>;
}) {
  return {
    id: generateId("fx"),
    type: "effect" as const,
    subType: "visual-effect" as const,
    name: VISUAL_EFFECT_OPTIONS.find(
      (option) => option.value === options.effectType,
    )?.label,
    start: options.start,
    end: options.end,
    trackId: options.trackId,
    targetElementId: options.targetElementId ?? null,
    effectType: options.effectType,
    params: {
      ...createDefaultEffectParams(options.effectType),
      ...(options.params ?? {}),
    },
  };
}

export function cloneEffectClipForPaste(
  element: ProjectElement,
): ProjectElement | null {
  if (!isVisualEffectElement(element)) {
    return null;
  }
  return {
    ...element,
    id: generateId("fx"),
    params:
      element.params && typeof element.params === "object"
        ? { ...element.params }
        : undefined,
  };
}

function getOverlapDuration(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
) {
  return Math.max(0, Math.min(endA, endB) - Math.max(startA, startB));
}

function buildTrackIndexMap(tracks: TimelineTrack[]) {
  return new Map(tracks.map((track, index) => [track.id, index] as const));
}

interface EffectVisualCandidate {
  visual: ProjectElement & { type: "image" | "video" };
  overlap: number;
  trackDistance: number;
  startDistance: number;
}

function getTrackDistance(
  effectTrackId: string | undefined,
  visualTrackId: string | undefined,
  trackIndexById: Map<string, number>,
) {
  const effectIndex =
    typeof effectTrackId === "string"
      ? trackIndexById.get(effectTrackId)
      : null;
  const visualIndex =
    typeof visualTrackId === "string"
      ? trackIndexById.get(visualTrackId)
      : null;
  if (effectIndex == null || visualIndex == null) {
    return Number.MAX_SAFE_INTEGER;
  }
  return Math.abs(effectIndex - visualIndex);
}

export function resolveEffectVisualTarget(
  elements: ProjectElement[],
  effectElement: ProjectElement,
  timelineTracks: TimelineTrack[],
) {
  if (!isVisualEffectElement(effectElement)) {
    return null;
  }

  const visuals = elements.filter(isVisualTargetElement);
  const trackIndexById = buildTrackIndexMap(timelineTracks);
  const candidates = visuals
    .map((visual) => {
      const overlap = getOverlapDuration(
        effectElement.start,
        effectElement.end,
        visual.start,
        visual.end,
      );
      if (overlap <= 0) {
        return null;
      }
      return {
        visual,
        overlap,
        trackDistance: getTrackDistance(
          effectElement.trackId,
          visual.trackId,
          trackIndexById,
        ),
        startDistance: Math.abs(effectElement.start - visual.start),
      };
    })
    .filter(
      (candidate): candidate is EffectVisualCandidate => candidate !== null,
    );

  if (candidates.length === 0) {
    return null;
  }

  candidates.sort((left, right) => {
    if (left.trackDistance !== right.trackDistance) {
      return left.trackDistance - right.trackDistance;
    }
    if (left.overlap !== right.overlap) {
      return right.overlap - left.overlap;
    }
    if (left.startDistance !== right.startDistance) {
      return left.startDistance - right.startDistance;
    }
    return left.visual.id.localeCompare(right.visual.id);
  });

  return candidates[0]?.visual ?? null;
}

export function getEffectElementsForVisual(
  elements: ProjectElement[],
  visualElement: ProjectElement,
  timelineTracks: TimelineTrack[],
) {
  return elements
    .filter(isVisualEffectElement)
    .filter(
      (effect) =>
        resolveEffectVisualTarget(elements, effect, timelineTracks)?.id ===
        visualElement.id,
    )
    .sort(
      (a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id),
    );
}

export function getVisualIdsWithTimelineEffects(
  elements: ProjectElement[],
  timelineTracks: TimelineTrack[],
) {
  const visualIds = new Set<string>();
  for (const effect of elements) {
    if (!isVisualEffectElement(effect)) {
      continue;
    }
    const visual = resolveEffectVisualTarget(elements, effect, timelineTracks);
    if (visual) {
      visualIds.add(visual.id);
    }
  }
  return visualIds;
}

export function getEffectElementsForTarget(
  elements: ProjectElement[],
  targetElementId: string,
) {
  return elements
    .filter(
      (element) =>
        isVisualEffectElement(element) &&
        element.targetElementId === targetElementId,
    )
    .sort(
      (a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id),
    );
}

export function getActiveEffectElementsAtTime(
  effectElements: ProjectElement[],
  time: number,
) {
  return effectElements.filter(
    (effect) => effect.start <= time + 0.0001 && effect.end >= time - 0.0001,
  );
}

function getNumericParam(
  params: Record<string, unknown> | undefined,
  key: string,
  fallback: number,
) {
  const value = params?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function composePreviewEffectStyle(
  activeEffects: ProjectElement[],
  localTime: number,
) {
  const filters: string[] = [];
  let translateX = 0;
  let translateY = 0;
  let rotate = 0;
  let scaleX = 1;
  let scaleY = 1;
  let scale = 1;

  for (const effect of activeEffects) {
    if (!isVisualEffectElement(effect)) {
      continue;
    }
    switch (effect.effectType) {
      case "blackwhite":
        filters.push("grayscale(1)");
        break;
      case "invert":
        filters.push("invert(1)");
        break;
      case "gamma":
        filters.push("contrast(1.15)", "saturate(1.15)");
        break;
      case "painting":
        filters.push("saturate(1.3)", "contrast(1.08)");
        break;
      case "noise":
        filters.push("contrast(1.1)", "brightness(1.05)");
        break;
      case "mirror_x":
        scaleX *= -1;
        break;
      case "mirror_y":
        scaleY *= -1;
        break;
      case "shake": {
        const amplitude = getNumericParam(effect.params, "amplitude", 8);
        const speed = getNumericParam(effect.params, "speed", 7);
        translateX += Math.sin(localTime * speed * Math.PI * 2) * amplitude;
        translateY +=
          Math.cos(localTime * speed * Math.PI * 2) * amplitude * 0.45;
        rotate += Math.sin(localTime * speed * Math.PI) * 1.2;
        scale *= 1.03;
        break;
      }
      case "float": {
        const amplitudeX = getNumericParam(effect.params, "amplitudeX", 12);
        const amplitudeY = getNumericParam(effect.params, "amplitudeY", 8);
        const speed = getNumericParam(effect.params, "speed", 1.4);
        translateX += Math.sin(localTime * speed * Math.PI * 2) * amplitudeX;
        translateY += Math.cos(localTime * speed * Math.PI * 2) * amplitudeY;
        scale *= 1.02;
        break;
      }
    }
  }

  const transforms: string[] = [];
  if (translateX !== 0 || translateY !== 0) {
    transforms.push(
      `translate(${translateX.toFixed(2)}px, ${translateY.toFixed(2)}px)`,
    );
  }
  if (rotate !== 0) {
    transforms.push(`rotate(${rotate.toFixed(2)}deg)`);
  }
  if (scaleX !== 1 || scaleY !== 1) {
    transforms.push(
      `scale(${(scaleX * scale).toFixed(4)}, ${(scaleY * scale).toFixed(4)})`,
    );
  } else if (scale !== 1) {
    transforms.push(`scale(${scale.toFixed(4)})`);
  }

  return {
    filter: filters.length > 0 ? filters.join(" ") : undefined,
    transform: transforms.length > 0 ? transforms.join(" ") : undefined,
    transformOrigin: transforms.length > 0 ? "center center" : undefined,
  };
}
