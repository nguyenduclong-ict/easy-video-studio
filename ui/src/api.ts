import type {
  AISuggestion,
  FeatureConfig,
  Project,
  ProjectElement,
  ProviderConfig,
  RecentProject,
} from "./types";

interface SettingsPayload {
  providers: ProviderConfig[];
  featureConfig: FeatureConfig;
  defaults?: Record<string, unknown>;
}

interface SettingsResponse {
  success: boolean;
  data?: SettingsPayload;
  error?: string;
}

declare global {
  interface Window {
    pywebview?: {
      api: {
        get_app_info(): Promise<{ version: string; platform: string }>;
        save_project(
          data: string,
        ): Promise<{ success: boolean; path?: string; error?: string }>;
        save_project_to_path(
          data: string,
          path: string,
        ): Promise<{ success: boolean; path?: string; error?: string }>;
        load_project(): Promise<{
          success: boolean;
          data?: Project;
          error?: string;
        }>;
        create_project(
          name: string,
          basePath: string,
          aspectRatio: string,
        ): Promise<{
          success: boolean;
          data?: Project;
          projectFilePath?: string;
          recentEntry?: RecentProject;
          warning?: string;
          error?: string;
        }>;
        select_project_directory(): Promise<{
          success: boolean;
          path?: string;
          error?: string;
        }>;
        list_recent_projects(): Promise<{
          success: boolean;
          data?: RecentProject[];
          error?: string;
        }>;
        load_project_from_path(path: string): Promise<{
          success: boolean;
          data?: Project;
          projectFilePath?: string;
          error?: string;
        }>;
        export_video(
          elements: string,
          config: string,
        ): Promise<{ success: boolean; path?: string; error?: string }>;
        run_tts(
          text: string,
          voice: string,
          speed: string,
          pitch: number,
          outputDir?: string,
        ): Promise<{
          success: boolean;
          path?: string;
          filename?: string;
          duration?: number;
          error?: string;
        }>;
        run_stt(
          inputPath: string,
          language: string,
          mode: "auto" | "audio" | "video",
        ): Promise<{
          success: boolean;
          text?: string;
          segments?: Array<{ start: number; end: number; text: string }>;
          detectedLanguage?: string;
          error?: string;
        }>;
        select_source_video(): Promise<{
          success: boolean;
          path?: string;
          name?: string;
          error?: string;
        }>;
        search_images(
          script: string,
          targetDuration: number,
        ): Promise<{
          success: boolean;
          suggestions?: AISuggestion[];
          failedItems?: Array<Record<string, unknown>>;
          error?: string;
        }>;
        search_music(
          script: string,
          targetDuration: number,
        ): Promise<{
          success: boolean;
          suggestions?: AISuggestion[];
          failedItems?: Array<Record<string, unknown>>;
          error?: string;
        }>;
        download_suggested_assets(
          items: string,
          project: string,
        ): Promise<{
          success: boolean;
          importedElements?: ProjectElement[];
          failedItems?: Array<Record<string, unknown>>;
          error?: string;
        }>;
        get_settings(): Promise<SettingsResponse>;
        save_settings(
          settings: string,
        ): Promise<{ success: boolean; data?: SettingsPayload; error?: string }>;
        minimize_window(): Promise<void>;
        maximize_window(): Promise<void>;
        close_window(): Promise<void>;
        open_folder(
          path: string,
        ): Promise<{ success: boolean; error?: string }>;
        delete_project_assets(
          paths: string,
          projectPath: string,
        ): Promise<{
          success: boolean;
          deleted?: number;
          failed?: string[];
          error?: string;
        }>;
      };
    };
  }
}

export const pyApi = {
  isReady: () =>
    typeof window !== "undefined" &&
    typeof window.pywebview !== "undefined" &&
    typeof window.pywebview?.api !== "undefined",

  async minimizeWindow() {
    if (this.isReady()) return await window.pywebview!.api.minimize_window();
  },
  async maximizeWindow() {
    if (this.isReady()) return await window.pywebview!.api.maximize_window();
  },
  async closeWindow() {
    if (this.isReady()) return await window.pywebview!.api.close_window();
  },
  async openFolder(path: string) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.open_folder(path);
  },
  async deleteProjectAssets(paths: string[], projectPath: string) {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.delete_project_assets(
      JSON.stringify(paths),
      projectPath,
    );
  },
  async selectSourceVideo() {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.select_source_video();
  },
  async getAppInfo() {
    if (!this.isReady()) return null;
    return await window.pywebview!.api.get_app_info();
  },
  async saveProject(projectState: Project | null) {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.save_project(JSON.stringify(projectState));
  },
  async saveProjectToPath(projectState: Project | null, path: string) {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.save_project_to_path(
      JSON.stringify(projectState),
      path,
    );
  },
  async loadProject() {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.load_project();
  },
  async createProject(name: string, basePath: string, aspectRatio: string) {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.create_project(name, basePath, aspectRatio);
  },
  async selectProjectDirectory() {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.select_project_directory();
  },
  async listRecentProjects() {
    if (
      !this.isReady() ||
      typeof window.pywebview?.api?.list_recent_projects !== "function"
    ) {
      return { success: false, error: "Bridge not ready" };
    }
    return await window.pywebview!.api.list_recent_projects();
  },
  async loadProjectFromPath(path: string) {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview!.api.load_project_from_path(path);
  },
  async runTTS(
    text: string,
    voice: string,
    speed: string,
    pitch: number,
    outputDir?: string,
  ) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.run_tts(
      text,
      voice,
      speed,
      pitch,
      outputDir,
    );
  },
  async runSTT(
    inputPath: string,
    language: string,
    mode: "auto" | "audio" | "video",
  ) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.run_stt(inputPath, language, mode);
  },
  async exportVideo(elements: ProjectElement[], config: Record<string, unknown>) {
    if (!this.isReady()) {
      return { success: false, error: "Not running in desktop app", path: "" };
    }
    return await window.pywebview!.api.export_video(
      JSON.stringify(elements),
      JSON.stringify(config),
    );
  },
  async getSettings() {
    if (!this.isReady()) {
      return {
        success: false,
        error: "Bridge not ready",
      } satisfies SettingsResponse;
    }
    return await window.pywebview!.api.get_settings();
  },
  async saveSettings(settings: SettingsPayload) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.save_settings(JSON.stringify(settings));
  },
  async searchImages(script: string, targetDuration: number) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.search_images(script, targetDuration);
  },
  async searchMusic(script: string, targetDuration: number) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.search_music(script, targetDuration);
  },
  async downloadSuggestedAssets(items: AISuggestion[], project: Project) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview!.api.download_suggested_assets(
      JSON.stringify(items),
      JSON.stringify(project),
    );
  },
};
