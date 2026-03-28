import { Image as ImageIcon, Music } from "lucide-react";
import { Button } from "../../atoms";
import type { AISuggestion } from "../../../types";
import { toMediaSrc } from "../../../utils/media";
import { useI18n } from "../../../i18n";

interface SuggestionCardProps {
  item: AISuggestion;
  mediaServerInfo: { serverUrl: string; token: string } | null;
  onPreviewImage?: (item: AISuggestion) => void;
  onStatusChange: (
    suggestionId: string,
    status: "accepted" | "rejected",
  ) => void;
  footerActions?: React.ReactNode;
}

const SuggestionCard: React.FC<SuggestionCardProps> = ({
  item,
  mediaServerInfo,
  onPreviewImage,
  onStatusChange,
  footerActions,
}) => {
  const { t } = useI18n();
  const previewSrc = toMediaSrc(item.thumbnailUrl ?? item.url, mediaServerInfo);

  return (
    <div
      className={`rounded-2xl border p-3 space-y-2 ${
        item.status === "invalid"
          ? "border-red-500/30 bg-red-500/5"
          : "border-slate-800 bg-slate-950/60"
      }`}
    >
      <div className="flex items-start gap-3">
        {item.kind === "image" && previewSrc ? (
          <button
            type="button"
            onClick={() => onPreviewImage?.(item)}
            className="group relative overflow-hidden rounded-xl border border-slate-800"
          >
            <img
              src={previewSrc}
              alt={item.title}
              className="h-16 w-16 object-cover transition group-hover:scale-[1.03]"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-[9px] font-semibold text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
              {t("Preview")}
            </span>
          </button>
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
              {item.suggestedStart.toFixed(1)}s - {item.suggestedEnd.toFixed(1)}
              s
            </span>
          </div>
          <p className="text-[10px] text-slate-400 leading-relaxed">
            {item.description}
          </p>
          {item.coveredSegments?.length ? (
            <p className="text-[10px] text-slate-500 leading-relaxed">
              {t("Segments: {{segments}}", {
                segments: item.coveredSegments.join(", "),
              })}
            </p>
          ) : null}
          {item.status === "invalid" ? (
            <p className="text-[10px] text-red-300">
              {item.validationError ?? t("This suggestion cannot be used")}
            </p>
          ) : null}
        </div>
      </div>
      {item.status !== "invalid" ? (
        <div className="flex flex-wrap gap-2">
          {footerActions}
          <Button
            variant={item.status === "accepted" ? "primary" : "secondary"}
            size="sm"
            onClick={() => onStatusChange(item.id, "accepted")}
          >
            {t("Accept")}
          </Button>
          <Button
            variant={item.status === "rejected" ? "danger" : "secondary"}
            size="sm"
            onClick={() => onStatusChange(item.id, "rejected")}
          >
            {t("Reject")}
          </Button>
        </div>
      ) : null}
    </div>
  );
};

export default SuggestionCard;
