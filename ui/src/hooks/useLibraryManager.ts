import { useEffect, useState } from "react";
import type { DragEvent } from "react";
import { pyApi } from "../api";
import type { LibraryAsset, ProjectAsset } from "../types";
import type { TransitionPreset } from "../utils/editorPresets";
import { filesToUploads } from "../utils/uploads";
import { useI18n } from "../i18n";

export function useLibraryManager() {
  const { t } = useI18n();
  const [libraryAssets, setLibraryAssets] = useState<LibraryAsset[]>([]);
  const [activeLibraryDragPayload, setActiveLibraryDragPayload] =
    useState<Record<string, unknown> | null>(null);

  async function refreshLibraryAssets() {
    try {
      const res = await pyApi.getLibraryAssets();
      if (res.success && res.data) {
        setLibraryAssets(res.data);
        return true;
      }
    } catch {
      // Ignore transient bridge startup issues.
    }
    return false;
  }

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const ok = await refreshLibraryAssets();
      if (!ok && !cancelled) {
        window.setTimeout(() => {
          if (!cancelled) {
            void refreshLibraryAssets();
          }
        }, 300);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleAddLibraryAssets(
    kind: "image" | "video" | "audio",
    providedPaths?: string[],
  ) {
    const paths =
      providedPaths && providedPaths.length > 0
        ? providedPaths
        : ((await pyApi.pickLibraryFiles(kind)).paths ?? []);
    if (paths.length === 0) {
      return;
    }
    const res = await pyApi.addLibraryAssets(kind, paths);
    if (!res.success) {
      alert(res.error ?? t("Library import failed"));
      return;
    }
    await refreshLibraryAssets();
  }

  async function handleUploadLibraryFiles(
    kind: "image" | "video" | "audio",
    files: File[],
  ) {
    const uploads = await filesToUploads(files);
    const res = await pyApi.addLibraryUploads(kind, uploads);
    if (!res.success) {
      alert(res.error ?? t("Library upload failed"));
      return;
    }
    await refreshLibraryAssets();
  }

  async function handleRemoveLibraryAsset(assetId: string) {
    const res = await pyApi.removeLibraryAsset(assetId);
    if (!res.success) {
      alert(res.error ?? t("Could not remove library asset"));
      return;
    }
    await refreshLibraryAssets();
  }

  function handleLibraryDragStart(e: DragEvent, item: Record<string, unknown>) {
    let payload: Record<string, unknown>;
    if ("assetId" in item && "kind" in item) {
      payload = {
        source: "projectAsset",
        assetId: item.assetId,
        kind: item.kind,
        name: item.name,
        duration: item.duration,
      };
    } else if ("effectType" in item) {
      payload = {
        source: "effect",
        kind: "effect",
        effectType: item.effectType,
        name: item.name,
      };
    } else if ("transition" in item) {
      const preset = item as unknown as TransitionPreset;
      payload = {
        source: "transition",
        kind: "transition",
        name: preset.name,
        transitionType: preset.transition.type,
        transitionDuration: preset.transition.duration,
      };
    } else if (
      "kind" in item &&
      (item.kind === "image" || item.kind === "video" || item.kind === "audio")
    ) {
      payload = {
        source: "library",
        assetId: item.id,
        kind: item.kind,
        name: item.name,
        duration: item.duration,
      };
    } else {
      payload = {
        source: "transition",
        kind: "transition",
        ...item,
      };
    }
    setActiveLibraryDragPayload(payload);
    e.dataTransfer.effectAllowed = "copyMove";
    e.dataTransfer.setData("resource", JSON.stringify(payload));
  }

  function getProjectAssetDragItem(asset: ProjectAsset) {
    return {
      assetId: asset.id,
      kind: asset.kind,
      name: asset.name,
      duration: asset.duration,
    };
  }

  function handleLibraryDragEnd() {
    setActiveLibraryDragPayload(null);
  }

  function getDragPayload(e: DragEvent) {
    if (activeLibraryDragPayload) {
      return activeLibraryDragPayload;
    }
    const rawPayload = e.dataTransfer.getData("resource");
    if (!rawPayload) {
      return null;
    }
    try {
      return JSON.parse(rawPayload) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  return {
    activeLibraryDragPayload,
    clearActiveLibraryDragPayload: () => setActiveLibraryDragPayload(null),
    getDragPayload,
    getProjectAssetDragItem,
    handleAddLibraryAssets,
    handleLibraryDragEnd,
    handleLibraryDragStart,
    handleRemoveLibraryAsset,
    handleUploadLibraryFiles,
    libraryAssets,
    refreshLibraryAssets,
  };
}
