import { Cpu, RefreshCw } from "lucide-react";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { pyApi } from "./api";

// Layer 1 - Types & Constants
import { Project, ProjectElement, RecentProject } from "./types";
import { generateId } from "./constants";

// Layer 3 - Components
import WelcomeScreen from "./components/WelcomeScreen";
import AppHeader from "./components/AppHeader";
import LeftSidebar from "./components/LeftSidebar";
import PreviewPanel from "./components/PreviewPanel";
import PropertyInspector from "./components/PropertyInspector";
import Timeline from "./components/Timeline";
import SettingsModal from "./components/SettingsModal";
import AIStudioModal from "./components/AIStudioModal";

// Layer 4 - Hooks
import { useTimeline } from "./hooks/useTimeline";

const App = () => {
  // --- UI & State ---
  const [leftSidebarTab, setLeftSidebarTab] = useState("script");
  const [libraryFilter, setLibraryFilter] = useState("image");
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration] = useState(60);
  const [aspectRatio, setAspectRatio] = useState("9:16");

  // Selection States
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

  // Local Config State
  const [audioGenParams, setAudioGenParams] = useState({
    voice: "vi-VN-HoaiMyNeural",
    speed: "1",
    pitch: 0,
  });

  const [captionParams, setCaptionParams] = useState({
    language: "vi-VN",
  });

  // --- Refs & Interactions ---
  const tracksContainerRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const [activeInteraction, setActiveInteraction] = useState(null);
  const [draftElement, setDraftElement] = useState<ProjectElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);

  // --- Configuration ---
  const [providers, setProviders] = useState([
    {
      id: "p1",
      name: "Google AI Default",
      type: "googleai",
      models: ["gemini-2.5-flash-preview-09-2025", "gemini-1.5-pro"],
      apiKeys: "KEY_1\nKEY_2",
      endpoint: "",
    },
    {
      id: "p2",
      name: "OpenAI Production",
      type: "openai",
      models: ["gpt-4o", "gpt-4o-mini"],
      apiKeys: "",
      endpoint: "",
    },
  ]);

  const [featureConfig, setFeatureConfig] = useState({
    imageSearch: {
      providerId: "p1",
      model: "gemini-2.5-flash-preview-09-2025",
    },
    musicSearch: {
      providerId: "p1",
      model: "gemini-2.5-flash-preview-09-2025",
    },
  });

  const [project, setProject] = useState<Project | null>(null);
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [isProjectMenuOpen, setIsProjectMenuOpen] = useState(false);

  const [newProjectName, setNewProjectName] = useState("Dự án mới");
  const [newProjectPath, setNewProjectPath] = useState("C:/EasyVideoProjects/");
  const [newProjectRatio, setNewProjectRatio] = useState("9:16");

  // --- Hook: Timeline Logic ---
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

  // =============================================================================
  // HANDLERS
  // =============================================================================

  const handleStartNewProject = () => {
    setProject({
      id: generateId("proj"),
      name: newProjectName,
      path: newProjectPath,
      script: "Xin chào! Đây là kịch bản video của bạn.",
      sourceVideo: "",
      elements: [
        {
          id: "m-default",
          type: "audio" as const,
          subType: "bgm",
          name: "Lofi Chill.mp3",
          start: 0,
          end: 60,
          volume: 30,
        },
      ],
    });
    setAspectRatio(newProjectRatio);
    setIsNewProjectModalOpen(false);
  };

  const openRecentProject = (projData: RecentProject) => {
    setProject({
      id: projData.id || generateId("proj"),
      name: projData.name,
      path: projData.path,
      script: "Dữ liệu được tải từ dự án cũ...",
      sourceVideo: "",
      elements: [],
    });
    setAspectRatio("9:16");
  };

  const closeProject = () => {
    setIsProjectMenuOpen(false);
    setProject(null);
    setSelectedIds([]);
    setCurrentTime(0);
  };

  const handleOpenFolder = () => {
    setIsProjectMenuOpen(false);
    if (window.pywebview && window.pywebview.api.open_folder) {
      window.pywebview.api.open_folder(project!.path!);
    } else {
      console.log("Yêu cầu mở thư mục:", project?.path);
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
    }
  }

  async function handleLoadProject() {
    const res = await pyApi.loadProject();
    if (res?.success && res.data) {
      setProject(res.data);
    }
  }

  async function handleExportVideo() {
    setIsProjectMenuOpen(false);
    setIsRendering(true);
    try {
      const res = await pyApi.export_video(project!.elements, {
        targetDuration: duration,
        aspectRatio: aspectRatio,
      });
      if (res?.success) {
        alert("Xuất phim thành công! Lưu tại: " + res.path);
      } else {
        alert("Lỗi xuất phim: " + res?.error);
      }
    } catch (err) {
      alert("Lỗi xuất phim " + err);
    } finally {
      setIsRendering(false);
    }
  }

  function handleAddProvider() {
    const newP = {
      id: generateId("p"),
      name: "New Provider",
      type: "openai",
      models: [],
      apiKeys: "",
      endpoint: "",
    };
    setProviders((prev) => [...prev, newP]);
  }

  function updateProvider(id: string, field: string, value: any) {
    setProviders((prev) =>
      prev.map((p) => (p.id === id ? { ...p, [field]: value } : p)),
    );
  }

  function removeSelectedElements() {
    setProject((prev) =>
      prev
        ? {
            ...prev,
            elements: prev.elements.filter(
              (el) => !selectedIds.includes(el.id),
            ),
          }
        : null,
    );
    setSelectedIds([]);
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

  async function handleAITask(task: string) {
    setIsAssetGenModalOpen(false);
    setIsProcessingAI(true);
    try {
      if (task === "voice") {
        if (!project!.script?.trim()) {
          alert("Vui lòng nhập kịch bản trước khi tạo giọng đọc!");
          return;
        }
        const res = await pyApi.runTTS(
          project!.script,
          audioGenParams.voice,
          audioGenParams.speed,
          audioGenParams.pitch || 0,
        );
        if (res?.success && res.path) {
          const newAudio: ProjectElement = {
            id: generateId("el"),
            type: "audio",
            subType: "voice",
            name: res.filename || "Voice.mp3",
            start: currentTime,
            end: currentTime + (res.duration || 5),
            volume: 100,
            url: res.path,
          };
          setProject((prev: any) =>
            prev ? { ...prev, elements: [...prev.elements, newAudio] } : null,
          );
        } else {
          alert("Lỗi tạo audio: " + res?.error);
        }
      } else {
        await new Promise((r) => setTimeout(r, 1500));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsProcessingAI(false);
    }
  }

  // --- Playback Loop ---
  useEffect(() => {
    let animationFrame: number;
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

  // --- HTML5 Media Sync ---
  const mediaRefs = useRef<Record<string, HTMLMediaElement>>({});
  useEffect(() => {
    (project?.elements ?? []).forEach((el) => {
      if (
        (el.type === "audio" || el.type === "video") &&
        mediaRefs.current[el.id]
      ) {
        const media = mediaRefs.current[el.id];
        if (isPlaying) {
          if (currentTime >= el.start && currentTime <= el.end) {
            const expectedTime = currentTime - el.start;
            if (Math.abs(media.currentTime - expectedTime) > 0.3) {
              media.currentTime = expectedTime;
            }
            if (media.paused)
              media.play().catch((e) => console.log("Play interrupted:", e));
          } else {
            if (!media.paused) media.pause();
          }
        } else {
          if (!media.paused) media.pause();
        }
      }
    });
  }, [isPlaying, currentTime, project?.elements]);

  // --- Derived State ---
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
    if (draftElement && selectedIds.includes(draftElement.id))
      return draftElement;
    return selectedElements[0];
  }, [selectedElements, draftElement, selectedIds]);

  const isAudioSelected = useMemo(() => {
    return selectedIds.length === 1 && selectedElementData?.type === "audio";
  }, [selectedIds, selectedElementData]);

  const isVisualSelected = useMemo(() => {
    return (
      selectedIds.length > 0 &&
      selectedElements.every((el) => el.type === "image" || el.type === "video")
    );
  }, [selectedIds, selectedElements]);

  if (!project) {
    return (
      <WelcomeScreen
        onNewProject={handleStartNewProject}
        onLoadProject={handleLoadProject}
        onOpenRecent={openRecentProject}
        isNewProjectModalOpen={isNewProjectModalOpen}
        setIsNewProjectModalOpen={setIsNewProjectModalOpen}
        newProjectName={newProjectName}
        setNewProjectName={setNewProjectName}
        newProjectPath={newProjectPath}
        setNewProjectPath={setNewProjectPath}
        newProjectRatio={newProjectRatio}
        setNewProjectRatio={setNewProjectRatio}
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
          fileInputRef={fileInputRef}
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
          handleDropOnTimeline(
            e,
            type,
            subtype,
            setProject,
            setSelectedIds,
            generateId,
          )
        }
        onRemoveSelected={removeSelectedElements}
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
      />

      <AIStudioModal
        isOpen={isAssetGenModalOpen}
        onClose={() => setIsAssetGenModalOpen(false)}
        project={project}
        isAudioSelected={isAudioSelected}
        audioGenParams={audioGenParams}
        setAudioGenParams={setAudioGenParams}
        captionParams={captionParams}
        setCaptionParams={setCaptionParams}
        aiGenConfig={aiGenConfig}
        setAiGenConfig={setAiGenConfig}
        onAITask={handleAITask}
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
