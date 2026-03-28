import { useEffect, useMemo, useRef, useState } from "react";
import { SketchPicker, type ColorResult } from "react-color";
import { Popover } from "../../atoms";

interface ColorPickerFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

const ColorPickerField: React.FC<ColorPickerFieldProps> = ({
  label,
  value,
  onChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const pickerRef = useRef<HTMLDivElement | null>(null);

  const colorValue = useMemo(() => {
    const normalized = value.trim();
    return normalized.startsWith("#") ? normalized.toUpperCase() : "#FFFFFF";
  }, [value]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        pickerRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  function togglePicker() {
    if (!isOpen) {
      setAnchorRect(triggerRef.current?.getBoundingClientRect() ?? null);
    }
    setIsOpen((prev) => !prev);
  }

  function handleColorChange(color: ColorResult) {
    onChange(color.hex.toUpperCase());
  }

  return (
    <div className="space-y-1 w-full">
      <label className="text-[8px] font-bold text-slate-500 ml-1 tracking-widest">
        {label}
      </label>
      <button
        ref={triggerRef}
        type="button"
        className="flex h-8 w-full items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/70 px-2 text-left text-[10px] font-semibold text-slate-200 outline-none transition-colors hover:border-slate-700 focus-visible:border-purple-500/40"
        onClick={togglePicker}
      >
        <span
          className="h-5 w-5 rounded-md border border-white/10 shadow-inner"
          style={{ backgroundColor: colorValue }}
        />
        <span className="tracking-[0.18em] text-slate-300">{colorValue}</span>
      </button>

      <Popover
        open={isOpen}
        anchorRect={anchorRect}
        className="rounded-[14px] backdrop-blur-md"
        offset={10}
        zIndex={420}
      >
        <div ref={pickerRef}>
          <SketchPicker color={colorValue} onChange={handleColorChange} />
        </div>
      </Popover>
    </div>
  );
};

export default ColorPickerField;
