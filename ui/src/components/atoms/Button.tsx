import { memo } from "react";
import { cn } from "../../utils/cn";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ai" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
}

const Button = memo(
  ({
    children,
    variant = "primary",
    size = "md",
    className = "",
    ...props
  }: ButtonProps) => {
    const variants: Record<string, string> = {
      primary:
        "bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/20",
      secondary:
        "bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700",
      ai: "bg-pink-600 hover:bg-pink-500 text-white shadow-lg shadow-pink-900/20",
      danger:
        "bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/20",
      ghost:
        "bg-transparent hover:bg-slate-800 text-slate-400 hover:text-white",
    };
    const sizes: Record<string, string> = {
      sm: "px-2 py-1 text-[10px]",
      md: "px-3 py-1.5 text-[10px]",
      lg: "px-6 py-2.5 text-[12px]",
    };
    return (
      <button
        className={cn(
          "rounded-lg font-black uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2",
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";
export default Button;
