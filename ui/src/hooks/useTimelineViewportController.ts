import { useCallback, useEffect, useRef } from "react";
import { PIXELS_PER_SECOND } from "../constants";
import { useTimelineViewportStore } from "../stores/timelineViewportStore";

interface UseTimelineViewportControllerOptions {
  currentTime: number;
  duration: number;
  setCurrentTime: (time: number) => void;
  tracksContainerRef: React.RefObject<HTMLDivElement | null>;
}

function clampTimelineTime(
  clientX: number,
  duration: number,
  tracksContainer: HTMLDivElement,
) {
  const rect = tracksContainer.getBoundingClientRect();
  const x = clientX - rect.left + tracksContainer.scrollLeft;
  return Math.max(0, Math.min(duration, x / PIXELS_PER_SECOND));
}

export function useTimelineViewportController({
  currentTime,
  duration,
  setCurrentTime,
  tracksContainerRef,
}: UseTimelineViewportControllerOptions) {
  const durationRef = useRef(duration);
  const currentTimeRef = useRef(currentTime);
  const pendingPlayheadTimeRef = useRef<number | null>(null);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  const handleRulerMouseDown = useCallback(
    (e: React.MouseEvent) => {
      const tracksContainer = tracksContainerRef.current;
      if (!tracksContainer) {
        return;
      }

      const previewTime = clampTimelineTime(
        e.clientX,
        durationRef.current,
        tracksContainer,
      );
      pendingPlayheadTimeRef.current = previewTime;
      useTimelineViewportStore.setState({
        isDraggingPlayhead: true,
        playheadPreviewTime: previewTime,
      });
    },
    [tracksContainerRef],
  );

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!useTimelineViewportStore.getState().isDraggingPlayhead) {
        return;
      }

      const tracksContainer = tracksContainerRef.current;
      if (!tracksContainer) {
        return;
      }

      const previewTime = clampTimelineTime(
        e.clientX,
        durationRef.current,
        tracksContainer,
      );
      pendingPlayheadTimeRef.current = previewTime;
      useTimelineViewportStore.getState().setPlayheadPreviewTime(previewTime);
    };

    const handleMouseUp = () => {
      if (!useTimelineViewportStore.getState().isDraggingPlayhead) {
        return;
      }

      const committedTime =
        pendingPlayheadTimeRef.current ?? currentTimeRef.current;
      pendingPlayheadTimeRef.current = null;
      useTimelineViewportStore.setState({
        isDraggingPlayhead: false,
        playheadPreviewTime: null,
      });
      setCurrentTime(committedTime);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [setCurrentTime, tracksContainerRef]);

  useEffect(() => {
    return () => {
      pendingPlayheadTimeRef.current = null;
      useTimelineViewportStore.getState().resetTimelineViewportState();
    };
  }, []);

  return { handleRulerMouseDown };
}
