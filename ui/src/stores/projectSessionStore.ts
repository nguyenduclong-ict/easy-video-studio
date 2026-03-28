import { create } from "zustand";
import type { Project, RecentProject, TimelineTrack } from "../types";

interface ProjectSessionStoreState {
  applyProjectUpdate: ((updater: (prev: Project) => Project) => void) | null;
  aspectRatio: string;
  closeProject: (() => void) | null;
  duration: number;
  generateTrackId: (() => string) | null;
  handleBrowseProjectDirectory: (() => Promise<void>) | null;
  handleExportVideo: (() => Promise<void>) | null;
  handleLoadProject: (() => Promise<void>) | null;
  handleOpenFolder: (() => Promise<void>) | null;
  handleSaveProject: (() => Promise<void>) | null;
  handleStartNewProject: (() => Promise<void>) | null;
  isCreatingProject: boolean;
  isNewProjectModalOpen: boolean;
  isProjectMenuOpen: boolean;
  isRendering: boolean;
  newProjectName: string;
  newProjectPath: string;
  newProjectRatio: string;
  openRecentProject: ((recentProject: RecentProject) => Promise<void>) | null;
  playbackEnd: number;
  project: Project | null;
  recentProjects: RecentProject[];
  saveStatus: string;
  setAspectRatio: ((value: string) => void) | null;
  setIsNewProjectModalOpen: ((value: boolean) => void) | null;
  setIsProjectMenuOpen: ((value: boolean) => void) | null;
  setNewProjectName: ((value: string) => void) | null;
  setNewProjectPath: ((value: string) => void) | null;
  setNewProjectRatio: ((value: string) => void) | null;
  setProject:
    | ((
        value: Project | null | ((prev: Project | null) => Project | null),
      ) => void)
    | null;
  syncProjectSession: (state: Partial<ProjectSessionStoreState>) => void;
  timelineTracks: TimelineTrack[];
}

export const useProjectSessionStore = create<ProjectSessionStoreState>(
  (set) => ({
    applyProjectUpdate: null,
    aspectRatio: "9:16",
    closeProject: null,
    duration: 60,
    generateTrackId: null,
    handleBrowseProjectDirectory: null,
    handleExportVideo: null,
    handleLoadProject: null,
    handleOpenFolder: null,
    handleSaveProject: null,
    handleStartNewProject: null,
    isCreatingProject: false,
    isNewProjectModalOpen: false,
    isProjectMenuOpen: false,
    isRendering: false,
    newProjectName: "",
    newProjectPath: "",
    newProjectRatio: "9:16",
    openRecentProject: null,
    playbackEnd: 60,
    project: null,
    recentProjects: [],
    saveStatus: "idle",
    setAspectRatio: null,
    setIsNewProjectModalOpen: null,
    setIsProjectMenuOpen: null,
    setNewProjectName: null,
    setNewProjectPath: null,
    setNewProjectRatio: null,
    setProject: null,
    syncProjectSession: (state) => set(state),
    timelineTracks: [],
  }),
);
