import { useCallback, useEffect, useRef } from "react";
import type { Project, ProjectElement, TimelineTrack } from "../types/index";
import { PIXELS_PER_SECOND, TRACK_HEADER_WIDTH } from "../constants";
import {
  getElementTrackKind,
  normalizeProjectTimeline,
} from "../utils/timeline";

interface InteractionState {
  id?: string;
  type: string;
  initialX?: number;
  initialStart?: number;
  initialEnd?: number;
  initialTrackId?: string;
  initialTrimStart?: number;
  initialTrimEnd?: number;
  pointerOffsetX?: number;
  pointerOffsetY?: number;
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
  tracksContainerRef: React.RefObject<HTMLDivElement | null>;
  playheadRef: React.RefObject<HTMLDivElement | null>;
  selectionBox: SelectionBox | null;
  setSelectionBox: (v: SelectionBox | null) => void;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftElement: React.Dispatch<React.SetStateAction<ProjectElement | null>>;
  setProject: React.Dispatch<React.SetStateAction<Project | null>>;
  setActiveInteraction: (v: string | null) => void;
  setCurrentTime: (v: number) => void;
  setDragPreview: React.Dispatch<React.SetStateAction<DragPreview | null>>;
  setDragAvatar: React.Dispatch<React.SetStateAction<DragAvatar | null>>;
  draftElement: ProjectElement | null;
  generateTrackId: () => string;
}

