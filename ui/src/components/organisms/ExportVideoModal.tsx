import { Film, FolderOpen, Volume2 } from "lucide-react";
import { pyApi } from "../../api";
import { Button, IconButton, Input, ModalFrame, Select } from "../atoms";
import { useI18n } from "../../i18n";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useSettingsStore } from "../../stores/settingsStore";
import type { ExportSettings } from "../../types";

const RESOLUTION_OPTIONS_BY_RATIO: Record<
  string,
  Array<{ label: string; value: ExportSettings["resolution"] }>
> = {
  "9:16": [
    { label: "720 x 1280", value: "720x1280" },
    { label: "1080 x 1920", value: "1080x1920" },
    { label: "1440 x 2560", value: "1440x2560" },
  ],
  "16:9": [
    { label: "1280 x 720", value: "1280x720" },
    { label: "1920 x 1080", value: "1920x1080" },
    { label: "2560 x 1440", value: "2560x1440" },
  ],
  "1:1": [
    { label: "720 x 720", value: "720x720" },
    { label: "1080 x 1080", value: "1080x1080" },
    { label: "1440 x 1440", value: "1440x1440" },
  ],
  "4:5": [
    { label: "864 x 1080", value: "864x1080" },
    { label: "1080 x 1350", value: "1080x1350" },
    { label: "1440 x 1800", value: "1440x1800" },
  ],
};

const FPS_OPTIONS: Array<{ label: string; value: `${ExportSettings["fps"]}` }> =
  [
    { label: "24 FPS", value: "24" },
    { label: "30 FPS", value: "30" },
    { label: "60 FPS", value: "60" },
  ];

const QUALITY_OPTIONS: Array<{
  label: string;
  value: ExportSettings["quality"];
}> = [
  { label: "Draft", value: "draft" },
  { label: "Balanced", value: "balanced" },
  { label: "High", value: "high" },
];

const AUDIO_BITRATE_OPTIONS: Array<{
  label: string;
  value: ExportSettings["audioBitrate"];
}> = [
  { label: "128 kbps", value: "128k" },
  { label: "192 kbps", value: "192k" },
  { label: "320 kbps", value: "320k" },
];

const FORMAT_OPTIONS: Array<{
  label: string;
  value: ExportSettings["format"];
}> = [
  { label: "MP4", value: "mp4" },
  { label: "MOV", value: "mov" },
];

function formatElapsedTime(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) {
    return "0.0s";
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
  return `${minutes}m ${remainingSeconds.toString().padStart(2, "0")}s`;
}

