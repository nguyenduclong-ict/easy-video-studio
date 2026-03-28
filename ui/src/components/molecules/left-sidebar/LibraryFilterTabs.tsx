import {
  Film,
  FileText,
  Image as ImageIcon,
  Music2,
  Sparkles,
  Wand,
} from "lucide-react";
import { useI18n } from "../../../i18n";

export type SidebarMediaFilter =
  | "all"
  | "script"
  | "image"
  | "video"
  | "audio"
  | "effect"
  | "transition";

const defaultLibraryTabs = [
  "image",
  "video",
  "audio",
  "effect",
  "transition",
] as const satisfies readonly SidebarMediaFilter[];

interface LibraryFilterTabsProps<T extends SidebarMediaFilter> {
  value: T;
  onChange: (value: T) => void;
  tabs?: readonly T[];
  compact?: boolean;
}

function LibraryFilterTabs<T extends SidebarMediaFilter>({
  value,
  onChange,
  tabs = defaultLibraryTabs as readonly T[],
  compact = false,
}: LibraryFilterTabsProps<T>) {
  const { t } = useI18n();

  const tabMeta = {
    all: { icon: Sparkles, label: t("All") },
    script: { icon: FileText, label: t("Script") },
    image: { icon: ImageIcon, label: t("Image") },
    video: { icon: Film, label: t("Video") },
    audio: { icon: Music2, label: t("Audio") },
    effect: { icon: Sparkles, label: "Fx" },
    transition: { icon: Wand, label: "Trans" },
  } as const;

  return (
    <div
      className={`flex-shrink-0 bg-slate-900/60 border-r border-slate-800 flex flex-col items-center ${
        compact ? "w-12 py-2 gap-2.5" : "w-16 py-3 gap-4"
      }`}
    >
      {tabs.map((tab) => {
        const meta = tabMeta[tab];
        return (
          <button
            key={tab}
            onClick={() => onChange(tab)}
            className={`group flex flex-col items-center transition-all ${
              value === tab
                ? "text-pink-500"
                : "text-slate-600 hover:text-slate-400"
            } ${compact ? "gap-0.5" : "gap-1"}`}
          >
            <div
              className={`p-2 rounded-xl transition-all ${
                value === tab
                  ? "bg-pink-500/10 shadow-inner"
                  : "group-hover:bg-slate-800"
              } ${compact ? "p-1.5 rounded-lg" : "p-2 rounded-xl"}`}
            >
              <meta.icon size={compact ? 14 : 16} />
            </div>
            <span
              className={`font-black uppercase tracking-tighter ${
                compact ? "text-[6px]" : "text-[7px]"
              }`}
            >
              {meta.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export default LibraryFilterTabs;