export function useTimeline({
  project,
  timelineTracks,
  duration,
  tracksContainerRef,
  playheadRef,
  selectionBox,
  setSelectionBox,
  setSelectedIds,
  setDraftElement,
  setProject,
  setActiveInteraction,
  setCurrentTime,
  setDragPreview,
  setDragAvatar,
  draftElement,
  generateTrackId,
}: UseTimelineOptions) {
  const MIN_ELEMENT_DURATION = 0.2;
  const interactionRef = useRef<InteractionState | null>(null);
  const isDraggingPlayhead = useRef(false);
  const isBoxSelecting = useRef(false);
  const selectionBoxRef = useRef<SelectionBox | null>(selectionBox);

  useEffect(() => {
    selectionBoxRef.current = selectionBox;
  }, [selectionBox]);

  const isTrimmableMedia = (el: ProjectElement) =>
    el.type === "audio" || el.type === "video";

  const normalizeTrimWindow = (el: ProjectElement) => {
    const start =
      typeof el.trimStart === "number" && Number.isFinite(el.trimStart)
        ? el.trimStart
        : 0;
    const timelineDuration = Math.max(MIN_ELEMENT_DURATION, el.end - el.start);
    const endRaw =
      typeof el.trimEnd === "number" && Number.isFinite(el.trimEnd)
        ? el.trimEnd
        : start + timelineDuration;
    const end = Math.max(start + MIN_ELEMENT_DURATION, endRaw);
    return { start, end };
  };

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

  const updateTimeFromMouse = useCallback(
    (e: MouseEvent | React.MouseEvent) => {
      if (!tracksContainerRef.current) return;
      const rect = tracksContainerRef.current.getBoundingClientRect();
      const x =
        e.clientX -
        rect.left +
        tracksContainerRef.current.scrollLeft -
        TRACK_HEADER_WIDTH;
      const newTime = Math.max(0, Math.min(duration, x / PIXELS_PER_SECOND));
      if (playheadRef.current) {
        const playheadX = TRACK_HEADER_WIDTH + newTime * PIXELS_PER_SECOND;
        playheadRef.current.style.transform = `translateX(${playheadX}px)`;
      }
      setCurrentTime(newTime);
    },
    [duration, setCurrentTime, playheadRef, tracksContainerRef],
  );

  function handleRulerMouseDown(e: React.MouseEvent) {
    interactionRef.current = { type: "playhead" };
    isDraggingPlayhead.current = true;
    updateTimeFromMouse(e);
  }

  function handleInteractionStart(
    e: React.MouseEvent,
    id: string,
    type: string,
    selectedIds: string[],
  ) {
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
      pointerOffsetX: e.clientX - e.currentTarget.getBoundingClientRect().left,
      pointerOffsetY: e.clientY - e.currentTarget.getBoundingClientRect().top,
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
    setActiveInteraction(type);
  }

  function handleTimelineMouseDown(
    e: React.MouseEvent,
    setSelBox: (v: SelectionBox) => void,
    setSelectedIdsState: React.Dispatch<React.SetStateAction<string[]>>,
  ) {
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
  }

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
        pointerOffsetX,
        pointerOffsetY,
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
            setDragAvatar({
              x: e.clientX - (pointerOffsetX ?? 0),
              y: e.clientY - (pointerOffsetY ?? 0),
            });
            const trackId =
              resolveTrackAtPointer(e.clientX, e.clientY) ??
              initialTrackId ??
              "";
            const targetTrack = timelineTracks.find(
              (item) => item.id === trackId,
            );
            const elementKind = getElementTrackKind(prev);
            const isValidTrack =
              Boolean(targetTrack) &&
              (targetTrack?.kind === null || targetTrack?.kind === elementKind);
            const clipDuration = initialEnd! - initialStart!;
            const nextStart = Math.max(0, initialStart! + deltaSeconds);
            const nextDraft = {
              ...prev,
              start: nextStart,
              end: nextStart + clipDuration,
              trackId: isValidTrack && trackId ? trackId : prev.trackId,
            };
            if (trackId) {
              setDragPreview({
                trackId,
                start: nextDraft.start,
                end: nextDraft.end,
                valid: Boolean(isValidTrack),
              });
            } else {
              setDragPreview(null);
            }
            return nextDraft;
          }

          if (type === "resize-start") {
            setDragPreview(null);
            setDragAvatar(null);
            if (mediaTrimEnabled) {
              const requestedStart = Math.max(
                0,
                Math.min(
                  prev.end - MIN_ELEMENT_DURATION,
                  initialStart! + deltaSeconds,
                ),
              );
              const requestedShift = requestedStart - initialStart!;
              const maxSourceStart = initialWindowEnd - MIN_ELEMENT_DURATION;
              const nextSourceStart = Math.max(
                0,
                Math.min(maxSourceStart, initialWindowStart + requestedShift),
              );
              const appliedShift = nextSourceStart - initialWindowStart;
              const nextStart = Math.max(0, initialStart! + appliedShift);
              return {
                ...prev,
                start: nextStart,
                trimStart: nextSourceStart,
                trimEnd: initialWindowEnd,
              };
            }
            return {
              ...prev,
              start: Math.max(
                0,
                Math.min(
                  prev.end - MIN_ELEMENT_DURATION,
                  initialStart! + deltaSeconds,
                ),
              ),
            };
          }

          if (type === "resize-end") {
            setDragPreview(null);
            setDragAvatar(null);
            if (mediaTrimEnabled) {
              const requestedEnd = Math.max(
                prev.start + MIN_ELEMENT_DURATION,
                initialEnd! + deltaSeconds,
              );
              const requestedDelta = requestedEnd - initialEnd!;
              const nextSourceEnd = Math.max(
                initialWindowStart + MIN_ELEMENT_DURATION,
                initialWindowEnd + requestedDelta,
              );
              const appliedDelta = nextSourceEnd - initialWindowEnd;
              const nextEnd = Math.max(
                prev.start + MIN_ELEMENT_DURATION,
                initialEnd! + appliedDelta,
              );
              return {
                ...prev,
                end: nextEnd,
                trimStart: initialWindowStart,
                trimEnd: nextSourceEnd,
              };
            }
            return {
              ...prev,
              end: Math.max(
                prev.start + MIN_ELEMENT_DURATION,
                initialEnd! + deltaSeconds,
              ),
            };
          }

          return prev;
        });
      });
    };

    const handleGlobalMouseUp = () => {
      const currentSelectionBox = selectionBoxRef.current;
      if (isBoxSelecting.current && currentSelectionBox) {
        const xMin =
          Math.min(currentSelectionBox.x1, currentSelectionBox.x2) -
          TRACK_HEADER_WIDTH;
        const xMax =
          Math.max(currentSelectionBox.x1, currentSelectionBox.x2) -
          TRACK_HEADER_WIDTH;
        const newlySelected = (project?.elements ?? [])
          .filter((el) => {
            const elXStart = el.start * PIXELS_PER_SECOND;
            const elXEnd = el.end * PIXELS_PER_SECOND;
            return elXStart < xMax && elXEnd > xMin;
          })
          .map((el) => el.id);
        setSelectedIds((prev) =>
          Array.from(new Set([...prev, ...newlySelected])),
        );
        selectionBoxRef.current = null;
        setSelectionBox(null);
      }
      if (interactionRef.current?.id && draftElement) {
        const { id } = interactionRef.current;
        setProject((prev) => {
          if (!prev) {
            return null;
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
      setDragPreview(null);
      setDragAvatar(null);
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [
    duration,
    project?.elements,
    draftElement,
    timelineTracks,
    setActiveInteraction,
    setCurrentTime,
    setDraftElement,
    setDragPreview,
    setDragAvatar,
    setProject,
    setSelectedIds,
    setSelectionBox,
    updateTimeFromMouse,
    tracksContainerRef,
    resolveTrackAtPointer,
    generateTrackId,
  ]);

  return {
    interactionRef,
    isDraggingPlayhead,
    isBoxSelecting,
    handleRulerMouseDown,
    handleInteractionStart,
    handleTimelineMouseDown,
    updateTimeFromMouse,
  };
}
