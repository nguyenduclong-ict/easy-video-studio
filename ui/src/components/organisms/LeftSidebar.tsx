import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Clapperboard,
  FolderPlus,
  Import,
  Image as ImageIcon,
  Library,
  Music2,
  ScrollText,
  Sparkles,
  Video,
  Wand2,
} from "lucide-react";
import { pyApi } from "../../api";
import { generateId } from "../../constants";
import { ConfirmDialog, ModalFrame, TabButton } from "../atoms";
import {
  LibraryAssetCard,
  LibraryDropzone,
  LibraryFilterTabs,
  ScriptEditorPanel,
} from "../molecules";
import type { LeftSidebarTab } from "../../stores/shellUiStore";
import type { ProjectAsset } from "../../types";
import { createDefaultCaptionStyle } from "../../utils/captions";
import { EFFECT_PRESETS, TRANSITION_PRESETS } from "../../utils/editorPresets";
import { extractFilePaths } from "../../utils/dragFiles";
import { toMediaSrc } from "../../utils/media";
import { useI18n } from "../../i18n";
import { useAssetInspectorStore } from "../../stores/assetInspectorStore";
import { useLibraryStore } from "../../stores/libraryStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useShellUiStore } from "../../stores/shellUiStore";
import { useTimelineEditorStore } from "../../stores/timelineEditorStore";

type AssetFilter = "all" | "image" | "video" | "audio";
type MediaKind = "image" | "video" | "audio";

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
  kind: MediaKind;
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

const SIDEBAR_TABS: Array<{
  id: LeftSidebarTab;
  icon: typeof Library;
  label: string;
}> = [
  { id: "assets", icon: Clapperboard, label: "Assets" },
  { id: "script", icon: ScrollText, label: "Script" },
  { id: "caption", icon: Import, label: "Caption" },
  { id: "effects", icon: Sparkles, label: "Effects" },
  { id: "transitions", icon: Wand2, label: "Transitions" },
  { id: "gallery", icon: Library, label: "Gallery" },
];

