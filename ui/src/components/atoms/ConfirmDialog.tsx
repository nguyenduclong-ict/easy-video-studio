import { memo } from "react";
import { createPortal } from "react-dom";
import Button from "./Button";
import { useI18n } from "../../i18n";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  message: string;
  cancelLabel?: string;
  confirmLabel?: string;
  width?: number;
}

const ConfirmDialog = memo(
  ({
    isOpen,
    onClose,
    onConfirm,
    message,
    cancelLabel,
    confirmLabel,
    width = 256,
  }: ConfirmDialogProps) => {
    const { t } = useI18n();

    if (!isOpen) return null;
    if (typeof document === "undefined") return null;
    return createPortal(
      <>
        <div className="fixed inset-x-0 top-0 z-[211] h-10 bg-transparent pywebview-drag-region" />
        <div
          className="fixed inset-0 z-[210] flex items-center justify-center bg-black/20 p-3"
          onClick={onClose}
        >
          <div
            className="rounded-2xl border border-white/10 bg-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.5)] ring-1 ring-white/5"
            style={{ width: `${width}px` }}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="p-4 pb-3">
              <p className="text-sm leading-6 text-slate-200">{message}</p>
            </div>
            <div className="flex justify-end gap-2 px-4 pb-4">
              <Button variant="secondary" size="sm" onClick={onClose}>
                {cancelLabel ?? t("Cancel")}
              </Button>
              <Button variant="danger" size="sm" onClick={onConfirm}>
                {confirmLabel ?? t("Confirm")}
              </Button>
            </div>
          </div>
        </div>
      </>,
      document.body,
    );
  },
);

ConfirmDialog.displayName = "ConfirmDialog";
export default ConfirmDialog;
