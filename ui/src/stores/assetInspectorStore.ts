import { create } from "zustand";

export interface SelectedAssetState {
  assetId: string;
  source: "library" | "project";
}

interface AssetInspectorStoreState {
  clearSelectedAsset: () => void;
  selectedAsset: SelectedAssetState | null;
  setSelectedAsset: (selectedAsset: SelectedAssetState | null) => void;
}

export const useAssetInspectorStore = create<AssetInspectorStoreState>(
  (set) => ({
    clearSelectedAsset: () => set({ selectedAsset: null }),
    selectedAsset: null,
    setSelectedAsset: (selectedAsset) => set({ selectedAsset }),
  }),
);
