import { Volume2, VolumeX } from "lucide-react";
import PropertySection from "./PropertySection";
import { useI18n } from "../../../i18n";

interface VolumeControlProps {
  value: number;
  muted: boolean;
  onToggleMute: () => void;
  onChange: (value: number) => void;
}

const VolumeControl: React.FC<VolumeControlProps> = ({
  value,
  muted,
  onToggleMute,
  onChange,
}) => {
  const { t } = useI18n();

  return (
    <PropertySection>
      <div className="flex items-center justify-between text-[8px] font-bold uppercase text-slate-400">
        <span>{t("Volume")}</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            className={`inline-flex items-center justify-center transition-colors ${
              muted ? "text-pink-300" : "text-slate-400 hover:text-slate-200"
            }`}
            title={muted ? t("Unmute audio") : t("Mute audio")}
          >
            {muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
          </button>
          <span className="font-mono text-[10px] text-pink-500 min-w-[24px] text-right">
            {muted ? "0%" : `${value}%`}
          </span>
        </div>
      </div>
      <div className="relative w-full">
        <div
          className="pointer-events-none absolute inset-y-0 left-2/3 flex -translate-x-1/2 items-center -mb-[6px] -ml-[3px]"
          aria-hidden="true"
        >
          <span
            className={`h-2 w-px ${
              muted ? "bg-slate-700/70" : "bg-pink-400/90"
            }`}
          />
        </div>
        <input
          type="range"
          spellCheck={false}
          min="0"
          max="150"
          value={value}
          disabled={muted}
          onChange={(e) => onChange(parseInt(e.target.value, 10))}
          className={`h-1 w-full appearance-none rounded-lg accent-pink-500 ${
            muted
              ? "cursor-not-allowed bg-slate-900 opacity-50"
              : "cursor-pointer bg-slate-800"
          }`}
        />
      </div>
    </PropertySection>
  );
};

export default VolumeControl;
