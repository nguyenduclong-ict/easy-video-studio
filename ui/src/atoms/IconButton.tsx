import React, { memo } from "react";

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
  }: IconButtonProps) => {
    const styles =
      variant === "danger"
        ? "text-red-500 hover:bg-red-500/10"
        : active
          ? "bg-pink-500/20 text-pink-500"
          : "text-slate-500 hover:bg-slate-800 hover:text-slate-200";
    return (
      <button
        onClick={onClick}
        title={title}
        className={`p-1.5 rounded-md transition-all ${styles} ${className}`}
      >
        {Icon && <Icon size={14} />}
      </button>
    );
  },
);

IconButton.displayName = "IconButton";
export default IconButton;
