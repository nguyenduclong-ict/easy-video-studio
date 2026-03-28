import { memo } from "react";
import {
  Eye,
  Film,
  Image as ImageIcon,
  Link2,
  Move,
  Music,
  Sparkles,
  Trash2,
  Wand,
} from "lucide-react";
import { useI18n } from "../../../i18n";

interface LibraryAssetCardProps {
  item: Record<string, unknown>;
  kind: "image" | "video" | "audio" | "effect" | "transition";
  isSelected?: boolean;
  previewSrc?: string;
  onClick?: () => void;
  onDragStart: (e: React.DragEvent, item: Record<string, unknown>) => void;
  onDragEnd: () => void;
  onPreview?: () => void;
  onRemove?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  isUsedInTimeline?: boolean;
}

const LibraryAssetCard: React.FC<LibraryAssetCardProps> = ({
  item,
  kind,
  isSelected = false,
  previewSrc,
  onClick,
  onDragStart,
  onDragEnd,
  onPreview,
  onRemove,
  onContextMenu,
  isUsedInTimeline = false,
}) => {
  const { t } = useI18n();
  const isImageAsset = kind === "image" && previewSrc;
  const icon =
    kind === "audio" ? (
      <Music size={20} className="text-blue-400" />
    ) : kind === "video" ? (
      <Film size={20} className="text-cyan-400" />
    ) : kind === "transition" ? (
      <Wand size={20} className="text-emerald-400" />
    ) : kind === "effect" ? (
      <Sparkles size={20} className="text-orange-400" />
    ) : (
      <ImageIcon size={20} className="text-purple-400" />
    );

  return (
    <div
      draggable
      onClick={onClick}
      onDragStart={(e) => onDragStart(e, item)}
      onDragEnd={onDragEnd}
      onContextMenu={onContextMenu}
      className={`bg-slate-900 border rounded-lg overflow-hidden group transition-all relative shadow-lg aspect-square cursor-grab active:cursor-grabbing ${
        isSelected
          ? "border-pink-500 ring-1 ring-pink-500/40"
          : "border-slate-800 hover:border-pink-500/50"
      }`}
    >
      <div className="w-full h-full bg-slate-800 flex items-center justify-center relative overflow-hidden">
        {isImageAsset ? (
          <img
            src={previewSrc}
            className="w-full h-full object-cover opacity-70 group-hover:scale-105 transition-transform"
            alt={String(item.name ?? "asset")}
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="flex flex-col items-center gap-1 opacity-60">
            {icon}
            <span className="text-[5px] font-bold uppercase">{kind}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center p-1.5 transition-all backdrop-blur-[1px] text-white font-black text-center">
          <Move size={12} className="mb-1" />
          <span className="text-[5px] uppercase leading-tight">
            {t("Drag to timeline")}
          </span>
        </div>
        <div className="absolute top-1 right-1 z-20 flex items-center gap-1">
          {onPreview ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreview();
              }}
              className="p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-sky-600 transition-all"
              title={t("Preview asset")}
            >
              <Eye size={11} />
            </button>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRemove();
              }}
              className="p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-red-600 transition-all"
              title={t("Delete asset")}
            >
              <Trash2 size={11} />
            </button>
          ) : null}
        </div>
        {isUsedInTimeline ? (
          <div className="absolute top-1 left-1 z-20 inline-flex items-center justify-center rounded-md border-0.5 border-emerald-200/90 bg-emerald-500 px-0.5 text-white shadow-md">
            <Link2 size={11} />
          </div>
        ) : null}
      </div>
      <div className="absolute bottom-0 left-0 right-0 p-1 bg-slate-950/85 backdrop-blur-md border-t border-slate-800 text-center">
        <p className="text-[6px] font-bold truncate text-slate-300 uppercase">
          {String(item.name ?? "")}
        </p>
      </div>
    </div>
  );
};

export default memo(LibraryAssetCard);
