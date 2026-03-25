import { useEffect, useState } from "react";
import type {
  Dispatch,
  DragEvent,
  MouseEvent,
  RefObject,
  SetStateAction,
} from "react";
import { pyApi } from "../api";
import {
  generateId,
  PIXELS_PER_SECOND,
  TRACK_HEADER_WIDTH,
} from "../constants";
import type {
  Project,
  ProjectElement,
  TimelineTrack,
  TrackKind,
} from "../types";
import {
  DEFAULT_CAPTION_DURATION,
  DEFAULT_STILL_DURATION,
  DEFAULT_TRANSITION_DURATION,
} from "../utils/timeline";
import type { DragPreviewState, TrackContextMenuState } from "./appShared";

interface UseTimelineDndOptions {
  activeLibraryDragPayload: Record<string, unknown> | null;
  applyProjectUpdate: (updater: (prev: Project) => Project) => void;
  clearActiveLibraryDragPayload: () => void;
  currentTime: number;
  getDragPayload: (e: DragEvent) => Record<string, unknown> | null;
  project: Project | null;
  selectedIds: string[];
  setDragPreview: Dispatch<SetStateAction<DragPreviewState | null>>;
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  timelineTracks: TimelineTrack[];
  tracksContainerRef: RefObject<HTMLDivElement | null>;
}

