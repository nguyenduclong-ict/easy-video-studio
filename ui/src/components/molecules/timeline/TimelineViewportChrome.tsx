import { memo } from "react";
import {
  getTimelinePixelsPerSecond,
  useTimelineViewportStore,
} from "../../../stores/timelineViewportStore";
import TimelineRuler from "./TimelineRuler";

interface TimelineViewportChromeProps {
  currentTime: number;
  onRulerMouseDown: (e: React.MouseEvent) => void;
  tickCount: number;
  tickWidth: number;
  timelineContentWidth: number;
  trackStackHeight: number;
}

function formatClock(seconds: number) {
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${remainingSeconds
    .toString()
    .padStart(2, "0")}`;
}

const TimelineViewportChrome = memo(
  ({
    currentTime,
    onRulerMouseDown,
    tickCount,
    tickWidth,
    timelineContentWidth,
    trackStackHeight,
  }: TimelineViewportChromeProps) => {
    const scrollLeft = useTimelineViewportStore((state) => state.scrollLeft);
    const playheadPreviewTime = useTimelineViewportStore(
      (state) => state.playheadPreviewTime,
    );
    const isDraggingPlayhead = useTimelineViewportStore(
      (state) => state.isDraggingPlayhead,
    );
    const zoom = useTimelineViewportStore((state) => state.zoom);
    const effectiveTime =
      isDraggingPlayhead && playheadPreviewTime != null
        ? playheadPreviewTime
        : currentTime;
    const playheadHeadOffset = 8;
    const playheadX =
      effectiveTime * getTimelinePixelsPerSecond(zoom) - scrollLeft;
    const isPlayheadVisible =
      playheadX >= -playheadHeadOffset &&
      playheadX <= timelineContentWidth + playheadHeadOffset;

    return (
      <>
        <div
          className="relative h-6 overflow-hidden border-b border-slate-800/60 bg-slate-900 shadow-sm"
          onMouseDown={onRulerMouseDown}
          data-selection-ignore="true"
        >
          <div
            className="absolute left-0 top-0 h-full will-change-transform"
            style={{
              transform: `translateX(${-scrollLeft}px)`,
              width: `${timelineContentWidth}px`,
            }}
            data-selection-ignore="true"
          >
            <TimelineRuler
              contentWidth={timelineContentWidth}
              tickCount={tickCount}
              tickWidth={tickWidth}
              formatClock={formatClock}
            />
          </div>
        </div>
        <div
          className="absolute inset-0 overflow-hidden pointer-events-none z-[100] flex flex-col items-center"
          data-testid="playhead"
          style={{
            height: `${trackStackHeight}px`,
            transform: `translateX(${playheadX - playheadHeadOffset}px)`,
            visibility: isPlayheadVisible ? "visible" : "hidden",
            width: "16px",
            minHeight: "215px",
          }}
          data-selection-ignore="true"
        >
          <div className="inset-0 overflow-hidden pointer-events-none">
            <div
              className="left-0 top-0 will-change-transform"
              data-selection-ignore="true"
            >
              <div
                className="w-3 h-4 bg-pink-500 rounded-b-lg shadow-2xl flex items-center justify-center cursor-ew-resize pointer-events-auto"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onRulerMouseDown(e);
                }}
                data-selection-ignore="true"
              >
                <div className="w-[1px] h-2 bg-white/40" />
              </div>
            </div>
          </div>
          <div
            className="w-[1px] bg-pink-500 z-10 pointer-events-none shadow-[0_0_10px_rgba(236,72,153,0.5)] flex-1"
            data-selection-ignore="true"
          />
        </div>
      </>
    );
  },
  (prev, next) =>
    prev.currentTime === next.currentTime &&
    prev.tickCount === next.tickCount &&
    prev.tickWidth === next.tickWidth &&
    prev.timelineContentWidth === next.timelineContentWidth &&
    prev.trackStackHeight === next.trackStackHeight &&
    prev.onRulerMouseDown === next.onRulerMouseDown,
);

TimelineViewportChrome.displayName = "TimelineViewportChrome";

export default TimelineViewportChrome;
