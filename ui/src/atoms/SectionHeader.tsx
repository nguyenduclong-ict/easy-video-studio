import React, { memo } from "react";

interface SectionHeaderProps {
  icon?: any;
  title: string;
  children?: React.ReactNode;
}

const SectionHeader = memo(
  ({ icon: Icon, title, children }: SectionHeaderProps) => (
    <div className="px-2 py-1.5 border-b border-slate-800 bg-slate-900/60 flex justify-between items-center shrink-0">
      <div className="flex items-center gap-2 text-white">
        {Icon && <Icon size={12} className="text-pink-500" />}
        <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.1em]">
          {title}
        </span>
      </div>
      <div className="flex gap-1">{children}</div>
    </div>
  ),
);

SectionHeader.displayName = "SectionHeader";
export default SectionHeader;
