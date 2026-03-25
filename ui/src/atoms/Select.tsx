import React, { memo } from "react";
import { ChevronDown } from "lucide-react";

interface SelectOption {
  label: string;
  value: string;
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options?: SelectOption[];
}

const Select = memo(({ label, options = [], ...props }: SelectProps) => (
  <div className="space-y-1 w-full relative">
    {label && (
      <label className="text-[8px] font-black text-slate-500 uppercase ml-1 tracking-widest">
        {label}
      </label>
    )}
    <div className="relative">
      <select
        {...props}
        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[10px] text-slate-300 outline-none focus:border-blue-500/40 transition-all shadow-inner appearance-none pr-8 custom-select-dark"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={12}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none"
      />
    </div>
  </div>
));

Select.displayName = "Select";
export default Select;
