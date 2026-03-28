import { memo } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useI18n } from "../../../i18n";

interface TrackHeaderProps {
  title: string;
  colorClass: string;
  Icon: LucideIcon;
  enabled: boolean;
  onToggleEnabled: () => void;
}

const TrackHeader = memo(
  ({ title, colorClass, Icon, enabled, onToggleEnabled }: TrackHeaderProps) => {
    const { t } = useI18n();

    return (
      <div className="w-32 h-9 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex items-center px-2 gap-1.5 shadow-lg">
        <div className={`${colorClass} p-1 rounded scale-75`}>
          <Icon size={12} />
        </div>
        <span className="text-[8px] font-bold text-slate-500 uppercase truncate">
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
          {enabled ? <Eye size={12} /> : <EyeOff size={12} />}
        </button>
      </div>
    );
  },
);

TrackHeader.displayName = "TrackHeader";

export default TrackHeader;
