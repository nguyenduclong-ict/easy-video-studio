import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pyApi } from "../api";
import { generateId } from "../constants";
import { useI18n } from "../i18n";
import type { Project, RecentProject } from "../types";
import { normalizeProjectTimeline } from "../utils/timeline";

export function useProjectSession() {
  const { t } = useI18n();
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

  const autoSaveSnapshotRef = useRef("");

  const generateTrackId = useCallback(() => generateId("track"), []);

  const normalizeProjectState = useCallback(
    (nextProject: Project) =>
      normalizeProjectTimeline(nextProject, generateTrackId),
    [generateTrackId],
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
    (updater: (prev: Project) => Project) => {
      setProject((prev) =>
        prev ? normalizeProjectState(updater(prev)) : null,
      );
    },
    [normalizeProjectState],
  );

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

  useEffect(() => {
    if (!project) {
      void refreshRecentProjects();
    }
  }, [project, refreshRecentProjects]);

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
      setProject(normalizedProject);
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
    setProject(normalizedProject);
    setAspectRatio(normalizedProject.aspectRatio ?? "9:16");
    await refreshRecentProjects();
  }

  function closeProject() {
    setIsProjectMenuOpen(false);
    setProject(null);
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
      setProject(normalizedProject);
      setAspectRatio(normalizedProject.aspectRatio ?? "9:16");
      await refreshRecentProjects();
    } else if (res?.error && res.error !== "Cancelled") {
      alert(res.error);
    }
  }

  async function handleExportVideo() {
    if (!project) return;
    setIsProjectMenuOpen(false);
    setIsRendering(true);
    try {
      const res = await pyApi.exportVideo(project, {
        targetDuration: duration,
        aspectRatio,
      });
      if (res?.success) {
        alert(t("Exported video to: {{path}}", { path: res.path ?? "" }));
      } else {
        alert(t("Export error: {{error}}", { error: res?.error ?? "" }));
      }
    } catch (err) {
      alert(t("Export error: {{error}}", { error: String(err) }));
    } finally {
      setIsRendering(false);
    }
  }

  return {
    applyProjectUpdate,
    aspectRatio,
    closeProject,
    duration,
    generateTrackId,
    handleBrowseProjectDirectory,
    handleExportVideo,
    handleLoadProject,
    handleOpenFolder,
    handleSaveProject,
    handleStartNewProject,
    isCreatingProject,
    isNewProjectModalOpen,
    isProjectMenuOpen,
    isRendering,
    newProjectName,
    newProjectPath,
    newProjectRatio,
    openRecentProject,
    playbackEnd,
    project,
    recentProjects,
    saveStatus,
    setAspectRatio,
    setIsNewProjectModalOpen,
    setIsProjectMenuOpen,
    setNewProjectName,
    setNewProjectPath,
    setNewProjectRatio,
    setProject,
    timelineTracks,
  };
}
