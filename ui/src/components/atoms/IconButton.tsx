import { memo } from "react";

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: any;
  title?: string;
  active?: boolean;
  variant?: "default" | "danger";
}

const IconButton = memo(
  ({
    icon: Icon,
    onClick,
    className = "",
    title = "",
    active = false,
    variant = "default",
    disabled = false,
    ...buttonProps
  }: IconButtonProps) => {
    const styles = disabled
      ? "cursor-not-allowed text-slate-700 opacity-50"
      : variant === "danger"
        ? "text-red-500 hover:bg-red-500/10"
        : active
          ? "bg-pink-500/20 text-pink-500"
          : "text-slate-500 hover:bg-slate-800 hover:text-slate-200";
    return (
      <button
        onClick={onClick}
        title={title}
        disabled={disabled}
        className={`p-1.5 rounded-md transition-all ${styles} ${className}`}
        {...buttonProps}
      >
        {Icon && <Icon size={14} />}
      </button>
    );
  },
);

IconButton.displayName = "IconButton";
export default IconButton;
