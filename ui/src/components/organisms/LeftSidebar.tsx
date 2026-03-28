import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FolderPlus,
  Image as ImageIcon,
  Music2,
  Sparkles,
  Video,
  Wand,
} from "lucide-react";
import { pyApi } from "../../api";
import { ConfirmDialog, ModalFrame, SectionHeader, TabButton } from "../atoms";
import {
  LibraryAssetCard,
  LibraryDropzone,
  LibraryFilterTabs,
  ScriptEditorPanel,
} from "../molecules";
import type { ProjectAsset } from "../../types";
import { EFFECT_PRESETS, TRANSITION_PRESETS } from "../../utils/editorPresets";
import { extractFilePaths } from "../../utils/dragFiles";
import { toMediaSrc } from "../../utils/media";
import { useI18n } from "../../i18n";
import { useAssetInspectorStore } from "../../stores/assetInspectorStore";
import { useLibraryStore } from "../../stores/libraryStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useShellUiStore } from "../../stores/shellUiStore";
import { useTimelineEditorStore } from "../../stores/timelineEditorStore";

type AssetFilter = "script" | "all" | "image" | "video" | "audio";

interface LeftSidebarProps {
  onAddLibraryAssets: (
    kind: "image" | "video" | "audio",
    paths?: string[],
  ) => Promise<void>;
  onUploadLibraryFiles: (
    kind: "image" | "video" | "audio",
    files: File[],
  ) => Promise<void>;
  onRemoveLibraryAsset: (assetId: string) => Promise<void>;
  onAddProjectAssets: (paths: string[]) => Promise<void>;
  onUploadProjectFiles: (files: File[]) => Promise<void>;
  onRemoveProjectAsset: (assetId: string) => Promise<void>;
}

interface PreviewAssetState {
  kind: "image" | "video" | "audio";
  name: string;
  src: string;
}

interface ConfirmDeleteState {
  assetId: string;
}

interface AssetContextMenuState {
  asset: ProjectAsset;
  x: number;
  y: number;
}

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"]);
const noopLibraryDragEnd = () => {};
const noopLibraryDragStart = () => {};

function inferMediaKindFromName(
  name: string | undefined,
): Exclude<AssetFilter, "all" | "script"> | null {
  if (!name) {
    return null;
  }
  const normalized = name.toLowerCase();
  const dotIndex = normalized.lastIndexOf(".");
  if (dotIndex < 0) {
    return null;
  }
  const extension = normalized.slice(dotIndex);
  if (IMAGE_EXTS.has(extension)) {
    return "image";
  }
  if (VIDEO_EXTS.has(extension)) {
    return "video";
  }
  if (AUDIO_EXTS.has(extension)) {
    return "audio";
  }
  return null;
}

function inferMediaKindFromFile(
  file: File,
): Exclude<AssetFilter, "all" | "script"> | null {
  if (file.type.startsWith("image/")) {
    return "image";
  }
  if (file.type.startsWith("video/")) {
    return "video";
  }
  if (file.type.startsWith("audio/")) {
    return "audio";
  }
  return inferMediaKindFromName(file.name);
}

const gridContainerStyle = {
  contentVisibility: "auto",
  containIntrinsicSize: "1px 1200px",
  gridTemplateColumns: "repeat(auto-fill, minmax(76px, 1fr))",
} as const;

