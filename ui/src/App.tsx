import { Cpu, RefreshCw } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import "./App.css";
import {
  AIStudioModal,
  AppHeader,
  BlockingOverlay,
  EditorTemplate,
  LeftSidebar,
  PreviewPanel,
  PropertyInspector,
  SettingsModal,
  Timeline,
  TrackContextMenu,
  WelcomeScreen,
} from "./components";
import { pyApi } from "./api";
import {
  type DragAvatarState,
  type DragPreviewState,
  useAIStudio,
  useEditorSettings,
  useLibraryManager,
  usePlaybackController,
  useProjectSession,
  useTimeline,
  useTimelineDnd,
} from "./hooks";
import type { ProjectElement } from "./types";
import type { AiFeature } from "./hooks/appShared";
import {
  removeProjectAssetRecord,
  upsertProjectAssets,
} from "./utils/projectAssets";
import { filesToUploads } from "./utils/uploads";

const App = () => {
  const [leftSidebarTab, setLeftSidebarTab] = useState<
    "script" | "library" | "assets"
  >("script");
  const [libraryFilter, setLibraryFilter] = useState<
    "image" | "video" | "audio" | "effect" | "transition"
  >("image");
  const [assetsFilter, setAssetsFilter] = useState<"image" | "video" | "audio">(
    "image",
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const [activeInteraction, setActiveInteraction] = useState<string | null>(
    null,
  );
  const [draftElement, setDraftElement] = useState<ProjectElement | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const [dragAvatar, setDragAvatar] = useState<DragAvatarState | null>(null);
  const [isAiMenuOpen, setIsAiMenuOpen] = useState(false);

  const aiMenuRef = useRef<HTMLDivElement | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const tracksContainerRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);

  const settings = useEditorSettings();
  const projectSession = useProjectSession();
  const playback = usePlaybackController({
    duration: projectSession.duration,
    playbackEnd: projectSession.playbackEnd,
    project: projectSession.project,
  });
  const library = useLibraryManager();
  const timelineDnd = useTimelineDnd({
    activeLibraryDragPayload: library.activeLibraryDragPayload,
    applyProjectUpdate: projectSession.applyProjectUpdate,
    clearActiveLibraryDragPayload: library.clearActiveLibraryDragPayload,
    currentTime: playback.currentTime,
    getDragPayload: library.getDragPayload,
    project: projectSession.project,
    selectedIds,
    setDragPreview,
    setSelectedIds,
    timelineTracks: projectSession.timelineTracks,
    tracksContainerRef,
  });

  const {
    handleInteractionStart,
    handleRulerMouseDown,
    handleTimelineMouseDown,
    snapGuide: interactionSnapGuide,
  } = useTimeline({
    project: projectSession.project,
    timelineTracks: projectSession.timelineTracks,
    duration: projectSession.duration,
    tracksContainerRef,
    playheadRef,
    selectionBox,
    setSelectionBox,
    setSelectedIds,
    setDraftElement,
    setProject: projectSession.setProject,
    setActiveInteraction,
    setCurrentTime: playback.setCurrentTime,
    setDragPreview,
    setDragAvatar,
    draftElement,
    generateTrackId: projectSession.generateTrackId,
  });

  const selectedElements = useMemo(
    () =>
      (projectSession.project?.elements ?? []).filter((el) =>
        selectedIds.includes(el.id),
      ),
    [projectSession.project?.elements, selectedIds],
  );

  const areSelectedSameType = useMemo(() => {
    if (selectedIds.length <= 1) return true;
    const firstType = selectedElements[0]?.type;
    return selectedElements.every((el) => el.type === firstType);
  }, [selectedElements, selectedIds]);

  const selectedElementData = useMemo(() => {
    if (draftElement && selectedIds.includes(draftElement.id)) {
      return draftElement;
    }
    return selectedElements[0];
  }, [draftElement, selectedElements, selectedIds]);

  const isVisualSelected = useMemo(
    () =>
      selectedIds.length > 0 &&
      selectedElements.every(
        (el) => el.type === "image" || el.type === "video",
      ),
    [selectedElements, selectedIds],
  );

  const canSplitSelected = useMemo(
    () =>
      selectedElements.some(
        (element) =>
          playback.currentTime > element.start + 0.001 &&
          playback.currentTime < element.end - 0.001,
      ),
    [playback.currentTime, selectedElements],
  );

  const aiStudio = useAIStudio({
    aiGenConfig: settings.aiGenConfig,
    applyProjectUpdate: projectSession.applyProjectUpdate,
    audioGenParams: settings.audioGenParams,
    captionParams: settings.captionParams,
    currentTime: playback.currentTime,
    project: projectSession.project,
    selectedElementData,
    selectedIds,
    setAiGenConfig: settings.setAiGenConfig,
    setAudioGenParams: settings.setAudioGenParams,
    setCaptionParams: settings.setCaptionParams,
    setProject: projectSession.setProject,
  });

  function resetTransientTimelineState() {
    setSelectionBox(null);
    setActiveInteraction(null);
    setDraftElement(null);
    setDragPreview(null);
    setDragAvatar(null);
    timelineDnd.clearTimelineOverlays();
  }

  async function handleStartNewProject() {
    playback.resetPlayback();
    resetTransientTimelineState();
    await projectSession.handleStartNewProject();
  }

  async function handleLoadProject() {
    playback.resetPlayback();
    resetTransientTimelineState();
    await projectSession.handleLoadProject();
  }

  async function handleOpenRecentProject(
    projData: Parameters<typeof projectSession.openRecentProject>[0],
  ) {
    playback.resetPlayback();
    resetTransientTimelineState();
    await projectSession.openRecentProject(projData);
  }

  function handleCloseProject() {
    playback.resetPlayback();
    setSelectedIds([]);
    resetTransientTimelineState();
    library.clearActiveLibraryDragPayload();
    projectSession.closeProject();
  }

  function handleLibraryDragEnd() {
    library.handleLibraryDragEnd();
    timelineDnd.clearTimelineOverlays();
  }

  function handleOpenAiFeature(feature: Exclude<AiFeature, "audio">) {
    aiStudio.openAiFeature(feature);
  }

  function handleRunAiAudio() {
    aiStudio.openAiFeature("audio");
    void aiStudio.handleAITask("audio");
  }

  async function handleAddProjectAssets(paths: string[]) {
    if (!projectSession.project || paths.length === 0) {
      return;
    }
    const result = await pyApi.addProjectAssets(paths, projectSession.project);
    if (!result.success || !result.data) {
      alert(result.error ?? "Could not add project assets");
      return;
    }
    projectSession.applyProjectUpdate((prev) =>
      upsertProjectAssets(prev, result.data!),
    );
  }

  async function handleUploadProjectFiles(files: File[]) {
    if (!projectSession.project || files.length === 0) {
      return;
    }
    const uploads = await filesToUploads(files);
    const result = await pyApi.addProjectUploads(
      uploads,
      projectSession.project,
    );
    if (!result.success || !result.data) {
      alert(result.error ?? "Could not upload project assets");
      return;
    }
    projectSession.applyProjectUpdate((prev) =>
      upsertProjectAssets(prev, result.data!),
    );
  }

  async function handleRemoveProjectAsset(assetId: string) {
    if (!projectSession.project) {
      return;
    }
    const result = await pyApi.removeProjectAsset(
      assetId,
      projectSession.project,
    );
    if (!result.success) {
      alert(result.error ?? "Could not remove project asset");
      return;
    }
    projectSession.applyProjectUpdate((prev) =>
      removeProjectAssetRecord(prev, assetId),
    );
  }

  async function handleExportSelectedCaptions() {
    const selectedCaptions = selectedElements
      .filter((element) => element.type === "caption")
      .sort((a, b) => a.start - b.start)
      .map((element) => ({
        start: element.start,
        end: element.end,
        text: element.text ?? "",
      }));
    if (selectedCaptions.length === 0) {
      alert("Select one or more captions to export.");
      return;
    }
    const result = await pyApi.exportSrt(selectedCaptions);
    if (!result.success) {
      if (result.error && result.error !== "Cancelled") {
        alert(result.error);
      }
      return;
    }
  }

  const project = projectSession.project;
  const snapGuide = timelineDnd.snapGuide ?? interactionSnapGuide;

  if (!project) {
    return (
      <WelcomeScreen
        onNewProject={handleStartNewProject}
        onLoadProject={handleLoadProject}
        onOpenRecent={handleOpenRecentProject}
        onBrowseProjectPath={projectSession.handleBrowseProjectDirectory}
        isNewProjectModalOpen={projectSession.isNewProjectModalOpen}
        setIsNewProjectModalOpen={projectSession.setIsNewProjectModalOpen}
        newProjectName={projectSession.newProjectName}
        setNewProjectName={projectSession.setNewProjectName}
        newProjectPath={projectSession.newProjectPath}
        setNewProjectPath={projectSession.setNewProjectPath}
        newProjectRatio={projectSession.newProjectRatio}
        setNewProjectRatio={projectSession.setNewProjectRatio}
        recentProjects={projectSession.recentProjects}
        isCreatingProject={projectSession.isCreatingProject}
      />
    );
  }

  return (
    <EditorTemplate
      header={
        <AppHeader
          project={project}
          saveStatus={projectSession.saveStatus}
          activeAiFeature={aiStudio.activeAiFeature}
          isAiMenuOpen={isAiMenuOpen}
          isProjectMenuOpen={projectSession.isProjectMenuOpen}
          setIsAiMenuOpen={setIsAiMenuOpen}
          setIsProjectMenuOpen={projectSession.setIsProjectMenuOpen}
          aiMenuRef={aiMenuRef}
          projectMenuRef={projectMenuRef}
          onOpenAiFeature={handleOpenAiFeature}
          onRunAiAudio={handleRunAiAudio}
          onSave={projectSession.handleSaveProject}
          onExport={projectSession.handleExportVideo}
          onOpenFolder={projectSession.handleOpenFolder}
          onSettings={() => settings.setIsSettingsModalOpen(true)}
          onCloseProject={handleCloseProject}
        />
      }
      sidebar={
        <LeftSidebar
          project={project}
          setProject={projectSession.setProject}
          leftSidebarTab={leftSidebarTab}
          setLeftSidebarTab={setLeftSidebarTab}
          libraryFilter={libraryFilter}
          setLibraryFilter={setLibraryFilter}
          assetsFilter={assetsFilter}
          setAssetsFilter={setAssetsFilter}
          onLibraryDragStart={library.handleLibraryDragStart}
          onLibraryDragEnd={handleLibraryDragEnd}
          libraryAssets={library.libraryAssets}
          projectAssets={project.assets ?? []}
          onAddLibraryAssets={library.handleAddLibraryAssets}
          onUploadLibraryFiles={library.handleUploadLibraryFiles}
          onRemoveLibraryAsset={library.handleRemoveLibraryAsset}
          onAddProjectAssets={handleAddProjectAssets}
          onUploadProjectFiles={handleUploadProjectFiles}
          onRemoveProjectAsset={handleRemoveProjectAsset}
        />
      }
      preview={
        <PreviewPanel
          project={project}
          currentTime={playback.currentTime}
          isPlaying={playback.isPlaying}
          setIsPlaying={playback.setIsPlaying}
          aspectRatio={projectSession.aspectRatio}
          setAspectRatio={projectSession.setAspectRatio}
          duration={projectSession.duration}
          mediaRefs={playback.mediaRefs}
          isMuted={playback.isPreviewMuted}
          onToggleMute={playback.togglePreviewMute}
          onToggleFullscreen={playback.togglePreviewFullscreen}
          previewContainerRef={playback.previewContainerRef}
        />
      }
      inspector={
        <PropertyInspector
          selectedIds={selectedIds}
          selectedElements={selectedElements}
          selectedElementData={selectedElementData}
          draftElement={draftElement}
          areSelectedSameType={areSelectedSameType}
          isVisualSelected={isVisualSelected}
          onUpdateElement={timelineDnd.updateElement}
          onBulkUpdate={timelineDnd.bulkUpdateElements}
          onExportSelectedCaptions={handleExportSelectedCaptions}
        />
      }
      timeline={
        <Timeline
          project={project}
          timelineTracks={projectSession.timelineTracks}
          duration={projectSession.duration}
          currentTime={playback.currentTime}
          selectedIds={selectedIds}
          canSplitSelected={canSplitSelected}
          selectionBox={selectionBox}
          draftElement={draftElement}
          dragPreview={dragPreview}
          dragAvatar={dragAvatar}
          snapGuide={snapGuide}
          tracksContainerRef={tracksContainerRef}
          playheadRef={playheadRef}
          activeInteraction={activeInteraction}
          onTimelineMouseDown={(e) => {
            playback.setIsPlaying(false);
            handleTimelineMouseDown(e, setSelectionBox, setSelectedIds);
          }}
          onRulerMouseDown={(e) => {
            playback.setIsPlaying(false);
            handleRulerMouseDown(e);
          }}
          onInteractionStart={(e, id, type) =>
            handleInteractionStart(e, id, type, selectedIds)
          }
          onTrackDragOver={timelineDnd.handleTrackDragOver}
          onTrackDragLeave={timelineDnd.handleTrackDragLeave}
          onTrackDrop={timelineDnd.handleTrackDrop}
          onTrackContextMenu={timelineDnd.handleTrackContextMenu}
          onClipDragOver={timelineDnd.handleClipDragOver}
          onClipDrop={timelineDnd.handleClipDrop}
          onRemoveSelected={timelineDnd.removeSelectedElements}
          onSplitSelected={timelineDnd.splitSelectedAtPlayhead}
        />
      }
    >
      {timelineDnd.trackContextMenu ? (
        <TrackContextMenu
          x={timelineDnd.trackContextMenu.x}
          y={timelineDnd.trackContextMenu.y}
          kind={timelineDnd.trackContextMenu.kind}
          onAddCaption={() =>
            timelineDnd.handleAddCaptionAt(
              timelineDnd.trackContextMenu!.trackId,
              timelineDnd.trackContextMenu!.time,
            )
          }
          onImportSrt={() =>
            void timelineDnd.handleImportSrtToTrack(
              timelineDnd.trackContextMenu!.trackId,
            )
          }
          onDeleteTrack={() =>
            timelineDnd.handleDeleteTrack(timelineDnd.trackContextMenu!.trackId)
          }
        />
      ) : null}

      <SettingsModal
        isOpen={settings.isSettingsModalOpen}
        onClose={() => settings.setIsSettingsModalOpen(false)}
        settingsTab={settings.settingsTab}
        setSettingsTab={settings.setSettingsTab}
        providers={settings.providers}
        setProviders={settings.setProviders}
        featureConfig={settings.featureConfig}
        setFeatureConfig={settings.setFeatureConfig}
        aspectRatio={projectSession.aspectRatio}
        setAspectRatio={projectSession.setAspectRatio}
        onAddProvider={settings.handleAddProvider}
        onUpdateProvider={settings.updateProvider}
        onSave={settings.handleSaveSettings}
      />

      <AIStudioModal
        activeFeature={aiStudio.activeAiFeature}
        onClose={aiStudio.closeAiFeature}
        isAudioSelected={aiStudio.isAudioSelected}
        isProcessingAI={aiStudio.isProcessingAI}
        audioGenParams={settings.audioGenParams}
        setAudioGenParams={settings.setAudioGenParams}
        captionParams={settings.captionParams}
        setCaptionParams={settings.setCaptionParams}
        aiGenConfig={settings.aiGenConfig}
        setAiGenConfig={settings.setAiGenConfig}
        onAITask={aiStudio.handleAITask}
        suggestions={aiStudio.aiSuggestions}
        reviewTask={aiStudio.reviewTask}
        onSuggestionStatusChange={aiStudio.handleSuggestionStatusChange}
        onAcceptAllSuggestions={aiStudio.handleAcceptAllSuggestions}
        onRejectAllSuggestions={aiStudio.handleRejectAllSuggestions}
        onImportSuggestions={aiStudio.handleImportSuggestions}
        aiTaskError={aiStudio.aiTaskError}
      />

      {aiStudio.isProcessingAI && (
        <BlockingOverlay
          icon={Cpu}
          iconClassName="text-pink-500 animate-pulse"
          message="Easy Studio is working..."
          panelClassName="animate-in fade-in duration-300"
          spinnerClassName="shadow-[0_0_100px_rgba(236,72,153,0.3)]"
        />
      )}

      {projectSession.isRendering && (
        <BlockingOverlay
          icon={RefreshCw}
          iconClassName="text-blue-500 animate-spin"
          message="Rendering Video..."
        />
      )}
    </EditorTemplate>
  );
};

export default App;
