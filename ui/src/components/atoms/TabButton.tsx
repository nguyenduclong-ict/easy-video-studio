import { memo } from "react";
import { cn } from "../../utils/cn";

interface TabButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

const TabButton = memo(
  ({ active = false, className = "", children, ...props }: TabButtonProps) => (
    <button
      className={cn(
        "text-[8px] font-black uppercase tracking-widest transition-all",
        active ? "text-pink-500" : "text-slate-500 hover:text-slate-300",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  ),
);

TabButton.displayName = "TabButton";

export default TabButton;