function inferMediaKindFromName(name: string | undefined): MediaKind | null {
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

function inferMediaKindFromFile(file: File): MediaKind | null {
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
  const applyProjectUpdate = useProjectSessionStore(
    (state) => state.applyProjectUpdate,
  );
  const generateTrackId = useProjectSessionStore(
    (state) => state.generateTrackId,
  );
  const leftSidebarTab = useShellUiStore((state) => state.leftSidebarTab);
  const setLeftSidebarTab = useShellUiStore((state) => state.setLeftSidebarTab);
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
  const [galleryFilter, setGalleryFilter] = useState<AssetFilter>("all");
  const [isGalleryDropActive, setIsGalleryDropActive] = useState(false);
  const [isAssetsDropActive, setIsAssetsDropActive] = useState(false);
  const [previewAsset, setPreviewAsset] = useState<PreviewAssetState | null>(
    null,
  );
  const [confirmDelete, setConfirmDelete] = useState<ConfirmDeleteState | null>(
    null,
  );
  const [assetContextMenu, setAssetContextMenu] =
    useState<AssetContextMenuState | null>(null);
  const [captionSrtDraft, setCaptionSrtDraft] = useState("");
  const [captionImportError, setCaptionImportError] = useState<string | null>(
    null,
  );
  const [isCaptionDropActive, setIsCaptionDropActive] = useState(false);
  const [isImportingCaptions, setIsImportingCaptions] = useState(false);
  const captionFileInputRef = useRef<HTMLInputElement | null>(null);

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

  const usedProjectAssetIds = useMemo(() => {
    const elements = project?.elements ?? [];
    return new Set(
      elements
        .map((element) => element.assetId)
        .filter((assetId): assetId is string => typeof assetId === "string"),
    );
  }, [project?.elements]);

  const visibleGalleryAssets = useMemo(
    () =>
      galleryFilter === "all"
        ? libraryAssets
        : libraryAssets.filter((item) => item.kind === galleryFilter),
    [galleryFilter, libraryAssets],
  );
  const visibleProjectAssets = useMemo(
    () =>
      assetsFilter === "all"
        ? projectAssets
        : projectAssets.filter((item) => item.kind === assetsFilter),
    [assetsFilter, projectAssets],
  );
  const projectAssetsById = useMemo(
    () => new Map(projectAssets.map((asset) => [asset.id, asset] as const)),
    [projectAssets],
  );

  async function handleDropIntoGallery(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsGalleryDropActive(false);
    const paths = extractFilePaths(e);
    if (paths.length > 0) {
      const inferredKind = inferMediaKindFromName(paths[0]);
      if (!inferredKind) {
        return;
      }
      await onAddLibraryAssets(inferredKind, paths);
      return;
    }
    const droppedFiles = Array.from(e.dataTransfer.files ?? []);
    if (droppedFiles.length === 0) {
      return;
    }
    const inferredKind = inferMediaKindFromFile(droppedFiles[0]);
    if (!inferredKind) {
      return;
    }
    await onUploadLibraryFiles(inferredKind, droppedFiles);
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
              description: t("Media"),
              accept: {
                ...(assetsFilter === "all" || assetsFilter === "image"
                  ? { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif"] }
                  : {}),
                ...(assetsFilter === "all" || assetsFilter === "video"
                  ? { "video/*": [".mp4", ".mov", ".mkv", ".webm"] }
                  : {}),
                ...(assetsFilter === "all" || assetsFilter === "audio"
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

  async function handlePickLibraryAssets() {
    const result = await pyApi.pickLibraryFiles(galleryFilter);
    if (!result.success || !result.paths?.length) {
      if (result.error && result.error !== "Cancelled") {
        alert(result.error);
      }
      return;
    }
    await onAddLibraryAssets(
      galleryFilter === "all"
        ? (inferMediaKindFromName(result.paths[0]) ?? "image")
        : galleryFilter,
      result.paths,
    );
  }

  async function handleAddProjectAssetToLibrary(asset: ProjectAsset) {
    await onAddLibraryAssets(asset.kind, [asset.path]);
    setLeftSidebarTab("gallery");
    setAssetContextMenu(null);
  }

  const loadCaptionFile = useCallback(
    async (file: File) => {
      const lowerName = file.name.toLowerCase();
      const isSrt =
        file.type === "application/x-subrip" ||
        file.type === "text/plain" ||
        lowerName.endsWith(".srt");
      if (!isSrt) {
        setCaptionImportError(t("Please choose an .srt file."));
        return;
      }
      const content = await file.text();
      setCaptionSrtDraft(content);
      setCaptionImportError(null);
    },
    [t],
  );

  const handlePickCaptionFile = useCallback(() => {
    captionFileInputRef.current?.click();
  }, []);

  const handleCaptionFileInputChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const input = e.currentTarget;
      const file = input.files?.[0];
      if (!file) {
        return;
      }
      await loadCaptionFile(file);
      input.value = "";
    },
    [loadCaptionFile],
  );

  const handleDropCaptionFile = useCallback(
    async (e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      setIsCaptionDropActive(false);
      const file = Array.from(e.dataTransfer.files ?? [])[0];
      if (!file) {
        return;
      }
      await loadCaptionFile(file);
    },
    [loadCaptionFile],
  );

  const handleImportCaptionSrt = useCallback(async () => {
    if (!project || !applyProjectUpdate || !generateTrackId) {
      return;
    }

    setIsImportingCaptions(true);
    setCaptionImportError(null);
    try {
      const result = await pyApi.parseSrtText(captionSrtDraft);
      if (!result.success || !result.segments?.length) {
        setCaptionImportError(
          result.error ?? t("Could not parse the SRT content."),
        );
        return;
      }
      const segments = result.segments;

      const trackId = generateTrackId();
      applyProjectUpdate(
        (prev) => ({
          ...prev,
          elements: [
            ...prev.elements,
            ...segments.map((segment) => ({
              id: generateId("caption"),
              type: "caption" as const,
              name: segment.text,
              start: segment.start,
              end: segment.end,
              text: segment.text,
              trackId,
              style: createDefaultCaptionStyle(),
            })),
          ],
          config: {
            ...(prev.config ?? {}),
            timelineTracks: [
              ...(prev.config?.timelineTracks ?? []),
              { id: trackId, kind: "caption" as const, enabled: true },
            ],
          },
        }),
        { history: "push" },
      );
    } finally {
      setIsImportingCaptions(false);
    }
  }, [applyProjectUpdate, captionSrtDraft, generateTrackId, project, t]);

  const openPreview = useCallback(
    (kind: MediaKind, name: string, path: string | undefined) => {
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

  const renderAssetGrid = useCallback(
    (items: Array<Record<string, unknown>>, source: "library" | "project") => (
      <div className="grid gap-2 content-start" style={gridContainerStyle}>
        {items.map((item) => {
          const assetId = String(item.id ?? item.assetId ?? "");
          const kind = item.kind as MediaKind;
          const previewPath =
            typeof item.path === "string" ? item.path : undefined;
          const previewSrc =
            kind === "image" && previewPath
              ? toMediaSrc(previewPath, mediaServerInfo)
              : undefined;
          const isSelected =
            selectedAsset?.source === source &&
            selectedAsset.assetId === assetId;

          return (
            <LibraryAssetCard
              key={assetId}
              item={item}
              kind={kind}
              isSelected={isSelected}
              previewSrc={previewSrc}
              onClick={() => selectAsset(source, assetId)}
              onDragStart={onLibraryDragStart ?? noopLibraryDragStart}
              onDragEnd={onLibraryDragEnd ?? noopLibraryDragEnd}
              onPreview={
                previewPath
                  ? () =>
                      openPreview(
                        kind,
                        String(item.name ?? item.assetId ?? "asset"),
                        previewPath,
                      )
                  : undefined
              }
              onRemove={
                source === "library"
                  ? libraryRemoveHandlers.get(assetId)
                  : projectRemoveHandlers.get(assetId)
              }
              onContextMenu={
                source === "project"
                  ? (e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const asset = projectAssetsById.get(assetId);
                      if (!asset) {
                        return;
                      }
                      setAssetContextMenu({
                        asset,
                        x: e.clientX,
                        y: e.clientY,
                      });
                    }
                  : undefined
              }
              isUsedInTimeline={
                source === "project" ? usedProjectAssetIds.has(assetId) : false
              }
            />
          );
        })}
      </div>
    ),
    [
      libraryRemoveHandlers,
      mediaServerInfo,
      onLibraryDragEnd,
      onLibraryDragStart,
      openPreview,
      projectAssetsById,
      projectRemoveHandlers,
      selectAsset,
      selectedAsset,
      usedProjectAssetIds,
    ],
  );

  const previewIcon =
    previewAsset?.kind === "audio"
      ? Music2
      : previewAsset?.kind === "video"
        ? Video
        : ImageIcon;

  const galleryGrid = useMemo(() => {
    if (leftSidebarTab !== "gallery") {
      return null;
    }
    return renderAssetGrid(
      visibleGalleryAssets as unknown as Array<Record<string, unknown>>,
      "library",
    );
  }, [leftSidebarTab, renderAssetGrid, visibleGalleryAssets]);
  const assetsGrid = useMemo(() => {
    if (leftSidebarTab !== "assets") {
      return null;
    }
    return renderAssetGrid(
      visibleProjectAssets.map((asset) => ({
        assetId: asset.id,
        id: asset.id,
        kind: asset.kind,
        name: asset.name,
        path: asset.path,
        duration: asset.duration,
      })),
      "project",
    );
  }, [leftSidebarTab, renderAssetGrid, visibleProjectAssets]);
  let activeTabContent: React.ReactNode = null;
  switch (leftSidebarTab) {
    case "gallery":
      activeTabContent = (
        <div className="h-full flex overflow-hidden">
          <LibraryFilterTabs
            value={galleryFilter}
            onChange={(value) => setGalleryFilter(value as AssetFilter)}
            tabs={["all", "image", "video", "audio"]}
            compact
          />
          <div
            className="scrollbar flex-1 overflow-y-auto p-3 flex flex-col gap-3"
            onDragOver={(e) => {
              e.preventDefault();
              setIsGalleryDropActive(true);
            }}
            onDragLeave={(e) => {
              if (e.currentTarget.contains(e.relatedTarget as Node | null)) {
                return;
              }
              setIsGalleryDropActive(false);
            }}
            onDrop={handleDropIntoGallery}
          >
            <LibraryDropzone
              active={isGalleryDropActive}
              onClick={() => void handlePickLibraryAssets()}
            />
            {galleryGrid}
          </div>
        </div>
      );
      break;
    case "assets":
      activeTabContent = (
        <div className="h-full flex overflow-hidden">
          <LibraryFilterTabs
            value={assetsFilter}
            onChange={(value) => setAssetsFilter(value as AssetFilter)}
            tabs={["all", "image", "video", "audio"]}
            compact
          />
          <div
            className="scrollbar flex-1 overflow-y-auto p-3 flex flex-col gap-3"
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
            <LibraryDropzone
              active={isAssetsDropActive}
              onClick={() => void handlePickProjectAssets()}
            />
            {assetsGrid}
          </div>
        </div>
      );
      break;
    case "effects":
      activeTabContent = (
        <div className="h-full flex flex-col">
          <div className="scrollbar flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            <div
              className="grid gap-2 content-start"
              style={gridContainerStyle}
            >
              {EFFECT_PRESETS.filter((item) => item.effectType !== "none").map(
                (item) => (
                  <LibraryAssetCard
                    key={item.id}
                    item={item as unknown as Record<string, unknown>}
                    kind="effect"
                    onDragStart={onLibraryDragStart ?? noopLibraryDragStart}
                    onDragEnd={onLibraryDragEnd ?? noopLibraryDragEnd}
                  />
                ),
              )}
            </div>
          </div>
        </div>
      );
      break;
    case "transitions":
      activeTabContent = (
        <div className="h-full flex flex-col">
          <div className="scrollbar flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            <div
              className="grid gap-2 content-start"
              style={gridContainerStyle}
            >
              {TRANSITION_PRESETS.map((item) => (
                <LibraryAssetCard
                  key={item.id}
                  item={item as unknown as Record<string, unknown>}
                  kind="transition"
                  onDragStart={onLibraryDragStart ?? noopLibraryDragStart}
                  onDragEnd={onLibraryDragEnd ?? noopLibraryDragEnd}
                />
              ))}
            </div>
          </div>
        </div>
      );
      break;
    case "script":
      activeTabContent = (
        <div className="h-full flex flex-col">
          <div className="scrollbar flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            <ScriptEditorPanel
              script={project?.script ?? ""}
              onChange={(script) =>
                setProject?.((prev) => (prev ? { ...prev, script } : null))
              }
            />
          </div>
        </div>
      );
      break;
    case "caption":
      activeTabContent = (
        <div className="h-full flex flex-col">
          <div className="scrollbar flex-1 overflow-y-auto p-3 flex flex-col gap-3">
            <input
              ref={captionFileInputRef}
              type="file"
              accept=".srt,text/plain"
              className="hidden"
              onChange={(e) => void handleCaptionFileInputChange(e)}
            />
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/70 p-3 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-slate-100">
                  {t("Import captions from SRT")}
                </p>
                <p className="text-xs text-slate-400">
                  {t("Choose an SRT file or drag it here.")}
                </p>
              </div>
              <button
                type="button"
                className={`rounded-2xl border border-dashed px-4 py-6 text-center text-sm transition ${
                  isCaptionDropActive
                    ? "border-pink-500 bg-pink-500/10 text-pink-100"
                    : "border-slate-700 bg-slate-950/70 text-slate-400"
                }`}
                onClick={handlePickCaptionFile}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsCaptionDropActive(true);
                }}
                onDragLeave={(e) => {
                  if (
                    e.currentTarget.contains(e.relatedTarget as Node | null)
                  ) {
                    return;
                  }
                  setIsCaptionDropActive(false);
                }}
                onDrop={(e) => void handleDropCaptionFile(e)}
              >
                {t("Choose SRT file or drag it here")}
              </button>
              <label className="flex flex-col gap-2">
                <span className="text-xs font-medium uppercase tracking-[0.12em] text-slate-400">
                  {t("SRT content")}
                </span>
                <textarea
                  value={captionSrtDraft}
                  onChange={(e) => {
                    setCaptionSrtDraft(e.target.value);
                    setCaptionImportError(null);
                  }}
                  placeholder={t("Paste SRT content here...")}
                  className="min-h-[320px] w-full rounded-2xl border border-slate-700 bg-slate-950/80 px-3 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 focus:border-pink-500/60"
                />
              </label>
              {captionImportError ? (
                <p className="text-sm text-rose-300">{captionImportError}</p>
              ) : null}
              <button
                type="button"
                disabled={
                  isImportingCaptions ||
                  !captionSrtDraft.trim() ||
                  !project ||
                  !applyProjectUpdate ||
                  !generateTrackId
                }
                onClick={() => void handleImportCaptionSrt()}
                className="rounded-xl bg-pink-500 px-3 py-2 text-sm font-semibold text-slate-950 transition hover:bg-pink-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                {isImportingCaptions ? t("Importing...") : t("Import")}
              </button>
            </div>
          </div>
        </div>
      );
      break;
    default:
      break;
  }

  return (
    <div className="h-full w-full border-r border-slate-800 flex flex-col bg-slate-900/40 z-30 shadow-2xl">
      <div className="flex gap-1 bg-slate-900/80 px-1.5 py-0.5 border-b border-slate-800 shrink-0">
        {SIDEBAR_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <TabButton
              key={tab.id}
              active={leftSidebarTab === tab.id}
              onClick={() => setLeftSidebarTab(tab.id)}
              title={t(tab.label)}
              aria-label={t(tab.label)}
              className={`min-h-[36px] min-w-[36px] shrink-0 px-0 py-0 ${
                leftSidebarTab === tab.id
                  ? "border-transparent text-pink-500 bg-pink-500/10 rounded-lg"
                  : "border-transparent text-slate-500 hover:text-slate-200"
              }`}
            >
              <div className="flex h-full w-full flex-col items-center justify-center gap-0 px-1">
                <div className="flex h-4 w-4 mb-1 items-center justify-center">
                  <Icon size={16} />
                </div>
                <span className="text-[8px] font-medium leading-none tracking-tight text-center">
                  {t(tab.label)}
                </span>
              </div>
            </TabButton>
          );
        })}
      </div>

      <div className="flex-1 overflow-hidden">{activeTabContent}</div>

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
            <span>{t("Add to gallery")}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
};

export default LeftSidebar;
