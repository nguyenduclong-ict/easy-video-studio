import { memo, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../../utils/cn";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
}

const baseInputClassName =
  "w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5 text-[10px] font-mono text-slate-300 outline-none focus:border-blue-500/40 transition-all shadow-inner";

const Input = memo(
  ({
    label,
    spellCheck,
    className,
    type,
    disabled,
    readOnly,
    onBlur,
    onFocus,
    onChange,
    value,
    ...props
  }: InputProps) => {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const isNumber = type === "number";
    const [isEditingNumber, setIsEditingNumber] = useState(false);
    const [numberDraft, setNumberDraft] = useState(() =>
      value == null ? "" : String(value),
    );

    const triggerStep = (direction: "up" | "down") => {
      const input = inputRef.current;
      if (!input || disabled || readOnly) {
        return;
      }
      if (direction === "up") {
        input.stepUp();
      } else {
        input.stepDown();
      }
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      input.focus();
    };

    return (
      <div className="space-y-1 w-full">
        {label && (
          <label className="text-[8px] font-bold text-slate-500 ml-1 tracking-widest">
            {label}
          </label>
        )}
        <div className="relative">
          <input
            {...props}
            ref={inputRef}
            disabled={disabled}
            readOnly={readOnly}
            spellCheck={spellCheck ?? false}
            type={type}
            value={isNumber && isEditingNumber ? numberDraft : value}
            onFocus={(event) => {
              if (isNumber) {
                setIsEditingNumber(true);
                setNumberDraft(event.target.value);
              }
              onFocus?.(event);
            }}
            onBlur={(event) => {
              if (isNumber) {
                setIsEditingNumber(false);
                setNumberDraft(event.target.value);
              }
              onBlur?.(event);
            }}
            onChange={(event) => {
              if (isNumber) {
                setNumberDraft(event.target.value);
              }
              onChange?.(event);
            }}
            className={cn(
              baseInputClassName,
              isNumber ? "number-input pr-8" : "",
              className,
            )}
          />
          {isNumber ? (
            <div className="absolute inset-y-1 right-1 flex w-5 flex-col overflow-hidden rounded-md border border-slate-700/80 bg-slate-900/90 shadow-inner">
              <button
                type="button"
                tabIndex={-1}
                aria-label="Increase value"
                disabled={disabled || readOnly}
                className="flex flex-1 items-center justify-center border-b border-slate-700/80 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => triggerStep("up")}
              >
                <ChevronUp size={10} />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label="Decrease value"
                disabled={disabled || readOnly}
                className="flex flex-1 items-center justify-center text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => triggerStep("down")}
              >
                <ChevronDown size={10} />
              </button>
            </div>
          ) : null}
        </div>
      </div>
    );
  },
);

Input.displayName = "Input";
export default Input;
