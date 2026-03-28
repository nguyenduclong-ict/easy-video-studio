import { create } from "zustand";
import type { DragEvent } from "react";
import type { LibraryAsset, ProjectAsset } from "../types";

interface LibraryStoreState {
  activeLibraryDragPayload: Record<string, unknown> | null;
  clearActiveLibraryDragPayload: (() => void) | null;
  getDragPayload: ((e: DragEvent) => Record<string, unknown> | null) | null;
  getProjectAssetDragItem:
    | ((asset: ProjectAsset) => Record<string, unknown>)
    | null;
  handleAddLibraryAssets:
    | ((kind: "image" | "video" | "audio", paths?: string[]) => Promise<void>)
    | null;
  handleLibraryDragEnd: (() => void) | null;
  handleLibraryDragStart:
    | ((e: DragEvent, item: Record<string, unknown>) => void)
    | null;
  handleRemoveLibraryAsset: ((assetId: string) => Promise<void>) | null;
  handleUploadLibraryFiles:
    | ((kind: "image" | "video" | "audio", files: File[]) => Promise<void>)
    | null;
  libraryAssets: LibraryAsset[];
  refreshLibraryAssets: (() => Promise<boolean | void>) | null;
  syncLibrary: (state: Partial<LibraryStoreState>) => void;
}

export const useLibraryStore = create<LibraryStoreState>((set) => ({
  activeLibraryDragPayload: null,
  clearActiveLibraryDragPayload: null,
  getDragPayload: null,
  getProjectAssetDragItem: null,
  handleAddLibraryAssets: null,
  handleLibraryDragEnd: null,
  handleLibraryDragStart: null,
  handleRemoveLibraryAsset: null,
  handleUploadLibraryFiles: null,
  libraryAssets: [],
  refreshLibraryAssets: null,
  syncLibrary: (state) => set(state),
}));
