import { create } from "zustand";

interface TimelineViewportState {
  isDraggingPlayhead: boolean;
  playheadPreviewTime: number | null;
  scrollLeft: number;
  scrollTop: number;
  resetTimelineViewportState: () => void;
  setDraggingPlayhead: (isDraggingPlayhead: boolean) => void;
  setPlayheadPreviewTime: (playheadPreviewTime: number | null) => void;
  setScroll: (scrollLeft: number, scrollTop: number) => void;
}

const INITIAL_TIMELINE_VIEWPORT_STATE = {
  isDraggingPlayhead: false,
  playheadPreviewTime: null,
  scrollLeft: 0,
  scrollTop: 0,
};

export const useTimelineViewportStore = create<TimelineViewportState>(
  (set) => ({
    ...INITIAL_TIMELINE_VIEWPORT_STATE,
    resetTimelineViewportState: () => set(INITIAL_TIMELINE_VIEWPORT_STATE),
    setDraggingPlayhead: (isDraggingPlayhead) => set({ isDraggingPlayhead }),
    setPlayheadPreviewTime: (playheadPreviewTime) =>
      set({ playheadPreviewTime }),
    setScroll: (scrollLeft, scrollTop) => set({ scrollLeft, scrollTop }),
  }),
);
