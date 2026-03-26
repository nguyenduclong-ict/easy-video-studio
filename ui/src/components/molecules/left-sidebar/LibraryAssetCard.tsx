import { memo } from "react";
import {
  Eye,
  Film,
  Image as ImageIcon,
  Move,
  Music,
  Sparkles,
  Trash2,
  Wand,
} from "lucide-react";

interface LibraryAssetCardProps {
  item: Record<string, unknown>;
  kind: "image" | "video" | "audio" | "effect" | "transition";
  previewSrc?: string;
  onDragStart: (e: React.DragEvent, item: Record<string, unknown>) => void;
  onDragEnd: () => void;
  onPreview?: () => void;
  onRemove?: () => void;
}

const LibraryAssetCard: React.FC<LibraryAssetCardProps> = ({
  item,
  kind,
  previewSrc,
  onDragStart,
  onDragEnd,
  onPreview,
  onRemove,
}) => {
  const isImageAsset = kind === "image" && previewSrc;
  const icon =
    kind === "audio" ? (
      <Music size={24} className="text-blue-400" />
    ) : kind === "video" ? (
      <Film size={24} className="text-cyan-400" />
    ) : kind === "transition" ? (
      <Wand size={24} className="text-emerald-400" />
    ) : kind === "effect" ? (
      <Sparkles size={24} className="text-orange-400" />
    ) : (
      <ImageIcon size={24} className="text-purple-400" />
    );

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, item)}
      onDragEnd={onDragEnd}
      className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden group hover:border-pink-500/50 transition-all relative shadow-lg aspect-square cursor-grab active:cursor-grabbing"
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
          <div className="flex flex-col items-center gap-1.5 opacity-60">
            {icon}
            <span className="text-[6px] font-bold uppercase">{kind}</span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center p-2 transition-all backdrop-blur-[1px] text-white font-black text-center">
          <Move size={14} className="mb-1" />
          <span className="text-[6px] uppercase leading-tight">
            Kéo vào timeline
          </span>
        </div>
        <div className="absolute top-1.5 right-1.5 z-20 flex items-center gap-1">
          {onPreview ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreview();
              }}
              className="p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-sky-600 transition-all"
              title="Preview asset"
            >
              <Eye size={12} />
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
              title="Xóa asset"
            >
              <Trash2 size={12} />
            </button>
          ) : null}
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 p-1 bg-slate-950/85 backdrop-blur-md border-t border-slate-800 text-center">
        <p className="text-[7px] font-bold truncate text-slate-300 uppercase">
          {String(item.name ?? "")}
        </p>
      </div>
    </div>
  );
};

export default memo(LibraryAssetCard);
