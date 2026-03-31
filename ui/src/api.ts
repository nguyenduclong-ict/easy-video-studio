import type {
  AICaptionRewriteItem,
  AIImageReference,
  AISuggestion,
  FeatureConfig,
  LibraryAsset,
  Project,
  ProjectAsset,
  ProjectElement,
  ProviderConfig,
  RecentProject,
  TtsVoiceOption,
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

interface MediaServerInfoResponse {
  success: boolean;
  serverUrl?: string;
  token?: string;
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
        start_export_video_job(
          elements: string,
          config: string,
        ): Promise<{ success: boolean; jobId?: string; error?: string }>;
        cancel_export_video_job(jobId: string): Promise<{
          success: boolean;
          error?: string;
        }>;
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
        get_tts_voices(forceRefresh?: boolean): Promise<{
          success: boolean;
          data?: TtsVoiceOption[];
          error?: string;
        }>;
        start_voice_generation_job(
          text: string,
          voice: string,
          speed: string,
          pitch: number,
          outputDir?: string,
        ): Promise<{
          success: boolean;
          jobId?: string;
          error?: string;
        }>;
        cancel_voice_generation_job(jobId: string): Promise<{
          success: boolean;
          error?: string;
        }>;
        run_stt(
          inputPath: string,
          language: string,
          mode: "auto" | "audio" | "video",
          includeSegments?: boolean,
          modelName?: string,
        ): Promise<{
          success: boolean;
          text?: string;
          segments?: Array<{ start: number; end: number; text: string }>;
          detectedLanguage?: string;
          error?: string;
        }>;
        start_extract_script_job(
          inputPath: string,
          language: string,
          modelName?: string,
        ): Promise<{
          success: boolean;
          jobId?: string;
          error?: string;
        }>;
        cancel_extract_script_job(jobId: string): Promise<{
          success: boolean;
          error?: string;
        }>;
        select_source_video(): Promise<{
          success: boolean;
          path?: string;
          name?: string;
          error?: string;
        }>;
        start_image_generation(
          script: string,
          targetDuration: number,
          aspectRatio?: string,
          desiredImageCountMin?: number | null,
          desiredImageCountMax?: number | null,
          outputLanguage?: string | null,
          additionalDescription?: string | null,
          parallelism?: number,
          imageReferencesJson?: string | null,
        ): Promise<{
          success: boolean;
          jobId?: string;
          error?: string;
        }>;
        cancel_image_generation(jobId: string): Promise<{
          success: boolean;
          error?: string;
        }>;
        start_reference_image_generation(
          role: "scene" | "character",
          prompt: string,
          project: string,
          aspectRatio?: string | null,
        ): Promise<{
          success: boolean;
          jobId?: string;
          error?: string;
        }>;
        cancel_reference_image_generation(jobId: string): Promise<{
          success: boolean;
          error?: string;
        }>;
        cancel_image_item(
          jobId: string,
          itemId: string,
        ): Promise<{
          success: boolean;
          error?: string;
        }>;
        retry_image_item(
          jobId: string,
          itemId: string,
        ): Promise<{
          success: boolean;
          error?: string;
        }>;
        cleanup_image_generation(jobId: string): Promise<{
          success: boolean;
          error?: string;
        }>;
        rewrite_captions(
          scriptText: string,
          captionSrt: string,
          additionalPrompt?: string | null,
        ): Promise<{
          success: boolean;
          items?: AICaptionRewriteItem[];
          failedItems?: Array<Record<string, unknown>>;
          error?: string;
        }>;
        download_suggested_assets(
          items: string,
          project: string,
        ): Promise<{
          success: boolean;
          importedAssets?: ProjectAsset[];
          importedElements?: ProjectElement[];
          failedItems?: Array<Record<string, unknown>>;
          error?: string;
        }>;
        get_settings(): Promise<SettingsResponse>;
        save_settings(settings: string): Promise<{
          success: boolean;
          data?: SettingsPayload;
          error?: string;
        }>;
        minimize_window(): Promise<void>;
        maximize_window(): Promise<void>;
        close_window(): Promise<void>;
        open_folder(
          path: string,
        ): Promise<{ success: boolean; error?: string }>;
        get_media_server_info(): Promise<MediaServerInfoResponse>;
        get_media_duration(path: string): Promise<{
          success: boolean;
          duration?: number;
          error?: string;
        }>;
        get_default_export_directory(): Promise<{
          success: boolean;
          path?: string;
          error?: string;
        }>;
        get_library_assets(): Promise<{
          success: boolean;
          data?: LibraryAsset[];
          error?: string;
        }>;
        pick_library_files(kind: string): Promise<{
          success: boolean;
          paths?: string[];
          error?: string;
        }>;
        add_library_assets(
          kind: string,
          paths: string,
        ): Promise<{
          success: boolean;
          data?: LibraryAsset[];
          error?: string;
        }>;
        add_library_uploads(
          kind: string,
          uploads: string,
        ): Promise<{
          success: boolean;
          data?: LibraryAsset[];
          error?: string;
        }>;
        remove_library_asset(assetId: string): Promise<{
          success: boolean;
          deletedFile?: boolean;
          error?: string;
        }>;
        rename_library_asset(
          assetId: string,
          newName: string,
        ): Promise<{
          success: boolean;
          data?: LibraryAsset;
          error?: string;
        }>;
        import_library_asset_to_project(
          assetId: string,
          project: string,
        ): Promise<{
          success: boolean;
          data?: ProjectAsset;
          reused?: boolean;
          error?: string;
        }>;
        add_project_assets(
          paths: string,
          project: string,
        ): Promise<{
          success: boolean;
          data?: ProjectAsset[];
          error?: string;
        }>;
        add_project_uploads(
          uploads: string,
          project: string,
        ): Promise<{
          success: boolean;
          data?: ProjectAsset[];
          error?: string;
        }>;
        remove_project_asset(
          assetId: string,
          project: string,
        ): Promise<{
          success: boolean;
          deletedFile?: boolean;
          usageCount?: number;
          error?: string;
        }>;
        import_srt(): Promise<{
          success: boolean;
          segments?: Array<{ start: number; end: number; text: string }>;
          error?: string;
        }>;
        parse_srt_text(srtText: string): Promise<{
          success: boolean;
          segments?: Array<{ start: number; end: number; text: string }>;
          error?: string;
        }>;
        export_srt(captions: string): Promise<{
          success: boolean;
          path?: string;
          count?: number;
          error?: string;
        }>;
      };
    };
  }
}