export default function ExportVideoModal() {
  const { t } = useI18n();
  const isOpen = useProjectSessionStore((state) => state.isExportModalOpen);
  const isRendering = useProjectSessionStore((state) => state.isRendering);
  const aspectRatio = useProjectSessionStore((state) => state.aspectRatio);
  const exportProgress = useProjectSessionStore(
    (state) => state.exportProgress,
  );
  const exportSettings = useProjectSessionStore(
    (state) => state.exportSettings,
  );
  const setExportSettings = useProjectSessionStore(
    (state) => state.setExportSettings,
  );
  const setIsExportModalOpen = useProjectSessionStore(
    (state) => state.setIsExportModalOpen,
  );
  const confirmExportVideo = useProjectSessionStore(
    (state) => state.confirmExportVideo,
  );
  const cancelExportVideo = useProjectSessionStore(
    (state) => state.cancelExportVideo,
  );
  const isCancellingExport = useProjectSessionStore(
    (state) => state.isCancellingExport,
  );
  const setExportDefaults = useSettingsStore(
    (state) => state.setExportDefaults,
  );

  const updateSettings = (
    patch:
      | Partial<ExportSettings>
      | ((prev: ExportSettings) => Partial<ExportSettings>),
  ) => {
    setExportSettings?.((prev) => ({
      ...prev,
      ...(typeof patch === "function" ? patch(prev) : patch),
    }));
  };

  const resolutionOptions =
    RESOLUTION_OPTIONS_BY_RATIO[aspectRatio] ??
    RESOLUTION_OPTIONS_BY_RATIO["9:16"];

  const handleSelectOutputDirectory = async () => {
    if (isRendering) {
      return;
    }
    const result = await pyApi.selectProjectDirectory();
    if (!result.success) {
      if (result.error && result.error !== "Cancelled") {
        alert(result.error);
      }
      return;
    }
    if (!result.path) {
      return;
    }
    updateSettings({ outputDirectory: result.path });
    setExportDefaults?.((prev) => ({
      ...prev,
      outputDirectory: result.path!,
    }));
  };

  const handleCloseModal = () => {
    if (isRendering) {
      void cancelExportVideo?.();
      return;
    }
    setIsExportModalOpen?.(false);
  };

  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={handleCloseModal}
      title={t("Export Video")}
      icon={Film}
      width="w-[520px]"
      footer={
        <>
          <Button
            variant="secondary"
            onClick={handleCloseModal}
            disabled={isCancellingExport}
          >
            {isCancellingExport ? t("Cancelling...") : t("Cancel")}
          </Button>
          <Button
            onClick={() => void confirmExportVideo?.()}
            disabled={isRendering || isCancellingExport}
          >
            {isRendering ? t("Rendering...") : t("Export")}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <Input
              label={t("File name")}
              value={exportSettings.fileName}
              onChange={(event) =>
                updateSettings({ fileName: event.target.value })
              }
              disabled={isRendering}
              placeholder="export"
            />
          </div>

          <div className="col-span-2">
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Export folder")}
              </label>
              <div className="flex items-end gap-2">
                <Input
                  value={exportSettings.outputDirectory}
                  readOnly
                  disabled={isRendering}
                  placeholder={t("Default app output folder")}
                />
                <IconButton
                  icon={FolderOpen}
                  title={t("Choose export folder")}
                  onClick={() => void handleSelectOutputDirectory()}
                  disabled={isRendering}
                  className="mb-[2px] shrink-0 border border-slate-800 bg-slate-950"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.12em] text-slate-200">
            <Film size={14} className="text-violet-400" />
            <span>{t("Video")}</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label={t("Resolution")}
              value={exportSettings.resolution}
              onChange={(event) =>
                updateSettings({
                  resolution: event.target
                    .value as ExportSettings["resolution"],
                })
              }
              options={resolutionOptions}
              disabled={isRendering}
            />

            <Select
              label={t("FPS")}
              value={String(exportSettings.fps)}
              onChange={(event) =>
                updateSettings({
                  fps: Number(event.target.value) as ExportSettings["fps"],
                })
              }
              options={FPS_OPTIONS}
              disabled={isRendering}
            />

            <Select
              label={t("Quality")}
              value={exportSettings.quality}
              onChange={(event) =>
                updateSettings({
                  quality: event.target.value as ExportSettings["quality"],
                })
              }
              options={QUALITY_OPTIONS}
              disabled={isRendering}
            />

            <Select
              label={t("Format")}
              value={exportSettings.format}
              onChange={(event) =>
                updateSettings({
                  format: event.target.value as ExportSettings["format"],
                })
              }
              options={FORMAT_OPTIONS}
              disabled={isRendering}
            />

            <Select
              label={t("Video codec")}
              value={exportSettings.codec}
              onChange={(event) =>
                updateSettings({
                  codec: event.target.value as ExportSettings["codec"],
                })
              }
              options={[{ label: "H.264", value: "h264" }]}
              disabled
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
          <div className="mb-3 flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.12em] text-slate-200">
            <Volume2 size={14} className="text-blue-400" />
            <span>{t("Audio")}</span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="flex mt-auto items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300">
                  {t("Include audio")}
                </span>
                <input
                  type="checkbox"
                  checked={exportSettings.includeAudio}
                  onChange={(event) =>
                    updateSettings({ includeAudio: event.target.checked })
                  }
                  disabled={isRendering}
                  className="h-4 w-4 accent-blue-500"
                />
              </label>

              <Select
                label={t("Audio bitrate")}
                value={exportSettings.audioBitrate}
                onChange={(event) =>
                  updateSettings({
                    audioBitrate: event.target
                      .value as ExportSettings["audioBitrate"],
                  })
                }
                options={AUDIO_BITRATE_OPTIONS}
                disabled={isRendering || !exportSettings.includeAudio}
              />
            </div>
          </div>
        </div>

        {isRendering ? (
          <div className="space-y-2 rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-3 text-blue-200">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.12em]">
              <span>{exportProgress?.message ?? t("Rendering...")}</span>
              <span>{exportProgress?.percent ?? 0}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-950/60">
              <div
                className="h-full rounded-full bg-blue-400 transition-[width] duration-150"
                style={{ width: `${exportProgress?.percent ?? 0}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] font-medium text-blue-100/90">
              <span>{t("Render time")}</span>
              <span>{formatElapsedTime(exportProgress?.elapsedSeconds)}</span>
            </div>
          </div>
        ) : null}
      </div>
    </ModalFrame>
  );
}
