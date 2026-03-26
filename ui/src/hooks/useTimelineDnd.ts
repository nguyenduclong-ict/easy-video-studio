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
  ElementTransition,
  Project,
  ProjectAsset,
  ProjectElement,
  TimelineTrack,
  TrackKind,
} from "../types";
import { extractFilePaths } from "../utils/dragFiles";
import {
  createTimelineElementFromAsset,
  inferAssetKindFromPath,
} from "../utils/projectAssets";
import {
  DEFAULT_CAPTION_DURATION,
  DEFAULT_STILL_DURATION,
} from "../utils/timeline";
import { computeTimelineSnap } from "../utils/timelineSnap";
import { filesToUploads } from "../utils/uploads";
import type {
  DragPreviewState,
  SnapGuideState,
  TrackContextMenuState,
} from "./appShared";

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

function mergeProjectAssets(prev: Project, incoming: ProjectAsset[]) {
  const nextAssets = [...(prev.assets ?? [])];
  const seen = new Set(nextAssets.map((asset) => asset.id));
  for (const asset of incoming) {
    if (!seen.has(asset.id)) {
      nextAssets.push(asset);
      seen.add(asset.id);
    }
  }
  return nextAssets;
}

function mergeElementConfig(
  element: ProjectElement,
  updates: Partial<ProjectElement>,
): ProjectElement {
  return {
    ...element,
    ...updates,
    style:
      updates.style && typeof updates.style === "object"
        ? { ...(element.style ?? {}), ...updates.style }
        : element.style,
    config:
      updates.config && typeof updates.config === "object"
        ? { ...(element.config ?? {}), ...updates.config }
        : element.config,
  };
}

