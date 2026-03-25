import type { Element } from "./types/element";

// Define the shape of pywebview.api globally
declare global {
  interface Window {
    pywebview: {
      api: {
        get_app_info(): Promise<{ version: string; platform: string }>;
        save_project(
          data: string,
        ): Promise<{ success: boolean; path?: string; error?: string }>;
        load_project(): Promise<{
          success: boolean;
          data?: any;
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
        ): Promise<{
          success: boolean;
          path?: string;
          filename?: string;
          duration?: number;
          error?: string;
        }>;
        run_stt(
          audio_path: string,
          language: string,
        ): Promise<{ success: boolean; text?: string; error?: string }>;
        minimize_window(): Promise<void>;
        maximize_window(): Promise<void>;
        close_window(): Promise<void>;
        open_folder(path: string): Promise<void>;
      };
    };
  }
}

// Wrapper utility cho IPC calls
export const pyApi = {
  isReady: () =>
    typeof window !== "undefined" && typeof window.pywebview !== "undefined",

  async minimizeWindow() {
    if (this.isReady()) return await window.pywebview.api.minimize_window();
  },
  async maximizeWindow() {
    if (this.isReady()) return await window.pywebview.api.maximize_window();
  },
  async closeWindow() {
    if (this.isReady()) return await window.pywebview.api.close_window();
  },
  async openFolder(path: string) {
    if (this.isReady()) return await window.pywebview.api.open_folder(path);
  },

  async getAppInfo() {
    if (!this.isReady()) return null;
    return await window.pywebview.api.get_app_info();
  },

  async saveProject(projectState: any) {
    if (!this.isReady()) {
      console.warn("Pywebview is not ready. Project simulated save.");
      return { success: true };
    }
    const dataStr = JSON.stringify(projectState);
    return await window.pywebview.api.save_project(dataStr);
  },

  async loadProject() {
    if (!this.isReady()) {
      console.warn("Pywebview is not ready.");
      return { success: false, error: "Not running in desktop app" };
    }
    return await window.pywebview.api.load_project();
  },

  async runTTS(text: string, voice: string, speed: string, pitch: number) {
    if (!this.isReady())
      return { success: false, error: "Not running in desktop app" };
    return await window.pywebview.api.run_tts(text, voice, speed, pitch);
  },

  async export_video(elements: Element[], config: any) {
    if (!this.isReady()) {
      console.warn("Pywebview is not ready.");
      return { success: false, error: "Not running in desktop app", path: "" };
    }
    const elementsStr = JSON.stringify(elements);
    const configStr = JSON.stringify(config);
    return await window.pywebview.api.export_video(elementsStr, configStr);
  },
};
