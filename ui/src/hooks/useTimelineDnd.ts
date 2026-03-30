import { useCallback, useEffect, useState } from "react";
import type {
  Dispatch,
  DragEvent,
  MouseEvent,
  RefObject,
  SetStateAction,
} from "react";
import { pyApi } from "../api";
import { generateId } from "../constants";
import type {
  ElementTransition,
  Project,
  ProjectAsset,
  ProjectElement,
  ProjectUpdateOptions,
  TimelineTrack,
  TrackKind,
} from "../types";
import { extractFilePaths } from "../utils/dragFiles";
import {
  createTimelineElementFromAsset,
  inferAssetKindFromPath,
} from "../utils/projectAssets";
import { createDefaultCaptionStyle } from "../utils/captions";
import {
  DEFAULT_CAPTION_DURATION,
  DEFAULT_STILL_DURATION,
} from "../utils/timeline";
import {
  cloneEffectClipForPaste,
  createVisualEffectElement,
  isVisualEffectElement,
  isVisualTargetElement,
  type VisualEffectType,
} from "../utils/effects";
import { computeTimelineSnap } from "../utils/timelineSnap";
import { filesToUploads } from "../utils/uploads";
import type { DragPreviewState, SnapGuideState } from "./aiStudio/appShared";
import { useI18n } from "../i18n";
import { useTimelineEditorStore } from "../stores/timelineEditorStore";
import {
  getTimelinePixelsPerSecond,
  useTimelineViewportStore,
} from "../stores/timelineViewportStore";