function createDefaultCaptionStyle() {
  return {
    position: "bottom" as const,
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "Arial",
    backgroundEnabled: true,
    backgroundColor: "#000000",
    backgroundWrap: true,
    textEffect: "full" as const,
    textAlign: "center" as const,
  };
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
  const [snapGuide, setSnapGuide] = useState<SnapGuideState | null>(null);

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
    }
    return DEFAULT_STILL_DURATION;
  }

  function clearTimelineOverlays() {
    setDragPreview(null);
    setTrackContextMenu(null);
    setSnapGuide(null);
  }

  function getSnappedRange(
    trackId: string,
    start: number,
    duration: number,
    activeElementId?: string,
  ) {
    const snapResult = computeTimelineSnap({
      operation: "drop",
      proposedStart: start,
      proposedEnd: start + duration,
      elements: project?.elements ?? [],
      activeElementId,
      currentTrackId: trackId,
      pixelsPerSecond: PIXELS_PER_SECOND,
      minTime: 0,
    });
    const snappedStart = snapResult.snapped ? snapResult.snappedTime : start;
    return {
      start: snappedStart,
      end: snappedStart + duration,
      guide:
        snapResult.snapped && snapResult.guideTime != null
          ? { time: snapResult.guideTime, active: true }
          : null,
    };
  }

  function resolveTrackKindForPayload(payload: Record<string, unknown>) {
    if (payload.kind === "image" || payload.kind === "video") {
      return "visual" as const;
    }
    if (payload.kind === "audio") {
      return "audio" as const;
    }
    return null;
  }

  function handleTrackDragOver(e: DragEvent, trackId: string) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
    const payload = getDragPayload(e);
    if (payload) {
      const kind = resolveTrackKindForPayload(payload);
      if (!kind) {
        setDragPreview(null);
        setSnapGuide(null);
        return;
      }
      const start = getDropStartTime(e.clientX);
      const durationSeconds = getPayloadDuration(payload);
      const snappedRange = getSnappedRange(trackId, start, durationSeconds);
      setSnapGuide(snappedRange.guide);
      setDragPreview({
        trackId,
        start: snappedRange.start,
        end: snappedRange.end,
        valid: canDropKindOnTrack(kind, trackId),
      });
      return;
    }

    const paths = extractFilePaths(e);
    if (paths.length === 0) {
      setDragPreview(null);
      setSnapGuide(null);
      return;
    }
    const firstKind = inferAssetKindFromPath(paths[0] ?? "");
    if (!firstKind) {
      setDragPreview(null);
      setSnapGuide(null);
      return;
    }
    const trackKind = firstKind === "audio" ? "audio" : "visual";
    const start = getDropStartTime(e.clientX);
    const snappedRange = getSnappedRange(
      trackId,
      start,
      DEFAULT_STILL_DURATION,
    );
    setSnapGuide(snappedRange.guide);
    setDragPreview({
      trackId,
      start: snappedRange.start,
      end: snappedRange.end,
      valid: canDropKindOnTrack(trackKind, trackId),
    });
  }

  function handleTrackDragLeave(e: DragEvent, trackId: string) {
    const nextTarget = e.relatedTarget as Node | null;
    if ((e.currentTarget as HTMLElement).contains(nextTarget)) {
      return;
    }
    setDragPreview((prev) => (prev?.trackId === trackId ? null : prev));
    setSnapGuide(null);
  }

  async function addAssetsFromPaths(paths: string[]) {
    if (!project || paths.length === 0) {
      return [];
    }
    const imported = await pyApi.addProjectAssets(paths, project);
    if (!imported.success || !imported.data) {
      alert(imported.error ?? "Could not import files into project assets");
      return [];
    }
    return imported.data;
  }

  async function addAssetsFromFiles(files: File[]) {
    if (!project || files.length === 0) {
      return [];
    }
    const uploads = await filesToUploads(files);
    const imported = await pyApi.addProjectUploads(uploads, project);
    if (!imported.success || !imported.data) {
      alert(imported.error ?? "Could not upload files into project assets");
      return [];
    }
    return imported.data;
  }

  function createElementFromAsset(
    asset: ProjectAsset,
    trackId: string,
    start: number,
  ) {
    return createTimelineElementFromAsset(asset, {
      id: generateId("el"),
      start,
      trackId,
      subType: asset.kind === "audio" ? "bgm" : undefined,
    });
  }

  async function handleTrackDrop(e: DragEvent, trackId: string) {
    e.preventDefault();
    if (!project) {
      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
      return;
    }
    const start = getDropStartTime(e.clientX);
    const payload = activeLibraryDragPayload ?? getDragPayload(e);

    if (!payload) {
      const paths = extractFilePaths(e);
      const assets =
        paths.length > 0
          ? await addAssetsFromPaths(paths)
          : await addAssetsFromFiles(Array.from(e.dataTransfer.files ?? []));
      if (assets.length > 0) {
        const first = assets[0]!;
        const trackKind = first.kind === "audio" ? "audio" : "visual";
        if (canDropKindOnTrack(trackKind, trackId)) {
          const snappedRange = getSnappedRange(
            trackId,
            start,
            first.duration ?? DEFAULT_STILL_DURATION,
          );
          const newElement = createElementFromAsset(
            first,
            trackId,
            snappedRange.start,
          );
          applyProjectUpdate((prev) => ({
            ...prev,
            assets: mergeProjectAssets(prev, assets),
            elements: [...prev.elements, newElement],
          }));
          setSelectedIds([newElement.id]);
        }
      }
      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
      return;
    }

    if (payload.source === "library" || payload.source === "projectAsset") {
      const assetKind = payload.kind;
      if (
        assetKind !== "image" &&
        assetKind !== "video" &&
        assetKind !== "audio"
      ) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }
      const trackKind = assetKind === "audio" ? "audio" : "visual";
      if (!canDropKindOnTrack(trackKind, trackId)) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }

      let asset: ProjectAsset | undefined;
      const importedAssets: ProjectAsset[] = [];
      if (payload.source === "library") {
        if (typeof payload.assetId !== "string") {
          clearTimelineOverlays();
          clearActiveLibraryDragPayload();
          return;
        }
        const imported = await pyApi.importLibraryAssetToProject(
          payload.assetId,
          project,
        );
        if (!imported.success || !imported.data) {
          alert(
            imported.error ?? "Could not import library asset into project",
          );
          clearTimelineOverlays();
          clearActiveLibraryDragPayload();
          return;
        }
        asset = imported.data;
        importedAssets.push(imported.data);
      } else {
        if (typeof payload.assetId !== "string") {
          clearTimelineOverlays();
          clearActiveLibraryDragPayload();
          return;
        }
        asset = (project.assets ?? []).find(
          (item) => item.id === payload.assetId,
        );
      }

      if (!asset) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }

      const snappedRange = getSnappedRange(
        trackId,
        start,
        asset.duration ?? DEFAULT_STILL_DURATION,
      );
      const newElement = createElementFromAsset(
        asset,
        trackId,
        snappedRange.start,
      );
      applyProjectUpdate((prev) => ({
        ...prev,
        assets: mergeProjectAssets(prev, importedAssets),
        elements: [...prev.elements, newElement],
      }));
      setSelectedIds([newElement.id]);
      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
      return;
    }

    clearTimelineOverlays();
    clearActiveLibraryDragPayload();
  }

  function applyTransitionToElement(
    elementId: string,
    side: "start" | "end",
    transition: ElementTransition,
  ) {
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.map((element) =>
        element.id === elementId
          ? {
              ...element,
              transitionStart:
                side === "start"
                  ? transition
                  : (element.transitionStart ?? null),
              transitionEnd:
                side === "end" ? transition : (element.transitionEnd ?? null),
            }
          : element,
      ),
    }));
  }

  function applyEffectToElement(elementId: string, effectType: string) {
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.map((element) =>
        element.id === elementId
          ? {
              ...element,
              fx: effectType === "none" ? undefined : effectType,
            }
          : element,
      ),
    }));
  }

  function handleClipDragOver(e: DragEvent, element: ProjectElement) {
    const payload = activeLibraryDragPayload ?? getDragPayload(e);
    if (!payload || !("source" in payload)) {
      return;
    }
    if (
      payload.source === "effect" &&
      (element.type === "image" || element.type === "video")
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      return;
    }
    if (
      payload.source === "transition" &&
      (element.type === "image" || element.type === "video")
    ) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  }

  function handleClipDrop(e: DragEvent, element: ProjectElement) {
    const payload = activeLibraryDragPayload ?? getDragPayload(e);
    if (!payload) {
      return;
    }
    if (
      payload.source === "effect" &&
      (element.type === "image" || element.type === "video") &&
      typeof payload.effectType === "string"
    ) {
      e.preventDefault();
      applyEffectToElement(element.id, payload.effectType);
      clearActiveLibraryDragPayload();
      return;
    }
    if (
      payload.source === "transition" &&
      (element.type === "image" || element.type === "video") &&
      typeof payload.transitionType === "string"
    ) {
      e.preventDefault();
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const side = e.clientX - rect.left <= rect.width / 2 ? "start" : "end";
      applyTransitionToElement(element.id, side, {
        type: payload.transitionType,
        duration:
          typeof payload.transitionDuration === "number" &&
          payload.transitionDuration > 0
            ? payload.transitionDuration
            : 1,
      });
      clearActiveLibraryDragPayload();
    }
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
      style: createDefaultCaptionStyle(),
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
      style: createDefaultCaptionStyle(),
    }));
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: [...prev.elements, ...captionElements],
    }));
  }

  async function removeSelectedElements() {
    if (!project) return;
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
        transitionStart: null,
      };
      left.transitionEnd = null;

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
        selectedIds.includes(el.id) ? mergeElementConfig(el, updates) : el,
      ),
    }));
  }

  function updateElement(id: string, updates: Partial<ProjectElement>) {
    applyProjectUpdate((prev) => ({
      ...prev,
      elements: prev.elements.map((el) =>
        el.id === id ? mergeElementConfig(el, updates) : el,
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
    handleClipDragOver,
    handleClipDrop,
    handleDeleteTrack,
    handleImportSrtToTrack,
    handleTrackContextMenu,
    handleTrackDragLeave,
    handleTrackDragOver,
    handleTrackDrop,
    removeSelectedElements,
    snapGuide,
    splitSelectedAtPlayhead,
    trackContextMenu,
    updateElement,
  };
}
