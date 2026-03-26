import { Film, Image as ImageIcon, Music2, Sparkles, Wand } from "lucide-react";

export type SidebarMediaFilter =
  | "image"
  | "video"
  | "audio"
  | "effect"
  | "transition";

interface LibraryFilterTabsProps {
  value: SidebarMediaFilter;
  onChange: (value: SidebarMediaFilter) => void;
  tabs?: SidebarMediaFilter[];
}

const tabMeta = {
  image: { icon: ImageIcon, label: "Ảnh" },
  video: { icon: Film, label: "Video" },
  audio: { icon: Music2, label: "Audio" },
  effect: { icon: Sparkles, label: "Fx" },
  transition: { icon: Wand, label: "Trans" },
} as const;

const LibraryFilterTabs: React.FC<LibraryFilterTabsProps> = ({
  value,
  onChange,
  tabs = ["image", "video", "audio", "effect", "transition"],
}) => (
  <div className="w-16 flex-shrink-0 bg-slate-900/60 border-r border-slate-800 flex flex-col py-3 items-center gap-4">
    {tabs.map((tab) => {
      const meta = tabMeta[tab];
      return (
        <button
          key={tab}
          onClick={() => onChange(tab)}
          className={`group flex flex-col items-center gap-1 transition-all ${
            value === tab
              ? "text-pink-500"
              : "text-slate-600 hover:text-slate-400"
          }`}
        >
          <div
            className={`p-2 rounded-xl transition-all ${
              value === tab
                ? "bg-pink-500/10 shadow-inner"
                : "group-hover:bg-slate-800"
            }`}
          >
            <meta.icon size={16} />
          </div>
          <span className="text-[7px] font-black uppercase tracking-tighter">
            {meta.label}
          </span>
        </button>
      );
    })}
  </div>
);

export default LibraryFilterTabs;
