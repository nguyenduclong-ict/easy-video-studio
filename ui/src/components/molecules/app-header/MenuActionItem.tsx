import type { LucideIcon } from "lucide-react";

interface MenuActionItemProps {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  rightSlot?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  spinning?: boolean;
}

const MenuActionItem: React.FC<MenuActionItemProps> = ({
  icon: Icon,
  label,
  onClick,
  rightSlot,
  danger = false,
  disabled = false,
  spinning = false,
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg transition-all group text-left ${
      disabled
        ? "cursor-not-allowed text-slate-600 opacity-60"
        : danger
          ? "hover:bg-red-500/10 text-red-400 hover:text-red-300"
          : "hover:bg-slate-800 text-slate-300 hover:text-white"
    }`}
  >
    <div className="flex items-center gap-2">
      <Icon
        size={14}
        className={spinning ? "animate-spin text-blue-400" : undefined}
      />
      <span className="font-bold">{label}</span>
    </div>
    {rightSlot}
  </button>
);

export default MenuActionItem;
