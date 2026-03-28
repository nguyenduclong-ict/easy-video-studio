import {
  ChevronsLeft,
  ChevronsRight,
  Redo2,
  Scissors,
  Trash2,
  Undo2,
} from "lucide-react";
import { IconButton } from "../../atoms";
import { useI18n } from "../../../i18n";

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
        <IconButton
          icon={ChevronsLeft}
          title={t("Trim left")}
          onClick={onTrimLeft}
          disabled={!canTrimSelected}
        />
        <IconButton
          icon={ChevronsRight}
          title={t("Trim right")}
          onClick={onTrimRight}
          disabled={!canTrimSelected}
        />
        {canSplitSelected ? (
          <IconButton
            icon={Scissors}
            title={t("Split clip")}
            onClick={onSplitSelected}
          />
        ) : null}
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
