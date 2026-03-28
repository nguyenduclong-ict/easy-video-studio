import { create } from "zustand";

export type LeftSidebarTab = "library" | "assets";
export type LibraryFilter =
  | "image"
  | "video"
  | "audio"
  | "effect"
  | "transition";
export type AssetFilter = "script" | "all" | "image" | "video" | "audio";

interface ShellUiState {
  assetsFilter: AssetFilter;
  isAiMenuOpen: boolean;
  leftSidebarTab: LeftSidebarTab;
  libraryFilter: LibraryFilter;
  setAssetsFilter: (assetsFilter: AssetFilter) => void;
  setIsAiMenuOpen: (isAiMenuOpen: boolean) => void;
  setLeftSidebarTab: (leftSidebarTab: LeftSidebarTab) => void;
  setLibraryFilter: (libraryFilter: LibraryFilter) => void;
}

export const useShellUiStore = create<ShellUiState>((set) => ({
  assetsFilter: "script",
  isAiMenuOpen: false,
  leftSidebarTab: "assets",
  libraryFilter: "image",
  setAssetsFilter: (assetsFilter) => set({ assetsFilter }),
  setIsAiMenuOpen: (isAiMenuOpen) => set({ isAiMenuOpen }),
  setLeftSidebarTab: (leftSidebarTab) => set({ leftSidebarTab }),
  setLibraryFilter: (libraryFilter) => set({ libraryFilter }),
}));
