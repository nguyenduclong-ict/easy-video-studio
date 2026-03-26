import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Clapperboard,
  FolderOpen,
  Image as ImageIcon,
  Music2,
  Plus,
  Sparkles,
  Video,
  Wand,
} from "lucide-react";
import { pyApi } from "../../api";
import {
  ConfirmDialog,
  IconButton,
  ModalFrame,
  SectionHeader,
  TabButton,
} from "../atoms";
import {
  LibraryAssetCard,
  LibraryDropzone,
  LibraryFilterTabs,
  ScriptEditorPanel,
} from "../molecules";
import type { LibraryAsset, Project, ProjectAsset } from "../../types";
import { EFFECT_PRESETS, TRANSITION_PRESETS } from "../../utils/editorPresets";
import { extractFilePaths } from "../../utils/dragFiles";
import { toMediaSrc } from "../../utils/media";
import type { SidebarMediaFilter } from "../molecules/left-sidebar/LibraryFilterTabs";

type LeftSidebarTab = "script" | "library" | "assets";
type AssetFilter = "image" | "video" | "audio";

interface LeftSidebarProps {
  project: Project;
  setProject: React.Dispatch<React.SetStateAction<Project | null>>;
  leftSidebarTab: LeftSidebarTab;
  setLeftSidebarTab: (v: LeftSidebarTab) => void;
  libraryFilter: SidebarMediaFilter;
  setLibraryFilter: (v: SidebarMediaFilter) => void;
  assetsFilter: AssetFilter;
  setAssetsFilter: (v: AssetFilter) => void;
  onLibraryDragStart: (
    e: React.DragEvent,
    item: Record<string, unknown>,
  ) => void;
  onLibraryDragEnd: () => void;
  libraryAssets: LibraryAsset[];
  projectAssets: ProjectAsset[];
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

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"]);
const VIDEO_EXTS = new Set([".mp4", ".mov", ".mkv", ".avi", ".webm", ".m4v"]);
const AUDIO_EXTS = new Set([".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg"]);

function inferMediaKindFromName(name: string | undefined): AssetFilter | null {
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

function inferMediaKindFromFile(file: File): AssetFilter | null {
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
} as const;

const LeftSidebar: React.FC<LeftSidebarProps> = ({
  project,
  setProject,
  leftSidebarTab,
  setLeftSidebarTab,
  libraryFilter,
  setLibraryFilter,
  assetsFilter,
  setAssetsFilter,
  onLibraryDragStart,
  onLibraryDragEnd,
  libraryAssets,
  projectAssets,
  onAddLibraryAssets,
  onUploadLibraryFiles,
  onRemoveLibraryAsset,
  onAddProjectAssets,
  onUploadProjectFiles,
  onRemoveProjectAsset,
}) => {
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
    () => projectAssets.filter((item) => item.kind === assetsFilter),
    [assetsFilter, projectAssets],
  );

  const canImportLibraryFiles =
    libraryFilter === "image" ||
    libraryFilter === "video" ||
    libraryFilter === "audio";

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
              description: "Media",
              accept: {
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

  const openPreview = useCallback(
    (
      kind: "image" | "video" | "audio",
      name: string,
      path: string | undefined,
    ) => {
      const src = toMediaSrc(path, mediaServerInfo);
      if (!src) {
        alert("Không thể preview asset này.");
        return;
      }
      setPreviewAsset({ kind, name, src });
    },
    [mediaServerInfo],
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

  const libraryGrid = useMemo(
    () => (
      <div
        className="grid grid-cols-2 gap-2 content-start"
        style={gridContainerStyle}
      >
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
              previewSrc={previewSrc}
              onDragStart={onLibraryDragStart}
              onDragEnd={onLibraryDragEnd}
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
      visibleLibraryItems,
    ],
  );

  const projectGrid = useMemo(
    () => (
      <div
        className="grid grid-cols-2 gap-2 content-start"
        style={gridContainerStyle}
      >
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
            assetsFilter === "image"
              ? toMediaSrc(asset.path, mediaServerInfo)
              : undefined;
          return (
            <LibraryAssetCard
              key={asset.id}
              item={item}
              kind={assetsFilter}
              previewSrc={previewSrc}
              onDragStart={onLibraryDragStart}
              onDragEnd={onLibraryDragEnd}
              onPreview={() =>
                openPreview(assetsFilter, asset.name, asset.path)
              }
              onRemove={projectRemoveHandlers.get(asset.id)}
            />
          );
        })}
      </div>
    ),
    [
      assetsFilter,
      mediaServerInfo,
      onLibraryDragEnd,
      onLibraryDragStart,
      openPreview,
      projectRemoveHandlers,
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
    <div className="w-80 border-r border-slate-800 flex flex-col bg-slate-900/40 z-30 shadow-2xl">
      <div className="flex bg-slate-900/80 p-1 border-b border-slate-800 shrink-0">
        {(["script", "library", "assets"] as const).map((tab) => (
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
            {tab === "script"
              ? "Script"
              : tab === "library"
                ? "Library"
                : "Assets"}
          </TabButton>
        ))}
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        <div
          className={
            leftSidebarTab === "script"
              ? "flex-1 min-h-0 flex flex-col overflow-hidden"
              : "hidden"
          }
        >
          <ScriptEditorPanel
            script={project.script ?? ""}
            onChange={(script) =>
              setProject((prev) => (prev ? { ...prev, script } : null))
            }
          />
        </div>

        <div
          className={
            leftSidebarTab === "library"
              ? "flex-1 flex overflow-hidden"
              : "hidden"
          }
        >
          <LibraryFilterTabs
            value={libraryFilter}
            onChange={setLibraryFilter}
          />
          <div
            className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-2"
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
            <SectionHeader
              icon={
                libraryFilter === "effect"
                  ? Sparkles
                  : libraryFilter === "transition"
                    ? Wand
                    : Clapperboard
              }
              title={
                libraryFilter === "effect"
                  ? "Effects"
                  : libraryFilter === "transition"
                    ? "Transitions"
                    : `Library ${libraryFilter}`
              }
            >
              {canImportLibraryFiles ? (
                <IconButton
                  icon={Plus}
                  onClick={() => void onAddLibraryAssets(libraryFilter)}
                  title="Thêm asset"
                />
              ) : null}
            </SectionHeader>
            {canImportLibraryFiles ? (
              <LibraryDropzone active={isLibraryDropActive} />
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
            tabs={["image", "video", "audio"]}
          />
          <div
            className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-2"
            onDragOver={(e) => {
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
            <SectionHeader icon={FolderOpen} title="Project Assets">
              <IconButton
                icon={Plus}
                onClick={() => void handlePickProjectAssets()}
                title="Chọn file"
              />
            </SectionHeader>
            <LibraryDropzone active={isAssetsDropActive} />
            {projectGrid}
          </div>
        </div>
      </div>

      <ModalFrame
        isOpen={Boolean(previewAsset)}
        onClose={() => setPreviewAsset(null)}
        title={previewAsset ? `Preview: ${previewAsset.name}` : "Preview"}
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
        message="Bạn có chắc muốn xóa asset này khỏi gallery?"
        onConfirm={() => {
          if (!confirmDelete) {
            return;
          }
          void onRemoveLibraryAsset(confirmDelete.assetId);
          setConfirmDelete(null);
        }}
      />
    </div>
  );
};

export default LeftSidebar;
