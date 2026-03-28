import { memo } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import IconButton from "./IconButton";

interface ModalFrameProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  icon?: any;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}

const ModalFrame = memo(
  ({
    isOpen,
    onClose,
    title,
    icon: Icon,
    children,
    footer,
    width = "w-[400px]",
  }: ModalFrameProps) => {
    if (!isOpen) return null;
    if (typeof document === "undefined") return null;
    return createPortal(
      <>
        <div className="fixed inset-x-0 top-0 z-[201] h-10 bg-transparent pywebview-drag-region" />
        <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div
            className={`${width} bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden ring-1 ring-white/5`}
          >
            <div className="flex h-10 flex-none justify-between items-center px-4 border-b border-slate-800 bg-slate-900/50">
              <div className="flex items-center gap-3 text-white">
                <div className="p-1.5 bg-blue-500/10 rounded-lg text-blue-400">
                  {Icon && <Icon size={18} />}
                </div>
                <h2 className="text-[12px] font-black uppercase tracking-[0.1em]">
                  {title}
                </h2>
              </div>
              <IconButton icon={X} onClick={onClose} />
            </div>
            <div className="scrollbar flex-1 overflow-y-auto p-5">
              {children}
            </div>
            {footer && (
              <div className="p-4 border-t border-slate-800 bg-slate-900/50 flex justify-end gap-3">
                {footer}
              </div>
            )}
          </div>
        </div>
      </>,
      document.body,
    );
  },
);

ModalFrame.displayName = "ModalFrame";
export default ModalFrame;
