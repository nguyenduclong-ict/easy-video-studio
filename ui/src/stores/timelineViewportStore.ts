import { create } from "zustand";
import { PIXELS_PER_SECOND } from "../constants";

const MIN_TIMELINE_ZOOM = 0.5;
const MAX_TIMELINE_ZOOM = 4;
const TIMELINE_ZOOM_STEP = 0.25;

function clampTimelineZoom(zoom: number) {
  return Math.min(MAX_TIMELINE_ZOOM, Math.max(MIN_TIMELINE_ZOOM, zoom));
}

export function getTimelinePixelsPerSecond(zoom: number) {
  return PIXELS_PER_SECOND * zoom;
}

interface TimelineViewportState {
  isDraggingPlayhead: boolean;
  playheadPreviewTime: number | null;
  scrollLeft: number;
  scrollTop: number;
  zoom: number;
  resetTimelineViewportState: () => void;
  resetZoom: () => void;
  setDraggingPlayhead: (isDraggingPlayhead: boolean) => void;
  setPlayheadPreviewTime: (playheadPreviewTime: number | null) => void;
  setScroll: (scrollLeft: number, scrollTop: number) => void;
  setZoom: (zoom: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

const INITIAL_TIMELINE_VIEWPORT_STATE = {
  isDraggingPlayhead: false,
  playheadPreviewTime: null,
  scrollLeft: 0,
  scrollTop: 0,
  zoom: 1,
};

export const useTimelineViewportStore = create<TimelineViewportState>(
  (set) => ({
    ...INITIAL_TIMELINE_VIEWPORT_STATE,
    resetTimelineViewportState: () => set(INITIAL_TIMELINE_VIEWPORT_STATE),
    resetZoom: () => set({ zoom: 1 }),
    setDraggingPlayhead: (isDraggingPlayhead) => set({ isDraggingPlayhead }),
    setPlayheadPreviewTime: (playheadPreviewTime) =>
      set({ playheadPreviewTime }),
    setScroll: (scrollLeft, scrollTop) => set({ scrollLeft, scrollTop }),
    setZoom: (zoom) => set({ zoom: clampTimelineZoom(zoom) }),
    zoomIn: () =>
      set((state) => ({
        zoom: clampTimelineZoom(state.zoom + TIMELINE_ZOOM_STEP),
      })),
    zoomOut: () =>
      set((state) => ({
        zoom: clampTimelineZoom(state.zoom - TIMELINE_ZOOM_STEP),
      })),
  }),
);
