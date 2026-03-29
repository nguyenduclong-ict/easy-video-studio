import { Redo2, Trash2, Undo2 } from "lucide-react";
import { IconButton } from "../../atoms";
import { useI18n } from "../../../i18n";

const iconStrokeProps = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.0,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

const SplitToolbarIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 4H9V20H5" {...iconStrokeProps} />
    <path d="M19 4H15V20H19" {...iconStrokeProps} />
  </svg>
);

const TrimLeftToolbarIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 4H9V20H5" {...iconStrokeProps} />
    <path d="M19 4H15V20H19" {...iconStrokeProps} strokeOpacity={0.25} />
  </svg>
);

const TrimRightToolbarIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 4H9V20H5" {...iconStrokeProps} strokeOpacity={0.25} />
    <path d="M19 4H15V20H19" {...iconStrokeProps} />
  </svg>
);

interface TimelineToolbarProps {
  canRedo: boolean;
  canTrimSelected: boolean;
  canUndo: boolean;
  hasSelection: boolean;
  canSplitSelected: boolean;
  onRedo: () => void;
  onRemoveSelected: () => void;
  onSplitSelected: () => void;
  onTrimLeft: () => void;
  onTrimRight: () => void;
  onUndo: () => void;
}

const TimelineToolbar: React.FC<TimelineToolbarProps> = ({
  canRedo,
  canTrimSelected,
  canUndo,
  hasSelection,
  canSplitSelected,
  onRedo,
  onRemoveSelected,
  onSplitSelected,
  onTrimLeft,
  onTrimRight,
  onUndo,
}) => {
  const { t } = useI18n();

  return (
    <div className="h-8 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-3 py-1 shrink-0">
      <div className="flex items-center gap-4">
        <IconButton
          icon={Undo2}
          title={t("Undo")}
          onClick={onUndo}
          disabled={!canUndo}
        />
        <IconButton
          icon={Redo2}
          title={t("Redo")}
          onClick={onRedo}
          disabled={!canRedo}
        />
        {canSplitSelected ? (
          <IconButton
            icon={SplitToolbarIcon}
            title={t("Split clip")}
            onClick={onSplitSelected}
          />
        ) : null}
        <IconButton
          icon={TrimLeftToolbarIcon}
          title={t("Trim left")}
          onClick={onTrimLeft}
          disabled={!canTrimSelected}
        />
        <IconButton
          icon={TrimRightToolbarIcon}
          title={t("Trim right")}
          onClick={onTrimRight}
          disabled={!canTrimSelected}
        />
        {hasSelection ? (
          <IconButton
            icon={Trash2}
            variant="danger"
            title={t("Delete selected")}
            onClick={onRemoveSelected}
            disabled={!hasSelection}
          />
        ) : null}
      </div>
      <div className="opacity-40 text-[7px] font-mono tracking-widest uppercase">
        {t("Drag to multi-select")}
      </div>
    </div>
  );
};

export default TimelineToolbar;
