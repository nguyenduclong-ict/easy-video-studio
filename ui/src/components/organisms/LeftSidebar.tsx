import { useEffect, useState } from "react";
import { Clapperboard, Plus, Wand } from "lucide-react";
import { pyApi } from "../../api";
import { IconButton, SectionHeader, TabButton } from "../atoms";
import {
  LibraryAssetCard,
  LibraryDropzone,
  LibraryFilterTabs,
  ScriptEditorPanel,
} from "../molecules";
import type { LibraryAsset, Project } from "../../types";
import { toMediaSrc } from "../../utils/media";

const transitionPresets = [
  {
    id: "transition-fade",
    type: "effect",
    subType: "transition",
    name: "Fade",
    transitionType: "fadein",
    transitionDuration: 1,
  },
  {
    id: "transition-crossfade",
    type: "effect",
    subType: "transition",
    name: "Cross Fade",
    transitionType: "crossfadein",
    transitionDuration: 1,
  },
  {
    id: "transition-flash",
    type: "effect",
    subType: "transition",
    name: "Flash",
    transitionType: "flash",
    transitionDuration: 0.6,
  },
];

type LibraryFilter = "image" | "video" | "audio" | "transition";

interface LeftSidebarProps {
  project: Project;
  setProject: React.Dispatch<React.SetStateAction<Project | null>>;
  leftSidebarTab: string;
  setLeftSidebarTab: (v: string) => void;
  libraryFilter: LibraryFilter;
  setLibraryFilter: (v: LibraryFilter) => void;
  onOpenAIStudio: () => void;
  onLibraryDragStart: (
    e: React.DragEvent,
    item: Record<string, unknown>,
  ) => void;
  onLibraryDragEnd: () => void;
  libraryAssets: LibraryAsset[];
  onAddLibraryAssets: (
    kind: "image" | "video" | "audio",
    paths?: string[],
  ) => Promise<void>;
  onUploadLibraryFiles: (
    kind: "image" | "video" | "audio",
    files: File[],
  ) => Promise<void>;
  onRemoveLibraryAsset: (assetId: string) => Promise<void>;
}

function extractFilePathsFromText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      if (!entry.startsWith("file:///")) {
        return "";
      }
      try {
        return decodeURIComponent(entry.replace("file:///", "")).replace(
          /\//g,
          "\\",
        );
      } catch {
        return "";
      }
    })
    .filter(Boolean);
}

function extractFilePaths(e: React.DragEvent): string[] {
  const directPaths = Array.from(e.dataTransfer.files)
    .map((file) => {
      const maybePath = (file as File & { path?: string }).path;
      return typeof maybePath === "string" ? maybePath : "";
    })
    .filter(Boolean);
  if (directPaths.length > 0) {
    return directPaths;
  }

  const uriList = e.dataTransfer.getData("text/uri-list");
  const plainText = e.dataTransfer.getData("text/plain");
  return [
    ...extractFilePathsFromText(uriList),
    ...extractFilePathsFromText(plainText),
  ];
}

const LeftSidebar: React.FC<LeftSidebarProps> = ({
  project,
  setProject,
  leftSidebarTab,
  setLeftSidebarTab,
  libraryFilter,
  setLibraryFilter,
  onOpenAIStudio,
  onLibraryDragStart,
  onLibraryDragEnd,
  libraryAssets,
  onAddLibraryAssets,
  onUploadLibraryFiles,
  onRemoveLibraryAsset,
}) => {
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const [isLibraryDropActive, setIsLibraryDropActive] = useState(false);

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

  const visibleLibraryItems =
    libraryFilter === "transition"
      ? transitionPresets
      : libraryAssets.filter((item) => item.kind === libraryFilter);

  const canImportFiles = libraryFilter !== "transition";
  const importKind = canImportFiles
    ? (libraryFilter as "image" | "video" | "audio")
    : null;

  async function handleDropIntoLibrary(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setIsLibraryDropActive(false);
    if (!canImportFiles) {
      return;
    }
    const paths = extractFilePaths(e);
    if (paths.length > 0) {
      await onAddLibraryAssets(importKind!, paths);
      return;
    }
    const droppedFiles = Array.from(e.dataTransfer.files ?? []);
    if (droppedFiles.length === 0) {
      return;
    }
    await onUploadLibraryFiles(importKind!, droppedFiles);
  }

  return (
    <div className="w-80 border-r border-slate-800 flex flex-col bg-slate-900/40 z-30 shadow-2xl">
      <div className="flex bg-slate-900/80 p-1 border-b border-slate-800 shrink-0">
        <TabButton
          active={leftSidebarTab === "script"}
          onClick={() => setLeftSidebarTab("script")}
          className={`flex-1 py-1 rounded border ${
            leftSidebarTab === "script"
              ? "bg-slate-800 text-pink-500 shadow-sm border-white/5"
              : "border-transparent"
          }`}
        >
          Script
        </TabButton>
        <TabButton
          active={leftSidebarTab === "library"}
          onClick={() => setLeftSidebarTab("library")}
          className={`flex-1 py-1 rounded border ${
            leftSidebarTab === "library"
              ? "bg-slate-800 text-pink-500 shadow-sm border-white/5"
              : "border-transparent"
          }`}
        >
          Library
        </TabButton>
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        {leftSidebarTab === "script" ? (
          <ScriptEditorPanel
            script={project.script ?? ""}
            onOpenAIStudio={onOpenAIStudio}
            onChange={(script) =>
              setProject((prev) => (prev ? { ...prev, script } : null))
            }
          />
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 flex overflow-hidden">
              <LibraryFilterTabs
                value={libraryFilter}
                onChange={setLibraryFilter}
              />
              <div
                className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-2"
                onDragOver={(e) => {
                  if (!canImportFiles) {
                    return;
                  }
                  e.preventDefault();
                  setIsLibraryDropActive(true);
                }}
                onDragLeave={(e) => {
                  if (
                    e.currentTarget.contains(e.relatedTarget as Node | null)
                  ) {
                    return;
                  }
                  setIsLibraryDropActive(false);
                }}
                onDrop={handleDropIntoLibrary}
              >
                <SectionHeader
                  icon={libraryFilter === "transition" ? Wand : Clapperboard}
                  title={
                    libraryFilter === "transition"
                      ? "Transition"
                      : `Library ${libraryFilter}`
                  }
                >
                  {canImportFiles ? (
                    <IconButton
                      icon={Plus}
                      onClick={() => void onAddLibraryAssets(importKind!)}
                      title="Thêm asset"
                    />
                  ) : null}
                </SectionHeader>

                {canImportFiles ? (
                  <LibraryDropzone active={isLibraryDropActive} />
                ) : null}

                <div className="grid grid-cols-2 gap-2 content-start">
                  {visibleLibraryItems.map((item) => {
                    const isTransition = "transitionType" in item;
                    const previewSrc =
                      !isTransition && "path" in item
                        ? toMediaSrc(String(item.path), mediaServerInfo)
                        : undefined;

                    return (
                      <LibraryAssetCard
                        key={String(item.id)}
                        item={item}
                        kind={libraryFilter}
                        previewSrc={previewSrc}
                        onDragStart={onLibraryDragStart}
                        onDragEnd={onLibraryDragEnd}
                        onRemove={
                          !isTransition
                            ? () => void onRemoveLibraryAsset(String(item.id))
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LeftSidebar;
