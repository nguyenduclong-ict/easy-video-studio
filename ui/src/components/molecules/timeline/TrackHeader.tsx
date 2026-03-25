import type { LucideIcon } from "lucide-react";

interface TrackHeaderProps {
  title: string;
  colorClass: string;
  Icon: LucideIcon;
}

const TrackHeader: React.FC<TrackHeaderProps> = ({
  title,
  colorClass,
  Icon,
}) => (
  <div className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex items-center px-2 gap-1.5 sticky left-0 z-20 shadow-lg">
    <div className={`${colorClass} p-1 rounded scale-75`}>
      <Icon size={12} />
    </div>
    <span className="text-[8px] font-black text-slate-500 uppercase truncate">
      {title}
    </span>
  </div>
);

export default TrackHeader;
