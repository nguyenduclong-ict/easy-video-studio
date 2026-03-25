import { Cpu, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { pyApi } from "./api";
import { generateId } from "./constants";
import AIStudioModal from "./components/AIStudioModal";
import AppHeader from "./components/AppHeader";
import LeftSidebar from "./components/LeftSidebar";
import PreviewPanel from "./components/PreviewPanel";
import PropertyInspector from "./components/PropertyInspector";
import SettingsModal from "./components/SettingsModal";
import Timeline from "./components/Timeline";
import WelcomeScreen from "./components/WelcomeScreen";
import { useTimeline } from "./hooks/useTimeline";
import type {
  AISuggestion,
  FeatureConfig,
  Project,
  ProjectElement,
  ProviderConfig,
  RecentProject,
} from "./types";

const emptyFeatureConfig = (): FeatureConfig => ({
  imageSearch: { providerId: "", model: "" },
  musicSearch: { providerId: "", model: "" },
});

const App = () => {
  const [leftSidebarTab, setLeftSidebarTab] = useState("script");
  const [libraryFilter, setLibraryFilter] = useState("image");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration] = useState(60);
  const [aspectRatio, setAspectRatio] = useState("9:16");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const [isAssetGenModalOpen, setIsAssetGenModalOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState("providers");
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [aiGenConfig, setAiGenConfig] = useState({ targetDuration: 30 });
  const [audioGenParams, setAudioGenParams] = useState({
    voice: "vi-VN-HoaiMyNeural",
    speed: "1",
    pitch: 0,
  });
  const [captionParams, setCaptionParams] = useState({
    language: "vi-VN",
  });

  const tracksContainerRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const [activeInteraction, setActiveInteraction] = useState<string | null>(null);
  const [draftElement, setDraftElement] = useState<ProjectElement | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);

  const [providers, setProviders] = useState<ProviderConfig[]>([]);
  const [featureConfig, setFeatureConfig] = useState<FeatureConfig>(
    emptyFeatureConfig(),
  );
  const [project, setProject] = useState<Project | null>(null);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState("Dự án mới");
  const [newProjectPath, setNewProjectPath] = useState("C:/EasyVideoProjects/");
  const [newProjectRatio, setNewProjectRatio] = useState("9:16");
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);
  const [reviewTask, setReviewTask] = useState<"image" | "audio" | null>(null);
  const [aiTaskError, setAiTaskError] = useState<string | null>(null);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const autoSaveSnapshotRef = useRef<string>("");
  const hasLoadedSettingsRef = useRef(false);
  const settingsSnapshotRef = useRef<string>("");

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const maxAttempts = 40;

    async function loadSettings() {
      const res = await pyApi.getSettings();
      if (!cancelled && res.success && res.data) {
        const nextProviders = res.data.providers ?? [];
        const nextFeatureConfig = res.data.featureConfig ?? emptyFeatureConfig();
        setProviders(nextProviders);
        setFeatureConfig(nextFeatureConfig);
        hasLoadedSettingsRef.current = true;
        settingsSnapshotRef.current = JSON.stringify({
          providers: nextProviders,
          featureConfig: nextFeatureConfig,
        });
        return;
      }

      if (cancelled || attempts >= maxAttempts) {
        return;
      }

      attempts += 1;
      timer = window.setTimeout(() => {
        void loadSettings();
      }, 250);
    }

    const onBridgeReady = () => {
      attempts = 0;
      void loadSettings();
    };

    void loadSettings();
    window.addEventListener("pywebviewready", onBridgeReady);
    return () => {
      cancelled = true;
      window.removeEventListener("pywebviewready", onBridgeReady);
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  useEffect(() => {
    setFeatureConfig((prev) => {
      let changed = false;
      const next: FeatureConfig = { ...prev };

      (Object.keys(prev) as Array<keyof FeatureConfig>).forEach((key) => {
        const current = prev[key];
        const provider = providers.find((item) => item.id === current.providerId);
        if (!provider) {
          if (current.providerId || current.model) {
            next[key] = { providerId: "", model: "" };
            changed = true;
          }
          return;
        }

        if (current.model && !provider.models.includes(current.model)) {
          next[key] = { ...current, model: "" };
          changed = true;
        }
      });

      return changed ? next : prev;
    });
  }, [providers]);

  useEffect(() => {
    if (!hasLoadedSettingsRef.current) return;
    const snapshot = JSON.stringify({ providers, featureConfig });
    if (snapshot === settingsSnapshotRef.current) return;

    void (async () => {
      const res = await pyApi.saveSettings({ providers, featureConfig });
      if (res.success) {
        settingsSnapshotRef.current = snapshot;
      }
    })();
  }, [providers, featureConfig]);

  async function refreshRecentProjects() {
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
  }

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
  }, []);

  useEffect(() => {
    if (!project) {
      void refreshRecentProjects();
    }
  }, [project]);

  const {
    handleRulerMouseDown,
    handleInteractionStart,
    handleTimelineMouseDown,
    handleDropOnTimeline,
  } = useTimeline({
    project,
    duration,
    tracksContainerRef,
    playheadRef,
    selectionBox,
    setSelectionBox,
    setSelectedIds,
    setDraftElement,
    setProject,
    setActiveInteraction,
    setCurrentTime,
    draftElement,
  });

  const handleBrowseProjectDirectory = async () => {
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
  };

  const handleStartNewProject = async () => {
    setIsCreatingProject(true);
    try {
      const res = await pyApi.createProject(
        newProjectName,
        newProjectPath,
        newProjectRatio,
      );
      if (!res.success || !res.data) {
        alert(res.error ?? "Không thể tạo dự án.");
        return;
      }
      setProject(res.data);
      setAspectRatio(res.data.aspectRatio ?? newProjectRatio);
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
  };

  const openRecentProject = async (projData: RecentProject) => {
    const targetPath = projData.projectFilePath ?? projData.path;
    const res = await pyApi.loadProjectFromPath(targetPath);
    if (!res.success || !res.data) {
      alert(res.error ?? "Không thể mở dự án.");
      return;
    }
    setProject(res.data);
    setAspectRatio(res.data.aspectRatio ?? "9:16");
    await refreshRecentProjects();
  };

  const closeProject = () => {
    setIsProjectMenuOpen(false);
    setProject(null);
    setSelectedIds([]);
    setCurrentTime(0);
    void refreshRecentProjects();
  };

  const handleOpenFolder = async () => {
    setIsProjectMenuOpen(false);
    if (!project?.path) return;
    const res = await pyApi.openFolder(project.path);
    if (!res.success) {
      alert(res.error);
    }
  };

  async function handleSaveProject() {
    setIsProjectMenuOpen(false);
    setSaveStatus("saving");
    const res = await pyApi.saveProject(project);
    if (res?.success) {
      setSaveStatus("success");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } else {
      setSaveStatus("idle");
      alert(res?.error ?? "Save failed");
    }
  }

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

  async function handleLoadProject() {
    const res = await pyApi.loadProject();
    if (res?.success && res.data) {
      setProject(res.data);
      setAspectRatio(res.data.aspectRatio ?? "9:16");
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
      const res = await pyApi.exportVideo(project.elements, {
        targetDuration: duration,
        aspectRatio,
      });
      if (res?.success) {
        alert(`Exported video to: ${res.path}`);
      } else {
        alert(`Export error: ${res?.error}`);
      }
    } catch (err) {
      alert(`Export error: ${String(err)}`);
    } finally {
      setIsRendering(false);
    }
  }

  function handleAddProvider() {
    setProviders((prev) => [
      ...prev,
      {
        id: generateId("provider"),
        name: "New Provider",
        type: "openai",
        models: [],
        apiKeys: "",
        endpoint: "",
      },
    ]);
  }

  function updateProvider(
    id: string,
    field: keyof ProviderConfig,
    value: string | string[],
  ) {
    setProviders((prev) =>
      prev.map((provider) =>
        provider.id === id ? { ...provider, [field]: value } : provider,
      ),
    );
  }

  async function handleSaveSettings() {
    const res = await pyApi.saveSettings({ providers, featureConfig });
    if (!res.success) {
      alert(res.error ?? "Could not save settings");
      return;
    }
    settingsSnapshotRef.current = JSON.stringify({ providers, featureConfig });
    hasLoadedSettingsRef.current = true;
    setIsSettingsModalOpen(false);
  }

  async function removeSelectedElements() {
    if (!project) return;
    const selectedElements = project.elements.filter((el) =>
      selectedIds.includes(el.id),
    );
    const assetPaths = Array.from(
      new Set(
        selectedElements
          .map((el) => (typeof el.url === "string" ? el.url : ""))
          .filter((url) => url && !url.startsWith("http://") && !url.startsWith("https://")),
      ),
    );
    if (assetPaths.length > 0 && project.path) {
      await pyApi.deleteProjectAssets(assetPaths, project.path);
    }

    setProject({
      ...project,
      elements: project.elements.filter((el) => !selectedIds.includes(el.id)),
    });
    setSelectedIds([]);
  }

  function splitSelectedAtPlayhead() {
    if (!project) return;
    const splitTime = currentTime;
    let didSplit = false;
    const newSelectedIds: string[] = [];
    const nextElements: ProjectElement[] = [];

    for (const el of project.elements) {
      const isSelected = selectedIds.includes(el.id);
      const canSplit =
        isSelected &&
        splitTime > el.start + 0.001 &&
        splitTime < el.end - 0.001;

      if (!canSplit) {
        nextElements.push(el);
        continue;
      }

      didSplit = true;
      const left = { ...el, end: splitTime };
      const right = {
        ...el,
        id: generateId("el"),
        start: splitTime,
        end: el.end,
      };

      nextElements.push(left, right);
      newSelectedIds.push(left.id, right.id);
    }

    if (didSplit) {
      setProject({ ...project, elements: nextElements });
      setSelectedIds(newSelectedIds);
    } else {
      alert("Playhead phải nằm trong clip đang chọn để cắt.");
    }
  }

  function bulkUpdateElements(updates: Partial<ProjectElement>) {
    setProject((prev) =>
      prev
        ? {
            ...prev,
            elements: prev.elements.map((el) =>
              selectedIds.includes(el.id) ? { ...el, ...updates } : el,
            ),
          }
        : null,
    );
  }

  function updateElement(id: string, updates: Partial<ProjectElement>) {
    setProject((prev) =>
      prev
        ? {
            ...prev,
            elements: prev.elements.map((el) =>
              el.id === id ? { ...el, ...updates } : el,
            ),
          }
        : null,
    );
  }

  async function handleSelectSourceVideo(showError = true) {
    const res = await pyApi.selectSourceVideo();
    if (!res.success || !res.path) {
      if (showError && res.error && res.error !== "Cancelled") {
        alert(res.error);
      }
      return null;
    }
    return res.path;
  }

  function togglePreviewMute() {
    setIsPreviewMuted((prev) => !prev);
  }

  async function togglePreviewFullscreen() {
    const container = previewContainerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore Fullscreen API errors from unsupported environments.
    }
  }

  function resetSuggestionReview() {
    setAiSuggestions([]);
    setReviewTask(null);
  }

  async function handleAITask(
    task: "extract" | "caption" | "image" | "audio" | "voice",
  ) {
    if (!project) return;
    setAiTaskError(null);
    if (task !== "image" && task !== "audio") {
      setIsAssetGenModalOpen(false);
    }
    setIsProcessingAI(true);

    try {
      if (task === "voice") {
        if (!project.script?.trim()) {
          throw new Error("Please enter a script before generating voice-over.");
        }
        const res = await pyApi.runTTS(
          project.script,
          audioGenParams.voice,
          audioGenParams.speed,
          audioGenParams.pitch,
          project.path ? `${project.path}/assets/audio` : undefined,
        );
        if (!res.success || !res.path) {
          throw new Error(res.error ?? "Voice generation failed");
        }
        const newAudio: ProjectElement = {
          id: generateId("el"),
          type: "audio",
          subType: "voice",
          name: res.filename ?? "Voice.mp3",
          start: currentTime,
          end: currentTime + (res.duration ?? 5),
          volume: 100,
          url: res.path,
        };
        setProject((prev) =>
          prev ? { ...prev, elements: [...prev.elements, newAudio] } : null,
        );
        return;
      }

      if (task === "extract") {
        const selectedPath = await handleSelectSourceVideo(false);
        if (!selectedPath) {
          throw new Error("Bạn chưa chọn file đầu vào.");
        }
        const res = await pyApi.runSTT(selectedPath, captionParams.language, "auto");
        if (!res.success) {
          throw new Error(res.error ?? "Could not extract script");
        }
        setProject((prev) =>
          prev
            ? {
                ...prev,
                script: res.text ?? prev.script ?? "",
              }
            : null,
        );
        return;
      }

      if (task === "caption") {
        const selectedAudio = project.elements.find(
          (element) => element.id === selectedIds[0] && element.type === "audio",
        );
        if (!selectedAudio?.url) {
          throw new Error("Select one audio track before generating captions.");
        }
        const res = await pyApi.runSTT(selectedAudio.url, captionParams.language, "audio");
        if (!res.success || !res.segments) {
          throw new Error(res.error ?? "Caption generation failed");
        }
        const captionElements: ProjectElement[] = res.segments.map((segment) => ({
          id: generateId("caption"),
          type: "caption",
          name: `Caption ${segment.start.toFixed(1)}s`,
          text: segment.text,
          start: selectedAudio.start + segment.start,
          end: selectedAudio.start + segment.end,
          style: {
            position: "bottom",
            color: "#FFFFFF",
            fontSize: 42,
          },
        }));
        setProject((prev) =>
          prev
            ? {
                ...prev,
                elements: [...prev.elements, ...captionElements],
              }
            : null,
        );
        return;
      }

      if (!project.script?.trim()) {
        throw new Error("Please enter a script before running AI search.");
      }

      const res =
        task === "image"
          ? await pyApi.searchImages(project.script, aiGenConfig.targetDuration)
          : await pyApi.searchMusic(project.script, aiGenConfig.targetDuration);
      if (!res.success || !res.suggestions) {
        throw new Error(res.error ?? "AI search failed");
      }

      setAiSuggestions(res.suggestions);
      setReviewTask(task);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      setIsProcessingAI(false);
    }
  }

  function handleSuggestionStatusChange(
    suggestionId: string,
    status: "accepted" | "rejected",
  ) {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.id === suggestionId ? { ...suggestion, status } : suggestion,
      ),
    );
  }

  function handleAcceptAllSuggestions() {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.status === "invalid"
          ? suggestion
          : { ...suggestion, status: "accepted" },
      ),
    );
  }

  function handleRejectAllSuggestions() {
    setAiSuggestions((prev) =>
      prev.map((suggestion) =>
        suggestion.status === "invalid"
          ? suggestion
          : { ...suggestion, status: "rejected" },
      ),
    );
  }

  async function handleImportSuggestions() {
    if (!project) return;
    const accepted = aiSuggestions.filter((item) => item.status === "accepted");
    if (accepted.length === 0) {
      alert("No accepted suggestions to import.");
      return;
    }

    setIsProcessingAI(true);
    try {
      const res = await pyApi.downloadSuggestedAssets(accepted, project);
      if (!res.success || !res.importedElements) {
        throw new Error(res.error ?? "Import failed");
      }
      const importedElements = res.importedElements.map((element) => ({
        ...element,
        id: generateId("el"),
      }));
      setProject((prev) =>
        prev
          ? {
              ...prev,
              elements: [...prev.elements, ...importedElements],
            }
          : null,
      );
      resetSuggestionReview();
      setIsAssetGenModalOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setAiTaskError(message);
      alert(message);
    } finally {
      setIsProcessingAI(false);
    }
  }

  useEffect(() => {
    let animationFrame = 0;
    let lastTime = performance.now();

    const playLoop = (time: number) => {
      const delta = (time - lastTime) / 1000;
      lastTime = time;
      setCurrentTime((prev) => {
        const next = prev + delta;
        if (next >= duration) {
          setIsPlaying(false);
          return 0;
        }
        return next;
      });
      animationFrame = requestAnimationFrame(playLoop);
    };

    if (isPlaying) {
      lastTime = performance.now();
      animationFrame = requestAnimationFrame(playLoop);
    }

    return () => {
      if (animationFrame) cancelAnimationFrame(animationFrame);
    };
  }, [isPlaying, duration]);

  const mediaRefs = useRef<Record<string, HTMLMediaElement>>({});
  useEffect(() => {
    (project?.elements ?? []).forEach((el) => {
      if ((el.type === "audio" || el.type === "video") && mediaRefs.current[el.id]) {
        const media = mediaRefs.current[el.id];
        media.muted = isPreviewMuted;
        media.volume = Math.max(0, Math.min((el.volume ?? 100) / 100, 1));
        if (isPlaying) {
          if (currentTime >= el.start && currentTime <= el.end) {
            const expectedTime = currentTime - el.start;
            if (Math.abs(media.currentTime - expectedTime) > 0.3) {
              media.currentTime = expectedTime;
            }
            if (media.paused) {
              media.play().catch(() => undefined);
            }
          } else if (!media.paused) {
            media.pause();
          }
        } else if (!media.paused) {
          media.pause();
        }
      }
    });
  }, [isPlaying, currentTime, project?.elements, isPreviewMuted]);

  const selectedElements = useMemo(
    () => (project?.elements ?? []).filter((el) => selectedIds.includes(el.id)),
    [project?.elements, selectedIds],
  );
  const areSelectedSameType = useMemo(() => {
    if (selectedIds.length <= 1) return true;
    const firstType = selectedElements[0]?.type;
    return selectedElements.every((el) => el.type === firstType);
  }, [selectedElements, selectedIds]);
  const selectedElementData = useMemo(() => {
    if (draftElement && selectedIds.includes(draftElement.id)) return draftElement;
    return selectedElements[0];
  }, [selectedElements, draftElement, selectedIds]);
  const isAudioSelected = useMemo(
    () => selectedIds.length === 1 && selectedElementData?.type === "audio",
    [selectedIds, selectedElementData],
  );
  const isVisualSelected = useMemo(
    () =>
      selectedIds.length > 0 &&
      selectedElements.every((el) => el.type === "image" || el.type === "video"),
    [selectedIds, selectedElements],
  );

  if (!project) {
    return (
      <WelcomeScreen
        onNewProject={handleStartNewProject}
        onLoadProject={handleLoadProject}
        onOpenRecent={openRecentProject}
        onBrowseProjectPath={handleBrowseProjectDirectory}
        isNewProjectModalOpen={isNewProjectModalOpen}
        setIsNewProjectModalOpen={setIsNewProjectModalOpen}
        newProjectName={newProjectName}
        setNewProjectName={setNewProjectName}
        newProjectPath={newProjectPath}
        setNewProjectPath={setNewProjectPath}
        newProjectRatio={newProjectRatio}
        setNewProjectRatio={setNewProjectRatio}
        recentProjects={recentProjects}
        isCreatingProject={isCreatingProject}
      />
    );
  }

  return (
    <div className="h-screen bg-slate-950 text-slate-200 flex flex-col font-sans overflow-hidden select-none text-xs">
      <AppHeader
        project={project}
        saveStatus={saveStatus}
        isProjectMenuOpen={isProjectMenuOpen}
        setIsProjectMenuOpen={setIsProjectMenuOpen}
        projectMenuRef={projectMenuRef}
        onSave={handleSaveProject}
        onExport={handleExportVideo}
        onOpenFolder={handleOpenFolder}
        onSettings={() => setIsSettingsModalOpen(true)}
        onCloseProject={closeProject}
      />

      <div className="flex-1 flex overflow-hidden">
        <LeftSidebar
          project={project}
          setProject={setProject}
          leftSidebarTab={leftSidebarTab}
          setLeftSidebarTab={setLeftSidebarTab}
          libraryFilter={libraryFilter}
          setLibraryFilter={setLibraryFilter}
          setIsAssetGenModalOpen={setIsAssetGenModalOpen}
          onLibraryDragStart={(e, item) =>
            e.dataTransfer.setData("resource", JSON.stringify(item))
          }
        />

        <PreviewPanel
          project={project}
          currentTime={currentTime}
          isPlaying={isPlaying}
          setIsPlaying={setIsPlaying}
          aspectRatio={aspectRatio}
          setAspectRatio={setAspectRatio}
          duration={duration}
          mediaRefs={mediaRefs}
          isMuted={isPreviewMuted}
          onToggleMute={togglePreviewMute}
          onToggleFullscreen={togglePreviewFullscreen}
          previewContainerRef={previewContainerRef}
        />

        <PropertyInspector
          selectedIds={selectedIds}
          selectedElements={selectedElements}
          selectedElementData={selectedElementData}
          draftElement={draftElement}
          areSelectedSameType={areSelectedSameType}
          isVisualSelected={isVisualSelected}
          onUpdateElement={updateElement}
          onBulkUpdate={bulkUpdateElements}
          onRemoveSelected={removeSelectedElements}
        />
      </div>

      <Timeline
        project={project}
        currentTime={currentTime}
        selectedIds={selectedIds}
        setSelectedIds={setSelectedIds}
        selectionBox={selectionBox}
        draftElement={draftElement}
        tracksContainerRef={tracksContainerRef}
        playheadRef={playheadRef}
        activeInteraction={activeInteraction}
        onTimelineMouseDown={(e) =>
          handleTimelineMouseDown(e, setSelectionBox, setSelectedIds)
        }
        onRulerMouseDown={handleRulerMouseDown}
        onInteractionStart={(e, id, type) =>
          handleInteractionStart(e, id, type, selectedIds)
        }
        onDropOnTimeline={(e, type, subtype) =>
          handleDropOnTimeline(e, type, subtype, setProject, setSelectedIds, generateId)
        }
        onRemoveSelected={removeSelectedElements}
        onSplitSelected={splitSelectedAtPlayhead}
      />

      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        settingsTab={settingsTab}
        setSettingsTab={setSettingsTab}
        providers={providers}
        setProviders={setProviders}
        featureConfig={featureConfig}
        setFeatureConfig={setFeatureConfig}
        aspectRatio={aspectRatio}
        setAspectRatio={setAspectRatio}
        onAddProvider={handleAddProvider}
        onUpdateProvider={updateProvider}
        onSave={handleSaveSettings}
      />

      <AIStudioModal
        isOpen={isAssetGenModalOpen}
        onClose={() => {
          setIsAssetGenModalOpen(false);
          resetSuggestionReview();
          setAiTaskError(null);
        }}
        isAudioSelected={isAudioSelected}
        audioGenParams={audioGenParams}
        setAudioGenParams={setAudioGenParams}
        captionParams={captionParams}
        setCaptionParams={setCaptionParams}
        aiGenConfig={aiGenConfig}
        setAiGenConfig={setAiGenConfig}
        onAITask={handleAITask}
        suggestions={aiSuggestions}
        reviewTask={reviewTask}
        onSuggestionStatusChange={handleSuggestionStatusChange}
        onAcceptAllSuggestions={handleAcceptAllSuggestions}
        onRejectAllSuggestions={handleRejectAllSuggestions}
        onImportSuggestions={handleImportSuggestions}
        aiTaskError={aiTaskError}
      />

      {isProcessingAI && (
        <div className="fixed inset-0 z-[110] bg-black/95 backdrop-blur-2xl flex flex-col items-center justify-center animate-in fade-in duration-300 text-center text-white">
          <div className="relative mb-6 shadow-[0_0_100px_rgba(236,72,153,0.3)] rounded-full">
            <div className="w-16 h-16 border-2 border-pink-500/10 border-t-pink-500 rounded-full animate-spin"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Cpu size={24} className="text-pink-500 animate-pulse" />
            </div>
          </div>
          <p className="text-[10px] font-black uppercase tracking-[0.4em] animate-pulse">
            Easy Studio is working...
          </p>
        </div>
      )}

      {isRendering && (
        <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-md flex flex-col items-center justify-center text-white">
          <RefreshCw size={48} className="animate-spin text-blue-500 mb-4" />
          <p className="font-black uppercase tracking-widest">
            Rendering Video...
          </p>
        </div>
      )}

      <style>{`
        .custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #334155; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #475569; }
        input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; height: 10px; width: 10px; border-radius: 50%; background: #ec4899; cursor: pointer; border: 2px solid #0f172a; box-shadow: 0 0 10px rgba(236, 72, 153, 0.4); }
        .custom-select-dark {
          background-color: #020617;
          color: #94a3b8;
        }
        .custom-select-dark option {
          background-color: #0f172a;
          color: #f8fafc;
        }
      `}</style>
    </div>
  );
};

export default App;
