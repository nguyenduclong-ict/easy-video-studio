import { memo } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useI18n } from "../../../i18n";

interface TrackHeaderProps {
  title: string;
  colorClass: string;
  Icon: LucideIcon;
  enabled: boolean;
  heightPx?: number;
  onToggleEnabled: () => void;
}

const TrackHeader = memo(
  ({
    title,
    colorClass,
    Icon,
    enabled,
    heightPx = 36,
    onToggleEnabled,
  }: TrackHeaderProps) => {
    const { t } = useI18n();
    const compact = heightPx <= 40;

    return (
      <div
        className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex items-center px-1.5 gap-1 shadow-lg"
        style={{ height: `${heightPx}px` }}
      >
        <div
          className={`${colorClass} rounded ${
            compact ? "p-1 scale-75" : "p-1.25"
          }`}
        >
          <Icon size={compact ? 12 : 14} />
        </div>
        <span
          className={`font-bold text-slate-500 uppercase truncate ${
            compact ? "text-[8px]" : "text-[9px]"
          }`}
        >
          {title}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleEnabled();
          }}
          className="ml-auto text-slate-500 hover:text-white transition-colors"
          title={enabled ? t("Disable track") : t("Enable track")}
        >
          {enabled ? (
            <Eye size={compact ? 12 : 14} />
          ) : (
            <EyeOff size={compact ? 12 : 14} />
          )}
        </button>
      </div>
    );
  },
);

TrackHeader.displayName = "TrackHeader";

export default TrackHeader;
