import { useEffect, useState } from "react";
import type { DragEvent } from "react";
import { pyApi } from "../api";
import type { LibraryAsset } from "../types";

export function useLibraryManager() {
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
      alert(res.error ?? "Library import failed");
      return;
    }
    await refreshLibraryAssets();
  }

  async function handleUploadLibraryFiles(
    kind: "image" | "video" | "audio",
    files: File[],
  ) {
    const uploads = await Promise.all(
      files.map(async (file) => {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        let binary = "";
        const chunkSize = 0x8000;
        for (let index = 0; index < bytes.length; index += chunkSize) {
          const chunk = bytes.subarray(index, index + chunkSize);
          binary += String.fromCharCode(...chunk);
        }
        return {
          name: file.name,
          contentBase64: window.btoa(binary),
        };
      }),
    );
    const res = await pyApi.addLibraryUploads(kind, uploads);
    if (!res.success) {
      alert(res.error ?? "Library upload failed");
      return;
    }
    await refreshLibraryAssets();
  }

  async function handleRemoveLibraryAsset(assetId: string) {
    const res = await pyApi.removeLibraryAsset(assetId);
    if (!res.success) {
      alert(res.error ?? "Could not remove library asset");
      return;
    }
    await refreshLibraryAssets();
  }

  function handleLibraryDragStart(e: DragEvent, item: Record<string, unknown>) {
    let payload: Record<string, unknown>;
    if (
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
    handleAddLibraryAssets,
    handleLibraryDragEnd,
    handleLibraryDragStart,
    handleRemoveLibraryAsset,
    handleUploadLibraryFiles,
    libraryAssets,
    refreshLibraryAssets,
  };
}
