import { ChevronDown } from "lucide-react";
import {
  Children,
  type CSSProperties,
  type ChangeEvent,
  type ComponentPropsWithoutRef,
  isValidElement,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../utils/cn";

export type AppSelectOption = {
  value: string;
  label: string;
  meta?: string;
};

export type AppSelectProps = Omit<
  ComponentPropsWithoutRef<"select">,
  "onChange"
> & {
  label?: string;
  options?: AppSelectOption[];
  onValueChange?: (value: string) => void;
  onChange?: (event: ChangeEvent<HTMLSelectElement>) => void;
  loading?: boolean;
  placeholder?: string;
  dropdownClassName?: string;
  dropdownWidth?: number | string;
  optionClassName?: string;
};

export function AppSelect({
  label,
  options,
  value,
  onValueChange,
  onChange,
  loading = false,
  placeholder = "Select option",
  className,
  dropdownClassName,
  dropdownWidth,
  optionClassName,
  children,
  disabled,
  name,
  id,
}: AppSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const [dropdownStyle, setDropdownStyle] = useState<CSSProperties>({
    position: "fixed",
    left: -9999,
    top: -9999,
    visibility: "hidden",
  });
  const resolvedValue = String(value ?? "");

  const resolvedOptions = useMemo(() => {
    if (Array.isArray(options) && options.length > 0) {
      return options;
    }
    const items: AppSelectOption[] = [];
    for (const child of Children.toArray(children)) {
      if (!isValidElement(child) || child.type !== "option") {
        continue;
      }
      const optionValue = String(
        (child.props as { value?: unknown }).value ?? "",
      );
      const optionLabel = String(
        (child.props as { children?: unknown }).children ?? optionValue,
      );
      items.push({
        value: optionValue,
        label: optionLabel,
      });
    }
    return items;
  }, [children, options]);

  const selected = useMemo(
    () => resolvedOptions.find((option) => option.value === resolvedValue),
    [resolvedOptions, resolvedValue],
  );

  useEffect(() => {
    const closeDropdown = () => {
      setOpen(false);
      setDropdownStyle((prev) => ({ ...prev, visibility: "hidden" }));
    };
    const handleClickOutside = (event: MouseEvent) => {
      const targetNode = event.target as Node;
      if (rootRef.current?.contains(targetNode)) return;
      if (dropdownRef.current?.contains(targetNode)) return;
      closeDropdown();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDropdown();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const resolvedDropdownWidth =
    typeof dropdownWidth === "number" ? `${dropdownWidth}px` : dropdownWidth;

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) {
      return;
    }

    const updateDropdownPosition = () => {
      if (!triggerRef.current) {
        return;
      }
      const rect = triggerRef.current.getBoundingClientRect();
      const viewportPadding = 8;
      const preferredMaxHeight = 208;
      const minHeight = 120;
      const spaceBelow = window.innerHeight - rect.bottom - viewportPadding;
      const spaceAbove = rect.top - viewportPadding;
      const shouldPlaceAbove =
        spaceBelow < minHeight && spaceAbove > spaceBelow;
      const maxHeight = Math.max(
        minHeight,
        Math.min(
          preferredMaxHeight,
          shouldPlaceAbove
            ? Math.max(spaceAbove - 4, 0)
            : Math.max(spaceBelow - 4, 0),
        ),
      );
      const top = shouldPlaceAbove
        ? Math.max(viewportPadding, rect.top - maxHeight - 4)
        : Math.min(window.innerHeight - viewportPadding, rect.bottom + 4);

      setDropdownStyle({
        position: "fixed",
        left: rect.left,
        top,
        width: resolvedDropdownWidth ?? rect.width,
        minWidth: rect.width,
        maxHeight,
        zIndex: 1000,
        visibility: "visible",
      });
    };

    updateDropdownPosition();
    window.addEventListener("resize", updateDropdownPosition);
    window.addEventListener("scroll", updateDropdownPosition, true);
    return () => {
      window.removeEventListener("resize", updateDropdownPosition);
      window.removeEventListener("scroll", updateDropdownPosition, true);
    };
  }, [open, resolvedDropdownWidth]);

  const commitValue = (nextValue: string) => {
    onValueChange?.(nextValue);
    if (onChange) {
      onChange({
        target: { value: nextValue, name: name ?? "", id: id ?? "" },
        currentTarget: { value: nextValue, name: name ?? "", id: id ?? "" },
      } as ChangeEvent<HTMLSelectElement>);
    }
  };

  const closeDropdown = () => {
    setOpen(false);
    setDropdownStyle((prev) => ({ ...prev, visibility: "hidden" }));
  };

  return (
    <div className="w-full space-y-1">
      {label ? (
        <label className="ml-1 text-[8px] font-bold tracking-widest text-slate-500">
          {label}
        </label>
      ) : null}
      <div className="relative" ref={rootRef}>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          onClick={() => {
            if (loading || disabled) return;
            if (open) {
              closeDropdown();
              return;
            }
            setDropdownStyle((prevStyle) => ({
              ...prevStyle,
              visibility: "hidden",
            }));
            setOpen(true);
          }}
          className={cn(
            "flex w-full items-center justify-between rounded border border-slate-800 bg-[#020617] px-2.5 py-1.5 text-[10px] text-slate-300 shadow-inner outline-none transition-all focus:border-blue-500/40 disabled:cursor-not-allowed disabled:opacity-60",
            className,
          )}
        >
          <span className="truncate pr-1 text-left text-inherit">
            {loading ? "Loading..." : (selected?.label ?? placeholder)}
          </span>
          <ChevronDown
            size={11}
            className={cn(
              "shrink-0 text-slate-500 transition-transform",
              open ? "rotate-180" : "",
            )}
          />
        </button>
        {open && !loading && !disabled
          ? createPortal(
              <div
                ref={dropdownRef}
                style={dropdownStyle}
                className={cn(
                  "scrollbar overflow-y-auto rounded border border-slate-700 bg-[#020617] p-1 shadow-[0_12px_30px_rgba(0,0,0,0.45)]",
                  dropdownClassName,
                )}
              >
                {resolvedOptions.map((option) => {
                  const isSelected = option.value === resolvedValue;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => {
                        commitValue(option.value);
                        closeDropdown();
                      }}
                      className={cn(
                        "flex w-full items-center justify-between rounded px-2 py-1 text-left text-[10px] transition",
                        isSelected
                          ? "bg-blue-600/20 text-blue-300"
                          : "text-slate-300 hover:bg-slate-800/70",
                        optionClassName,
                      )}
                    >
                      <span className="truncate">{option.label}</span>
                      {option.meta ? (
                        <span className="ml-2 shrink-0 text-[9px] uppercase text-slate-500">
                          {option.meta}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>,
              document.body,
            )
          : null}
      </div>
    </div>
  );
}

export default AppSelect;
