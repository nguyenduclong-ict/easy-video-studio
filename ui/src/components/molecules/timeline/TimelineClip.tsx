import { memo } from "react";
import { VolumeX } from "lucide-react";

interface TimelineClipProps {
  id: string;
  name?: string;
  text?: string;
  leftPx: number;
  widthPx: number;
  clipToneClass: string;
  isSelected: boolean;
  isDraggingGhost: boolean;
  isMuted: boolean;
  activeInteraction: string | null;
  hasEffect?: boolean;
  hasTransitionStart?: boolean;
  hasTransitionEnd?: boolean;
  onMoveStart: (e: React.MouseEvent) => void;
  onResizeStart: (e: React.MouseEvent) => void;
  onResizeEnd: (e: React.MouseEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

const TimelineClip = memo(
  ({
    name,
    text,
    leftPx,
    widthPx,
    clipToneClass,
    isSelected,
    isDraggingGhost,
    isMuted,
    activeInteraction,
    hasEffect,
    hasTransitionStart,
    hasTransitionEnd,
    onMoveStart,
    onResizeStart,
    onResizeEnd,
    onDragOver,
    onDrop,
  }: TimelineClipProps) => (
    <div
      onMouseDown={onMoveStart}
      onClick={(e) => e.stopPropagation()}
      onDragOver={onDragOver}
      onDrop={onDrop}
      className={`absolute h-7 rounded-lg border-2 flex items-center select-none group/item overflow-visible ${
        isSelected && !isDraggingGhost
          ? "border-white z-30 ring-2 ring-white/10 shadow-2xl"
          : "border-transparent"
      } ${
        isDraggingGhost
          ? "opacity-25 saturate-50"
          : "opacity-80 hover:opacity-100"
      } ${clipToneClass}`}
      style={{
        left: `${leftPx}px`,
        width: `${widthPx}px`,
        cursor:
          activeInteraction === "move" && isSelected ? "grabbing" : "grab",
      }}
    >
      {hasTransitionStart ? (
        <div className="absolute -left-0.5 top-0 bottom-0 w-1.5 bg-emerald-300/80" />
      ) : null}
      {hasTransitionEnd ? (
        <div className="absolute -right-0.5 top-0 bottom-0 w-1.5 bg-emerald-300/80" />
      ) : null}
      {isSelected && !isDraggingGhost ? (
        <>
          <div
            className="absolute left-0 top-0 bottom-0 w-3 -left-1 cursor-ew-resize z-50 flex items-center justify-start pl-1"
            onMouseDown={onResizeStart}
          >
            <div className="w-1 h-3 bg-white rounded-full opacity-60" />
          </div>
          <div
            className="absolute right-0 top-0 bottom-0 w-3 -right-1 cursor-ew-resize z-50 flex items-center justify-end pr-1"
            onMouseDown={onResizeEnd}
          >
            <div className="w-1 h-3 bg-white rounded-full opacity-60" />
          </div>
        </>
      ) : null}
      <div className="w-0.5 h-3 bg-white/30 rounded-full mx-2 flex-shrink-0 pointer-events-none" />
      <div className="flex min-w-0 items-center gap-1 pr-3 pointer-events-none">
        {isMuted ? <VolumeX size={10} className="shrink-0 opacity-80" /> : null}
        {hasEffect ? <span className="text-[7px] opacity-80">FX</span> : null}
        <span className="text-[8px] font-bold truncate">{name || text}</span>
      </div>
    </div>
  ),
);

TimelineClip.displayName = "TimelineClip";

export default TimelineClip;
