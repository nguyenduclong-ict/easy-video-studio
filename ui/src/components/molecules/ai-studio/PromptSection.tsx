interface PromptSectionProps {
  accentClass: string;
  title: string;
  icon: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}

const PromptSection: React.FC<PromptSectionProps> = ({
  accentClass,
  title,
  icon,
  action,
  children,
}) => (
  <div
    className={`p-2.5 rounded-2xl bg-slate-800/40 border border-slate-700/50 space-y-2 border-l-2 ${accentClass}`}
  >
    <div className="flex items-center gap-2">
      <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl">
        {icon}
      </div>
      <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200 flex-1">
        {title}
      </p>
      {action}
    </div>
    {children}
  </div>
);

export default PromptSection;
