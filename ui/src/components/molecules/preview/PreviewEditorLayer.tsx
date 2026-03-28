import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { ElementStyle, ProjectElement } from "../../../types";
import { useTimelineEditorStore } from "../../../stores/timelineEditorStore";

type LayoutDraft = {
  elementId: string;
  layout: ElementStyle["layout"];
} | null;

type LayoutBox = {
  xPct: number;
  yPct: number;
  widthPct: number;
  heightPct: number;
};

type SnapGuides = {
  verticalPct: number | null;
  horizontalPct: number | null;
};

interface PreviewEditorLayerProps {
  previewStageRef: RefObject<HTMLDivElement | null>;
  captionElement: ProjectElement | null;
  visualElement: ProjectElement | null;
  captionContentRef: RefObject<HTMLDivElement | null>;
  visualContentRef: RefObject<HTMLElement | null>;
  mediaAspectRatio: number | null;
  draftLayout: LayoutDraft;
  setDraftLayout: Dispatch<SetStateAction<LayoutDraft>>;
  onCommitLayout: (elementId: string, layout: ElementStyle["layout"]) => void;
}

interface DragState {
  mode: "drag-caption" | "resize-caption" | "drag-visual" | "resize-visual";
  elementId: string;
  handle?: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
  initialLayout: LayoutBox;
  previewRect: DOMRect;
  pointerStartX: number;
  pointerStartY: number;
  initialAspectRatio: number | null;
  moved: boolean;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

const MIN_LAYOUT_SIZE_PCT = 0.04;
const MAX_LAYOUT_SIZE_PCT = 4;
const SNAP_THRESHOLD_PX = 10;

function toPctBox(rect: DOMRect, previewRect: DOMRect): LayoutBox {
  return {
    xPct: (rect.left - previewRect.left) / Math.max(previewRect.width, 1),
    yPct: (rect.top - previewRect.top) / Math.max(previewRect.height, 1),
    widthPct: rect.width / Math.max(previewRect.width, 1),
    heightPct: rect.height / Math.max(previewRect.height, 1),
  };
}

function createDefaultVisualLayout(
  previewRect: DOMRect,
  mediaAspectRatio: number | null,
): LayoutBox {
  const previewAspect = previewRect.width / Math.max(previewRect.height, 1);
  const aspect =
    mediaAspectRatio && mediaAspectRatio > 0 ? mediaAspectRatio : 1;
  const scale = 0.9;

  let widthPct = scale;
  let heightPct = scale;
  if (aspect > previewAspect) {
    heightPct = clamp((previewAspect / aspect) * scale, 0.16, 1);
  } else {
    widthPct = clamp((aspect / previewAspect) * scale, 0.16, 1);
  }

  return {
    xPct: (1 - widthPct) / 2,
    yPct: (1 - heightPct) / 2,
    widthPct,
    heightPct,
  };
}

function getBoxStyle(layout: LayoutBox) {
  return {
    left: `${layout.xPct * 100}%`,
    top: `${layout.yPct * 100}%`,
    width: `${layout.widthPct * 100}%`,
    height: `${layout.heightPct * 100}%`,
  };
}

function snapAxis(
  startPct: number,
  sizePct: number,
  thresholdPct: number,
): { startPct: number; guidePct: number | null } {
  const centerPct = startPct + sizePct / 2;
  const endPct = startPct + sizePct;
  const candidates = [
    {
      delta: 0 - startPct,
      guidePct: 0,
    },
    {
      delta: 0.5 - centerPct,
      guidePct: 0.5,
    },
    {
      delta: 1 - endPct,
      guidePct: 1,
    },
  ];

  let best = candidates[0];
  for (const candidate of candidates.slice(1)) {
    if (Math.abs(candidate.delta) < Math.abs(best.delta)) {
      best = candidate;
    }
  }

  if (Math.abs(best.delta) <= thresholdPct) {
    return {
      startPct: startPct + best.delta,
      guidePct: best.guidePct,
    };
  }

  return {
    startPct,
    guidePct: null,
  };
}

function snapCornerAxis(
  movingPct: number,
  thresholdPct: number,
): { movingPct: number; guidePct: number | null } {
  const candidates = [0, 0.5, 1];
  let best = candidates[0];
  for (const candidate of candidates.slice(1)) {
    if (Math.abs(candidate - movingPct) < Math.abs(best - movingPct)) {
      best = candidate;
    }
  }

  if (Math.abs(best - movingPct) <= thresholdPct) {
    return {
      movingPct: best,
      guidePct: best,
    };
  }

  return {
    movingPct,
    guidePct: null,
  };
}

function isLeftHandle(handle: NonNullable<DragState["handle"]>) {
  return handle === "w" || handle === "nw" || handle === "sw";
}

function isRightHandle(handle: NonNullable<DragState["handle"]>) {
  return handle === "e" || handle === "ne" || handle === "se";
}

function isTopHandle(handle: NonNullable<DragState["handle"]>) {
  return handle === "n" || handle === "nw" || handle === "ne";
}

function isBottomHandle(handle: NonNullable<DragState["handle"]>) {
  return handle === "s" || handle === "sw" || handle === "se";
}

function getResizeHandleStyle(handle: NonNullable<DragState["handle"]>) {
  if (handle === "n") {
    return {
      left: "50%",
      top: 0,
      transform: "translate(-50%, -50%)",
      cursor: "n-resize",
    } as const;
  }
  if (handle === "s") {
    return {
      left: "50%",
      bottom: 0,
      transform: "translate(-50%, 50%)",
      cursor: "s-resize",
    } as const;
  }
  if (handle === "w") {
    return {
      left: 0,
      top: "50%",
      transform: "translate(-50%, -50%)",
      cursor: "w-resize",
    } as const;
  }
  if (handle === "e") {
    return {
      right: 0,
      top: "50%",
      transform: "translate(50%, -50%)",
      cursor: "e-resize",
    } as const;
  }
  if (handle === "nw") {
    return {
      left: 0,
      top: 0,
      transform: "translate(-50%, -50%)",
      cursor: "nw-resize",
    } as const;
  }
  if (handle === "ne") {
    return {
      right: 0,
      top: 0,
      transform: "translate(50%, -50%)",
      cursor: "ne-resize",
    } as const;
  }
  if (handle === "sw") {
    return {
      left: 0,
      bottom: 0,
      transform: "translate(-50%, 50%)",
      cursor: "sw-resize",
    } as const;
  }
  return {
    right: 0,
    bottom: 0,
    transform: "translate(50%, 50%)",
    cursor: "se-resize",
  } as const;
}

function getResizeHandleClass(
  handle: NonNullable<DragState["handle"]>,
  colorClass: string,
) {
  if (handle === "n" || handle === "s") {
    return `pointer-events-auto absolute z-10 h-1.5 w-6 rounded-md border border-slate-900/60 shadow-sm ${colorClass}`;
  }
  if (handle === "e" || handle === "w") {
    return `pointer-events-auto absolute z-10 h-6 w-1.5 rounded-md border border-slate-900/60 shadow-sm ${colorClass}`;
  }
  return `pointer-events-auto absolute z-10 h-2.5 w-2.5 rounded-md border border-slate-900/60 shadow-sm ${colorClass}`;
}

export default function PreviewEditorLayer({
  previewStageRef,
  captionElement,
  visualElement,
  captionContentRef,
  visualContentRef,
  mediaAspectRatio,
  draftLayout,
  setDraftLayout,
  onCommitLayout,
}: PreviewEditorLayerProps) {
  const selectedIds = useTimelineEditorStore((state) => state.selectedIds);
  const setSelectedIds = useTimelineEditorStore(
    (state) => state.setSelectedIds,
  );
  const setPreviewInteraction = useTimelineEditorStore(
    (state) => state.setPreviewInteraction,
  );
  const [measuredCaptionBox, setMeasuredCaptionBox] =
    useState<LayoutBox | null>(null);
  const [measuredVisualBox, setMeasuredVisualBox] = useState<LayoutBox | null>(
    null,
  );
  const [snapGuides, setSnapGuides] = useState<SnapGuides>({
    verticalPct: null,
    horizontalPct: null,
  });
  const dragStateRef = useRef<DragState | null>(null);
  const draftLayoutRef = useRef<LayoutDraft>(draftLayout);

  useEffect(() => {
    draftLayoutRef.current = draftLayout;
  }, [draftLayout]);

  const isCaptionSelected = Boolean(
    captionElement && selectedIds.includes(captionElement.id),
  );
  const isVisualSelected = Boolean(
    visualElement && selectedIds.includes(visualElement.id),
  );

  useEffect(() => {
    let frameId = 0;

    const measure = () => {
      const previewRect = previewStageRef.current?.getBoundingClientRect();
      if (!previewRect) {
        setMeasuredCaptionBox(null);
        setMeasuredVisualBox(null);
        return;
      }

      const captionRect = captionContentRef.current?.getBoundingClientRect();
      setMeasuredCaptionBox(
        captionRect && captionRect.width > 0 && captionRect.height > 0
          ? toPctBox(captionRect, previewRect)
          : null,
      );

      const visualRect = visualContentRef.current?.getBoundingClientRect();
      setMeasuredVisualBox(
        visualRect && visualRect.width > 0 && visualRect.height > 0
          ? toPctBox(visualRect, previewRect)
          : null,
      );
    };

    frameId = window.requestAnimationFrame(measure);
    const resizeObserver = new ResizeObserver(() => {
      measure();
    });

    if (previewStageRef.current) {
      resizeObserver.observe(previewStageRef.current);
    }
    if (captionContentRef.current) {
      resizeObserver.observe(captionContentRef.current);
    }
    if (visualContentRef.current) {
      resizeObserver.observe(visualContentRef.current);
    }
    window.addEventListener("resize", measure);

    return () => {
      window.cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [
    captionElement?.id,
    captionContentRef,
    draftLayout,
    previewStageRef,
    visualContentRef,
    visualElement?.id,
  ]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const dragState = dragStateRef.current;
      if (!dragState) {
        return;
      }

      const deltaX = event.clientX - dragState.pointerStartX;
      const deltaY = event.clientY - dragState.pointerStartY;
      if (Math.abs(deltaX) > 1 || Math.abs(deltaY) > 1) {
        dragState.moved = true;
      }

      const dxPct = deltaX / Math.max(dragState.previewRect.width, 1);
      const dyPct = deltaY / Math.max(dragState.previewRect.height, 1);
      const thresholdXPct =
        SNAP_THRESHOLD_PX / Math.max(dragState.previewRect.width, 1);
      const thresholdYPct =
        SNAP_THRESHOLD_PX / Math.max(dragState.previewRect.height, 1);

      if (dragState.mode === "drag-caption") {
        const nextX = dragState.initialLayout.xPct + dxPct;
        const nextY = dragState.initialLayout.yPct + dyPct;
        const snappedX = snapAxis(
          nextX,
          dragState.initialLayout.widthPct,
          thresholdXPct,
        );
        const snappedY = snapAxis(
          nextY,
          dragState.initialLayout.heightPct,
          thresholdYPct,
        );
        setSnapGuides({
          verticalPct: snappedX.guidePct,
          horizontalPct: snappedY.guidePct,
        });
        setDraftLayout({
          elementId: dragState.elementId,
          layout: {
            xPct: snappedX.startPct,
            yPct: snappedY.startPct,
            widthPct: dragState.initialLayout.widthPct,
            heightPct: dragState.initialLayout.heightPct,
          },
        });
        return;
      }

      if (dragState.mode === "resize-caption") {
        const handle = dragState.handle ?? "se";
        const anchor = {
          xPct: isLeftHandle(handle)
            ? dragState.initialLayout.xPct + dragState.initialLayout.widthPct
            : dragState.initialLayout.xPct,
          yPct: isTopHandle(handle)
            ? dragState.initialLayout.yPct + dragState.initialLayout.heightPct
            : dragState.initialLayout.yPct,
        };

        const pointerXPct =
          (event.clientX - dragState.previewRect.left) /
          Math.max(dragState.previewRect.width, 1);
        const pointerYPct =
          (event.clientY - dragState.previewRect.top) /
          Math.max(dragState.previewRect.height, 1);
        const snappedXPct = snapCornerAxis(pointerXPct, thresholdXPct);
        const snappedYPct = snapCornerAxis(pointerYPct, thresholdYPct);

        const nextWidthPct =
          isLeftHandle(handle) || isRightHandle(handle)
            ? clamp(
                Math.abs(anchor.xPct - snappedXPct.movingPct),
                MIN_LAYOUT_SIZE_PCT,
                MAX_LAYOUT_SIZE_PCT,
              )
            : dragState.initialLayout.widthPct;
        const nextHeightPct =
          isTopHandle(handle) || isBottomHandle(handle)
            ? clamp(
                Math.abs(anchor.yPct - snappedYPct.movingPct),
                MIN_LAYOUT_SIZE_PCT,
                MAX_LAYOUT_SIZE_PCT,
              )
            : dragState.initialLayout.heightPct;

        const xPct = isLeftHandle(handle)
          ? anchor.xPct - nextWidthPct
          : dragState.initialLayout.xPct;
        const yPct = isTopHandle(handle)
          ? anchor.yPct - nextHeightPct
          : dragState.initialLayout.yPct;

        setSnapGuides({
          verticalPct:
            isLeftHandle(handle) || isRightHandle(handle)
              ? snappedXPct.guidePct
              : null,
          horizontalPct:
            isTopHandle(handle) || isBottomHandle(handle)
              ? snappedYPct.guidePct
              : null,
        });

        setDraftLayout({
          elementId: dragState.elementId,
          layout: {
            xPct,
            yPct,
            widthPct: nextWidthPct,
            heightPct: nextHeightPct,
          },
        });
        return;
      }

      if (dragState.mode === "drag-visual") {
        if (!dragState.moved) {
          return;
        }
        const nextX = dragState.initialLayout.xPct + dxPct;
        const nextY = dragState.initialLayout.yPct + dyPct;
        const snappedX = snapAxis(
          nextX,
          dragState.initialLayout.widthPct,
          thresholdXPct,
        );
        const snappedY = snapAxis(
          nextY,
          dragState.initialLayout.heightPct,
          thresholdYPct,
        );
        setSnapGuides({
          verticalPct: snappedX.guidePct,
          horizontalPct: snappedY.guidePct,
        });
        setDraftLayout({
          elementId: dragState.elementId,
          layout: {
            xPct: snappedX.startPct,
            yPct: snappedY.startPct,
            widthPct: dragState.initialLayout.widthPct,
            heightPct: dragState.initialLayout.heightPct,
          },
        });
        return;
      }

      if (dragState.mode !== "resize-visual") {
        return;
      }

      const handle = dragState.handle ?? "se";
      const anchor = {
        xPct: isLeftHandle(handle)
          ? dragState.initialLayout.xPct + dragState.initialLayout.widthPct
          : dragState.initialLayout.xPct,
        yPct: isTopHandle(handle)
          ? dragState.initialLayout.yPct + dragState.initialLayout.heightPct
          : dragState.initialLayout.yPct,
      };

      const pointerXPct =
        (event.clientX - dragState.previewRect.left) /
        Math.max(dragState.previewRect.width, 1);
      const pointerYPct =
        (event.clientY - dragState.previewRect.top) /
        Math.max(dragState.previewRect.height, 1);
      const snappedXPct = snapCornerAxis(pointerXPct, thresholdXPct);
      const snappedYPct = snapCornerAxis(pointerYPct, thresholdYPct);

      const nextWidthPct =
        isLeftHandle(handle) || isRightHandle(handle)
          ? clamp(
              Math.abs(anchor.xPct - snappedXPct.movingPct),
              MIN_LAYOUT_SIZE_PCT,
              MAX_LAYOUT_SIZE_PCT,
            )
          : dragState.initialLayout.widthPct;
      const nextHeightPct =
        isTopHandle(handle) || isBottomHandle(handle)
          ? clamp(
              Math.abs(anchor.yPct - snappedYPct.movingPct),
              MIN_LAYOUT_SIZE_PCT,
              MAX_LAYOUT_SIZE_PCT,
            )
          : dragState.initialLayout.heightPct;

      let resolvedWidthPct = nextWidthPct;
      let resolvedHeightPct = nextHeightPct;
      if (
        event.shiftKey &&
        dragState.initialAspectRatio &&
        dragState.initialAspectRatio > 0
      ) {
        if (
          nextWidthPct / Math.max(nextHeightPct, MIN_LAYOUT_SIZE_PCT) >
          dragState.initialAspectRatio
        ) {
          resolvedWidthPct = resolvedHeightPct * dragState.initialAspectRatio;
        } else {
          resolvedHeightPct = resolvedWidthPct / dragState.initialAspectRatio;
        }
      }

      const xPct = isLeftHandle(handle)
        ? anchor.xPct - resolvedWidthPct
        : dragState.initialLayout.xPct;
      const yPct = isTopHandle(handle)
        ? anchor.yPct - resolvedHeightPct
        : dragState.initialLayout.yPct;

      setSnapGuides({
        verticalPct:
          isLeftHandle(handle) || isRightHandle(handle)
            ? snappedXPct.guidePct
            : null,
        horizontalPct:
          isTopHandle(handle) || isBottomHandle(handle)
            ? snappedYPct.guidePct
            : null,
      });

      setDraftLayout({
        elementId: dragState.elementId,
        layout: {
          xPct,
          yPct,
          widthPct: resolvedWidthPct,
          heightPct: resolvedHeightPct,
        },
      });
    };

    const handlePointerUp = () => {
      const dragState = dragStateRef.current;
      const nextDraft = draftLayoutRef.current;
      if (
        dragState &&
        dragState.moved &&
        nextDraft &&
        nextDraft.elementId === dragState.elementId &&
        nextDraft.layout
      ) {
        onCommitLayout(dragState.elementId, nextDraft.layout);
      }
      dragStateRef.current = null;
      setSnapGuides({ verticalPct: null, horizontalPct: null });
      setPreviewInteraction(null);
      setDraftLayout(null);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [onCommitLayout, setDraftLayout, setPreviewInteraction]);

  const captionBox = useMemo(() => {
    if (!captionElement) {
      return null;
    }
    if (draftLayout?.elementId === captionElement.id && draftLayout.layout) {
      return {
        xPct: draftLayout.layout.xPct,
        yPct: draftLayout.layout.yPct,
        widthPct:
          draftLayout.layout.widthPct ?? measuredCaptionBox?.widthPct ?? 0.3,
        heightPct:
          draftLayout.layout.heightPct ?? measuredCaptionBox?.heightPct ?? 0.1,
      };
    }
    if (captionElement.style?.layout) {
      return {
        xPct: captionElement.style.layout.xPct,
        yPct: captionElement.style.layout.yPct,
        widthPct:
          captionElement.style.layout.widthPct ??
          measuredCaptionBox?.widthPct ??
          0.3,
        heightPct:
          captionElement.style.layout.heightPct ??
          measuredCaptionBox?.heightPct ??
          0.1,
      };
    }
    return measuredCaptionBox;
  }, [captionElement, draftLayout, measuredCaptionBox]);

  const visualBox = useMemo(() => {
    if (!visualElement) {
      return null;
    }
    if (draftLayout?.elementId === visualElement.id && draftLayout.layout) {
      return {
        xPct: draftLayout.layout.xPct,
        yPct: draftLayout.layout.yPct,
        widthPct: draftLayout.layout.widthPct ?? 1,
        heightPct: draftLayout.layout.heightPct ?? 1,
      };
    }
    if (visualElement.style?.layout) {
      return {
        xPct: visualElement.style.layout.xPct,
        yPct: visualElement.style.layout.yPct,
        widthPct: visualElement.style.layout.widthPct ?? 1,
        heightPct: visualElement.style.layout.heightPct ?? 1,
      };
    }
    return measuredVisualBox;
  }, [draftLayout, measuredVisualBox, visualElement]);

  const startInteraction = (
    event: ReactPointerEvent,
    mode: DragState["mode"],
    element: ProjectElement,
    handle?: DragState["handle"],
  ) => {
    const previewRect = previewStageRef.current?.getBoundingClientRect();
    if (!previewRect) {
      return;
    }

    let initialLayout: LayoutBox | null = null;
    if (element.type === "caption") {
      const measured =
        measuredCaptionBox ??
        (captionContentRef.current
          ? toPctBox(
              captionContentRef.current.getBoundingClientRect(),
              previewRect,
            )
          : null);
      if (!measured) {
        return;
      }
      initialLayout = element.style?.layout
        ? {
            xPct: element.style.layout.xPct,
            yPct: element.style.layout.yPct,
            widthPct: measured.widthPct,
            heightPct: measured.heightPct,
          }
        : measured;
    } else {
      initialLayout = element.style?.layout
        ? {
            xPct: element.style.layout.xPct,
            yPct: element.style.layout.yPct,
            widthPct: element.style.layout.widthPct ?? 1,
            heightPct: element.style.layout.heightPct ?? 1,
          }
        : (measuredVisualBox ??
          createDefaultVisualLayout(previewRect, mediaAspectRatio));
    }

    event.preventDefault();
    event.stopPropagation();
    setSelectedIds([element.id]);
    setSnapGuides({ verticalPct: null, horizontalPct: null });
    setPreviewInteraction({ mode, elementId: element.id, handle });
    dragStateRef.current = {
      mode,
      elementId: element.id,
      handle,
      initialLayout,
      previewRect,
      pointerStartX: event.clientX,
      pointerStartY: event.clientY,
      initialAspectRatio:
        element.type === "caption"
          ? null
          : initialLayout.widthPct / Math.max(initialLayout.heightPct, 0.0001),
      moved: false,
    };
    if (mode === "resize-caption" || mode === "resize-visual") {
      setDraftLayout({
        elementId: element.id,
        layout: initialLayout,
      });
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40"
      onPointerDown={(event) => {
        if (event.target !== event.currentTarget) {
          return;
        }
        dragStateRef.current = null;
        setSnapGuides({ verticalPct: null, horizontalPct: null });
        setPreviewInteraction(null);
        setDraftLayout(null);
        setSelectedIds([]);
      }}
    >
      {snapGuides.verticalPct != null ? (
        <div
          className="pointer-events-none absolute inset-y-0 w-px bg-cyan-300/90 shadow-[0_0_0_1px_rgba(34,211,238,0.18)]"
          style={{ left: `${snapGuides.verticalPct * 100}%` }}
        />
      ) : null}

      {snapGuides.horizontalPct != null ? (
        <div
          className="pointer-events-none absolute inset-x-0 h-px bg-cyan-300/90 shadow-[0_0_0_1px_rgba(34,211,238,0.18)]"
          style={{ top: `${snapGuides.horizontalPct * 100}%` }}
        />
      ) : null}

      {visualBox ? (
        <div
          className="pointer-events-auto absolute"
          style={getBoxStyle(visualBox)}
          onPointerDown={(event) =>
            visualElement &&
            startInteraction(event, "drag-visual", visualElement)
          }
        >
          {isVisualSelected ? (
            <>
              <div className="pointer-events-none absolute inset-0 border border-cyan-400/80 shadow-[0_0_0_1px_rgba(34,211,238,0.35)]" />
              {(["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const).map(
                (handle) => (
                  <button
                    key={handle}
                    type="button"
                    className={getResizeHandleClass(handle, "bg-cyan-300")}
                    style={getResizeHandleStyle(handle)}
                    onPointerDown={(event) =>
                      visualElement &&
                      startInteraction(
                        event,
                        "resize-visual",
                        visualElement,
                        handle,
                      )
                    }
                  />
                ),
              )}
            </>
          ) : null}
        </div>
      ) : null}

      {captionBox ? (
        <div
          className="pointer-events-auto absolute"
          style={getBoxStyle(captionBox)}
          onPointerDown={(event) =>
            captionElement &&
            startInteraction(event, "drag-caption", captionElement)
          }
        >
          {isCaptionSelected ? (
            <>
              <div className="pointer-events-none absolute inset-0 border border-fuchsia-400/80 shadow-[0_0_0_1px_rgba(217,70,239,0.35)]" />
              {(["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const).map(
                (handle) => (
                  <button
                    key={handle}
                    type="button"
                    className={getResizeHandleClass(handle, "bg-fuchsia-300")}
                    style={getResizeHandleStyle(handle)}
                    onPointerDown={(event) =>
                      captionElement &&
                      startInteraction(
                        event,
                        "resize-caption",
                        captionElement,
                        handle,
                      )
                    }
                  />
                ),
              )}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
