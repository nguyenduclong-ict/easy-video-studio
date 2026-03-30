import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Project,
  ProjectElement,
  ProjectUpdateOptions,
  TimelineTrack,
} from "../types/index";
import type { DragPreviewState, SnapGuideState } from "./aiStudio/appShared";
import {
  getTimelinePixelsPerSecond,
  useTimelineViewportStore,
} from "../stores/timelineViewportStore";
import { getElementTrackKind } from "../utils/timeline";
import { computeTimelineSnap } from "../utils/timelineSnap";

interface InteractionState {
  id?: string;
  type: string;
  initialX?: number;
  initialStart?: number;
  initialEnd?: number;
  initialTrackId?: string;
  initialTrimStart?: number;
  initialTrimEnd?: number;
  groupElements?: ProjectElement[];
}

interface SelectionBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface DragPreview {
  trackId: string | null;
  start: number;
  end: number;
  valid: boolean;
  insertIndex?: number | null;
}

interface UseTimelineOptions {
  applyProjectUpdate: (
    updater: (prev: Project) => Project,
    options?: ProjectUpdateOptions,
  ) => void;
  project: Project | null;
  timelineTracks: TimelineTrack[];
  generateTrackId: () => string;
  currentTime: number;
  tracksContainerRef: React.RefObject<HTMLDivElement | null>;
  selectionBox: SelectionBox | null;
  setSelectionBox: (v: SelectionBox | null) => void;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftElement: React.Dispatch<React.SetStateAction<ProjectElement | null>>;
  setDraftElements: React.Dispatch<
    React.SetStateAction<ProjectElement[] | null>
  >;
  setActiveInteraction: (v: string | null) => void;
  setDragPreview: React.Dispatch<React.SetStateAction<DragPreview | null>>;
  draftElement: ProjectElement | null;
  draftElements: ProjectElement[] | null;
  dragPreview: DragPreviewState | null;
}

