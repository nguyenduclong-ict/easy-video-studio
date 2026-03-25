import { memo } from "react";

interface LabelProps {
  children: React.ReactNode;
  className?: string;
}

const Label = memo(({ children, className = "" }: LabelProps) => (
  <label
    className={`text-[8px] font-black text-slate-500 uppercase tracking-widest ${className}`}
  >
    {children}
  </label>
));

Label.displayName = "Label";

export default Label;