export function useTimelineDnd({
  activeLibraryDragPayload,
  applyProjectUpdate,
  clearActiveLibraryDragPayload,
  currentTime,
  getDragPayload,
  project,
  selectedIds,
  setDragPreview,
  setSelectedIds,
  timelineTracks,
  tracksContainerRef,
}: UseTimelineDndOptions) {
  const [trackContextMenu, setTrackContextMenu] =
    useState<TrackContextMenuState | null>(null);

  function getTrackById(trackId: string) {
    return timelineTracks.find((track) => track.id === trackId) ?? null;
  }

  function canDropKindOnTrack(kind: Exclude<TrackKind, null>, trackId: string) {
    const track = getTrackById(trackId);
    return Boolean(track) && (track?.kind === null || track?.kind === kind);
  }

  function getDropStartTime(clientX: number) {
    const container = tracksContainerRef.current;
    if (!container) {
      return 0;
    }
    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left + container.scrollLeft - TRACK_HEADER_WIDTH;
    return Math.max(0, x / PIXELS_PER_SECOND);
  }

  function getPayloadDuration(payload: Record<string, unknown>) {
    const kind = payload.kind;
    if (kind === "audio" || kind === "video") {
      const rawDuration = payload.duration;
      if (
        typeof rawDuration === "number" &&
        Number.isFinite(rawDuration) &&
        rawDuration > 0
      ) {
        return rawDuration;
      }
    }
    if (kind === "transition") {
      const rawDuration = payload.transitionDuration;
      if (
        typeof rawDuration === "number" &&
        Number.isFinite(rawDuration) &&
        rawDuration > 0
      ) {
        return rawDuration;
      }
      return DEFAULT_TRANSITION_DURATION;
    }
    return DEFAULT_STILL_DURATION;
  }

  function clearTimelineOverlays() {
    setDragPreview(null);
    setTrackContextMenu(null);
  }

  function handleTrackDragOver(e: DragEvent, trackId: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    const payload = getDragPayload(e);
    if (!payload) {
      setDragPreview(null);
      return;
    }
    const kind =
      payload.kind === "image" || payload.kind === "video"
        ? "visual"
        : payload.kind === "audio"
          ? "audio"
          : payload.kind === "transition"
            ? "transition"
            : null;
    if (!kind) {
      setDragPreview(null);
      return;
    }
    const start = getDropStartTime(e.clientX);
    const durationSeconds = getPayloadDuration(payload);
    setDragPreview({
      trackId,
      start,
      end: start + durationSeconds,
      valid: canDropKindOnTrack(kind, trackId),
    });
  }

  function handleTrackDragLeave(e: DragEvent, trackId: string) {
    const nextTarget = e.relatedTarget as Node | null;
    if ((e.currentTarget as HTMLElement).contains(nextTarget)) {
      return;
    }
    setDragPreview((prev) => (prev?.trackId === trackId ? null : prev));
  }

  async function handleTrackDrop(e: DragEvent, trackId: string) {
    e.preventDefault();
    if (!project) {
      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
      return;
    }
    const payload = activeLibraryDragPayload ?? getDragPayload(e);
    if (!payload) {
      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
      return;
    }
    const start = getDropStartTime(e.clientX);

    if (payload.source === "library") {
      if (typeof payload.assetId !== "string") {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }
      if (
        payload.kind !== "image" &&
        payload.kind !== "video" &&
        payload.kind !== "audio"
      ) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }
      const trackKind = payload.kind === "audio" ? "audio" : "visual";
      if (!canDropKindOnTrack(trackKind, trackId)) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }
      const imported = await pyApi.importLibraryAssetToProject(
        payload.assetId,
        project,
      );
      if (!imported.success || !imported.data) {
        alert(imported.error ?? "Could not import library asset into project");
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }
      const mediaDuration =
        typeof imported.data.duration === "number" && imported.data.duration > 0
          ? imported.data.duration
          : DEFAULT_STILL_DURATION;
      const newElement: ProjectElement = {
        id: generateId("el"),
        type: payload.kind,
        name: imported.data.name,
        url: imported.data.url,
        start,
        end: start + mediaDuration,
        trackId,
        originalDuration:
          payload.kind === "audio" || payload.kind === "video"
            ? typeof imported.data.originalDuration === "number"
              ? imported.data.originalDuration
              : mediaDuration
            : undefined,
        volume: payload.kind === "audio" ? 100 : imported.data.volume,
        trimStart:
          payload.kind === "audio" || payload.kind === "video"
            ? typeof imported.data.trimStart === "number"
              ? imported.data.trimStart
              : 0
            : undefined,
        trimEnd:
          payload.kind === "audio" || payload.kind === "video"
            ? typeof imported.data.trimEnd === "number"
              ? imported.data.trimEnd
              : mediaDuration
            : undefined,
      };
      applyProjectUpdate((prev) => ({
        ...prev,
        elements: [...prev.elements, newElement],
      }));
      setSelectedIds([newElement.id]);
      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
      return;
    }

    if (payload.source === "transition") {
      if (!canDropKindOnTrack("transition", trackId)) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }
      const transitionDuration =
        typeof payload.transitionDuration === "number" &&
        payload.transitionDuration > 0
          ? payload.transitionDuration
          : DEFAULT_TRANSITION_DURATION;
      const newElement: ProjectElement = {
        id: generateId("el"),
        type: "effect",
        subType: "transition",
        name: typeof payload.name === "string" ? payload.name : "Transition",
        start,
        end: start + transitionDuration,
        trackId,
        transitionType:
          typeof payload.transitionType === "string"
            ? payload.transitionType
            : "fadein",
        transitionDuration,
      };
      applyProjectUpdate((prev) => ({
        ...prev,
        elements: [...prev.elements, newElement],
      }));
      setSelectedIds([newElement.id]);
    }

    clearTimelineOverlays();
    clearActiveLibraryDragPayload();
  }

  function handleTrackContextMenu(e: MouseEvent, trackId: string) {
    const track = getTrackById(trackId);
    if (!track) {
      setTrackContextMenu(null);
      return;
    }
    e.preventDefault();
    const time = getDropStartTime(e.clientX);
    setTrackContextMenu({
      x: e.clientX,
      y: e.clientY,
      trackId,
      time,
      kind: track.kind,
    });
  }

  function handleDeleteTrack(trackId: string) {
    clearTimelineOverlays();
    setSelectedIds((prev) => {
      if (!project) {
        return prev;
      }
      const removedIds = new Set(
        project.elements
          .filter((element) => element.trackId === trackId)
          .map((element) => element.id),
      );
      return prev.filter((id) => !removedIds.has(id));
    });
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.filter((element) => element.trackId !== trackId),
      config: {
        ...prev.config,
        timelineTracks: (prev.config?.timelineTracks ?? []).filter(
          (track) => track.id !== trackId,
        ),
      },
    }));
  }

  function handleAddCaptionAt(trackId: string, time: number) {
    clearTimelineOverlays();
    const caption: ProjectElement = {
      id: generateId("caption"),
      type: "caption",
      name: "Caption",
      text: "",
      start: time,
      end: time + DEFAULT_CAPTION_DURATION,
      trackId,
      style: {
        position: "bottom",
        color: "#FFFFFF",
        fontSize: 42,
      },
    };
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: [...prev.elements, caption],
    }));
    setSelectedIds([caption.id]);
  }

  async function handleImportSrtToTrack(trackId: string) {
    if (!project) {
      return;
    }
    const res = await pyApi.importSrt();
    clearTimelineOverlays();
    if (!res.success || !res.segments) {
      if (res.error && res.error !== "Cancelled") {
        alert(res.error);
      }
      return;
    }
    const captionElements: ProjectElement[] = res.segments.map((segment) => ({
      id: generateId("caption"),
      type: "caption",
      name: `Caption ${segment.start.toFixed(1)}s`,
      text: segment.text,
      start: segment.start,
      end: segment.end,
      trackId,
      style: {
        position: "bottom",
        color: "#FFFFFF",
        fontSize: 42,
      },
    }));
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: [...prev.elements, ...captionElements],
    }));
  }

  async function removeSelectedElements() {
    if (!project) return;
    const selectedElements = project.elements.filter((el) =>
      selectedIds.includes(el.id),
    );
    const assetPaths = Array.from(
      new Set(
        selectedElements
          .map((el) => (typeof el.url === "string" ? el.url : ""))
          .filter(
            (url) =>
              url && !url.startsWith("http://") && !url.startsWith("https://"),
          ),
      ),
    );
    if (assetPaths.length > 0 && project.path) {
      await pyApi.deleteProjectAssets(assetPaths, project.path);
    }

    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => !selectedIds.includes(el.id)),
    }));
    setSelectedIds([]);
  }

  function splitSelectedAtPlayhead() {
    if (!project) return;
    const splitTime = currentTime;
    let didSplit = false;
    const newSelectedIds: string[] = [];
    const nextElements: ProjectElement[] = [];

    for (const el of project.elements) {
      const isSelected = selectedIds.includes(el.id);
      const canSplit =
        isSelected &&
        splitTime > el.start + 0.001 &&
        splitTime < el.end - 0.001;

      if (!canSplit) {
        nextElements.push(el);
        continue;
      }

      didSplit = true;
      const trimStart =
        typeof el.trimStart === "number" && Number.isFinite(el.trimStart)
          ? el.trimStart
          : 0;
      const trimEnd =
        typeof el.trimEnd === "number" && Number.isFinite(el.trimEnd)
          ? el.trimEnd
          : trimStart + (el.end - el.start);
      const splitOffset = splitTime - el.start;
      const left = {
        ...el,
        end: splitTime,
        trimStart:
          el.type === "audio" || el.type === "video" ? trimStart : el.trimStart,
        trimEnd:
          el.type === "audio" || el.type === "video"
            ? trimStart + splitOffset
            : el.trimEnd,
      };
      const right = {
        ...el,
        id: generateId("el"),
        start: splitTime,
        end: el.end,
        trimStart:
          el.type === "audio" || el.type === "video"
            ? trimStart + splitOffset
            : el.trimStart,
        trimEnd:
          el.type === "audio" || el.type === "video" ? trimEnd : el.trimEnd,
      };

      nextElements.push(left, right);
      newSelectedIds.push(left.id, right.id);
    }

    if (didSplit) {
      applyProjectUpdate((prev) => ({ ...prev, elements: nextElements }));
      setSelectedIds(newSelectedIds);
    } else {
      alert("Playhead phải nằm trong clip đang chọn để cắt.");
    }
  }

  function bulkUpdateElements(updates: Partial<ProjectElement>) {
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.map((el) =>
        selectedIds.includes(el.id)
          ? {
              ...el,
              ...updates,
              config:
                updates.config && typeof updates.config === "object"
                  ? { ...(el.config ?? {}), ...updates.config }
                  : el.config,
            }
          : el,
      ),
    }));
  }

  function updateElement(id: string, updates: Partial<ProjectElement>) {
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.map((el) =>
        el.id === id
          ? {
              ...el,
              ...updates,
              config:
                updates.config && typeof updates.config === "object"
                  ? { ...(el.config ?? {}), ...updates.config }
                  : el.config,
            }
          : el,
      ),
    }));
  }

  useEffect(() => {
    if (!trackContextMenu) {
      return;
    }
    const closeMenu = () => setTrackContextMenu(null);
    window.addEventListener("click", closeMenu);
    return () => {
      window.removeEventListener("click", closeMenu);
    };
  }, [trackContextMenu]);

  return {
    bulkUpdateElements,
    clearTimelineOverlays,
    handleAddCaptionAt,
    handleDeleteTrack,
    handleImportSrtToTrack,
    handleTrackContextMenu,
    handleTrackDragLeave,
    handleTrackDragOver,
    handleTrackDrop,
    removeSelectedElements,
    splitSelectedAtPlayhead,
    trackContextMenu,
    updateElement,
  };
}
