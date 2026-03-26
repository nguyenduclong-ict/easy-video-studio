import { forwardRef, memo } from "react";

interface PanelProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
}

const PanelBase = forwardRef<HTMLDivElement, PanelProps>(
  ({ children, className = "", ...props }, ref) => (
    <div
      ref={ref}
      className={`rounded-xl border border-slate-800 bg-slate-950/50 ${className}`}
      {...props}
    >
      {children}
    </div>
  ),
);

PanelBase.displayName = "Panel";

const Panel = memo(PanelBase);

Panel.displayName = "Panel";

export default Panel;
