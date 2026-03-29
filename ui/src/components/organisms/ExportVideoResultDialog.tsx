import { AlertCircle, CheckCircle2, FolderOpen } from "lucide-react";
import { Button, ModalFrame } from "../atoms";
import { useI18n } from "../../i18n";
import { useProjectSessionStore } from "../../stores/projectSessionStore";

function formatRenderDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "0s";
  }
  if (seconds < 10) {
    return `${seconds.toFixed(1)}s`;
  }

  const roundedSeconds = Math.round(seconds);
  const minutes = Math.floor(roundedSeconds / 60);
  const remainingSeconds = roundedSeconds % 60;
  if (minutes <= 0) {
    return `${remainingSeconds}s`;
  }
  return `${minutes}m ${remainingSeconds}s`;
}

export default function ExportVideoResultDialog() {
  const { t } = useI18n();
  const exportResult = useProjectSessionStore((state) => state.exportResult);
  const exportElapsedSeconds = useProjectSessionStore(
    (state) => state.exportElapsedSeconds,
  );
  const closeExportResult = useProjectSessionStore(
    (state) => state.closeExportResult,
  );
  const openExportResultFolder = useProjectSessionStore(
    (state) => state.openExportResultFolder,
  );

  const isOpen = exportResult?.isOpen ?? false;
  const isSuccess = exportResult?.tone === "success";
  const renderDurationLabel =
    typeof exportElapsedSeconds === "number"
      ? formatRenderDuration(exportElapsedSeconds)
      : null;

  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={() => closeExportResult?.()}
      title={isSuccess ? t("Export Complete") : t("Export Failed")}
      icon={isSuccess ? CheckCircle2 : AlertCircle}
      width="w-[520px]"
      footer={
        <>
          {isSuccess && exportResult?.path ? (
            <Button
              variant="secondary"
              onClick={() => void openExportResultFolder?.()}
            >
              <FolderOpen size={14} />
              {t("Open folder")}
            </Button>
          ) : null}
          <Button onClick={() => closeExportResult?.()}>{t("Close")}</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div
          className={`rounded-xl border px-4 py-3 text-sm leading-6 ${
            isSuccess
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-100"
              : "border-rose-500/25 bg-rose-500/10 text-rose-100"
          }`}
        >
          {exportResult?.message}
        </div>
        {isSuccess && exportResult?.path ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs text-slate-400">
            <div className="mb-1 font-semibold uppercase tracking-[0.12em] text-slate-500">
              {t("Export path")}
            </div>
            <div className="break-all text-slate-200">{exportResult.path}</div>
          </div>
        ) : null}
        {isSuccess && renderDurationLabel ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-xs text-slate-400">
            <div className="mb-1 font-semibold uppercase tracking-[0.12em] text-slate-500">
              {t("Render time")}
            </div>
            <div className="text-sm font-medium text-slate-100">
              {renderDurationLabel}
            </div>
          </div>
        ) : null}
      </div>
    </ModalFrame>
  );
}
