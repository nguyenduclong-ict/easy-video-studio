import { Redo2, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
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
  zoom: number;
  onRedo: () => void;
  onRemoveSelected: () => void;
  onSplitSelected: () => void;
  onTrimLeft: () => void;
  onTrimRight: () => void;
  onUndo: () => void;
  onZoomChange: (zoom: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

const TimelineToolbar: React.FC<TimelineToolbarProps> = ({
  canRedo,
  canTrimSelected,
  canUndo,
  hasSelection,
  canSplitSelected,
  zoom,
  onRedo,
  onRemoveSelected,
  onSplitSelected,
  onTrimLeft,
  onTrimRight,
  onUndo,
  onZoomChange,
  onZoomIn,
  onZoomOut,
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
          icon={TrimRightToolbarIcon}
          title={t("Trim left")}
          onClick={onTrimLeft}
          disabled={!canTrimSelected}
        />
        <IconButton
          icon={TrimLeftToolbarIcon}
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
      <div className="flex items-center gap-2">
        <div className="opacity-40 text-[7px] font-mono tracking-widest uppercase">
          {t("Drag to multi-select")}
        </div>
        <div className="flex h-6 items-center gap-1 pl-2 border-l border-slate-800">
          <IconButton
            icon={ZoomOut}
            className="p-1 self-center"
            title={t("Zoom out timeline")}
            onClick={onZoomOut}
          />
          <input
            type="range"
            min={0.5}
            max={4}
            step={0.25}
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="timeline-zoom-slider h-[0.125rem] w-full appearance-none rounded-lg accent-pink-500 cursor-pointer bg-slate-800"
            title={t("Timeline zoom")}
          />
          <IconButton
            icon={ZoomIn}
            className="p-1 self-center"
            title={t("Zoom in timeline")}
            onClick={onZoomIn}
          />
        </div>
      </div>
    </div>
  );
};

export default TimelineToolbar;
