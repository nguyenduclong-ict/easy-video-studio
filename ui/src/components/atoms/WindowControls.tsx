import { memo } from "react";
import { Minus, Square, X } from "lucide-react";
import { cn } from "../../utils/cn";

const WindowControls = memo(
  ({ transparent = false }: { transparent?: boolean }) => {
    return (
      <div
        className={cn(
          "flex items-center h-full shrink-0 no-drag",
          !transparent && "bg-slate-900/50 ml-2 rounded-lg overflow-hidden",
        )}
      >
        <button
          onClick={() => {
            if (window.pywebview) window.pywebview.api.minimize_window();
            else console.log("Minimize");
          }}
          className="w-8 h-8 flex items-center justify-center text-slate-500 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <Minus size={14} />
        </button>
        <button
          onClick={() => {
            if (window.pywebview) window.pywebview.api.maximize_window();
            else console.log("Maximize");
          }}
          className="w-8 h-8 flex items-center justify-center text-slate-500 hover:bg-slate-800 hover:text-white transition-colors"
        >
          <Square size={10} />
        </button>
        <button
          onClick={() => {
            if (window.pywebview) window.pywebview.api.close_window();
            else console.log("Close");
          }}
          className="w-10 h-8 flex items-center justify-center text-slate-500 hover:bg-red-600 hover:text-white transition-colors"
        >
          <X size={16} />
        </button>
      </div>
    );
  },
);

WindowControls.displayName = "WindowControls";
export default WindowControls;
