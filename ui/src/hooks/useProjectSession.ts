import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pyApi } from "../api";
import { generateId } from "../constants";
import { useI18n } from "../i18n";
import type {
  ExportSettings,
  Project,
  ProjectUpdateOptions,
  RecentProject,
  RuntimeFeature,
} from "../types";
import { translateBackendEventMessage } from "../utils/backendEvents";
import { normalizeProjectTimeline } from "../utils/timeline";

const EXPORT_STAGE_MESSAGES: Record<string, string> = {
  preparing: "Preparing export...",
  encoding: "Rendering video...",
  completed: "Export complete",
  failed: "Export failed",
};

function getDefaultResolution(
  aspectRatio: string,
): ExportSettings["resolution"] {
  switch (aspectRatio) {
    case "16:9":
      return "1920x1080";
    case "1:1":
      return "1080x1080";
    case "4:5":
      return "1080x1350";
    case "9:16":
    default:
      return "1080x1920";
  }
}

function buildDefaultExportSettings(
  aspectRatio: string,
  projectName?: string,
  outputDirectory = "",
): ExportSettings {
  return {
    audioBitrate: "192k",
    codec: "h264",
    fileName: projectName?.trim() || "export",
    fps: 30,
    format: "mp4",
    includeAudio: true,
    outputDirectory,
    quality: "balanced",
    resolution: getDefaultResolution(aspectRatio),
  };
}

function getDirectoryPath(filePath: string) {
  const normalized = filePath.replace(/\\/g, "/");
  const lastSlashIndex = normalized.lastIndexOf("/");
  return lastSlashIndex >= 0 ? normalized.slice(0, lastSlashIndex) : normalized;
}

function getElapsedSeconds(startedAtMs: number | null) {
  if (startedAtMs == null) {
    return null;
  }
  return Math.max(Math.floor((Date.now() - startedAtMs) / 1000), 0);
}

function cloneProjectSnapshot(project: Project) {
  return JSON.parse(JSON.stringify(project)) as Project;
}

const MAX_PROJECT_HISTORY_ENTRIES = 100;

interface UseProjectSessionOptions {
  prepareRuntime?: (
    feature: RuntimeFeature,
    modelName?: string,
  ) => Promise<void>;
}

