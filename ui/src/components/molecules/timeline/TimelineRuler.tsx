import { memo } from "react";

interface TimelineRulerProps {
  contentWidth: number;
  tickCount: number;
  tickWidth: number;
  formatClock: (seconds: number) => string;
}

const TimelineRuler = memo(
  ({ contentWidth, tickCount, tickWidth, formatClock }: TimelineRulerProps) => (
    <div
      className="flex h-full cursor-crosshair"
      style={{ width: `${contentWidth}px` }}
      data-selection-ignore="true"
    >
      {Array.from({ length: tickCount }).map((_, i) => (
        <div
          key={`tick-${i}`}
          className="flex-none border-r border-slate-800/30 text-[8px] text-slate-600 pl-1.5 pt-1.5 font-mono select-none opacity-60"
          style={{ width: `${tickWidth}px` }}
        >
          {formatClock(i * 5)}
        </div>
      ))}
    </div>
  ),
);

TimelineRuler.displayName = "TimelineRuler";

export default TimelineRuler;
