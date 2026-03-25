import {
  Film,
  Image as ImageIcon,
  Move,
  Music,
  Trash2,
  Wand,
} from "lucide-react";

interface LibraryAssetCardProps {
  item: Record<string, unknown>;
  kind: "image" | "video" | "audio" | "transition";
  previewSrc?: string;
  onDragStart: (e: React.DragEvent, item: Record<string, unknown>) => void;
  onDragEnd: () => void;
  onRemove?: () => void;
}

const LibraryAssetCard: React.FC<LibraryAssetCardProps> = ({
  item,
  kind,
  previewSrc,
  onDragStart,
  onDragEnd,
  onRemove,
}) => {
  const isTransition = "transitionType" in item;

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, item)}
      onDragEnd={onDragEnd}
      className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden group hover:border-pink-500/50 transition-all relative shadow-lg aspect-square cursor-grab active:cursor-grabbing"
    >
      <div className="w-full h-full bg-slate-800 flex items-center justify-center relative overflow-hidden">
        {!isTransition && kind === "image" && previewSrc ? (
          <img
            src={previewSrc}
            className="w-full h-full object-cover opacity-70 group-hover:scale-105 transition-transform"
            alt={String(item.name ?? "asset")}
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 opacity-60">
            {kind === "audio" ? (
              <Music size={24} className="text-blue-400" />
            ) : kind === "video" ? (
              <Film size={24} className="text-cyan-400" />
            ) : kind === "transition" ? (
              <Wand size={24} className="text-emerald-400" />
            ) : (
              <ImageIcon size={24} className="text-purple-400" />
            )}
            <span className="text-[6px] font-bold uppercase">
              {kind === "transition" ? "Preset" : kind}
            </span>
          </div>
        )}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center p-2 transition-all backdrop-blur-[1px] text-white font-black text-center">
          <Move size={14} className="mb-1" />
          <span className="text-[6px] uppercase leading-tight">
            Kéo vào Timeline
          </span>
        </div>
        {onRemove ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className="absolute top-1.5 right-1.5 z-20 p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 hover:bg-red-600 transition-all"
            title="Xóa asset khỏi thư viện"
          >
            <Trash2 size={12} />
          </button>
        ) : null}
      </div>
      <div className="absolute bottom-0 left-0 right-0 p-1 bg-slate-950/85 backdrop-blur-md border-t border-slate-800 text-center">
        <p className="text-[7px] font-bold truncate text-slate-300 uppercase">
          {String(item.name ?? "")}
        </p>
      </div>
    </div>
  );
};

export default LibraryAssetCard;
