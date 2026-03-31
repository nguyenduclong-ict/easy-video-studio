import { create } from "zustand";

export type LeftSidebarTab =
  | "gallery"
  | "assets"
  | "caption"
  | "effects"
  | "transitions"
  | "script";
export type AssetFilter = "all" | "image" | "video" | "audio";

interface ShellUiState {
  assetsFilter: AssetFilter;
  isAiMenuOpen: boolean;
  leftSidebarTab: LeftSidebarTab;
  setAssetsFilter: (assetsFilter: AssetFilter) => void;
  setIsAiMenuOpen: (isAiMenuOpen: boolean) => void;
  setLeftSidebarTab: (leftSidebarTab: LeftSidebarTab) => void;
}

export const useShellUiStore = create<ShellUiState>((set) => ({
  assetsFilter: "all",
  isAiMenuOpen: false,
  leftSidebarTab: "gallery",
  setAssetsFilter: (assetsFilter) => set({ assetsFilter }),
  setIsAiMenuOpen: (isAiMenuOpen) => set({ isAiMenuOpen }),
  setLeftSidebarTab: (leftSidebarTab) => set({ leftSidebarTab }),
}));
