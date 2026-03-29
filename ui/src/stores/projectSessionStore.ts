import { create } from "zustand";
import type {
  ExportSettings,
  Project,
  ProjectUpdateOptions,
  RecentProject,
  TimelineTrack,
} from "../types";

interface ProjectSessionStoreState {
  applyProjectUpdate:
    | ((
        updater: (prev: Project) => Project,
        options?: ProjectUpdateOptions,
      ) => void)
    | null;
  aspectRatio: string;
  canRedo: boolean;
  canUndo: boolean;
  cancelExportVideo: (() => Promise<void>) | null;
  closeExportResult: (() => void) | null;
  closeProject: (() => void) | null;
  confirmExportVideo: (() => Promise<void>) | null;
  duration: number;
  exportProgress: {
    elapsedSeconds?: number | null;
    message: string;
    percent: number;
    stage: string;
  } | null;
  exportResult: {
    isOpen: boolean;
    message: string;
    path: string | null;
    renderDurationSeconds?: number | null;
    tone: "success" | "error";
  } | null;
  exportSettings: ExportSettings;
  generateTrackId: (() => string) | null;
  handleBrowseProjectDirectory: (() => Promise<void>) | null;
  handleExportVideo: (() => void) | null;
  handleLoadProject: (() => Promise<void>) | null;
  handleOpenFolder: (() => Promise<void>) | null;
  handleSaveProject: (() => Promise<void>) | null;
  handleStartNewProject: (() => Promise<void>) | null;
  isCreatingProject: boolean;
  isCancellingExport: boolean;
  isExportModalOpen: boolean;
  isNewProjectModalOpen: boolean;
  isProjectMenuOpen: boolean;
  isRendering: boolean;
  newProjectName: string;
  newProjectPath: string;
  newProjectRatio: string;
  openExportResultFolder: (() => Promise<void>) | null;
  openRecentProject: ((recentProject: RecentProject) => Promise<void>) | null;
  playbackEnd: number;
  project: Project | null;
  redoProjectChange: (() => void) | null;
  recentProjects: RecentProject[];
  resetProjectHistory: (() => void) | null;
  saveStatus: string;
  setAspectRatio: ((value: string) => void) | null;
  setExportSettings:
    | ((
        value: ExportSettings | ((prev: ExportSettings) => ExportSettings),
      ) => void)
    | null;
  setIsExportModalOpen: ((value: boolean) => void) | null;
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
  undoProjectChange: (() => void) | null;
}

export const useProjectSessionStore = create<ProjectSessionStoreState>(
  (set) => ({
    applyProjectUpdate: null,
    aspectRatio: "9:16",
    canRedo: false,
    canUndo: false,
    cancelExportVideo: null,
    closeExportResult: null,
    closeProject: null,
    confirmExportVideo: null,
    duration: 60,
    exportProgress: null,
    exportResult: null,
    exportSettings: {
      audioBitrate: "192k",
      codec: "h264",
      fileName: "export",
      fps: 30,
      format: "mp4",
      includeAudio: true,
      outputDirectory: "",
      quality: "balanced",
      resolution: "1080x1920",
    },
    generateTrackId: null,
    handleBrowseProjectDirectory: null,
    handleExportVideo: null,
    handleLoadProject: null,
    handleOpenFolder: null,
    handleSaveProject: null,
    handleStartNewProject: null,
    isCreatingProject: false,
    isCancellingExport: false,
    isExportModalOpen: false,
    isNewProjectModalOpen: false,
    isProjectMenuOpen: false,
    isRendering: false,
    newProjectName: "",
    newProjectPath: "",
    newProjectRatio: "9:16",
    openExportResultFolder: null,
    openRecentProject: null,
    playbackEnd: 60,
    project: null,
    redoProjectChange: null,
    recentProjects: [],
    resetProjectHistory: null,
    saveStatus: "idle",
    setAspectRatio: null,
    setExportSettings: null,
    setIsExportModalOpen: null,
    setIsNewProjectModalOpen: null,
    setIsProjectMenuOpen: null,
    setNewProjectName: null,
    setNewProjectPath: null,
    setNewProjectRatio: null,
    setProject: null,
    syncProjectSession: (state) => set(state),
    timelineTracks: [],
    undoProjectChange: null,
  }),
);