interface UseTimelineDndOptions {
  activeLibraryDragPayload: Record<string, unknown> | null;
  applyProjectUpdate: (
    updater: (prev: Project) => Project,
    options?: ProjectUpdateOptions,
  ) => void;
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

function cloneProjectElement(element: ProjectElement) {
  return JSON.parse(JSON.stringify(element)) as ProjectElement;
}

function clampTrackInsertIndex(index: number, tracks: TimelineTrack[]) {
  return Math.max(0, Math.min(index, tracks.length));
}

function insertTrackAtIndex(
  tracks: TimelineTrack[],
  track: TimelineTrack,
  insertIndex: number,
) {
  const nextTracks = [...tracks];
  nextTracks.splice(clampTrackInsertIndex(insertIndex, tracks), 0, track);
  return nextTracks;
}

function reorderTrackList(
  tracks: TimelineTrack[],
  trackId: string,
  insertIndex: number,
) {
  const sourceIndex = tracks.findIndex((track) => track.id === trackId);
  if (sourceIndex < 0) {
    return tracks;
  }
  const nextTracks = [...tracks];
  const [movedTrack] = nextTracks.splice(sourceIndex, 1);
  if (!movedTrack) {
    return tracks;
  }
  const clampedInsertIndex = Math.max(
    0,
    Math.min(insertIndex, nextTracks.length),
  );
  const adjustedIndex =
    sourceIndex < clampedInsertIndex
      ? clampedInsertIndex - 1
      : clampedInsertIndex;
  nextTracks.splice(adjustedIndex, 0, movedTrack);
  return nextTracks;
}

const MIN_TIMELINE_ELEMENT_DURATION = 0.2;
const DEFAULT_EFFECT_CLIP_DURATION = 2;

function getOverlapDuration(
  leftStart: number,
  leftEnd: number,
  rightStart: number,
  rightEnd: number,
) {
  return Math.max(
    0,
    Math.min(leftEnd, rightEnd) - Math.max(leftStart, rightStart),
  );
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
  const { t } = useI18n();
  const [snapGuide, setSnapGuide] = useState<SnapGuideState | null>(null);
  const trackContextMenu = useTimelineEditorStore(
    (state) => state.trackContextMenu,
  );
  const setTrackContextMenu = useTimelineEditorStore(
    (state) => state.setTrackContextMenu,
  );
  const copiedElements = useTimelineEditorStore(
    (state) => state.copiedElements,
  );
  const setCopiedElements = useTimelineEditorStore(
    (state) => state.setCopiedElements,
  );
  const pixelsPerSecond = useTimelineViewportStore((state) =>
    getTimelinePixelsPerSecond(state.zoom),
  );

  const getTrackById = useCallback(
    (trackId: string) =>
      timelineTracks.find((track) => track.id === trackId) ?? null,
    [timelineTracks],
  );

  const canDropKindOnTrack = useCallback(
    (kind: Exclude<TrackKind, null>, trackId: string) => {
      const track = getTrackById(trackId);
      if (!track) {
        return false;
      }
      return track.kind === null || track.kind === kind;
    },
    [getTrackById],
  );

  const getDropStartTime = useCallback(
    (clientX: number) => {
      const container = tracksContainerRef.current;
      if (!container) {
        return 0;
      }
      const rect = container.getBoundingClientRect();
      const x = clientX - rect.left + container.scrollLeft;
      return Math.max(0, x / pixelsPerSecond);
    },
    [pixelsPerSecond, tracksContainerRef],
  );

  const getPayloadDuration = useCallback((payload: Record<string, unknown>) => {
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
  }, []);

  const clearTimelineOverlays = useCallback(() => {
    setDragPreview(null);
    setTrackContextMenu(null);
    setSnapGuide(null);
  }, [setDragPreview, setTrackContextMenu]);

  const getSnappedRange = useCallback(
    (
      trackId: string,
      start: number,
      duration: number,
      activeElementId?: string,
    ) => {
      const snapResult = computeTimelineSnap({
        operation: "drop",
        proposedStart: start,
        proposedEnd: start + duration,
        elements: project?.elements ?? [],
        activeElementId,
        currentTrackId: trackId,
        pixelsPerSecond,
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
    },
    [pixelsPerSecond, project?.elements],
  );

  const resolveTrackKindForPayload = useCallback(
    (payload: Record<string, unknown>) => {
      if (payload.kind === "image" || payload.kind === "video") {
        return "visual" as const;
      }
      if (payload.kind === "audio") {
        return "audio" as const;
      }
      if (payload.kind === "effect") {
        return "effect" as const;
      }
      return null;
    },
    [],
  );

  const getNearestTrackIdForInsertIndex = useCallback(
    (insertIndex: number) =>
      timelineTracks[insertIndex - 1]?.id ??
      timelineTracks[insertIndex]?.id ??
      timelineTracks.at(-1)?.id ??
      "",
    [timelineTracks],
  );

  const previewTrackGapDrop = useCallback(
    (
      insertIndex: number,
      start: number,
      durationSeconds: number,
      valid: boolean,
    ) => {
      const snappedRange = getSnappedRange(
        getNearestTrackIdForInsertIndex(insertIndex),
        start,
        durationSeconds,
      );
      setSnapGuide(snappedRange.guide);
      setDragPreview({
        trackId: null,
        insertIndex,
        start: snappedRange.start,
        end: snappedRange.end,
        valid,
      });
    },
    [getNearestTrackIdForInsertIndex, getSnappedRange, setDragPreview],
  );

  const handleTrackDragOver = useCallback(
    (e: DragEvent, trackId: string) => {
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
    },
    [
      canDropKindOnTrack,
      getDragPayload,
      getDropStartTime,
      getPayloadDuration,
      getSnappedRange,
      resolveTrackKindForPayload,
      setDragPreview,
    ],
  );

  const handleTrackDragLeave = useCallback(
    (e: DragEvent, trackId: string) => {
      const nextTarget = e.relatedTarget as Node | null;
      if ((e.currentTarget as HTMLElement).contains(nextTarget)) {
        return;
      }
      setDragPreview((prev) => (prev?.trackId === trackId ? null : prev));
      setSnapGuide(null);
    },
    [setDragPreview],
  );

  const handleTrackGapDragOver = useCallback(
    (e: DragEvent, insertIndex: number) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      const payload = activeLibraryDragPayload ?? getDragPayload(e);
      if (payload) {
        const kind = resolveTrackKindForPayload(payload);
        if (!kind) {
          setDragPreview(null);
          setSnapGuide(null);
          return;
        }
        const start = getDropStartTime(e.clientX);
        previewTrackGapDrop(
          insertIndex,
          start,
          getPayloadDuration(payload),
          true,
        );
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
      const start = getDropStartTime(e.clientX);
      previewTrackGapDrop(insertIndex, start, DEFAULT_STILL_DURATION, true);
    },
    [
      activeLibraryDragPayload,
      getDragPayload,
      getDropStartTime,
      getPayloadDuration,
      previewTrackGapDrop,
      resolveTrackKindForPayload,
      setDragPreview,
    ],
  );

  const handleTrackGapDragLeave = useCallback(
    (e: DragEvent, insertIndex: number) => {
      const nextTarget = e.relatedTarget as Node | null;
      if ((e.currentTarget as HTMLElement).contains(nextTarget)) {
        return;
      }
      setDragPreview((prev) =>
        prev?.insertIndex === insertIndex && prev.trackId == null ? null : prev,
      );
      setSnapGuide(null);
    },
    [setDragPreview],
  );

  const addAssetsFromPaths = useCallback(
    async (paths: string[]) => {
      if (!project || paths.length === 0) {
        return [];
      }
      const imported = await pyApi.addProjectAssets(paths, project);
      if (!imported.success || !imported.data) {
        alert(
          imported.error ?? t("Could not import files into project assets"),
        );
        return [];
      }
      return imported.data;
    },
    [project, t],
  );

  const addAssetsFromFiles = useCallback(
    async (files: File[]) => {
      if (!project || files.length === 0) {
        return [];
      }
      const uploads = await filesToUploads(files);
      const imported = await pyApi.addProjectUploads(uploads, project);
      if (!imported.success || !imported.data) {
        alert(
          imported.error ?? t("Could not upload files into project assets"),
        );
        return [];
      }
      return imported.data;
    },
    [project, t],
  );

  const createElementFromAsset = useCallback(
    (asset: ProjectAsset, trackId: string, start: number) => {
      return createTimelineElementFromAsset(asset, {
        id: generateId("el"),
        start,
        trackId,
        subType: asset.kind === "audio" ? "bgm" : undefined,
      });
    },
    [],
  );

  const resolveEffectTrackId = useCallback(() => {
    const existingEffectTrack = timelineTracks.find(
      (track) => track.kind === "effect",
    );
    if (existingEffectTrack) {
      return existingEffectTrack.id;
    }
    const reusableTrack = timelineTracks.find((track) => track.kind === null);
    if (reusableTrack) {
      return reusableTrack.id;
    }
    return generateId("track");
  }, [timelineTracks]);

  const findVisualTargetAtTime = useCallback(
    (time: number) =>
      (project?.elements ?? [])
        .filter((element) => isVisualTargetElement(element))
        .find((element) => element.start <= time && element.end >= time) ??
      null,
    [project?.elements],
  );

  const handleTrackDrop = useCallback(
    async (e: DragEvent, trackId: string) => {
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
            applyProjectUpdate(
              (prev) => ({
                ...prev,
                assets: mergeProjectAssets(prev, assets),
                elements: [...prev.elements, newElement],
              }),
              { history: "push" },
            );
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
              imported.error ??
                t("Could not import library asset into project"),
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
        applyProjectUpdate(
          (prev) => ({
            ...prev,
            assets: mergeProjectAssets(prev, importedAssets),
            elements: [...prev.elements, newElement],
          }),
          { history: "push" },
        );
        setSelectedIds([newElement.id]);
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }

      if (
        payload.source === "effect" &&
        typeof payload.effectType === "string" &&
        payload.effectType !== "none" &&
        canDropKindOnTrack("effect", trackId)
      ) {
        const targetElement = findVisualTargetAtTime(start);
        const nextTrackId = trackId || resolveEffectTrackId();
        const effectType = payload.effectType as VisualEffectType;
        const nextElement = createVisualEffectElement({
          effectType,
          start: targetElement?.start ?? start,
          end:
            targetElement?.end ??
            Math.max(start + DEFAULT_EFFECT_CLIP_DURATION, start + 0.5),
          trackId: nextTrackId,
          targetElementId: targetElement?.id ?? null,
        });
        applyProjectUpdate(
          (prev) => ({
            ...prev,
            elements: [...prev.elements, nextElement],
            config: {
              ...prev.config,
              timelineTracks: canDropKindOnTrack("effect", trackId)
                ? prev.config?.timelineTracks
                : [
                    ...(prev.config?.timelineTracks ?? []),
                    { id: nextTrackId, kind: "effect", enabled: true },
                  ],
            },
          }),
          { history: "push" },
        );
        setSelectedIds([nextElement.id]);
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }

      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
    },
    [
      activeLibraryDragPayload,
      addAssetsFromFiles,
      addAssetsFromPaths,
      applyProjectUpdate,
      canDropKindOnTrack,
      clearActiveLibraryDragPayload,
      clearTimelineOverlays,
      createElementFromAsset,
      findVisualTargetAtTime,
      getDragPayload,
      getDropStartTime,
      getSnappedRange,
      project,
      resolveEffectTrackId,
      setSelectedIds,
      t,
    ],
  );

  const handleTrackGapDrop = useCallback(
    async (e: DragEvent, insertIndex: number) => {
      e.preventDefault();
      if (!project) {
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
        return;
      }

      const start = getDropStartTime(e.clientX);
      const payload = activeLibraryDragPayload ?? getDragPayload(e);
      let nextSelectedId: string | null = null;

      const commitInsertedTrack = (
        kind: Exclude<TrackKind, null>,
        buildProject: (trackId: string, prev: Project) => Project,
      ) => {
        const nextTrackId = generateId("track");
        applyProjectUpdate(
          (prev) =>
            buildProject(nextTrackId, {
              ...prev,
              config: {
                ...prev.config,
                timelineTracks: insertTrackAtIndex(
                  prev.config?.timelineTracks ?? [],
                  {
                    id: nextTrackId,
                    kind,
                    enabled: true,
                  },
                  insertIndex,
                ),
              },
            }),
          { history: "push" },
        );
        if (nextSelectedId) {
          setSelectedIds([nextSelectedId]);
        }
        clearTimelineOverlays();
        clearActiveLibraryDragPayload();
      };

      if (!payload) {
        const paths = extractFilePaths(e);
        const assets =
          paths.length > 0
            ? await addAssetsFromPaths(paths)
            : await addAssetsFromFiles(Array.from(e.dataTransfer.files ?? []));
        if (assets.length > 0) {
          const first = assets[0]!;
          const trackKind = first.kind === "audio" ? "audio" : "visual";
          const snappedRange = getSnappedRange(
            getNearestTrackIdForInsertIndex(insertIndex),
            start,
            first.duration ?? DEFAULT_STILL_DURATION,
          );
          commitInsertedTrack(trackKind, (nextTrackId, prev) => {
            const newElement = createElementFromAsset(
              first,
              nextTrackId,
              snappedRange.start,
            );
            nextSelectedId = newElement.id;
            return {
              ...prev,
              assets: mergeProjectAssets(prev, assets),
              elements: [...prev.elements, newElement],
            };
          });
          return;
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
              imported.error ??
                t("Could not import library asset into project"),
            );
            clearTimelineOverlays();
            clearActiveLibraryDragPayload();
            return;
          }
          asset = imported.data;
          importedAssets.push(imported.data);
        } else if (typeof payload.assetId === "string") {
          asset = (project.assets ?? []).find(
            (item) => item.id === payload.assetId,
          );
        }

        if (!asset) {
          clearTimelineOverlays();
          clearActiveLibraryDragPayload();
          return;
        }

        const trackKind = asset.kind === "audio" ? "audio" : "visual";
        const snappedRange = getSnappedRange(
          getNearestTrackIdForInsertIndex(insertIndex),
          start,
          asset.duration ?? DEFAULT_STILL_DURATION,
        );
        commitInsertedTrack(trackKind, (nextTrackId, prev) => {
          const newElement = createElementFromAsset(
            asset!,
            nextTrackId,
            snappedRange.start,
          );
          nextSelectedId = newElement.id;
          return {
            ...prev,
            assets: mergeProjectAssets(prev, importedAssets),
            elements: [...prev.elements, newElement],
          };
        });
        return;
      }

      if (
        payload.source === "effect" &&
        typeof payload.effectType === "string" &&
        payload.effectType !== "none"
      ) {
        const targetElement = findVisualTargetAtTime(start);
        const snappedRange = getSnappedRange(
          getNearestTrackIdForInsertIndex(insertIndex),
          targetElement?.start ?? start,
          Math.max(
            (targetElement?.end ?? start + DEFAULT_EFFECT_CLIP_DURATION) -
              (targetElement?.start ?? start),
            0.5,
          ),
        );
        commitInsertedTrack("effect", (nextTrackId, prev) => {
          const nextElement = createVisualEffectElement({
            effectType: payload.effectType as VisualEffectType,
            start: targetElement?.start ?? snappedRange.start,
            end:
              targetElement?.end ??
              Math.max(
                snappedRange.start + DEFAULT_EFFECT_CLIP_DURATION,
                snappedRange.start + 0.5,
              ),
            trackId: nextTrackId,
            targetElementId: targetElement?.id ?? null,
          });
          nextSelectedId = nextElement.id;
          return {
            ...prev,
            elements: [...prev.elements, nextElement],
          };
        });
        return;
      }

      clearTimelineOverlays();
      clearActiveLibraryDragPayload();
    },
    [
      activeLibraryDragPayload,
      addAssetsFromFiles,
      addAssetsFromPaths,
      applyProjectUpdate,
      clearActiveLibraryDragPayload,
      clearTimelineOverlays,
      createElementFromAsset,
      findVisualTargetAtTime,
      getDragPayload,
      getDropStartTime,
      getNearestTrackIdForInsertIndex,
      getSnappedRange,
      project,
      setSelectedIds,
      t,
    ],
  );

