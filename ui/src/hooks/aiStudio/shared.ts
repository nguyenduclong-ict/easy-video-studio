import { generateId } from "../../constants";
import type { Project, TimelineTrack, TrackKind } from "../../types";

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
