import { DualRangeSlider } from "../../atoms";
import { useI18n } from "../../../i18n";

interface TrimControlProps {
  trimStart: number;
  trimEnd: number;
  sliderMax: number;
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
  onChange,
}) => {
  const { t } = useI18n();

  return (
    <div className="space-y-1">
      <label className="text-[8px] text-slate-600 font-black uppercase tracking-widest ml-1">
        {t("Trim Window")}
      </label>
      <div className="grid grid-cols-[32px_minmax(0,1fr)_32px] gap-1 items-center">
        <input
          type="number"
          spellCheck={false}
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
          <DualRangeSlider
            min={0}
            max={sliderMax}
            step={0.1}
            startValue={trimStart}
            endValue={trimEnd}
            onStartChange={(value) =>
              onChange(value, trimEnd, { deferCommit: true })
            }
            onEndChange={(value) =>
              onChange(trimStart, value, { deferCommit: true })
            }
            onCommit={() => onChange(trimStart, trimEnd, { immediate: true })}
            fillClassName="bg-pink-500"
          />
          <div className="flex justify-between text-[7px] font-mono text-slate-500 px-1 pt-1">
            <span>0.0s</span>
            <span>
              {Math.max(sliderMax, trimStart + MIN_TRIM_WINDOW).toFixed(1)}s
            </span>
          </div>
        </div>
        <input
          type="number"
          spellCheck={false}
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
};

export default TrimControl;
