import { Image as ImageIcon, Music } from "lucide-react";
import { Button } from "../../atoms";
import type { AISuggestion } from "../../../types";

interface SuggestionCardProps {
  item: AISuggestion;
  onStatusChange: (
    suggestionId: string,
    status: "accepted" | "rejected",
  ) => void;
}

const SuggestionCard: React.FC<SuggestionCardProps> = ({
  item,
  onStatusChange,
}) => (
  <div
    className={`rounded-2xl border p-3 space-y-2 ${
      item.status === "invalid"
        ? "border-red-500/30 bg-red-500/5"
        : "border-slate-800 bg-slate-950/60"
    }`}
  >
    <div className="flex items-start gap-3">
      {item.kind === "image" && item.thumbnailUrl ? (
        <img
          src={item.thumbnailUrl}
          alt={item.title}
          className="w-16 h-16 rounded-xl object-cover border border-slate-800"
        />
      ) : (
        <div className="w-16 h-16 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
          {item.kind === "image" ? (
            <ImageIcon size={20} className="text-slate-500" />
          ) : (
            <Music size={20} className="text-slate-500" />
          )}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-black text-slate-100 truncate">
            {item.title}
          </p>
          <span className="text-[8px] uppercase text-slate-500 shrink-0">
            {item.suggestedStart.toFixed(1)}s - {item.suggestedEnd.toFixed(1)}s
          </span>
        </div>
        <p className="text-[10px] text-slate-400 leading-relaxed">
          {item.reason}
        </p>
        {item.status === "invalid" ? (
          <p className="text-[10px] text-red-300">
            {item.validationError ?? "Không thể dùng gợi ý này"}
          </p>
        ) : (
          <a
            href={item.url}
            target="_blank"
            rel="noreferrer"
            className="text-[10px] text-blue-400 truncate block"
          >
            {item.url}
          </a>
        )}
      </div>
    </div>
    {item.status !== "invalid" ? (
      <div className="flex gap-2">
        <Button
          variant={item.status === "accepted" ? "primary" : "secondary"}
          size="sm"
          onClick={() => onStatusChange(item.id, "accepted")}
        >
          Chấp nhận
        </Button>
        <Button
          variant={item.status === "rejected" ? "danger" : "secondary"}
          size="sm"
          onClick={() => onStatusChange(item.id, "rejected")}
        >
          Từ chối
        </Button>
      </div>
    ) : null}
  </div>
);

export default SuggestionCard;
