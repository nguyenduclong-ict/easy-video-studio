import type { ProjectElement } from "../types";
import type { SnapComputationResult } from "../hooks/aiStudio/appShared";

export type SnapOperation = "move" | "resize-start" | "resize-end" | "drop";

interface ComputeTimelineSnapOptions {
  operation: SnapOperation;
  proposedStart: number;
  proposedEnd: number;
  elements: ProjectElement[];
  extraTargets?: Array<{ time: number; sameTrack?: boolean }>;
  activeElementId?: string;
  currentTrackId?: string;
  pixelsPerSecond: number;
  thresholdPx?: number;
  minTime?: number;
  maxTime?: number;
}

interface SnapCandidate {
  snappedTime: number;
  guideTime: number;
  distance: number;
  sameTrack: boolean;
}

const DEFAULT_SNAP_THRESHOLD_PX = 8;

function isBetterCandidate(
  nextCandidate: SnapCandidate,
  currentCandidate: SnapCandidate | null,
) {
  if (!currentCandidate) {
    return true;
  }
  if (nextCandidate.distance !== currentCandidate.distance) {
    return nextCandidate.distance < currentCandidate.distance;
  }
  if (nextCandidate.sameTrack !== currentCandidate.sameTrack) {
    return nextCandidate.sameTrack;
  }
  return nextCandidate.guideTime < currentCandidate.guideTime;
}

function collectSnapTargets(
  elements: ProjectElement[],
  extraTargets: Array<{ time: number; sameTrack?: boolean }> = [],
  activeElementId?: string,
  currentTrackId?: string,
) {
  const targets = new Map<number, { time: number; sameTrack: boolean }>();

  for (const element of elements) {
    if (element.id === activeElementId) {
      continue;
    }
    const sameTrack =
      Boolean(currentTrackId) && Boolean(element.trackId)
        ? element.trackId === currentTrackId
        : false;
    for (const time of [element.start, element.end]) {
      const existing = targets.get(time);
      if (!existing) {
        targets.set(time, { time, sameTrack });
        continue;
      }
      if (!existing.sameTrack && sameTrack) {
        targets.set(time, { time, sameTrack: true });
      }
    }
  }

  for (const target of extraTargets) {
    const existing = targets.get(target.time);
    const sameTrack = Boolean(target.sameTrack);
    if (!existing) {
      targets.set(target.time, { time: target.time, sameTrack });
      continue;
    }
    if (!existing.sameTrack && sameTrack) {
      targets.set(target.time, { time: target.time, sameTrack: true });
    }
  }

  return Array.from(targets.values());
}

export function computeTimelineSnap({
  operation,
  proposedStart,
  proposedEnd,
  elements,
  extraTargets,
  activeElementId,
  currentTrackId,
  pixelsPerSecond,
  thresholdPx = DEFAULT_SNAP_THRESHOLD_PX,
  minTime = Number.NEGATIVE_INFINITY,
  maxTime = Number.POSITIVE_INFINITY,
}: ComputeTimelineSnapOptions): SnapComputationResult {
  const thresholdSeconds = thresholdPx / pixelsPerSecond;
  const targets = collectSnapTargets(
    elements,
    extraTargets,
    activeElementId,
    currentTrackId,
  );
  let bestCandidate: SnapCandidate | null = null;

  for (const target of targets) {
    const candidateEdges =
      operation === "resize-start"
        ? [proposedStart]
        : operation === "resize-end"
          ? [proposedEnd]
          : [proposedStart, proposedEnd];

    for (const edgeTime of candidateEdges) {
      const delta = target.time - edgeTime;
      const distance = Math.abs(delta);
      if (distance > thresholdSeconds) {
        continue;
      }

      const snappedTime =
        operation === "resize-end"
          ? target.time
          : operation === "resize-start"
            ? target.time
            : proposedStart + delta;

      if (snappedTime < minTime || snappedTime > maxTime) {
        continue;
      }

      const nextCandidate: SnapCandidate = {
        snappedTime,
        guideTime: target.time,
        distance,
        sameTrack: target.sameTrack,
      };
      if (isBetterCandidate(nextCandidate, bestCandidate)) {
        bestCandidate = nextCandidate;
      }
    }
  }

  if (!bestCandidate) {
    return {
      snappedTime:
        operation === "resize-end"
          ? proposedEnd
          : operation === "resize-start"
            ? proposedStart
            : proposedStart,
      snapped: false,
      guideTime: null,
    };
  }

  return {
    snappedTime: bestCandidate.snappedTime,
    snapped: true,
    guideTime: bestCandidate.guideTime,
  };
}