const LeftSidebar: React.FC<LeftSidebarProps> = ({
  onAddLibraryAssets,
  onUploadLibraryFiles,
  onRemoveLibraryAsset,
  onAddProjectAssets,
  onUploadProjectFiles,
  onRemoveProjectAsset,
}) => {
  const { t } = useI18n();
  const project = useProjectSessionStore((state) => state.project);
  const setProject = useProjectSessionStore((state) => state.setProject);
  const leftSidebarTab = useShellUiStore((state) => state.leftSidebarTab);
  const setLeftSidebarTab = useShellUiStore((state) => state.setLeftSidebarTab);
  const libraryFilter = useShellUiStore((state) => state.libraryFilter);
  const setLibraryFilter = useShellUiStore((state) => state.setLibraryFilter);
  const assetsFilter = useShellUiStore((state) => state.assetsFilter);
  const setAssetsFilter = useShellUiStore((state) => state.setAssetsFilter);
  const onLibraryDragStart = useLibraryStore(
    (state) => state.handleLibraryDragStart,
  );
  const onLibraryDragEnd = useLibraryStore(
    (state) => state.handleLibraryDragEnd,
  );
  const selectedAsset = useAssetInspectorStore((state) => state.selectedAsset);
  const setSelectedAsset = useAssetInspectorStore(
    (state) => state.setSelectedAsset,
  );
  const clearTimelineSelection = useTimelineEditorStore(
    (state) => state.setSelectedIds,
  );
  const libraryAssets = useLibraryStore((state) => state.libraryAssets);
  const projectAssets = useMemo(() => project?.assets ?? [], [project?.assets]);
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const [isLibraryDropActive, setIsLibraryDropActive] = useState(false);
  const [isAssetsDropActive, setIsAssetsDropActive] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<PreviewAssetState | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteState | null>(
    null,
  );
  const [assetContextMenu, setAssetContextMenu] =
    useState<AssetContextMenuState | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await pyApi.getMediaServerInfo();
      if (!cancelled && result.success && result.serverUrl && result.token) {
        setMediaServerInfo({
          serverUrl: result.serverUrl,
          token: result.token,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!assetContextMenu) {
      return;
    }
    const closeMenu = () => setAssetContextMenu(null);
    window.addEventListener("click", closeMenu);
    window.addEventListener("contextmenu", closeMenu);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("contextmenu", closeMenu);
    };
  }, [assetContextMenu]);

  const visibleLibraryItems = useMemo(() => {
    if (libraryFilter === "effect") {
      return EFFECT_PRESETS as unknown as Array<Record<string, unknown>>;
    }
    if (libraryFilter === "transition") {
      return TRANSITION_PRESETS as unknown as Array<Record<string, unknown>>;
    }
    return libraryAssets.filter((item) => item.kind === libraryFilter);
  }, [libraryAssets, libraryFilter]);

  const visibleProjectAssets = useMemo(
    () =>
      assetsFilter === "script"
        ? []
        : assetsFilter === "all"
          ? projectAssets
          : projectAssets.filter((item) => item.kind === assetsFilter),
    [assetsFilter, projectAssets],
  );

  const usedProjectAssetIds = useMemo(() => {
    const elements = project?.elements ?? [];
    return new Set(
      elements
        .map((element) => element.assetId)
        .filter((assetId): assetId is string => typeof assetId === "string"),
    );
  }, [project?.elements]);

  const canImportLibraryFiles =
    libraryFilter === "image" ||
    libraryFilter === "video" ||
    libraryFilter === "audio";
  const isAssetsMediaView = assetsFilter !== "script";
  const showLibraryHeader =
    libraryFilter === "effect" || libraryFilter === "transition";

  async function handleDropIntoLibrary(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsLibraryDropActive(false);
    if (!canImportLibraryFiles) {
      return;
    }
    const paths = extractFilePaths(e);
    if (paths.length > 0) {
      await onAddLibraryAssets(libraryFilter, paths);
      const inferredKind = inferMediaKindFromName(paths[0]);
      if (inferredKind && inferredKind !== libraryFilter) {
        setLibraryFilter(inferredKind);
      }
      return;
    }
    const droppedFiles = Array.from(e.dataTransfer.files ?? []);
    if (droppedFiles.length === 0) {
      return;
    }
    await onUploadLibraryFiles(libraryFilter, droppedFiles);
    const inferredKind = inferMediaKindFromFile(droppedFiles[0]);
    if (inferredKind && inferredKind !== libraryFilter) {
      setLibraryFilter(inferredKind);
    }
  }

  async function handleDropIntoAssets(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsAssetsDropActive(false);
    if (!isAssetsMediaView) {
      return;
    }
    const paths = extractFilePaths(e);
    if (paths.length > 0) {
      await onAddProjectAssets(paths);
      return;
    }
    const droppedFiles = Array.from(e.dataTransfer.files ?? []);
    if (droppedFiles.length === 0) {
      return;
    }
    await onUploadProjectFiles(droppedFiles);
  }

  async function handlePickProjectAssets() {
    if (!isAssetsMediaView) {
      return;
    }
    const filePickerWindow = window as Window & {
      showOpenFilePicker?: (
        options?: unknown,
      ) => Promise<Array<{ getFile: () => Promise<File> }>>;
    };
    const picker =
      typeof window !== "undefined" &&
      typeof filePickerWindow.showOpenFilePicker === "function";
    if (picker) {
      try {
        const handles = await filePickerWindow.showOpenFilePicker?.({
          excludeAcceptAllOption: false,
          multiple: true,
          types: [
            {
              description: t("Media"),
              accept: {
                ...(assetsFilter === "all"
                  ? {
                      "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif"],
                      "video/*": [".mp4", ".mov", ".mkv", ".webm"],
                      "audio/*": [".mp3", ".wav", ".m4a", ".aac", ".ogg"],
                    }
                  : {}),
                ...(assetsFilter === "image"
                  ? { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif"] }
                  : {}),
                ...(assetsFilter === "video"
                  ? { "video/*": [".mp4", ".mov", ".mkv", ".webm"] }
                  : {}),
                ...(assetsFilter === "audio"
                  ? { "audio/*": [".mp3", ".wav", ".m4a", ".aac", ".ogg"] }
                  : {}),
              },
            },
          ],
        });
        const files = await Promise.all(
          handles?.map((handle) => handle.getFile()) ?? [],
        );
        if (files.length > 0) {
          await onUploadProjectFiles(files);
        }
        return;
      } catch (error) {
        const domError = error instanceof DOMException ? error.name : undefined;
        if (domError === "AbortError") {
          return;
        }
      }
    }

    const result = await pyApi.pickLibraryFiles(assetsFilter);
    if (!result.success || !result.paths?.length) {
      if (result.error && result.error !== "Cancelled") {
        alert(result.error);
      }
      return;
    }
    await onAddProjectAssets(result.paths);
  }

  async function handleAddProjectAssetToLibrary(asset: ProjectAsset) {
    await onAddLibraryAssets(asset.kind, [asset.path]);
    setLibraryFilter(asset.kind);
    setLeftSidebarTab("library");
    setAssetContextMenu(null);
  }

  const openPreview = useCallback(
    (
      kind: "image" | "video" | "audio",
      name: string,
      path: string | undefined,
    ) => {
      const src = toMediaSrc(path, mediaServerInfo);
      if (!src) {
        alert(t("Could not preview this asset."));
        return;
      }
      setPreviewAsset({ kind, name, src });
    },
    [mediaServerInfo, t],
  );

  const libraryRemoveHandlers = useMemo(
    () =>
      new Map(
        libraryAssets.map((asset) => [
          asset.id,
          () =>
            setConfirmDelete({
              assetId: asset.id,
            }),
        ]),
      ),
    [libraryAssets],
  );

  const projectRemoveHandlers = useMemo(
    () =>
      new Map(
        projectAssets.map((asset) => [
          asset.id,
          () => void onRemoveProjectAsset(asset.id),
        ]),
      ),
    [projectAssets, onRemoveProjectAsset],
  );

  const selectAsset = useCallback(
    (source: "library" | "project", assetId: string) => {
      clearTimelineSelection([]);
      setSelectedAsset({ assetId, source });
    },
    [clearTimelineSelection, setSelectedAsset],
  );

  const libraryGrid = useMemo(
    () => (
      <div className="grid gap-2 content-start" style={gridContainerStyle}>
        {visibleLibraryItems.map((item) => {
          const previewPath =
            typeof item.path === "string" ? item.path : undefined;
          const previewSrc =
            libraryFilter === "image" && previewPath
              ? toMediaSrc(previewPath, mediaServerInfo)
              : undefined;
          const canPreview =
            (libraryFilter === "image" ||
              libraryFilter === "video" ||
              libraryFilter === "audio") &&
            Boolean(previewPath);
          return (
            <LibraryAssetCard
              key={String(item.id)}
              item={item}
              kind={libraryFilter}
              isSelected={
                selectedAsset?.source === "library" &&
                selectedAsset.assetId === String(item.id)
              }
              previewSrc={previewSrc}
              onClick={() => selectAsset("library", String(item.id))}
              onDragStart={onLibraryDragStart ?? noopLibraryDragStart}
              onDragEnd={onLibraryDragEnd ?? noopLibraryDragEnd}
              onPreview={
                canPreview
                  ? () =>
                      openPreview(
                        libraryFilter,
                        String(item.name ?? "asset"),
                        previewPath,
                      )
                  : undefined
              }
              onRemove={
                canImportLibraryFiles && typeof item.id === "string"
                  ? libraryRemoveHandlers.get(item.id)
                  : undefined
              }
            />
          );
        })}
      </div>
    ),
    [
      canImportLibraryFiles,
      libraryFilter,
      libraryRemoveHandlers,
      mediaServerInfo,
      onLibraryDragEnd,
      onLibraryDragStart,
      openPreview,
      selectAsset,
      selectedAsset,
      visibleLibraryItems,
    ],
  );

  const projectGrid = useMemo(
    () => (
      <div className="grid gap-2 content-start" style={gridContainerStyle}>
        {visibleProjectAssets.map((asset) => {
          const item = {
            assetId: asset.id,
            id: asset.id,
            kind: asset.kind,
            name: asset.name,
            path: asset.path,
            duration: asset.duration,
          };
          const previewSrc =
            asset.kind === "image"
              ? toMediaSrc(asset.path, mediaServerInfo)
              : undefined;
          return (
            <LibraryAssetCard
              key={asset.id}
              item={item}
              kind={asset.kind}
              isSelected={
                selectedAsset?.source === "project" &&
                selectedAsset.assetId === asset.id
              }
              previewSrc={previewSrc}
              onClick={() => selectAsset("project", asset.id)}
              onDragStart={onLibraryDragStart ?? noopLibraryDragStart}
              onDragEnd={onLibraryDragEnd ?? noopLibraryDragEnd}
              onPreview={() => openPreview(asset.kind, asset.name, asset.path)}
              onRemove={projectRemoveHandlers.get(asset.id)}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setAssetContextMenu({
                  asset,
                  x: e.clientX,
                  y: e.clientY,
                });
              }}
              isUsedInTimeline={usedProjectAssetIds.has(asset.id)}
            />
          );
        })}
      </div>
    ),
    [
      mediaServerInfo,
      onLibraryDragEnd,
      onLibraryDragStart,
      openPreview,
      projectRemoveHandlers,
      selectAsset,
      selectedAsset,
      usedProjectAssetIds,
      visibleProjectAssets,
    ],
  );

  const previewIcon =
    previewAsset?.kind === "audio"
      ? Music2
      : previewAsset?.kind === "video"
        ? Video
        : ImageIcon;

  return (
    <div className="h-full w-full border-r border-slate-800 flex flex-col bg-slate-900/40 z-30 shadow-2xl">
      <div className="flex bg-slate-900/80 p-1 border-b border-slate-800 shrink-0">
        {(["library", "assets"] as const).map((tab) => (
          <TabButton
            key={tab}
            active={leftSidebarTab === tab}
            onClick={() => setLeftSidebarTab(tab)}
            className={`flex-1 py-1 rounded border ${
              leftSidebarTab === tab
                ? "bg-slate-800 text-pink-500 shadow-sm border-white/5"
                : "border-transparent"
            }`}
          >
            {tab === "library" ? t("Library") : t("Assets")}
          </TabButton>
        ))}
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        <div
          className={
            leftSidebarTab === "library"
              ? "flex-1 flex overflow-hidden"
              : "hidden"
          }
        >
          <LibraryFilterTabs
            value={libraryFilter}
            onChange={(value) =>
              setLibraryFilter(value as typeof libraryFilter)
            }
            compact
          />
          <div
            className="scrollbar flex-1 overflow-y-auto p-2 flex flex-col gap-2"
            onDragOver={(e) => {
              if (!canImportLibraryFiles) {
                return;
              }
              e.preventDefault();
              setIsLibraryDropActive(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
                return;
              }
              setIsLibraryDropActive(false);
            }}
            onDrop={handleDropIntoLibrary}
          >
            {showLibraryHeader ? (
              <SectionHeader
                icon={libraryFilter === "effect" ? Sparkles : Wand}
                title={
                  libraryFilter === "effect" ? t("Effects") : t("Transitions")
                }
              />
            ) : null}
            {canImportLibraryFiles ? (
              <LibraryDropzone
                active={isLibraryDropActive}
                onClick={() => void onAddLibraryAssets(libraryFilter)}
              />
            ) : null}
            {libraryGrid}
          </div>
        </div>

        <div
          className={
            leftSidebarTab === "assets"
              ? "flex-1 flex overflow-hidden"
              : "hidden"
          }
        >
          <LibraryFilterTabs
            value={assetsFilter}
            onChange={(value) => setAssetsFilter(value as AssetFilter)}
            tabs={["script", "all", "image", "video", "audio"]}
            compact
          />
          <div
            className="scrollbar flex-1 overflow-y-auto p-2 flex flex-col gap-2"
            onDragOver={(e) => {
              if (!isAssetsMediaView) {
                return;
              }
              e.preventDefault();
              setIsAssetsDropActive(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
                return;
              }
              setIsAssetsDropActive(false);
            }}
            onDrop={handleDropIntoAssets}
          >
            {assetsFilter === "script" ? (
              <ScriptEditorPanel
                script={project?.script ?? ""}
                onChange={(script) =>
                  setProject?.((prev) => (prev ? { ...prev, script } : null))
                }
              />
            ) : (
              <>
                <LibraryDropzone
                  active={isAssetsDropActive}
                  onClick={() => void handlePickProjectAssets()}
                />
                {projectGrid}
              </>
            )}
          </div>
        </div>
      </div>

      <ModalFrame
        isOpen={Boolean(previewAsset)}
        onClose={() => setPreviewAsset(null)}
        title={
          previewAsset ? `${t("Preview")}: ${previewAsset.name}` : t("Preview")
        }
        icon={previewIcon}
        width="w-[720px]"
      >
        {previewAsset?.kind === "image" ? (
          <img
            src={previewAsset.src}
            alt={previewAsset.name}
            className="w-full max-h-[70vh] object-contain rounded-xl bg-slate-950"
          />
        ) : previewAsset?.kind === "video" ? (
          <video
            src={previewAsset.src}
            controls
            className="w-full max-h-[70vh] rounded-xl bg-slate-950"
          />
        ) : previewAsset?.kind === "audio" ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-6 text-white">
            <div className="mb-4 text-sm font-semibold truncate">
              {previewAsset.name}
            </div>
            <audio src={previewAsset.src} controls className="w-full" />
          </div>
        ) : null}
      </ModalFrame>

      <ConfirmDialog
        isOpen={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        message={t(
          "Are you sure you want to delete this asset from the gallery?",
        )}
        onConfirm={() => {
          if (!confirmDelete) {
            return;
          }
          void onRemoveLibraryAsset(confirmDelete.assetId);
          setConfirmDelete(null);
        }}
      />
      {assetContextMenu ? (
        <div
          className="fixed z-[120] min-w-[180px] overflow-hidden rounded-xl border border-slate-700 bg-slate-950/95 shadow-2xl backdrop-blur"
          style={{
            left: assetContextMenu.x,
            top: assetContextMenu.y,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-slate-100 transition-colors hover:bg-slate-800"
            onClick={() =>
              void handleAddProjectAssetToLibrary(assetContextMenu.asset)
            }
          >
            <FolderPlus size={14} className="text-pink-400" />
            <span>{t("Add to library")}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default LeftSidebar;
