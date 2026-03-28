import { Scissors, Trash2 } from "lucide-react";
import { IconButton } from "../../atoms";
import { useI18n } from "../../../i18n";

interface TimelineToolbarProps {
  hasSelection: boolean;
  canSplitSelected: boolean;
  onSplitSelected: () => void;
  onRemoveSelected: () => void;
}

const TimelineToolbar: React.FC<TimelineToolbarProps> = ({
  hasSelection,
  canSplitSelected,
  onSplitSelected,
  onRemoveSelected,
}) => {
  const { t } = useI18n();

  return (
    <div className="h-8 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-3 py-1 shrink-0">
      <div className="flex items-center gap-4">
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