const getBridgeApi = () => window.pywebview!.api;

export const pyApi = {
  isReady: () =>
    typeof window !== "undefined" &&
    typeof window.pywebview !== "undefined" &&
    typeof window.pywebview?.api !== "undefined",

  async minimizeWindow() {
    return await getBridgeApi().minimize_window();
  },
  async maximizeWindow() {
    return await getBridgeApi().maximize_window();
  },
  async closeWindow() {
    return await getBridgeApi().close_window();
  },
  async openFolder(path: string) {
    return await getBridgeApi().open_folder(path);
  },
  async getMediaServerInfo() {
    const api = getBridgeApi() as unknown as {
      get_media_server_info?: () => Promise<MediaServerInfoResponse>;
      getMediaServerInfo?: () => Promise<MediaServerInfoResponse>;
    };
    if (typeof api.get_media_server_info === "function") {
      return await api.get_media_server_info();
    }
    if (typeof api.getMediaServerInfo === "function") {
      return await api.getMediaServerInfo();
    }
    return {
      success: false,
      error: "Bridge missing get_media_server_info/getMediaServerInfo",
    } satisfies MediaServerInfoResponse;
  },
  async getMediaDuration(path: string) {
    return await getBridgeApi().get_media_duration(path);
  },
  async getDefaultExportDirectory() {
    return await getBridgeApi().get_default_export_directory();
  },
  async getLibraryAssets() {
    return await getBridgeApi().get_library_assets();
  },
  async pickLibraryFiles(kind: string) {
    return await getBridgeApi().pick_library_files(kind);
  },
  async addLibraryAssets(kind: string, paths: string[]) {
    return await getBridgeApi().add_library_assets(kind, JSON.stringify(paths));
  },
  async addLibraryUploads(
    kind: string,
    uploads: Array<{ name: string; contentBase64: string }>,
  ) {
    return await getBridgeApi().add_library_uploads(
      kind,
      JSON.stringify(uploads),
    );
  },
  async removeLibraryAsset(assetId: string) {
    return await getBridgeApi().remove_library_asset(assetId);
  },
  async renameLibraryAsset(assetId: string, newName: string) {
    return await getBridgeApi().rename_library_asset(assetId, newName);
  },
  async importLibraryAssetToProject(assetId: string, project: Project) {
    return await getBridgeApi().import_library_asset_to_project(
      assetId,
      JSON.stringify(project),
    );
  },
  async addProjectAssets(paths: string[], project: Project) {
    return await getBridgeApi().add_project_assets(
      JSON.stringify(paths),
      JSON.stringify(project),
    );
  },
  async addProjectUploads(
    uploads: Array<{ name: string; contentBase64: string }>,
    project: Project,
  ) {
    return await getBridgeApi().add_project_uploads(
      JSON.stringify(uploads),
      JSON.stringify(project),
    );
  },
  async removeProjectAsset(assetId: string, project: Project) {
    return await getBridgeApi().remove_project_asset(
      assetId,
      JSON.stringify(project),
    );
  },
  async importSrt() {
    return await getBridgeApi().import_srt();
  },
  async parseSrtText(srtText: string) {
    return await getBridgeApi().parse_srt_text(srtText);
  },
  async exportSrt(
    captions: Array<{ start: number; end: number; text: string }>,
  ) {
    return await getBridgeApi().export_srt(JSON.stringify(captions));
  },
  async selectSourceVideo() {
    return await getBridgeApi().select_source_video();
  },
  async getAppInfo() {
    return await getBridgeApi().get_app_info();
  },
  async saveProject(projectState: Project | null) {
    return await getBridgeApi().save_project(JSON.stringify(projectState));
  },
  async saveProjectToPath(projectState: Project | null, path: string) {
    return await getBridgeApi().save_project_to_path(
      JSON.stringify(projectState),
      path,
    );
  },
  async loadProject() {
    return await getBridgeApi().load_project();
  },
  async createProject(name: string, basePath: string, aspectRatio: string) {
    return await getBridgeApi().create_project(name, basePath, aspectRatio);
  },
  async selectProjectDirectory() {
    return await getBridgeApi().select_project_directory();
  },
  async listRecentProjects() {
    const api = getBridgeApi();
    if (typeof api.list_recent_projects !== "function") {
      return { success: false, error: "Bridge not ready" };
    }
    return await api.list_recent_projects();
  },
  async loadProjectFromPath(path: string) {
    return await getBridgeApi().load_project_from_path(path);
  },
  async runTTS(
    text: string,
    voice: string,
    speed: string,
    pitch: number,
    outputDir?: string,
  ) {
    return await getBridgeApi().run_tts(text, voice, speed, pitch, outputDir);
  },
  async getTtsVoices(forceRefresh = false) {
    return await getBridgeApi().get_tts_voices(forceRefresh);
  },
  async startVoiceGenerationJob(
    text: string,
    voice: string,
    speed: string,
    pitch: number,
    outputDir?: string,
  ) {
    return await getBridgeApi().start_voice_generation_job(
      text,
      voice,
      speed,
      pitch,
      outputDir,
    );
  },
  async cancelVoiceGenerationJob(jobId: string) {
    return await getBridgeApi().cancel_voice_generation_job(jobId);
  },
  async runSTT(
    inputPath: string,
    language: string,
    mode: "auto" | "audio" | "video",
    includeSegments = true,
    modelName = "small",
  ) {
    return await getBridgeApi().run_stt(
      inputPath,
      language,
      mode,
      includeSegments,
      modelName,
    );
  },
  async startExtractScriptJob(
    inputPath: string,
    language: string,
    modelName = "small",
  ) {
    return await getBridgeApi().start_extract_script_job(
      inputPath,
      language,
      modelName,
    );
  },
  async cancelExtractScriptJob(jobId: string) {
    return await getBridgeApi().cancel_extract_script_job(jobId);
  },
  async exportVideo(project: Project, config: Record<string, unknown>) {
    return await getBridgeApi().export_video(
      JSON.stringify(project),
      JSON.stringify(config),
    );
  },
  async startExportVideoJob(project: Project, config: Record<string, unknown>) {
    return await getBridgeApi().start_export_video_job(
      JSON.stringify(project),
      JSON.stringify(config),
    );
  },
  async cancelExportVideoJob(jobId: string) {
    return await getBridgeApi().cancel_export_video_job(jobId);
  },
  async getSettings() {
    const api = getBridgeApi() as unknown as {
      get_settings?: () => Promise<SettingsResponse>;
      getSettings?: () => Promise<SettingsResponse>;
    };
    if (typeof api.get_settings === "function") {
      return await api.get_settings();
    }
    if (typeof api.getSettings === "function") {
      return await api.getSettings();
    }
    return {
      success: false,
      error: "Bridge missing get_settings/getSettings",
    } satisfies SettingsResponse;
  },
  async saveSettings(settings: SettingsPayload) {
    return await getBridgeApi().save_settings(JSON.stringify(settings));
  },
  async startImageGeneration(
    promptText: string,
    targetDuration: number,
    aspectRatio?: string,
    desiredImageCountMin?: number | null,
    desiredImageCountMax?: number | null,
    outputLanguage?: string | null,
    additionalDescription?: string | null,
    parallelism?: number,
    imageReferences?: AIImageReference[] | null,
  ) {
    return await getBridgeApi().start_image_generation(
      promptText,
      targetDuration,
      aspectRatio,
      desiredImageCountMin,
      desiredImageCountMax,
      outputLanguage,
      additionalDescription,
      parallelism,
      JSON.stringify(imageReferences ?? []),
    );
  },
  async cancelImageGeneration(jobId: string) {
    return await getBridgeApi().cancel_image_generation(jobId);
  },
  async startReferenceImageGeneration(
    role: "scene" | "character",
    prompt: string,
    project: Project,
    aspectRatio?: string | null,
  ) {
    return await getBridgeApi().start_reference_image_generation(
      role,
      prompt,
      JSON.stringify(project),
      aspectRatio,
    );
  },
  async cancelReferenceImageGeneration(jobId: string) {
    return await getBridgeApi().cancel_reference_image_generation(jobId);
  },
  async cancelImageItem(jobId: string, itemId: string) {
    return await getBridgeApi().cancel_image_item(jobId, itemId);
  },
  async retryImageItem(jobId: string, itemId: string) {
    return await getBridgeApi().retry_image_item(jobId, itemId);
  },
  async cleanupImageGeneration(jobId: string) {
    return await getBridgeApi().cleanup_image_generation(jobId);
  },
  async rewriteCaptions(
    scriptText: string,
    captionSrt: string,
    additionalPrompt?: string | null,
  ) {
    return await getBridgeApi().rewrite_captions(
      scriptText,
      captionSrt,
      additionalPrompt,
    );
  },
  async downloadSuggestedAssets(items: AISuggestion[], project: Project) {
    return await getBridgeApi().download_suggested_assets(
      JSON.stringify(items),
      JSON.stringify(project),
    );
  },
};
