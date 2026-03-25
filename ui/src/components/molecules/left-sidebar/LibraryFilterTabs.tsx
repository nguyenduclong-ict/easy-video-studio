import { Film, Image as ImageIcon, Music2, Wand } from "lucide-react";

type LibraryFilter = "image" | "video" | "audio" | "transition";

interface LibraryFilterTabsProps {
  value: LibraryFilter;
  onChange: (value: LibraryFilter) => void;
}

const tabs = [
  { id: "image", icon: ImageIcon, label: "Ảnh" },
  { id: "video", icon: Film, label: "Video" },
  { id: "audio", icon: Music2, label: "Audio" },
  { id: "transition", icon: Wand, label: "Trans" },
] as const;

const LibraryFilterTabs: React.FC<LibraryFilterTabsProps> = ({
  value,
  onChange,
}) => (
  <div className="w-16 flex-shrink-0 bg-slate-900/60 border-r border-slate-800 flex flex-col py-3 items-center gap-4">
    {tabs.map((tab) => (
      <button
        key={tab.id}
        onClick={() => onChange(tab.id)}
        className={`group flex flex-col items-center gap-1 transition-all ${
          value === tab.id
            ? "text-pink-500"
            : "text-slate-600 hover:text-slate-400"
        }`}
      >
        <div
          className={`p-2 rounded-xl transition-all ${
            value === tab.id
              ? "bg-pink-500/10 shadow-inner"
              : "group-hover:bg-slate-800"
          }`}
        >
          <tab.icon size={16} />
        </div>
        <span className="text-[7px] font-black uppercase tracking-tighter">
          {tab.label}
        </span>
      </button>
    ))}
  </div>
);

export default LibraryFilterTabs;
