import { useCallback, useEffect, useRef } from "react";
import {
  getTimelinePixelsPerSecond,
  useTimelineViewportStore,
} from "../stores/timelineViewportStore";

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
  pixelsPerSecond: number,
) {
  const rect = tracksContainer.getBoundingClientRect();
  const x = clientX - rect.left + tracksContainer.scrollLeft;
  return Math.max(0, Math.min(duration, x / pixelsPerSecond));
}

function normalizeTimelineZoom(zoom: number) {
  return Math.abs(zoom - 1) <= 0.125 ? 1 : zoom;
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
  const zoomRef = useRef(useTimelineViewportStore.getState().zoom);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    const unsubscribe = useTimelineViewportStore.subscribe((state) => {
      zoomRef.current = state.zoom;
    });
    return unsubscribe;
  }, []);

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
        getTimelinePixelsPerSecond(zoomRef.current),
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
        getTimelinePixelsPerSecond(zoomRef.current),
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

  const setZoomAroundPlayhead = useCallback(
    (nextZoom: number) => {
      const normalizedZoom = normalizeTimelineZoom(nextZoom);
      const tracksContainer = tracksContainerRef.current;
      if (!tracksContainer) {
        useTimelineViewportStore.getState().setZoom(normalizedZoom);
        return;
      }
      const currentPixelsPerSecond = getTimelinePixelsPerSecond(
        zoomRef.current,
      );
      const nextPixelsPerSecond = getTimelinePixelsPerSecond(normalizedZoom);
      const anchorTime =
        pendingPlayheadTimeRef.current ?? currentTimeRef.current ?? 0;
      const playheadViewportOffset =
        anchorTime * currentPixelsPerSecond - tracksContainer.scrollLeft;

      useTimelineViewportStore.getState().setZoom(normalizedZoom);

      requestAnimationFrame(() => {
        const nextScrollLeft = Math.max(
          0,
          anchorTime * nextPixelsPerSecond - playheadViewportOffset,
        );
        tracksContainer.scrollLeft = nextScrollLeft;
        useTimelineViewportStore
          .getState()
          .setScroll(nextScrollLeft, tracksContainer.scrollTop);
      });
    },
    [tracksContainerRef],
  );

  const handleTimelineWheel = useCallback(
    (e: React.WheelEvent) => {
      if (!e.ctrlKey) {
        return;
      }
      e.preventDefault();
      const currentZoom = useTimelineViewportStore.getState().zoom;
      const nextZoom = e.deltaY < 0 ? currentZoom + 0.25 : currentZoom - 0.25;
      setZoomAroundPlayhead(nextZoom);
    },
    [setZoomAroundPlayhead],
  );

  const zoomIn = useCallback(() => {
    const currentZoom = useTimelineViewportStore.getState().zoom;
    setZoomAroundPlayhead(currentZoom + 0.25);
  }, [setZoomAroundPlayhead]);

  const zoomOut = useCallback(() => {
    const currentZoom = useTimelineViewportStore.getState().zoom;
    setZoomAroundPlayhead(currentZoom - 0.25);
  }, [setZoomAroundPlayhead]);

  const resetZoom = useCallback(() => {
    setZoomAroundPlayhead(1);
  }, [setZoomAroundPlayhead]);

  const setZoom = useCallback(
    (nextZoom: number) => {
      setZoomAroundPlayhead(nextZoom);
    },
    [setZoomAroundPlayhead],
  );

  useEffect(() => {
    return () => {
      pendingPlayheadTimeRef.current = null;
      useTimelineViewportStore.getState().resetTimelineViewportState();
    };
  }, []);

  return {
    handleRulerMouseDown,
    handleTimelineWheel,
    setZoom,
    zoomIn,
    zoomOut,
    resetZoom,
  };
}
