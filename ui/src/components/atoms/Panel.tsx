import { memo } from "react";

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

const Panel = memo(({ children, className = "", ...props }: PanelProps) => (
  <div
    className={`rounded-xl border border-slate-800 bg-slate-950/50 ${className}`}
    {...props}
  >
    {children}
  </div>
));

Panel.displayName = "Panel";

export default Panel;
