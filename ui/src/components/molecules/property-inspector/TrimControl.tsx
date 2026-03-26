interface TrimControlProps {
  trimStart: number;
  trimEnd: number;
  sliderMax: number;
  trimStartPercent: number;
  trimEndPercent: number;
  onChange: (
    nextTrimStart: number,
    nextTrimEnd: number,
    options?: { immediate?: boolean; deferCommit?: boolean },
  ) => void;
}

const MIN_TRIM_WINDOW = 0.2;

const TrimControl: React.FC<TrimControlProps> = ({
  trimStart,
  trimEnd,
  sliderMax,
  trimStartPercent,
  trimEndPercent,
  onChange,
}) => (
  <div className="space-y-1">
    <label className="text-[8px] text-slate-600 font-black uppercase tracking-widest ml-1">
      Trim Window
    </label>
    <div className="grid grid-cols-[32px_minmax(0,1fr)_32px] gap-1 items-center">
      <input
        type="number"
        step="0.1"
        min="0"
        value={trimStart.toFixed(1)}
        onChange={(e) => {
          const value = parseFloat(e.target.value);
          if (Number.isFinite(value)) {
            onChange(value, trimEnd);
          }
        }}
        onBlur={() => onChange(trimStart, trimEnd, { immediate: true })}
        className="w-full appearance-none bg-slate-950/60 border border-slate-800 rounded-md px-1 py-1 text-[9px] font-mono text-white outline-none focus:border-pink-500/40 [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <div className="space-y-1">
        <div className="relative my-3">
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-slate-800" />
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2">
            <div
              className="absolute h-1 rounded-full bg-pink-500"
              style={{
                left: `${trimStartPercent}%`,
                width: `${Math.max(trimEndPercent - trimStartPercent, 0)}%`,
              }}
            />
          </div>
          <input
            type="range"
            min="0"
            max={sliderMax}
            step="0.1"
            value={trimStart}
            onChange={(e) =>
              onChange(parseFloat(e.target.value), trimEnd, {
                deferCommit: true,
              })
            }
            onMouseUp={() => onChange(trimStart, trimEnd, { immediate: true })}
            onTouchEnd={() => onChange(trimStart, trimEnd, { immediate: true })}
            className="absolute inset-x-0 top-1/2 z-20 h-1 -translate-y-1/2 appearance-none bg-transparent pointer-events-none accent-transparent [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-runnable-track]:border-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-pink-500 [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(236,72,153,0.18)] [&::-moz-range-track]:bg-transparent [&::-moz-range-track]:border-none [&::-moz-range-progress]:bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-pink-500"
          />
          <input
            type="range"
            min="0"
            max={sliderMax}
            step="0.1"
            value={trimEnd}
            onChange={(e) =>
              onChange(trimStart, parseFloat(e.target.value), {
                deferCommit: true,
              })
            }
            onMouseUp={() => onChange(trimStart, trimEnd, { immediate: true })}
            onTouchEnd={() => onChange(trimStart, trimEnd, { immediate: true })}
            className="absolute inset-x-0 top-1/2 z-30 h-1 -translate-y-1/2 appearance-none bg-transparent pointer-events-none accent-transparent [&::-webkit-slider-runnable-track]:bg-transparent [&::-webkit-slider-runnable-track]:border-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-cyan-400 [&::-webkit-slider-thumb]:shadow-[0_0_0_4px_rgba(34,211,238,0.18)] [&::-moz-range-track]:bg-transparent [&::-moz-range-track]:border-none [&::-moz-range-progress]:bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-cyan-400"
          />
        </div>
        <div className="flex justify-between text-[7px] font-mono text-slate-500 px-1 pt-1">
          <span>0.0s</span>
          <span>
            {Math.max(sliderMax, trimStart + MIN_TRIM_WINDOW).toFixed(1)}s
          </span>
        </div>
      </div>
      <input
        type="number"
        step="0.1"
        min={(trimStart + MIN_TRIM_WINDOW).toFixed(1)}
        value={trimEnd.toFixed(1)}
        onChange={(e) => {
          const value = parseFloat(e.target.value);
          if (Number.isFinite(value)) {
            onChange(trimStart, value);
          }
        }}
        onBlur={() => onChange(trimStart, trimEnd, { immediate: true })}
        className="w-full appearance-none bg-slate-950/60 border border-slate-800 rounded-md px-1 py-1 text-[9px] font-mono text-white outline-none focus:border-pink-500/40 [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </div>
  </div>
);

export default TrimControl;
