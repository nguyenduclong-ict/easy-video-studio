import { memo } from "react";

interface BadgeProps {
  children: React.ReactNode;
  className?: string;
}

const Badge = memo(({ children, className = "" }: BadgeProps) => (
  <span
    className={`inline-flex items-center rounded-md px-2 py-1 text-[10px] font-mono ${className}`}
  >
    {children}
  </span>
));

Badge.displayName = "Badge";

export default Badge;
