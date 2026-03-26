import type { LucideIcon } from "lucide-react";
import { ChevronDown, Menu as MenuIcon } from "lucide-react";

interface ProjectMenuButtonProps {
  active?: boolean;
  icon?: LucideIcon;
  isOpen: boolean;
  label?: string;
  onToggle: () => void;
}

const ProjectMenuButton: React.FC<ProjectMenuButtonProps> = ({
  active = false,
  icon: Icon = MenuIcon,
  isOpen,
  label = "Menu",
  onToggle,
}) => (
  <button
    onClick={onToggle}
    className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${
      isOpen || active
        ? "bg-slate-800 text-white shadow-inner"
        : "hover:bg-slate-800/50 text-slate-400 hover:text-slate-200"
    }`}
  >
    <Icon size={14} />
    <span className="text-[9px] font-black uppercase tracking-widest">
      {label}
    </span>
    <ChevronDown
      size={10}
      className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
    />
  </button>
);

export default ProjectMenuButton;
