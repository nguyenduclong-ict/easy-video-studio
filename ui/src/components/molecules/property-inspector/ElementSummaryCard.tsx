import {
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Music,
  Stars,
} from "lucide-react";
import { Panel } from "../../atoms";
import type { ProjectElement } from "../../../types";
import { useI18n } from "../../../i18n";

interface ElementSummaryCardProps {
  selectedCount: number;
  selectedElement?: ProjectElement;
}

const ElementSummaryCard: React.FC<ElementSummaryCardProps> = ({
  selectedCount,
  selectedElement,
}) => {
  const { t } = useI18n();

  return (
    <Panel className="space-y-2 p-2 shadow-xl bg-slate-900">
      <div className="flex items-center gap-3">
        <div className="p-2 bg-slate-800 rounded-lg ring-1 ring-white/5">
          {selectedCount === 1 ? (
            selectedElement?.type === "audio" ? (
              <Music size={18} className="text-blue-400" />
            ) : selectedElement?.type === "image" ? (
              <ImageIcon size={18} className="text-purple-400" />
            ) : selectedElement?.type === "caption" ? (
              <MessageSquare size={18} className="text-yellow-400" />
            ) : (
              <Stars size={18} className="text-green-400" />
            )
          ) : (
            <Layers size={18} className="text-blue-400" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-black truncate uppercase tracking-tighter">
            {selectedCount === 1
              ? selectedElement?.name || selectedElement?.type
              : t("Multiple Items")}
          </p>
          <span className="text-[7px] text-slate-500 font-mono italic">
            {selectedCount === 1
              ? `ID: ${selectedElement?.id}`
              : t("{{count}} items selected", { count: selectedCount })}
          </span>
        </div>
      </div>
    </Panel>
  );
};

export default ElementSummaryCard;
