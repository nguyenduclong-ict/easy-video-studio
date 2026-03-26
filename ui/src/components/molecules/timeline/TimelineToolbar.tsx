import { Scissors, Trash2 } from "lucide-react";
import { IconButton } from "../../atoms";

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
}) => (
  <div className="h-8 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-3 py-1 shrink-0">
    <div className="flex items-center gap-4">
      {canSplitSelected ? (
        <IconButton
          icon={Scissors}
          title="Cắt clip"
          onClick={onSplitSelected}
        />
      ) : null}
      {hasSelection ? (
        <IconButton
          icon={Trash2}
          variant="danger"
          title="Xóa đã chọn"
          onClick={onRemoveSelected}
        />
      ) : null}
    </div>
    <div className="opacity-40 text-[7px] font-mono tracking-widest uppercase">
      Kéo chuột để chọn nhiều
    </div>
  </div>
);

export default TimelineToolbar;