  const applyTransitionToElement = useCallback(
    (
      elementId: string,
      side: "start" | "end",
      transition: ElementTransition,
    ) => {
      applyProjectUpdate(
        (prev) => ({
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
                    side === "end"
                      ? transition
                      : (element.transitionEnd ?? null),
                }
              : element,
          ),
        }),
        { history: "push" },
      );
    },
    [applyProjectUpdate],
  );

  const createBoundEffectClip = useCallback(
    (element: ProjectElement, effectType: string) => {
      if (!isVisualTargetElement(element) || effectType === "none") {
        return;
      }
      const nextTrackId = resolveEffectTrackId();
      const nextElement = createVisualEffectElement({
        effectType: effectType as VisualEffectType,
        start: element.start,
        end: element.end,
        trackId: nextTrackId,
        targetElementId: element.id,
      });
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          elements: [...prev.elements, nextElement],
        }),
        { history: "push" },
      );
      setSelectedIds([nextElement.id]);
    },
    [applyProjectUpdate, resolveEffectTrackId, setSelectedIds],
  );

  const handleClipDragOver = useCallback(
    (e: DragEvent, element: ProjectElement) => {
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
    },
    [activeLibraryDragPayload, getDragPayload],
  );

  const handleClipDrop = useCallback(
    (e: DragEvent, element: ProjectElement) => {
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
        createBoundEffectClip(element, payload.effectType);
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
    },
    [
      activeLibraryDragPayload,
      applyTransitionToElement,
      clearActiveLibraryDragPayload,
      createBoundEffectClip,
      getDragPayload,
    ],
  );

  const handleTrackContextMenu = useCallback(
    (e: MouseEvent, trackId: string) => {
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
    },
    [getDropStartTime, getTrackById, setTrackContextMenu],
  );

  const handleDeleteTrack = useCallback(
    (trackId: string) => {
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
      applyProjectUpdate(
        (prev) => {
          const removedVisualIds = new Set(
            prev.elements
              .filter(
                (element) =>
                  element.trackId === trackId && isVisualTargetElement(element),
              )
              .map((element) => element.id),
          );
          return {
            ...prev,
            elements: prev.elements
              .filter((element) => element.trackId !== trackId)
              .map((element) =>
                isVisualEffectElement(element) &&
                typeof element.targetElementId === "string" &&
                removedVisualIds.has(element.targetElementId)
                  ? { ...element, targetElementId: null }
                  : element,
              ),
            config: {
              ...prev.config,
              timelineTracks: (prev.config?.timelineTracks ?? []).filter(
                (track) => track.id !== trackId,
              ),
            },
          };
        },
        { history: "push" },
      );
    },
    [applyProjectUpdate, clearTimelineOverlays, project, setSelectedIds],
  );

  const handleToggleTrackEnabled = useCallback(
    (trackId: string) => {
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          config: {
            ...prev.config,
            timelineTracks: (prev.config?.timelineTracks ?? []).map((track) =>
              track.id === trackId
                ? { ...track, enabled: track.enabled === false }
                : track,
            ),
          },
        }),
        { history: "push" },
      );
    },
    [applyProjectUpdate],
  );

  const handleReorderTrack = useCallback(
    (trackId: string, insertIndex: number) => {
      clearTimelineOverlays();
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          config: {
            ...prev.config,
            timelineTracks: reorderTrackList(
              prev.config?.timelineTracks ?? [],
              trackId,
              insertIndex,
            ),
          },
        }),
        { history: "push" },
      );
    },
    [applyProjectUpdate, clearTimelineOverlays],
  );

  const handleAddCaptionAt = useCallback(
    (trackId: string, time: number) => {
      clearTimelineOverlays();
      const caption: ProjectElement = {
        id: generateId("caption"),
        type: "caption",
        name: t("Caption"),
        text: "",
        start: time,
        end: time + DEFAULT_CAPTION_DURATION,
        trackId,
        style: createDefaultCaptionStyle(),
      };
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          elements: [...prev.elements, caption],
        }),
        { history: "push" },
      );
      setSelectedIds([caption.id]);
    },
    [applyProjectUpdate, clearTimelineOverlays, setSelectedIds, t],
  );

  const handleImportSrtToTrack = useCallback(
    async (trackId: string) => {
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
        name: `${t("Caption")} ${segment.start.toFixed(1)}s`,
        text: segment.text,
        start: segment.start,
        end: segment.end,
        trackId,
        style: createDefaultCaptionStyle(),
      }));
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          elements: [...prev.elements, ...captionElements],
        }),
        { history: "push" },
      );
    },
    [applyProjectUpdate, clearTimelineOverlays, project, t],
  );

  const removeSelectedElements = useCallback(async () => {
    if (!project) return;
    applyProjectUpdate(
      (prev) => {
        const removedVisualIds = new Set(
          prev.elements
            .filter(
              (element) =>
                selectedIds.includes(element.id) &&
                isVisualTargetElement(element),
            )
            .map((element) => element.id),
        );
        return {
          ...prev,
          elements: prev.elements
            .filter((el) => !selectedIds.includes(el.id))
            .map((element) =>
              isVisualEffectElement(element) &&
              typeof element.targetElementId === "string" &&
              removedVisualIds.has(element.targetElementId)
                ? { ...element, targetElementId: null }
                : element,
            ),
        };
      },
      { history: "push" },
    );
    setSelectedIds([]);
  }, [applyProjectUpdate, project, selectedIds, setSelectedIds]);

  const splitSelectedAtPlayhead = useCallback(() => {
    if (!project) return;
    const splitTime = currentTime;
    let didSplit = false;
    const newSelectedIds: string[] = [];
    const nextElements: ProjectElement[] = [];
    const visualSplitMap = new Map<
      string,
      { left: ProjectElement; right: ProjectElement }
    >();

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
      if (isVisualTargetElement(el)) {
        visualSplitMap.set(el.id, { left, right });
      }

      nextElements.push(left, right);
      newSelectedIds.push(right.id);
    }

    if (didSplit) {
      const retargetedElements = nextElements.map((element) => {
        if (
          !isVisualEffectElement(element) ||
          typeof element.targetElementId !== "string"
        ) {
          return element;
        }
        const splitTargets = visualSplitMap.get(element.targetElementId);
        if (!splitTargets) {
          return element;
        }
        const leftOverlap = getOverlapDuration(
          element.start,
          element.end,
          splitTargets.left.start,
          splitTargets.left.end,
        );
        const rightOverlap = getOverlapDuration(
          element.start,
          element.end,
          splitTargets.right.start,
          splitTargets.right.end,
        );
        return {
          ...element,
          targetElementId:
            rightOverlap > leftOverlap
              ? splitTargets.right.id
              : splitTargets.left.id,
        };
      });
      applyProjectUpdate(
        (prev) => ({ ...prev, elements: retargetedElements }),
        {
          history: "push",
        },
      );
      setSelectedIds(newSelectedIds);
    } else {
      alert(t("Playhead must be inside the selected clip to split."));
    }
  }, [
    applyProjectUpdate,
    currentTime,
    project,
    selectedIds,
    setSelectedIds,
    t,
  ]);

  const bulkUpdateElements = useCallback(
    (updates: Partial<ProjectElement>, options?: ProjectUpdateOptions) => {
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          elements: prev.elements.map((el) =>
            selectedIds.includes(el.id) ? mergeElementConfig(el, updates) : el,
          ),
        }),
        options ?? { history: "push" },
      );
    },
    [applyProjectUpdate, selectedIds],
  );

  const updateElement = useCallback(
    (
      id: string,
      updates: Partial<ProjectElement>,
      options?: ProjectUpdateOptions,
    ) => {
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          elements: prev.elements.map((el) =>
            el.id === id ? mergeElementConfig(el, updates) : el,
          ),
        }),
        options ?? { history: "push" },
      );
    },
    [applyProjectUpdate],
  );

  const copySelectedElements = useCallback(() => {
    if (!project) {
      setCopiedElements(null);
      return;
    }
    const elementsToCopy = project.elements
      .filter((element) => selectedIds.includes(element.id))
      .sort((a, b) => a.start - b.start)
      .map(cloneProjectElement);
    setCopiedElements(elementsToCopy.length > 0 ? elementsToCopy : null);
  }, [project, selectedIds, setCopiedElements]);

  const pasteCopiedElements = useCallback(() => {
    if (!project || !copiedElements || copiedElements.length === 0) {
      return;
    }
    const anchorStart = Math.min(
      ...copiedElements.map((element) => element.start),
    );
    const newSelectedIds: string[] = [];
    const pastedElements = copiedElements.map((element) => {
      const nextId = generateId("el");
      const offset = element.start - anchorStart;
      const cloned = cloneProjectElement(element);
      const duration = element.end - element.start;
      const clonedEffect = cloneEffectClipForPaste(cloned);
      const nextElement: ProjectElement = {
        ...(clonedEffect ?? cloned),
        id: clonedEffect?.id ?? nextId,
        start: Math.max(0, currentTime + offset),
        end: Math.max(0, currentTime + offset + duration),
      };
      newSelectedIds.push(nextElement.id);
      return nextElement;
    });
    applyProjectUpdate(
      (prev) => ({
        ...prev,
        elements: [...prev.elements, ...pastedElements],
      }),
      { history: "push" },
    );
    setSelectedIds(newSelectedIds);
  }, [
    applyProjectUpdate,
    copiedElements,
    currentTime,
    project,
    setSelectedIds,
  ]);

  const trimSelectedLeftToPlayhead = useCallback(() => {
    if (!project) {
      return;
    }
    let didTrim = false;
    applyProjectUpdate(
      (prev) => ({
        ...prev,
        elements: prev.elements.map((element) => {
          if (
            !selectedIds.includes(element.id) ||
            currentTime <= element.start + 0.001 ||
            currentTime >= element.end - 0.001
          ) {
            return element;
          }
          if (element.end - currentTime < MIN_TIMELINE_ELEMENT_DURATION) {
            return element;
          }
          didTrim = true;
          if (element.type === "audio" || element.type === "video") {
            const trimStart =
              typeof element.trimStart === "number" &&
              Number.isFinite(element.trimStart)
                ? element.trimStart
                : 0;
            const nextTrimStart = trimStart + (currentTime - element.start);
            return {
              ...element,
              start: currentTime,
              trimStart: nextTrimStart,
            };
          }
          return {
            ...element,
            start: currentTime,
          };
        }),
      }),
      { history: "push" },
    );
    if (!didTrim) {
      alert(t("Playhead must be inside the selected clip to trim."));
    }
  }, [applyProjectUpdate, currentTime, project, selectedIds, t]);

  const trimSelectedRightToPlayhead = useCallback(() => {
    if (!project) {
      return;
    }
    let didTrim = false;
    applyProjectUpdate(
      (prev) => ({
        ...prev,
        elements: prev.elements.map((element) => {
          if (
            !selectedIds.includes(element.id) ||
            currentTime <= element.start + 0.001 ||
            currentTime >= element.end - 0.001
          ) {
            return element;
          }
          if (currentTime - element.start < MIN_TIMELINE_ELEMENT_DURATION) {
            return element;
          }
          didTrim = true;
          if (element.type === "audio" || element.type === "video") {
            const trimStart =
              typeof element.trimStart === "number" &&
              Number.isFinite(element.trimStart)
                ? element.trimStart
                : 0;
            return {
              ...element,
              end: currentTime,
              trimEnd: trimStart + (currentTime - element.start),
            };
          }
          return {
            ...element,
            end: currentTime,
          };
        }),
      }),
      { history: "push" },
    );
    if (!didTrim) {
      alert(t("Playhead must be inside the selected clip to trim."));
    }
  }, [applyProjectUpdate, currentTime, project, selectedIds, t]);

  useEffect(() => {
    if (!trackContextMenu) {
      return;
    }
    const closeMenu = () => setTrackContextMenu(null);
    window.addEventListener("click", closeMenu);
    return () => {
      window.removeEventListener("click", closeMenu);
    };
  }, [setTrackContextMenu, trackContextMenu]);

  return {
    bulkUpdateElements,
    clearTimelineOverlays,
    copySelectedElements,
    handleAddCaptionAt,
    handleClipDragOver,
    handleClipDrop,
    handleDeleteTrack,
    handleImportSrtToTrack,
    handleTrackContextMenu,
    handleTrackDragLeave,
    handleTrackDragOver,
    handleTrackGapDragLeave,
    handleTrackGapDragOver,
    handleTrackGapDrop,
    handleTrackDrop,
    handleReorderTrack,
    handleToggleTrackEnabled,
    pasteCopiedElements,
    removeSelectedElements,
    snapGuide,
    splitSelectedAtPlayhead,
    trackContextMenu,
    trimSelectedLeftToPlayhead,
    trimSelectedRightToPlayhead,
    updateElement,
  };
}
