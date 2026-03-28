import { create } from "zustand";
import type { ProjectElement } from "../types";
import type {
  DragPreviewState,
  SnapGuideState,
  TrackContextMenuState,
} from "../hooks/aiStudio/appShared";

export interface SelectionBoxState {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PreviewInteractionState {
  mode: "drag-caption" | "resize-caption" | "drag-visual" | "resize-visual";
  elementId: string;
  handle?: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
}

type SetStateAction<T> = T | ((prev: T) => T);

interface TimelineEditorState {
  activeInteraction: string | null;
  copiedElements: ProjectElement[] | null;
  draftElement: ProjectElement | null;
  draftElements: ProjectElement[] | null;
  dragPreview: DragPreviewState | null;
  previewInteraction: PreviewInteractionState | null;
  selectedIds: string[];
  selectionBox: SelectionBoxState | null;
  setActiveInteraction: (value: string | null) => void;
  setCopiedElements: (value: SetStateAction<ProjectElement[] | null>) => void;
  setDraftElement: (value: SetStateAction<ProjectElement | null>) => void;
  setDraftElements: (value: SetStateAction<ProjectElement[] | null>) => void;
  setDragPreview: (value: SetStateAction<DragPreviewState | null>) => void;
  setPreviewInteraction: (
    value: SetStateAction<PreviewInteractionState | null>,
  ) => void;
  setSelectedIds: (value: SetStateAction<string[]>) => void;
  setSelectionBox: (value: SetStateAction<SelectionBoxState | null>) => void;
  snapGuide: SnapGuideState | null;
  trackContextMenu: TrackContextMenuState | null;
  resetTransientTimelineState: () => void;
  setSnapGuide: (snapGuide: SnapGuideState | null) => void;
  setTrackContextMenu: (trackContextMenu: TrackContextMenuState | null) => void;
}

function resolveNextValue<T>(value: SetStateAction<T>, prev: T) {
  return typeof value === "function" ? (value as (prev: T) => T)(prev) : value;
}

const INITIAL_TIMELINE_EDITOR_STATE = {
  activeInteraction: null,
  copiedElements: null,
  draftElement: null,
  draftElements: null,
  dragPreview: null,
  previewInteraction: null,
  selectedIds: [],
  selectionBox: null,
  snapGuide: null,
  trackContextMenu: null,
} satisfies Pick<
  TimelineEditorState,
  | "activeInteraction"
  | "copiedElements"
  | "draftElement"
  | "draftElements"
  | "dragPreview"
  | "previewInteraction"
  | "selectedIds"
  | "selectionBox"
  | "snapGuide"
  | "trackContextMenu"
>;

export const useTimelineEditorStore = create<TimelineEditorState>((set) => ({
  ...INITIAL_TIMELINE_EDITOR_STATE,
  resetTransientTimelineState: () => set(INITIAL_TIMELINE_EDITOR_STATE),
  setActiveInteraction: (activeInteraction) => set({ activeInteraction }),
  setCopiedElements: (value) =>
    set((state) => ({
      copiedElements: resolveNextValue(value, state.copiedElements),
    })),
  setDraftElement: (value) =>
    set((state) => ({
      draftElement: resolveNextValue(value, state.draftElement),
    })),
  setDraftElements: (value) =>
    set((state) => ({
      draftElements: resolveNextValue(value, state.draftElements),
    })),
  setDragPreview: (value) =>
    set((state) => ({
      dragPreview: resolveNextValue(value, state.dragPreview),
    })),
  setPreviewInteraction: (value) =>
    set((state) => ({
      previewInteraction: resolveNextValue(value, state.previewInteraction),
    })),
  setSelectedIds: (value) =>
    set((state) => ({
      selectedIds: resolveNextValue(value, state.selectedIds),
    })),
  setSelectionBox: (value) =>
    set((state) => ({
      selectionBox: resolveNextValue(value, state.selectionBox),
    })),
  setSnapGuide: (snapGuide) => set({ snapGuide }),
  setTrackContextMenu: (trackContextMenu) => set({ trackContextMenu }),
}));