export function useTimeline({
  applyProjectUpdate,
  project,
  timelineTracks,
  generateTrackId,
  currentTime,
  tracksContainerRef,
  selectionBox,
  setSelectionBox,
  setSelectedIds,
  setDraftElement,
  setDraftElements,
  setActiveInteraction,
  setDragPreview,
  draftElement,
  draftElements,
  dragPreview,
}: UseTimelineOptions) {
  const MIN_ELEMENT_DURATION = 0.2;
  const interactionRef = useRef<InteractionState | null>(null);
  const isBoxSelecting = useRef(false);
  const selectionBoxRef = useRef<SelectionBox | null>(selectionBox);
  const dragPreviewRef = useRef<DragPreviewState | null>(dragPreview);
  const pixelsPerSecondRef = useRef(
    getTimelinePixelsPerSecond(useTimelineViewportStore.getState().zoom),
  );
  const [snapGuide, setSnapGuide] = useState<SnapGuideState | null>(null);

  useEffect(() => {
    selectionBoxRef.current = selectionBox;
  }, [selectionBox]);

  useEffect(() => {
    dragPreviewRef.current = dragPreview;
  }, [dragPreview]);

  useEffect(() => {
    const unsubscribe = useTimelineViewportStore.subscribe((state) => {
      pixelsPerSecondRef.current = getTimelinePixelsPerSecond(state.zoom);
    });
    return unsubscribe;
  }, []);

  const isTrimmableMedia = useCallback(
    (el: ProjectElement) => el.type === "audio" || el.type === "video",
    [],
  );

  const getMediaSourceDuration = useCallback((el: ProjectElement) => {
    return typeof el.originalDuration === "number" &&
      Number.isFinite(el.originalDuration) &&
      el.originalDuration > 0
      ? el.originalDuration
      : null;
  }, []);

  const normalizeTrimWindow = useCallback(
    (el: ProjectElement) => {
      const sourceDuration = getMediaSourceDuration(el);
      const rawStart =
        typeof el.trimStart === "number" && Number.isFinite(el.trimStart)
          ? el.trimStart
          : 0;
      const start =
        sourceDuration != null
          ? Math.min(
              rawStart,
              Math.max(0, sourceDuration - MIN_ELEMENT_DURATION),
            )
          : rawStart;
      const timelineDuration = Math.max(
        MIN_ELEMENT_DURATION,
        el.end - el.start,
      );
      const endRaw =
        typeof el.trimEnd === "number" && Number.isFinite(el.trimEnd)
          ? el.trimEnd
          : start + timelineDuration;
      const cappedEnd =
        sourceDuration != null ? Math.min(endRaw, sourceDuration) : endRaw;
      const end = Math.max(start + MIN_ELEMENT_DURATION, cappedEnd);
      return { start, end };
    },
    [getMediaSourceDuration],
  );

  const resolveTrackSlotAtPointer = useCallback(
    (clientX: number, clientY: number) => {
      const container = tracksContainerRef.current;
      if (!container) {
        return null;
      }
      const gaps = Array.from(
        container.querySelectorAll<HTMLElement>("[data-track-gap='true']"),
      );
      for (const gap of gaps) {
        const rect = gap.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return {
            type: "gap" as const,
            insertIndex: Number(gap.dataset.insertIndex ?? "0"),
          };
        }
      }
      const rows = Array.from(
        container.querySelectorAll<HTMLElement>("[data-track-row='true']"),
      );
      for (const row of rows) {
        const rect = row.getBoundingClientRect();
        if (
          clientX >= rect.left &&
          clientX <= rect.right &&
          clientY >= rect.top &&
          clientY <= rect.bottom
        ) {
          return {
            type: "track" as const,
            trackId: row.dataset.trackId ?? null,
          };
        }
      }
      return null;
    },
    [tracksContainerRef],
  );

  const getTrackRowMetrics = useCallback(() => {
    const container = tracksContainerRef.current;
    if (!container) {
      return new Map<string, { top: number; bottom: number }>();
    }
    const containerRect = container.getBoundingClientRect();
    const rows = Array.from(
      container.querySelectorAll<HTMLElement>("[data-track-row='true']"),
    );
    return new Map(
      rows.map((row) => {
        const rect = row.getBoundingClientRect();
        const top = rect.top - containerRect.top + container.scrollTop;
        const bottom = rect.bottom - containerRect.top + container.scrollTop;
        return [row.dataset.trackId ?? "", { top, bottom }] as const;
      }),
    );
  }, [tracksContainerRef]);

  const getTrackIndex = useCallback(
    (trackId: string | undefined) =>
      timelineTracks.findIndex((track) => track.id === trackId),
    [timelineTracks],
  );

  const isTrackValidForElement = useCallback(
    (track: TimelineTrack | undefined, element: ProjectElement) => {
      if (!track) {
        return false;
      }
      const elementKind = getElementTrackKind(element);
      return track.kind === null || track.kind === elementKind;
    },
    [],
  );

  const handleInteractionStart = useCallback(
    (e: React.MouseEvent, id: string, type: string, selectedIds: string[]) => {
      e.stopPropagation();
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        setSelectedIds((prev) =>
          prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
        );
      } else if (!selectedIds.includes(id)) {
        setSelectedIds([id]);
      }

      const element = project?.elements.find((el) => el.id === id);
      if (!element) return;
      interactionRef.current = {
        id,
        type,
        initialX: e.clientX,
        initialStart: element.start,
        initialEnd: element.end,
        initialTrackId: element.trackId,
        groupElements:
          type === "move"
            ? (project?.elements ?? []).filter((element) =>
                (selectedIds.includes(id) ? selectedIds : [id]).includes(
                  element.id,
                ),
              )
            : undefined,
        ...(isTrimmableMedia(element)
          ? (() => {
              const sourceWindow = normalizeTrimWindow(element);
              return {
                initialTrimStart: sourceWindow.start,
                initialTrimEnd: sourceWindow.end,
              };
            })()
          : {}),
      };
      if (isTrimmableMedia(element)) {
        const sourceWindow = normalizeTrimWindow(element);
        setDraftElement({
          ...element,
          trimStart: sourceWindow.start,
          trimEnd: sourceWindow.end,
        });
      } else {
        setDraftElement({ ...element });
      }
      setDraftElements(
        type === "move"
          ? ((project?.elements ?? []).filter((element) =>
              (selectedIds.includes(id) ? selectedIds : [id]).includes(
                element.id,
              ),
            ) as ProjectElement[])
          : null,
      );
      setActiveInteraction(type);
    },
    [
      isTrimmableMedia,
      normalizeTrimWindow,
      project?.elements,
      setActiveInteraction,
      setDraftElement,
      setDraftElements,
      setSelectedIds,
    ],
  );

  const handleTimelineMouseDown = useCallback(
    (
      e: React.MouseEvent,
      setSelBox: (v: SelectionBox) => void,
      setSelectedIdsState: React.Dispatch<React.SetStateAction<string[]>>,
    ) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-selection-ignore='true']")) {
        return;
      }
      if (
        target &&
        e.target !== e.currentTarget &&
        !target.closest("[data-timeline-area='true']")
      ) {
        return;
      }
      const rect = tracksContainerRef.current!.getBoundingClientRect();
      const x = e.clientX - rect.left + tracksContainerRef.current!.scrollLeft;
      const y = e.clientY - rect.top + tracksContainerRef.current!.scrollTop;
      isBoxSelecting.current = true;
      const nextSelectionBox = { x1: x, y1: y, x2: x, y2: y };
      selectionBoxRef.current = nextSelectionBox;
      setSelBox(nextSelectionBox);
      if (!e.ctrlKey && !e.metaKey) {
        setSelectedIdsState([]);
      }
    },
    [tracksContainerRef],
  );

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isBoxSelecting.current && selectionBoxRef.current) {
        const rect = tracksContainerRef.current!.getBoundingClientRect();
        const x =
          e.clientX - rect.left + tracksContainerRef.current!.scrollLeft;
        const y = e.clientY - rect.top + tracksContainerRef.current!.scrollTop;
        const nextSelectionBox = { ...selectionBoxRef.current, x2: x, y2: y };
        selectionBoxRef.current = nextSelectionBox;
        setSelectionBox(nextSelectionBox);
        return;
      }
      if (!interactionRef.current) return;

      const {
        id,
        type,
        initialX,
        initialStart,
        initialEnd,
        initialTrackId,
        initialTrimStart,
        initialTrimEnd,
        groupElements,
      } = interactionRef.current;

      const deltaSeconds =
        (e.clientX - (initialX ?? 0)) / pixelsPerSecondRef.current;
      requestAnimationFrame(() => {
        setDraftElement((prev) => {
          if (!prev || prev.id !== id) return null;
          const mediaTrimEnabled = isTrimmableMedia(prev);
          const initialWindowStart =
            typeof initialTrimStart === "number" &&
            Number.isFinite(initialTrimStart)
              ? initialTrimStart
              : 0;
          const initialWindowEnd =
            typeof initialTrimEnd === "number" &&
            Number.isFinite(initialTrimEnd)
              ? initialTrimEnd
              : initialWindowStart +
                Math.max(
                  MIN_ELEMENT_DURATION,
                  (initialEnd ?? 0) - (initialStart ?? 0),
                );

          if (type === "move") {
            const hoveredSlot =
              resolveTrackSlotAtPointer(e.clientX, e.clientY) ?? null;
            const movingGroup =
              groupElements && groupElements.length > 0
                ? groupElements
                : [prev];
            const anchorElement =
              movingGroup.find((element) => element.id === prev.id) ?? prev;
            const trackId =
              hoveredSlot?.type === "track"
                ? (hoveredSlot.trackId ?? initialTrackId ?? "")
                : (initialTrackId ?? "");
            const clipDuration = initialEnd! - initialStart!;
            const minGroupStart = Math.min(
              ...movingGroup.map((element) => element.start),
            );
            const minTimeOffset = -minGroupStart;
            const requestedTimeOffset = Math.max(minTimeOffset, deltaSeconds);
            const proposedStart = initialStart! + requestedTimeOffset;
            const snapResult = computeTimelineSnap({
              operation: "move",
              proposedStart,
              proposedEnd: proposedStart + clipDuration,
              elements: project?.elements ?? [],
              extraTargets: [{ time: currentTime }],
              activeElementId: prev.id,
              currentTrackId: trackId || prev.trackId,
              pixelsPerSecond: pixelsPerSecondRef.current,
              minTime: 0,
            });
            let nextStart = snapResult.snapped
              ? snapResult.snappedTime
              : proposedStart;
            if (nextStart - initialStart! < minTimeOffset) {
              nextStart = initialStart! + minTimeOffset;
            }
            const timeOffset = nextStart - initialStart!;
            const initialAnchorTrackIndex = getTrackIndex(initialTrackId);
            const nextAnchorTrackIndex = getTrackIndex(trackId);
            const trackOffset =
              initialAnchorTrackIndex >= 0 && nextAnchorTrackIndex >= 0
                ? nextAnchorTrackIndex - initialAnchorTrackIndex
                : 0;

            const mappedGroup = movingGroup.map((element) => {
              const sourceTrackIndex = getTrackIndex(element.trackId);
              const nextTrackIndex = sourceTrackIndex + trackOffset;
              const nextTrack = timelineTracks[nextTrackIndex];
              return {
                source: element,
                nextTrack,
                nextTrackIndex,
                nextElement: {
                  ...element,
                  start: element.start + timeOffset,
                  end: element.end + timeOffset,
                  trackId: nextTrack?.id ?? element.trackId,
                },
              };
            });

            const isValidTrack = mappedGroup.every(
              ({ source, nextTrack, nextTrackIndex, nextElement }) =>
                nextTrackIndex >= 0 &&
                nextTrackIndex < timelineTracks.length &&
                nextElement.start >= 0 &&
                isTrackValidForElement(nextTrack, source),
            );

            if (hoveredSlot?.type === "gap") {
              const groupTrackIds = new Set(
                movingGroup.map((element) => element.trackId).filter(Boolean),
              );
              const gapIsValid = groupTrackIds.size === 1;
              setSnapGuide(
                snapResult.snapped && snapResult.guideTime != null && gapIsValid
                  ? { time: snapResult.guideTime, active: true }
                  : null,
              );
              setDragPreview({
                trackId: null,
                insertIndex: hoveredSlot.insertIndex,
                start: nextStart,
                end: nextStart + clipDuration,
                valid: gapIsValid,
              });
              setDraftElements(
                movingGroup.map((element) => ({
                  ...element,
                  start: element.start + timeOffset,
                  end: element.end + timeOffset,
                })),
              );
              return {
                ...prev,
                start: nextStart,
                end: nextStart + clipDuration,
              };
            }

            setSnapGuide(
              snapResult.snapped && snapResult.guideTime != null && isValidTrack
                ? { time: snapResult.guideTime, active: true }
                : null,
            );
            const nextDraft = mappedGroup.find(
              ({ source }) => source.id === anchorElement.id,
            )?.nextElement ?? {
              ...prev,
              start: nextStart,
              end: nextStart + clipDuration,
              trackId: isValidTrack && trackId ? trackId : prev.trackId,
            };
            if (trackId) {
              setDragPreview({
                trackId,
                start: nextStart,
                end: nextStart + clipDuration,
                valid: Boolean(isValidTrack),
                insertIndex: null,
              });
            } else {
              setDragPreview(null);
            }
            setDraftElements(
              isValidTrack
                ? mappedGroup.map(({ nextElement }) => nextElement)
                : movingGroup.map((element) => ({ ...element })),
            );
            return nextDraft;
          }

          if (type === "resize-start") {
            setDragPreview(null);
            const maxStart = prev.end - MIN_ELEMENT_DURATION;
            const requestedStart = Math.max(
              0,
              Math.min(maxStart, initialStart! + deltaSeconds),
            );
            const snapResult = computeTimelineSnap({
              operation: "resize-start",
              proposedStart: requestedStart,
              proposedEnd: prev.end,
              elements: project?.elements ?? [],
              extraTargets: [{ time: currentTime }],
              activeElementId: prev.id,
              currentTrackId: prev.trackId,
              pixelsPerSecond: pixelsPerSecondRef.current,
              minTime: 0,
              maxTime: maxStart,
            });
            const nextStart = snapResult.snapped
              ? snapResult.snappedTime
              : requestedStart;
            setSnapGuide(
              snapResult.snapped && snapResult.guideTime != null
                ? { time: snapResult.guideTime, active: true }
                : null,
            );
            if (mediaTrimEnabled) {
              const snappedShift = nextStart - initialStart!;
              const maxSourceStart = initialWindowEnd - MIN_ELEMENT_DURATION;
              const nextSourceStart = Math.max(
                0,
                Math.min(maxSourceStart, initialWindowStart + snappedShift),
              );
              const appliedShift = nextSourceStart - initialWindowStart;
              const clampedNextStart = Math.max(
                0,
                initialStart! + appliedShift,
              );
              return {
                ...prev,
                start: clampedNextStart,
                trimStart: nextSourceStart,
                trimEnd: initialWindowEnd,
              };
            }
            return {
              ...prev,
              start: nextStart,
            };
          }

          if (type === "resize-end") {
            setDragPreview(null);
            const minEnd = prev.start + MIN_ELEMENT_DURATION;
            const sourceDuration = getMediaSourceDuration(prev);
            const maxEnd =
              mediaTrimEnabled && sourceDuration != null
                ? initialEnd! + (sourceDuration - initialWindowEnd)
                : undefined;
            const requestedEnd = Math.min(
              maxEnd ?? Number.POSITIVE_INFINITY,
              Math.max(minEnd, initialEnd! + deltaSeconds),
            );
            const snapResult = computeTimelineSnap({
              operation: "resize-end",
              proposedStart: prev.start,
              proposedEnd: requestedEnd,
              elements: project?.elements ?? [],
              extraTargets: [{ time: currentTime }],
              activeElementId: prev.id,
              currentTrackId: prev.trackId,
              pixelsPerSecond: pixelsPerSecondRef.current,
              minTime: minEnd,
              maxTime: maxEnd,
            });
            const nextEnd = Math.min(
              maxEnd ?? Number.POSITIVE_INFINITY,
              snapResult.snapped ? snapResult.snappedTime : requestedEnd,
            );
            setSnapGuide(
              snapResult.snapped && snapResult.guideTime != null
                ? { time: snapResult.guideTime, active: true }
                : null,
            );
            if (mediaTrimEnabled) {
              const maxSourceEnd = sourceDuration ?? Number.POSITIVE_INFINITY;
              const nextSourceEnd = Math.max(
                initialWindowStart + MIN_ELEMENT_DURATION,
                Math.min(
                  maxSourceEnd,
                  initialWindowEnd + (nextEnd - initialEnd!),
                ),
              );
              const appliedDelta = nextSourceEnd - initialWindowEnd;
              const clampedNextEnd = Math.max(
                minEnd,
                Math.min(
                  maxEnd ?? Number.POSITIVE_INFINITY,
                  initialEnd! + appliedDelta,
                ),
              );
              return {
                ...prev,
                end: clampedNextEnd,
                trimStart: initialWindowStart,
                trimEnd: nextSourceEnd,
              };
            }
            return {
              ...prev,
              end: nextEnd,
            };
          }

          return prev;
        });
      });
    };

    const handleGlobalMouseUp = () => {
      const currentSelectionBox = selectionBoxRef.current;
      if (isBoxSelecting.current && currentSelectionBox) {
        const xMin = Math.min(currentSelectionBox.x1, currentSelectionBox.x2);
        const xMax = Math.max(currentSelectionBox.x1, currentSelectionBox.x2);
        const yMin = Math.min(currentSelectionBox.y1, currentSelectionBox.y2);
        const yMax = Math.max(currentSelectionBox.y1, currentSelectionBox.y2);
        const trackRowMetrics = getTrackRowMetrics();
        const newlySelected = (project?.elements ?? [])
          .filter((el) => {
            const elXStart = el.start * pixelsPerSecondRef.current;
            const elXEnd = el.end * pixelsPerSecondRef.current;
            const trackMetrics = trackRowMetrics.get(el.trackId ?? "");
            if (!trackMetrics) {
              return false;
            }
            const overlapsX = elXStart < xMax && elXEnd > xMin;
            const overlapsY =
              trackMetrics.top < yMax && trackMetrics.bottom > yMin;
            return overlapsX && overlapsY;
          })
          .map((el) => el.id);
        setSelectedIds((prev) =>
          Array.from(new Set([...prev, ...newlySelected])),
        );
        selectionBoxRef.current = null;
        setSelectionBox(null);
      }
      if (interactionRef.current?.id && draftElement) {
        const { id, type } = interactionRef.current;
        applyProjectUpdate(
          (prev) => {
            if (type === "move" && draftElements && draftElements.length > 0) {
              const previewState = dragPreviewRef.current;
              if (
                previewState?.valid &&
                previewState.insertIndex != null &&
                previewState.insertIndex >= 0
              ) {
                const nextTrackId = generateTrackId();
                const nextTracks = [...(prev.config?.timelineTracks ?? [])];
                nextTracks.splice(previewState.insertIndex, 0, {
                  id: nextTrackId,
                  kind: getElementTrackKind(draftElements[0]!),
                  enabled: true,
                });
                const draftMap = new Map(
                  draftElements.map(
                    (element) =>
                      [
                        element.id,
                        { ...element, trackId: nextTrackId },
                      ] as const,
                  ),
                );
                return {
                  ...prev,
                  config: {
                    ...prev.config,
                    timelineTracks: nextTracks,
                  },
                  elements: prev.elements.map(
                    (el) => draftMap.get(el.id) ?? el,
                  ),
                };
              }
              const draftMap = new Map(
                draftElements.map((element) => [element.id, element] as const),
              );
              return {
                ...prev,
                elements: prev.elements.map((el) => draftMap.get(el.id) ?? el),
              };
            }
            return {
              ...prev,
              elements: prev.elements.map((el) =>
                el.id === id ? draftElement : el,
              ),
            };
          },
          { history: "push" },
        );
      }
      interactionRef.current = null;
      isBoxSelecting.current = false;
      setActiveInteraction(null);
      setDraftElement(null);
      setDraftElements(null);
      setDragPreview(null);
      setSnapGuide(null);
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [
    currentTime,
    applyProjectUpdate,
    project?.elements,
    draftElement,
    draftElements,
    timelineTracks,
    setActiveInteraction,
    setDraftElement,
    setDraftElements,
    setDragPreview,
    setSelectedIds,
    setSelectionBox,
    tracksContainerRef,
    dragPreview,
    generateTrackId,
    resolveTrackSlotAtPointer,
    getTrackRowMetrics,
    getTrackIndex,
    getMediaSourceDuration,
    isTrackValidForElement,
    isTrimmableMedia,
    normalizeTrimWindow,
  ]);

  return {
    interactionRef,
    isBoxSelecting,
    handleInteractionStart,
    handleTimelineMouseDown,
    snapGuide,
  };
}
