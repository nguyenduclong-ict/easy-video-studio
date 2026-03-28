import { memo, useLayoutEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../utils/cn";

const VIEWPORT_PADDING = 12;

type PopoverPlacement = "bottom-start" | "top-start";

interface PopoverPointAnchor {
  x: number;
  y: number;
}

interface PopoverProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  style?: CSSProperties;
  anchorPoint?: PopoverPointAnchor;
  anchorRect?: DOMRect | null;
  placement?: PopoverPlacement;
  offset?: number;
  zIndex?: number;
}

function getAnchorCoordinates(
  anchorRect: DOMRect | null | undefined,
  anchorPoint: PopoverPointAnchor | undefined,
  placement: PopoverPlacement,
  offset: number,
) {
  if (anchorRect) {
    const left = anchorRect.left;
    if (placement === "top-start") {
      return {
        x: left,
        y: anchorRect.top - offset,
      };
    }
    return {
      x: left,
      y: anchorRect.bottom + offset,
    };
  }

  return anchorPoint ?? { x: 0, y: 0 };
}

const Popover = memo(
  ({
    open,
    children,
    className,
    style,
    anchorPoint,
    anchorRect,
    placement = "bottom-start",
    offset = 8,
    zIndex = 240,
  }: PopoverProps) => {
    const containerRef = useRef<HTMLDivElement | null>(null);

    useLayoutEffect(() => {
      if (!open) {
        return;
      }

      const container = containerRef.current;
      if (!container) {
        return;
      }

      const updatePosition = () => {
        const anchor = getAnchorCoordinates(
          anchorRect,
          anchorPoint,
          placement,
          offset,
        );
        const rect = container.getBoundingClientRect();
        const maxLeft = Math.max(
          VIEWPORT_PADDING,
          window.innerWidth - rect.width - VIEWPORT_PADDING,
        );
        const maxTop = Math.max(
          VIEWPORT_PADDING,
          window.innerHeight - rect.height - VIEWPORT_PADDING,
        );
        const prefersAbove =
          placement !== "top-start" &&
          anchor.y + rect.height > window.innerHeight - VIEWPORT_PADDING;
        const rawTop =
          placement === "top-start" || prefersAbove
            ? anchor.y - rect.height
            : anchor.y;
        container.style.position = "fixed";
        container.style.left = `${Math.min(Math.max(anchor.x, VIEWPORT_PADDING), maxLeft)}px`;
        container.style.top = `${Math.min(Math.max(rawTop, VIEWPORT_PADDING), maxTop)}px`;
        container.style.zIndex = `${zIndex}`;
        container.style.visibility = "visible";
      };

      container.style.visibility = "hidden";
      updatePosition();
      window.addEventListener("resize", updatePosition);
      window.addEventListener("scroll", updatePosition, true);

      return () => {
        window.removeEventListener("resize", updatePosition);
        window.removeEventListener("scroll", updatePosition, true);
      };
    }, [anchorPoint, anchorRect, offset, open, placement, zIndex]);

    if (!open || typeof document === "undefined") {
      return null;
    }

    return createPortal(
      <div
        ref={containerRef}
        className={cn(className)}
        style={{
          position: "fixed",
          visibility: "hidden",
          ...style,
        }}
      >
        {children}
      </div>,
      document.body,
    );
  },
);

Popover.displayName = "Popover";

export default Popover;
