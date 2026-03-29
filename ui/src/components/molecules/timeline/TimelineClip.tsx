import { memo } from "react";
import { MessageSquareText, Sparkles, Volume2, VolumeX } from "lucide-react";
import type { ProjectElement } from "../../../types";

interface TimelineClipProps {
  id: string;
  label?: string;
  type: ProjectElement["type"];
  durationLabel?: string;
  leftPx: number;
  widthPx: number;
  topPx: number;
  heightPx: number;
  clipToneClass: string;
  thumbnailSrc?: string;
  isSelected: boolean;
  isDraggingGhost: boolean;
  isMuted: boolean;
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
    label,
    type,
    durationLabel,
    leftPx,
    widthPx,
    topPx,
    heightPx,
    clipToneClass,
    thumbnailSrc,
    isSelected,
    isDraggingGhost,
    isMuted,
    hasEffect,
    hasTransitionStart,
    hasTransitionEnd,
    onMoveStart,
    onResizeStart,
    onResizeEnd,
    onDragOver,
    onDrop,
  }: TimelineClipProps) => {
    const isVisualClip = type === "image" || type === "video";
    const isImageClip = type === "image";
    const startIcon =
      type === "audio" ? (
        isMuted ? (
          <VolumeX size={10} className="shrink-0 opacity-85" />
        ) : (
          <Volume2 size={10} className="shrink-0 opacity-85" />
        )
      ) : type === "caption" ? (
        <MessageSquareText size={10} className="shrink-0 opacity-85" />
      ) : type === "effect" ? (
        <Sparkles size={10} className="shrink-0 opacity-85" />
      ) : null;

    return (
      <div
        onMouseDown={onMoveStart}
        onClick={(e) => e.stopPropagation()}
        onDragOver={onDragOver}
        onDrop={onDrop}
        className={`absolute rounded-md border select-none group/item overflow-hidden ${
          isSelected && !isDraggingGhost
            ? "border-white z-30 ring-1 ring-white/10 shadow-xl"
            : "border-transparent"
        } ${
          isDraggingGhost
            ? "opacity-25 saturate-50"
            : "opacity-90 hover:opacity-100"
        } ${clipToneClass}`}
        style={{
          left: `${leftPx}px`,
          top: `${topPx}px`,
          width: `${widthPx}px`,
          height: `${heightPx}px`,
          cursor: "default",
        }}
      >
        {hasTransitionStart ? (
          <div className="absolute -left-0.5 top-0 bottom-0 w-1.5 rounded-l-md bg-emerald-300/80" />
        ) : null}
        {hasTransitionEnd ? (
          <div className="absolute -right-0.5 top-0 bottom-0 w-1.5 rounded-r-md bg-emerald-300/80" />
        ) : null}
        {isSelected && !isDraggingGhost ? (
          <>
            <div
              className="absolute top-0 bottom-0 left-0 -translate-x-[5px] w-2 cursor-ew-resize z-50 flex items-center justify-center"
              onMouseDown={onResizeStart}
            >
              <div className="w-1 h-4 bg-white rounded-full opacity-70" />
            </div>
            <div
              className="absolute top-0 bottom-0 right-0 translate-x-[5px] w-2 cursor-ew-resize z-50 flex items-center justify-center"
              onMouseDown={onResizeEnd}
            >
              <div className="w-1 h-4 bg-white rounded-full opacity-70" />
            </div>
          </>
        ) : null}

        {isVisualClip ? (
          <>
            {isImageClip ? (
              <>
                <div className="absolute inset-x-0 top-0 flex h-5 items-center gap-1 border-b border-white/10 bg-teal-950 px-1.5 pointer-events-none">
                  <span className="truncate text-[8px] font-semibold text-white/95">
                    {label}
                  </span>
                  <span className="shrink-0 text-[8px] font-medium text-white/80">
                    |
                  </span>
                  <span className="shrink-0 text-[8px] font-medium text-white/85">
                    {durationLabel}
                  </span>
                </div>
                {thumbnailSrc ? (
                  <div
                    className="absolute inset-x-0 top-5 bottom-3 opacity-85"
                    style={{
                      backgroundImage: `url("${thumbnailSrc}")`,
                      backgroundRepeat: "repeat-x",
                      backgroundPosition: "center",
                      backgroundSize: "56px",
                    }}
                  />
                ) : (
                  <div className="absolute inset-x-0 top-5 bottom-3 bg-gradient-to-br from-slate-300/10 via-transparent to-black/30" />
                )}
                <div className="absolute inset-x-0 top-5 bottom-3 bg-gradient-to-b from-black/10 via-transparent to-black/20" />
                <div className="absolute inset-x-0 bottom-0 h-3 border-t border-white/10 bg-teal-950 pointer-events-none" />
              </>
            ) : thumbnailSrc ? (
              type === "video" ? (
                <div
                  className="absolute inset-0 rounded-[5px] opacity-85"
                  style={{
                    backgroundImage: `url("${thumbnailSrc}")`,
                    backgroundRepeat: "repeat-x",
                    backgroundPosition: "center",
                    backgroundSize: "56px",
                  }}
                />
              ) : (
                <div
                  className="absolute inset-0 rounded-[5px] opacity-85"
                  style={{
                    backgroundImage: `url("${thumbnailSrc}")`,
                    backgroundRepeat: "repeat-x",
                    backgroundPosition: "center",
                    backgroundSize: "56px",
                  }}
                />
              )
            ) : (
              <div className="absolute inset-0 rounded-[5px] bg-gradient-to-br from-slate-300/10 via-transparent to-black/30" />
            )}
            {isImageClip ? null : (
              <>
                <div className="absolute inset-0 rounded-[5px] bg-gradient-to-b from-black/45 via-black/10 to-black/45" />
                <div className="absolute inset-x-0 top-0 flex items-center gap-1 border-b border-white/10 bg-black/25 px-1.5 py-0.5 pointer-events-none">
                  {hasEffect ? (
                    <span className="rounded-sm bg-black/35 px-1 py-0.5 text-[7px] font-semibold tracking-[0.12em] text-white/90">
                      FX
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate text-[9px] font-semibold text-white/95">
                    {label}
                  </span>
                </div>
              </>
            )}
          </>
        ) : (
          <div className="flex h-full items-center px-1">
            <div className="flex min-w-0 items-center gap-1 py-0.5 pointer-events-none">
              {startIcon}
              {hasEffect ? (
                <span className="text-[7px] opacity-80">FX</span>
              ) : null}
              <span className="text-[8px] truncate">{label}</span>
              {type === "audio" && durationLabel ? (
                <span className="shrink-0 text-[7px] font-medium text-white/70">
                  {durationLabel}
                </span>
              ) : null}
            </div>
          </div>
        )}
      </div>
    );
  },
);

TimelineClip.displayName = "TimelineClip";

export default TimelineClip;
