interface DualRangeSliderProps {
  min: number;
  max: number;
  step?: number;
  startValue: number;
  endValue: number;
  onStartChange: (value: number) => void;
  onEndChange: (value: number) => void;
  onCommit?: () => void;
  disabled?: boolean;
  startThumbClassName?: string;
  endThumbClassName?: string;
  fillClassName?: string;
}

function toPercent(value: number, min: number, max: number) {
  if (max <= min) {
    return 0;
  }
  return ((value - min) / (max - min)) * 100;
}

const baseSliderClassName =
  "absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 appearance-none bg-transparent pointer-events-none accent-transparent disabled:opacity-50 [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-runnable-track]:border-none [&::-moz-range-track]:bg-transparent [&::-moz-range-track]:border-none [&::-moz-range-progress]:bg-transparent";

const DualRangeSlider: React.FC<DualRangeSliderProps> = ({
  min,
  max,
  step = 1,
  startValue,
  endValue,
  onStartChange,
  onEndChange,
  onCommit,
  disabled = false,
  startThumbClassName = "[&::-webkit-slider-thumb]:bg-pink-500 [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(236,72,153,0.18)] [&::-moz-range-thumb]:bg-pink-500",
  endThumbClassName = "[&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(34,211,238,0.18)] [&::-moz-range-thumb]:bg-cyan-400",
  fillClassName = "bg-pink-500",
}) => {
  const startPercent = toPercent(startValue, min, max);
  const endPercent = toPercent(endValue, min, max);

  return (
    <div className="relative my-3">
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-800" />
      <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2">
        <div
          className={`absolute h-1 rounded-full ${fillClassName}`}
          style={{
            left: `${startPercent}%`,
            width: `${Math.max(endPercent - startPercent, 0)}%`,
          }}
        />
      </div>
      <input
        type="range"
        spellCheck={false}
        min={min}
        max={max}
        step={step}
        value={startValue}
        onChange={(e) => onStartChange(parseFloat(e.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
        disabled={disabled}
        className={`${baseSliderClassName} z-20 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:rounded-full [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 ${startThumbClassName}`}
      />
      <input
        type="range"
        spellCheck={false}
        min={min}
        max={max}
        step={step}
        value={endValue}
        onChange={(e) => onEndChange(parseFloat(e.target.value))}
        onMouseUp={onCommit}
        onTouchEnd={onCommit}
        disabled={disabled}
        className={`${baseSliderClassName} z-30 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:rounded-full [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 ${endThumbClassName}`}
      />
    </div>
  );
};

export default DualRangeSlider;
