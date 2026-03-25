import { Layers } from "lucide-react";

interface TimelineRulerProps {
  tickCount: number;
  tickWidth: number;
  onMouseDown: (e: React.MouseEvent) => void;
  formatClock: (seconds: number) => string;
}

const TimelineRuler: React.FC<TimelineRulerProps> = ({
  tickCount,
  tickWidth,
  onMouseDown,
  formatClock,
}) => (
  <div
    className="h-6 flex border-b border-slate-800/60 bg-slate-900 sticky top-0 z-30 shadow-sm cursor-crosshair"
    onMouseDown={onMouseDown}
    data-selection-ignore="true"
  >
    <div className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex items-center justify-center pointer-events-none">
      <Layers size={12} className="text-slate-700" />
    </div>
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
);

export default TimelineRuler;
