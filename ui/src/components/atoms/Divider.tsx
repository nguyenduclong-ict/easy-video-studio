import { memo } from "react";

interface DividerProps {
  className?: string;
}

const Divider = memo(({ className = "" }: DividerProps) => (
  <div className={`h-px bg-slate-800 ${className}`} />
));

Divider.displayName = "Divider";

export default Divider;
