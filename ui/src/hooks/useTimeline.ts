import { useCallback, useEffect, useRef } from "react";
import type { ProjectElement, Project } from "../types/index";
import { PIXELS_PER_SECOND, TRACK_HEADER_WIDTH } from "../constants";

interface InteractionState {
  id?: string;
  type: string;
  initialX?: number;
  initialStart?: number;
  initialEnd?: number;
}

interface SelectionBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface UseTimelineOptions {
  project: Project | null;
  duration: number;
  tracksContainerRef: React.RefObject<HTMLDivElement | null>;
  playheadRef: React.RefObject<HTMLDivElement | null>;
  selectionBox: SelectionBox | null;
  setSelectionBox: (v: SelectionBox | null) => void;
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  setDraftElement: React.Dispatch<React.SetStateAction<ProjectElement | null>>;
  setProject: React.Dispatch<React.SetStateAction<Project | null>>;
  setActiveInteraction: (v: any) => void;
  setCurrentTime: (v: number) => void;
  draftElement: ProjectElement | null;
}

export function useTimeline({
  project,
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
  draftElement,
}: UseTimelineOptions) {
  const interactionRef = useRef<InteractionState | null>(null);
  const isDraggingPlayhead = useRef(false);
  const isBoxSelecting = useRef(false);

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
    } else {
      if (!selectedIds.includes(id)) setSelectedIds([id]);
    }
    const element = project?.elements.find((el) => el.id === id);
    if (!element) return;
    interactionRef.current = {
      id,
      type,
      initialX: e.clientX,
      initialStart: element.start,
      initialEnd: element.end,
    };
    setDraftElement({ ...element });
    setActiveInteraction(type);
  }

  function handleTimelineMouseDown(
    e: React.MouseEvent,
    setSelBox: (v: SelectionBox) => void,
    setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>,
  ) {
    if (e.button !== 0) return;
    if (
      e.target !== e.currentTarget &&
      !(e.target as HTMLElement).dataset.timelineArea
    )
      return;
    const rect = tracksContainerRef.current!.getBoundingClientRect();
    const x = e.clientX - rect.left + tracksContainerRef.current!.scrollLeft;
    const y = e.clientY - rect.top + tracksContainerRef.current!.scrollTop;
    isBoxSelecting.current = true;
    setSelBox({ x1: x, y1: y, x2: x, y2: y });
    if (!e.ctrlKey && !e.metaKey) setSelectedIds([]);
  }

  function handleDropOnTimeline(
    e: React.DragEvent,
    trackType: string,
    trackSubType: string | null,
    setProject: React.Dispatch<React.SetStateAction<Project | null>>,
    setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>,
    generateId: (prefix?: string) => string,
  ) {
    e.preventDefault();
    const data = e.dataTransfer.getData("resource");
    if (!data) return;
    const item = JSON.parse(data);
    const rect = tracksContainerRef.current!.getBoundingClientRect();
    const x =
      e.clientX -
      rect.left +
      tracksContainerRef.current!.scrollLeft -
      TRACK_HEADER_WIDTH;
    const startTime = Math.max(0, x / PIXELS_PER_SECOND);

    const newEl = {
      ...item,
      id: generateId("el"),
      start: startTime,
      end: startTime + 5,
      volume: item.type === "audio" ? 100 : 0,
      type: trackType || item.type,
      subType:
        trackSubType || item.subType || (trackType === "audio" ? "bgm" : null),
      fx: "none",
      transitionType: "none",
      transitionDuration: 1.0,
    };
    setProject((prev) =>
      prev ? { ...prev, elements: [...prev.elements, newEl] } : null,
    );
    setSelectedIds([newEl.id]);
  }

  // Global mouse event listeners
  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isBoxSelecting.current && selectionBox) {
        const rect = tracksContainerRef.current!.getBoundingClientRect();
        const x =
          e.clientX - rect.left + tracksContainerRef.current!.scrollLeft;
        const y = e.clientY - rect.top + tracksContainerRef.current!.scrollTop;
        setSelectionBox(
          selectionBox ? { ...selectionBox, x2: x, y2: y } : null,
        );
        return;
      }
      if (isDraggingPlayhead.current) {
        updateTimeFromMouse(e);
        return;
      }
      if (!interactionRef.current) return;

      const { id, type, initialX, initialStart, initialEnd } =
        interactionRef.current!;
      const deltaSeconds = (e.clientX - (initialX ?? 0)) / PIXELS_PER_SECOND;
      requestAnimationFrame(() => {
        setDraftElement((prev) => {
          if (!prev || prev.id !== id) return null;
          if (type === "move") {
            const dur = initialEnd! - initialStart!;
            const newStart = Math.max(0, initialStart! + deltaSeconds);
            return { ...prev, start: newStart, end: newStart + dur };
          }
          if (type === "resize-start")
            return {
              ...prev,
              start: Math.max(
                0,
                Math.min(prev.end - 0.2, initialStart! + deltaSeconds),
              ),
            };
          if (type === "resize-end")
            return {
              ...prev,
              end: Math.max(prev.start + 0.2, initialEnd! + deltaSeconds),
            };
          return prev;
        });
      });
    };

    const handleGlobalMouseUp = () => {
      if (isBoxSelecting.current && selectionBox) {
        const xMin =
          Math.min(selectionBox.x1, selectionBox.x2) - TRACK_HEADER_WIDTH;
        const xMax =
          Math.max(selectionBox.x1, selectionBox.x2) - TRACK_HEADER_WIDTH;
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
        setSelectionBox(null);
      }
      if (interactionRef.current && interactionRef.current.id) {
        const { id } = interactionRef.current;
        if (draftElement) {
          setProject((prev) =>
            prev
              ? {
                  ...prev,
                  elements: prev.elements.map((el) =>
                    el.id === id ? draftElement : el,
                  ),
                }
              : null,
          );
        }
      }
      interactionRef.current = null;
      isDraggingPlayhead.current = false;
      isBoxSelecting.current = false;
      setActiveInteraction(null);
      setDraftElement(null);
    };

    window.addEventListener("mousemove", handleGlobalMouseMove);
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleGlobalMouseMove);
      window.removeEventListener("mouseup", handleGlobalMouseUp);
    };
  }, [
    duration,
    selectionBox,
    project?.elements,
    draftElement,
    setActiveInteraction,
    setCurrentTime,
    setDraftElement,
    setProject,
    setSelectedIds,
    setSelectionBox,
    updateTimeFromMouse,
    tracksContainerRef,
  ]);

  return {
    interactionRef,
    isDraggingPlayhead,
    isBoxSelecting,
    handleRulerMouseDown,
    handleInteractionStart,
    handleTimelineMouseDown,
    handleDropOnTimeline,
    updateTimeFromMouse,
  };
}