export function useProjectSession(options: UseProjectSessionOptions = {}) {
  const { t } = useI18n();
  const { prepareRuntime } = options;
  const [project, setProject] = useState<Project | null>(null);
  const [aspectRatio, setAspectRatio] = useState("9:16");
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState(t("New Project"));
  const [newProjectPath, setNewProjectPath] = useState("C:/EasyVideoProjects/");
  const [newProjectRatio, setNewProjectRatio] = useState("9:16");
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isCancellingExport, setIsCancellingExport] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportSettings, setExportSettings] = useState<ExportSettings>(
    buildDefaultExportSettings("9:16"),
  );
  const [exportProgress, setExportProgress] = useState<{
    message: string;
    percent: number;
    stage: string;
  } | null>(null);
  const [exportElapsedSeconds, setExportElapsedSeconds] = useState<
    number | null
  >(null);
  const [exportResult, setExportResult] = useState<{
    isOpen: boolean;
    message: string;
    path: string | null;
    tone: "success" | "error";
  } | null>(null);

  const autoSaveSnapshotRef = useRef("");
  const projectHistoryPastRef = useRef<Project[]>([]);
  const projectHistoryFutureRef = useRef<Project[]>([]);
  const lastExportProjectIdRef = useRef<string | null>(null);
  const defaultExportDirectoryRef = useRef("");
  const exportJobIdRef = useRef<string | null>(null);
  const exportStartedAtRef = useRef<number | null>(null);
  const exportTimerIntervalRef = useRef<number | null>(null);
  const pendingCancelExportRef = useRef(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const generateTrackId = useCallback(() => generateId("track"), []);

  const normalizeProjectState = useCallback(
    (nextProject: Project) =>
      normalizeProjectTimeline(nextProject, generateTrackId),
    [generateTrackId],
  );

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(projectHistoryPastRef.current.length > 0);
    setCanRedo(projectHistoryFutureRef.current.length > 0);
  }, []);

  const resetProjectHistory = useCallback(() => {
    projectHistoryPastRef.current = [];
    projectHistoryFutureRef.current = [];
    syncHistoryFlags();
  }, [syncHistoryFlags]);

  const setProjectState = useCallback(
    (
      value: Project | null | ((prev: Project | null) => Project | null),
      options?: { resetHistory?: boolean },
    ) => {
      setProject((prev) =>
        typeof value === "function"
          ? (value as (prev: Project | null) => Project | null)(prev)
          : value,
      );
      if (options?.resetHistory ?? true) {
        resetProjectHistory();
      }
    },
    [resetProjectHistory],
  );

  const timelineTracks = useMemo(
    () => project?.config?.timelineTracks ?? [],
    [project?.config?.timelineTracks],
  );

  const duration = useMemo(() => {
    const maxEnd = Math.max(
      0,
      ...(project?.elements ?? []).map((element) => element.end),
    );
    return Math.max(60, Math.ceil((maxEnd + 10) / 5) * 5);
  }, [project?.elements]);

  const playbackEnd = useMemo(() => {
    const maxEnd = Math.max(
      0,
      ...(project?.elements ?? []).map((element) => element.end),
    );
    return maxEnd > 0 ? maxEnd : duration;
  }, [duration, project?.elements]);

  const applyProjectUpdate = useCallback(
    (updater: (prev: Project) => Project, options?: ProjectUpdateOptions) => {
      setProject((prev) => {
        if (!prev) {
          return null;
        }
        const normalizedNext = normalizeProjectState(updater(prev));
        if (options?.history === "push") {
          const previousSnapshot = cloneProjectSnapshot(prev);
          const nextSnapshot = JSON.stringify(normalizedNext);
          if (JSON.stringify(previousSnapshot) !== nextSnapshot) {
            projectHistoryPastRef.current = [
              ...projectHistoryPastRef.current.slice(
                -(MAX_PROJECT_HISTORY_ENTRIES - 1),
              ),
              previousSnapshot,
            ];
            projectHistoryFutureRef.current = [];
            syncHistoryFlags();
          }
        }
        return normalizedNext;
      });
    },
    [normalizeProjectState, syncHistoryFlags],
  );

  const undoProjectChange = useCallback(() => {
    setProject((prev) => {
      if (!prev || projectHistoryPastRef.current.length === 0) {
        return prev;
      }
      const previous = projectHistoryPastRef.current.at(-1);
      if (!previous) {
        return prev;
      }
      projectHistoryPastRef.current = projectHistoryPastRef.current.slice(
        0,
        -1,
      );
      projectHistoryFutureRef.current = [
        cloneProjectSnapshot(prev),
        ...projectHistoryFutureRef.current,
      ].slice(0, MAX_PROJECT_HISTORY_ENTRIES);
      syncHistoryFlags();
      return normalizeProjectState(previous);
    });
  }, [normalizeProjectState, syncHistoryFlags]);

  const redoProjectChange = useCallback(() => {
    setProject((prev) => {
      if (!prev || projectHistoryFutureRef.current.length === 0) {
        return prev;
      }
      const [next, ...remainingFuture] = projectHistoryFutureRef.current;
      if (!next) {
        return prev;
      }
      projectHistoryFutureRef.current = remainingFuture;
      projectHistoryPastRef.current = [
        ...projectHistoryPastRef.current.slice(
          -(MAX_PROJECT_HISTORY_ENTRIES - 1),
        ),
        cloneProjectSnapshot(prev),
      ];
      syncHistoryFlags();
      return normalizeProjectState(next);
    });
  }, [normalizeProjectState, syncHistoryFlags]);

  const refreshRecentProjects = useCallback(async () => {
    try {
      const res = await pyApi.listRecentProjects();
      if (res.success && res.data) {
        setRecentProjects(res.data);
        return true;
      }
    } catch {
      // Ignore bridge race errors and let caller retry.
    }
    return false;
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const maxAttempts = 40;

    const tryLoadRecent = async () => {
      if (cancelled) return;
      if (!pyApi.isReady()) {
        if (attempts >= maxAttempts) return;
        attempts += 1;
        timer = window.setTimeout(() => {
          void tryLoadRecent();
        }, 250);
        return;
      }
      const ok = await refreshRecentProjects();
      if (!ok && attempts < maxAttempts) {
        attempts += 1;
        timer = window.setTimeout(() => {
          void tryLoadRecent();
        }, 250);
      }
    };

    const onBridgeReady = () => {
      void refreshRecentProjects();
    };

    void tryLoadRecent();
    window.addEventListener("pywebviewready", onBridgeReady);

    return () => {
      cancelled = true;
      window.removeEventListener("pywebviewready", onBridgeReady);
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, [refreshRecentProjects]);

  const stopExportTimer = useCallback(() => {
    if (exportTimerIntervalRef.current != null) {
      window.clearInterval(exportTimerIntervalRef.current);
      exportTimerIntervalRef.current = null;
    }
  }, []);

  const startExportTimer = useCallback(() => {
    exportStartedAtRef.current = Date.now();
    setExportElapsedSeconds(0);
    stopExportTimer();
    exportTimerIntervalRef.current = window.setInterval(() => {
      setExportElapsedSeconds(getElapsedSeconds(exportStartedAtRef.current));
    }, 1000);
  }, [stopExportTimer]);

  useEffect(() => stopExportTimer, [stopExportTimer]);

  useEffect(() => {
    const onExportStarted = () => {
      setIsRendering(true);
      setExportProgress({
        stage: "preparing",
        message: t("Preparing export..."),
        percent: 0,
      });
    };

    const onExportProgress = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      setExportProgress({
        stage: typeof detail?.stage === "string" ? detail.stage : "rendering",
        message: translateBackendEventMessage(
          detail,
          t,
          "Rendering video...",
          EXPORT_STAGE_MESSAGES,
        ),
        percent: typeof detail?.percent === "number" ? detail.percent : 0,
      });
    };

    const onExportCompleted = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      exportJobIdRef.current = null;
      pendingCancelExportRef.current = false;
      setIsCancellingExport(false);
      setIsRendering(false);
      stopExportTimer();
      setIsExportModalOpen(false);
      const elapsedSeconds = getElapsedSeconds(exportStartedAtRef.current);
      exportStartedAtRef.current = null;
      setExportProgress({
        stage: "completed",
        message: translateBackendEventMessage(
          detail,
          t,
          "Export complete",
          EXPORT_STAGE_MESSAGES,
        ),
        percent: 100,
      });
      setExportElapsedSeconds(elapsedSeconds);
      setExportResult({
        isOpen: true,
        message: t("Exported video to: {{path}}", {
          path: typeof detail?.path === "string" ? detail.path : "",
        }),
        path: typeof detail?.path === "string" ? detail.path : null,
        tone: "success",
      });
    };

    const onExportFailed = (event: Event) => {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      exportJobIdRef.current = null;
      pendingCancelExportRef.current = false;
      setIsCancellingExport(false);
      setIsRendering(false);
      stopExportTimer();
      setIsExportModalOpen(false);
      const elapsedSeconds = getElapsedSeconds(exportStartedAtRef.current);
      exportStartedAtRef.current = null;
      setExportProgress({
        stage: "failed",
        message: translateBackendEventMessage(
          detail,
          t,
          "Export failed",
          EXPORT_STAGE_MESSAGES,
        ),
        percent: 0,
      });
      setExportElapsedSeconds(elapsedSeconds);
      setExportResult({
        isOpen: true,
        message: t("Export error: {{error}}", {
          error: translateBackendEventMessage(
            detail,
            t,
            "Export failed",
            EXPORT_STAGE_MESSAGES,
          ),
        }),
        path: null,
        tone: "error",
      });
    };

    const onExportCancelled = () => {
      exportJobIdRef.current = null;
      pendingCancelExportRef.current = false;
      setIsCancellingExport(false);
      setIsRendering(false);
      stopExportTimer();
      setIsExportModalOpen(false);
      exportStartedAtRef.current = null;
      setExportElapsedSeconds(null);
      setExportProgress(null);
    };

    window.addEventListener(
      "easy-video-editor:export-video-started",
      onExportStarted,
    );
    window.addEventListener(
      "easy-video-editor:export-video-progress",
      onExportProgress,
    );
    window.addEventListener(
      "easy-video-editor:export-video-completed",
      onExportCompleted,
    );
    window.addEventListener(
      "easy-video-editor:export-video-failed",
      onExportFailed,
    );
    window.addEventListener(
      "easy-video-editor:export-video-cancelled",
      onExportCancelled,
    );

    return () => {
      window.removeEventListener(
        "easy-video-editor:export-video-started",
        onExportStarted,
      );
      window.removeEventListener(
        "easy-video-editor:export-video-progress",
        onExportProgress,
      );
      window.removeEventListener(
        "easy-video-editor:export-video-completed",
        onExportCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:export-video-failed",
        onExportFailed,
      );
      window.removeEventListener(
        "easy-video-editor:export-video-cancelled",
        onExportCancelled,
      );
    };
  }, [stopExportTimer, t]);

  useEffect(() => {
    if (!project) {
      void refreshRecentProjects();
    }
  }, [project, refreshRecentProjects]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await pyApi.getDefaultExportDirectory();
      const defaultExportDirectory = result.path ?? "";
      if (!cancelled && result.success && defaultExportDirectory) {
        defaultExportDirectoryRef.current = defaultExportDirectory;
        setExportSettings((prev) =>
          prev.outputDirectory === defaultExportDirectory
            ? prev
            : { ...prev, outputDirectory: defaultExportDirectory },
        );
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!project) {
      lastExportProjectIdRef.current = null;
      setExportSettings(
        buildDefaultExportSettings(
          aspectRatio,
          undefined,
          defaultExportDirectoryRef.current,
        ),
      );
      return;
    }
    if (lastExportProjectIdRef.current !== project.id) {
      lastExportProjectIdRef.current = project.id;
      setExportSettings(
        buildDefaultExportSettings(
          project.aspectRatio ?? aspectRatio,
          project.name,
          defaultExportDirectoryRef.current,
        ),
      );
    }
  }, [aspectRatio, project]);

  useEffect(() => {
    if (!project?.path) return;
    const interval = window.setInterval(async () => {
      const snapshot = JSON.stringify(project);
      if (snapshot === autoSaveSnapshotRef.current) return;

      const savePath = `${project.path}/project.json`;
      const res = await pyApi.saveProjectToPath(project, savePath);
      if (res.success) {
        autoSaveSnapshotRef.current = snapshot;
      }
    }, 5000);

    return () => {
      window.clearInterval(interval);
    };
  }, [project]);

  async function handleBrowseProjectDirectory() {
    const res = await pyApi.selectProjectDirectory();
    if (!res.success) {
      if (res.error && res.error !== "Cancelled") {
        alert(res.error);
      }
      return;
    }
    if (res.path) {
      setNewProjectPath(res.path);
    }
  }

  async function handleStartNewProject() {
    setIsCreatingProject(true);
    try {
      const res = await pyApi.createProject(
        newProjectName,
        newProjectPath,
        newProjectRatio,
      );
      if (!res.success || !res.data) {
        alert(res.error ?? t("Could not create project."));
        return;
      }
      const normalizedProject = normalizeProjectState(res.data);
      setProjectState(normalizedProject, { resetHistory: true });
      setAspectRatio(normalizedProject.aspectRatio ?? newProjectRatio);
      if (res.recentEntry) {
        setRecentProjects((prev) => [
          res.recentEntry as RecentProject,
          ...prev.filter(
            (item) =>
              item.projectFilePath !== res.recentEntry?.projectFilePath &&
              item.path !== res.recentEntry?.path,
          ),
        ]);
      }
      setIsNewProjectModalOpen(false);
      await refreshRecentProjects();
    } finally {
      setIsCreatingProject(false);
    }
  }

  async function openRecentProject(projData: RecentProject) {
    const targetPath = projData.projectFilePath ?? projData.path;
    const res = await pyApi.loadProjectFromPath(targetPath);
    if (!res.success || !res.data) {
      alert(res.error ?? t("Could not open project."));
      return;
    }
    const normalizedProject = normalizeProjectState(res.data);
    setProjectState(normalizedProject, { resetHistory: true });
    setAspectRatio(normalizedProject.aspectRatio ?? "9:16");
    await refreshRecentProjects();
  }

  function closeProject() {
    setIsProjectMenuOpen(false);
    setProjectState(null, { resetHistory: true });
    void refreshRecentProjects();
  }

  async function handleOpenFolder() {
    setIsProjectMenuOpen(false);
    if (!project?.path) return;
    const res = await pyApi.openFolder(project.path);
    if (!res.success) {
      alert(res.error);
    }
  }

  async function handleSaveProject() {
    setIsProjectMenuOpen(false);
    setSaveStatus("saving");
    const res = await pyApi.saveProject(project);
    if (res?.success) {
      setSaveStatus("success");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } else {
      setSaveStatus("idle");
      alert(res?.error ?? t("Save failed"));
    }
  }

  async function handleLoadProject() {
    const res = await pyApi.loadProject();
    if (res?.success && res.data) {
      const normalizedProject = normalizeProjectState(res.data);
      setProjectState(normalizedProject, { resetHistory: true });
      setAspectRatio(normalizedProject.aspectRatio ?? "9:16");
      await refreshRecentProjects();
    } else if (res?.error && res.error !== "Cancelled") {
      alert(res.error);
    }
  }

  async function refreshProject() {
    if (!project?.path) {
      return;
    }
    const refreshTarget = `${project.path}/project.json`;
    const res = await pyApi.loadProjectFromPath(refreshTarget);
    if (!res.success || !res.data) {
      alert(res.error ?? t("Could not refresh project."));
      return;
    }
    const normalizedProject = normalizeProjectState(res.data);
    setProjectState(normalizedProject, { resetHistory: true });
    setAspectRatio(normalizedProject.aspectRatio ?? "9:16");
    setSaveStatus("idle");
    await refreshRecentProjects();
  }

  function handleExportVideo() {
    if (!project) return;
    setIsProjectMenuOpen(false);
    setIsExportModalOpen(true);
  }

  async function confirmExportVideo() {
    if (!project) return;
    await prepareRuntime?.("render");
    startExportTimer();
    setIsRendering(true);
    setIsCancellingExport(false);
    pendingCancelExportRef.current = false;
    setExportResult(null);
    setExportProgress({
      stage: "preparing",
      message: t("Preparing export..."),
      percent: 0,
    });
    try {
      const res = await pyApi.startExportVideoJob(project, {
        ...exportSettings,
        aspectRatio,
        targetDuration: playbackEnd,
      });
      if (res?.success) {
        exportJobIdRef.current =
          typeof res.jobId === "string" ? res.jobId : null;
        if (exportJobIdRef.current && pendingCancelExportRef.current) {
          const cancelRes = await pyApi.cancelExportVideoJob(
            exportJobIdRef.current,
          );
          if (!cancelRes?.success) {
            pendingCancelExportRef.current = false;
            setIsCancellingExport(false);
            setExportResult({
              isOpen: true,
              message: t("Export error: {{error}}", {
                error: cancelRes?.error ?? "",
              }),
              path: null,
              tone: "error",
            });
          }
        }
      } else {
        exportJobIdRef.current = null;
        pendingCancelExportRef.current = false;
        stopExportTimer();
        setIsRendering(false);
        setIsExportModalOpen(false);
        setExportResult({
          isOpen: true,
          message: t("Export error: {{error}}", { error: res?.error ?? "" }),
          path: null,
          tone: "error",
        });
      }
    } catch (err) {
      exportJobIdRef.current = null;
      pendingCancelExportRef.current = false;
      stopExportTimer();
      setIsRendering(false);
      setIsExportModalOpen(false);
      setExportResult({
        isOpen: true,
        message: t("Export error: {{error}}", { error: String(err) }),
        path: null,
        tone: "error",
      });
    }
  }

  async function cancelExportVideo() {
    const jobId = exportJobIdRef.current;
    if (!isRendering) {
      setIsExportModalOpen(false);
      return;
    }
    setIsCancellingExport(true);
    setExportProgress((prev) => ({
      stage: "cancelling",
      message: t("Cancelling export..."),
      percent: prev?.percent ?? 0,
    }));
    if (!jobId) {
      pendingCancelExportRef.current = true;
      return;
    }
    const res = await pyApi.cancelExportVideoJob(jobId);
    if (!res?.success) {
      setIsCancellingExport(false);
      setExportResult({
        isOpen: true,
        message: t("Export error: {{error}}", { error: res?.error ?? "" }),
        path: null,
        tone: "error",
      });
    }
  }

  function closeExportResult() {
    setExportResult((prev) => (prev ? { ...prev, isOpen: false } : null));
  }

  async function openExportResultFolder() {
    if (!exportResult?.path) {
      return;
    }
    const outputDir = getDirectoryPath(exportResult.path);
    const openFolderRes = await pyApi.openFolder(outputDir);
    if (!openFolderRes.success) {
      setExportResult({
        isOpen: true,
        message:
          openFolderRes.error ?? t("Could not open the exported video folder."),
        path: exportResult.path,
        tone: "error",
      });
      return;
    }
    closeExportResult();
  }

  return {
    applyProjectUpdate,
    aspectRatio,
    canRedo,
    canUndo,
    closeExportResult,
    closeProject,
    duration,
    cancelExportVideo,
    exportElapsedSeconds,
    generateTrackId,
    handleBrowseProjectDirectory,
    handleExportVideo,
    handleLoadProject,
    handleOpenFolder,
    handleSaveProject,
    handleStartNewProject,
    isCreatingProject,
    isCancellingExport,
    isExportModalOpen,
    isNewProjectModalOpen,
    isProjectMenuOpen,
    isRendering,
    newProjectName,
    newProjectPath,
    newProjectRatio,
    openRecentProject,
    confirmExportVideo,
    exportSettings,
    exportProgress,
    exportResult,
    openExportResultFolder,
    playbackEnd,
    project,
    redoProjectChange,
    recentProjects,
    refreshProject,
    resetProjectHistory,
    saveStatus,
    setAspectRatio,
    setExportSettings,
    setIsExportModalOpen,
    setIsNewProjectModalOpen,
    setIsProjectMenuOpen,
    setNewProjectName,
    setNewProjectPath,
    setNewProjectRatio,
    setProject: setProjectState,
    timelineTracks,
    undoProjectChange,
  };
}
