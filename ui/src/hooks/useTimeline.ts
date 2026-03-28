import { useCallback, useEffect, useRef, useState } from "react";
import type { Project, ProjectElement, TimelineTrack } from "../types/index";
import { PIXELS_PER_SECOND } from "../constants";
import type { SnapGuideState } from "./aiStudio/appShared";
import {
  getElementTrackKind,
  normalizeProjectTimeline,
} from "../utils/timeline";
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
  trackId: string;
  start: number;
  end: number;
  valid: boolean;
}

interface DragAvatar {
  x: number;
  y: number;
}

interface UseTimelineOptions {
  project: Project | null;
  timelineTracks: TimelineTrack[];
  duration: number;
  currentTime: number;
  tracksContainerRef: React.RefObject<HTMLDivElement | null>;
  playheadRef: React.RefObject<HTMLDivElement | null>;
  selectionBox: SelectionBox | null;
  setSelectionBox: (v: SelectionBox | null) => void;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftElement: React.Dispatch<React.SetStateAction<ProjectElement | null>>;
  setDraftElements: React.Dispatch<
    React.SetStateAction<ProjectElement[] | null>
  >;
  setProject: React.Dispatch<React.SetStateAction<Project | null>>;
  setActiveInteraction: (v: string | null) => void;
  setCurrentTime: (v: number) => void;
  syncPlayheadPreview?: (v: number) => void;
  setDragPreview: React.Dispatch<React.SetStateAction<DragPreview | null>>;
  setDragAvatar: React.Dispatch<React.SetStateAction<DragAvatar | null>>;
  draftElement: ProjectElement | null;
  draftElements: ProjectElement[] | null;
  generateTrackId: () => string;
}

export function useTimeline({
  project,
  timelineTracks,
  duration,
  currentTime,
  tracksContainerRef,
  playheadRef,
  selectionBox,
  setSelectionBox,
  setSelectedIds,
  setDraftElement,
  setDraftElements,
  setProject,
  setActiveInteraction,
  setCurrentTime,
  syncPlayheadPreview,
  setDragPreview,
  setDragAvatar,
  draftElement,
  draftElements,
  generateTrackId,
}: UseTimelineOptions) {
  const MIN_ELEMENT_DURATION = 0.2;
  const interactionRef = useRef<InteractionState | null>(null);
  const isDraggingPlayhead = useRef(false);
  const isBoxSelecting = useRef(false);
  const selectionBoxRef = useRef<SelectionBox | null>(selectionBox);
  const [snapGuide, setSnapGuide] = useState<SnapGuideState | null>(null);

  useEffect(() => {
    selectionBoxRef.current = selectionBox;
  }, [selectionBox]);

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

  const resolveTrackAtPointer = useCallback(
    (clientX: number, clientY: number) => {
      const container = tracksContainerRef.current;
      if (!container) {
        return null;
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
          return row.dataset.trackId ?? null;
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

  const updateTimeFromMouse = useCallback(
    (e: MouseEvent | React.MouseEvent) => {
      if (!tracksContainerRef.current) return;
      const rect = tracksContainerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left + tracksContainerRef.current.scrollLeft;
      const newTime = Math.max(0, Math.min(duration, x / PIXELS_PER_SECOND));
      if (playheadRef.current) {
        const playheadX = newTime * PIXELS_PER_SECOND;
        playheadRef.current.style.transform = `translateX(${playheadX}px)`;
      }
      syncPlayheadPreview?.(newTime);
      setCurrentTime(newTime);
    },
    [
      duration,
      playheadRef,
      setCurrentTime,
      syncPlayheadPreview,
      tracksContainerRef,
    ],
  );

  const handleRulerMouseDown = useCallback(
    (e: React.MouseEvent) => {
      interactionRef.current = { type: "playhead" };
      isDraggingPlayhead.current = true;
      updateTimeFromMouse(e);
    },
    [updateTimeFromMouse],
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
      if (isDraggingPlayhead.current) {
        setSnapGuide(null);
        updateTimeFromMouse(e);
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

      const deltaSeconds = (e.clientX - (initialX ?? 0)) / PIXELS_PER_SECOND;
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
            setDragAvatar(null);
            const trackId =
              resolveTrackAtPointer(e.clientX, e.clientY) ??
              initialTrackId ??
              "";
            const movingGroup =
              groupElements && groupElements.length > 0
                ? groupElements
                : [prev];
            const anchorElement =
              movingGroup.find((element) => element.id === prev.id) ?? prev;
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
              pixelsPerSecond: PIXELS_PER_SECOND,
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
            setDragAvatar(null);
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
              pixelsPerSecond: PIXELS_PER_SECOND,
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
            setDragAvatar(null);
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
              pixelsPerSecond: PIXELS_PER_SECOND,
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
            const elXStart = el.start * PIXELS_PER_SECOND;
            const elXEnd = el.end * PIXELS_PER_SECOND;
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
        setProject((prev) => {
          if (!prev) {
            return null;
          }
          if (type === "move" && draftElements && draftElements.length > 0) {
            const draftMap = new Map(
              draftElements.map((element) => [element.id, element] as const),
            );
            const updated = {
              ...prev,
              elements: prev.elements.map((el) => draftMap.get(el.id) ?? el),
            };
            return normalizeProjectTimeline(updated, generateTrackId);
          }
          const updated = {
            ...prev,
            elements: prev.elements.map((el) =>
              el.id === id ? draftElement : el,
            ),
          };
          return normalizeProjectTimeline(updated, generateTrackId);
        });
      }
      interactionRef.current = null;
      isDraggingPlayhead.current = false;
      isBoxSelecting.current = false;
      setActiveInteraction(null);
      setDraftElement(null);
      setDraftElements(null);
      setDragPreview(null);
      setDragAvatar(null);
      setSnapGuide(null);
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [
    duration,
    currentTime,
    project?.elements,
    draftElement,
    draftElements,
    timelineTracks,
    setActiveInteraction,
    setCurrentTime,
    setDraftElement,
    setDraftElements,
    setDragPreview,
    setDragAvatar,
    setProject,
    setSelectedIds,
    setSelectionBox,
    updateTimeFromMouse,
    tracksContainerRef,
    resolveTrackAtPointer,
    getTrackRowMetrics,
    getTrackIndex,
    getMediaSourceDuration,
    isTrackValidForElement,
    isTrimmableMedia,
    generateTrackId,
    normalizeTrimWindow,
  ]);

  return {
    interactionRef,
    isDraggingPlayhead,
    isBoxSelecting,
    handleRulerMouseDown,
    handleInteractionStart,
    handleTimelineMouseDown,
    updateTimeFromMouse,
    snapGuide,
  };
}
