import { ChevronDown, Monitor } from "lucide-react";

interface AspectRatioSelectProps {
  value: string;
  onChange: (value: string) => void;
}

const AspectRatioSelect: React.FC<AspectRatioSelectProps> = ({
  value,
  onChange,
}) => (
  <div className="flex items-center gap-2 group relative text-slate-400">
    <Monitor size={12} />
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="bg-transparent text-[9px] font-black uppercase outline-none cursor-pointer hover:text-white appearance-none pr-5 py-1 pl-2 rounded custom-select-dark"
    >
      <option value="9:16">9:16</option>
      <option value="16:9">16:9</option>
      <option value="1:1">1:1</option>
      <option value="4:5">4:5</option>
    </select>
    <ChevronDown
      size={10}
      className="absolute right-0 pointer-events-none group-hover:text-white"
    />
  </div>
);

export default AspectRatioSelect;
