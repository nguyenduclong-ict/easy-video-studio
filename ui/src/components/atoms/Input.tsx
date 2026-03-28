import { memo } from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

const Input = memo(({ label, spellCheck, ...props }: InputProps) => (
  <div className="space-y-1 w-full">
    {label && (
      <label className="text-[8px] font-bold text-slate-500 ml-1 tracking-widest">
        {label}
      </label>
    )}
    <input
      {...props}
      spellCheck={spellCheck ?? false}
      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-300 outline-none focus:border-blue-500/40 transition-all shadow-inner"
    />
  </div>
));

Input.displayName = "Input";
export default Input;
