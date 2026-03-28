import { Cpu, RefreshCw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import type { AiFeature } from "./hooks/aiStudio/appShared";
import {
  removeProjectAssetRecord,
  upsertProjectAssets,
} from "./utils/projectAssets";
import { captionsToSrt, copyTextToClipboard } from "./utils/captions";
import { filesToUploads } from "./utils/uploads";
import { useI18n } from "./i18n";

const App = () => {
  const { locale, setLocale, t } = useI18n();
  const MIN_SIDEBAR_WIDTH = 320;
  const MIN_PREVIEW_WIDTH = 420;
  const MIN_INSPECTOR_WIDTH = 260;
  const [leftSidebarTab, setLeftSidebarTab] = useState<"library" | "assets">(
    "assets",
  );
  const [libraryFilter, setLibraryFilter] = useState<
    "image" | "video" | "audio" | "effect" | "transition"
  >("image");
  const [assetsFilter, setAssetsFilter] = useState<
    "script" | "all" | "image" | "video" | "audio"
  >("script");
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
  const [draftElements, setDraftElements] = useState<ProjectElement[] | null>(
    null,
  );
  const [dragPreview, setDragPreview] = useState<DragPreviewState | null>(null);
  const [dragAvatar, setDragAvatar] = useState<DragAvatarState | null>(null);
  const [isAiMenuOpen, setIsAiMenuOpen] = useState(false);

  const aiMenuRef = useRef<HTMLDivElement | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const tracksContainerRef = useRef<HTMLDivElement | null>(null);
  const playheadRef = useRef<HTMLDivElement | null>(null);
  const syncPlayheadPreviewRef = useRef<((time: number) => void) | null>(null);

  const settings = useEditorSettings();
  const projectSession = useProjectSession();
  useEffect(() => {
    if (locale !== settings.uiLanguage) {
      setLocale(settings.uiLanguage);
    }
  }, [locale, setLocale, settings.uiLanguage]);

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
    currentTime: playback.currentTime,
    tracksContainerRef,
    playheadRef,
    selectionBox,
    setSelectionBox,
    setSelectedIds,
    setDraftElement,
    setDraftElements,
    setProject: projectSession.setProject,
    setActiveInteraction,
    setCurrentTime: playback.setCurrentTime,
    syncPlayheadPreview: (time) => syncPlayheadPreviewRef.current?.(time),
    setDragPreview,
    setDragAvatar,
    draftElement,
    draftElements,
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
    aspectRatio: projectSession.aspectRatio,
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
    setDraftElements(null);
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

  function handleOpenAiFeature(feature: AiFeature) {
    aiStudio.openAiFeature(feature);
  }

  async function handleAddProjectAssets(paths: string[]) {
    if (!projectSession.project || paths.length === 0) {
      return;
    }
    const result = await pyApi.addProjectAssets(paths, projectSession.project);
    if (!result.success || !result.data) {
      alert(result.error ?? t("Could not import files into project assets"));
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
      alert(result.error ?? t("Could not upload files into project assets"));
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
      alert(result.error ?? t("Could not remove project asset"));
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
      alert(t("Select one or more caption items first."));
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

  async function handleCopySelectedCaptionsAsText() {
    const selectedCaptions = selectedElements
      .filter((element) => element.type === "caption")
      .sort((a, b) => a.start - b.start)
      .map((element) => ({
        start: element.start,
        end: element.end,
        text: element.text ?? "",
      }));
    if (selectedCaptions.length === 0) {
      alert(t("Select one or more caption items first."));
      return;
    }
    await copyTextToClipboard(captionsToSrt(selectedCaptions));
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
      sidebarWidth={Math.max(
        settings.editorLayout.sidebarWidth,
        MIN_SIDEBAR_WIDTH,
      )}
      inspectorWidth={Math.max(
        settings.editorLayout.inspectorWidth,
        MIN_INSPECTOR_WIDTH,
      )}
      minSidebarWidth={MIN_SIDEBAR_WIDTH}
      minPreviewWidth={MIN_PREVIEW_WIDTH}
      minInspectorWidth={MIN_INSPECTOR_WIDTH}
      onSidebarWidthChange={(sidebarWidth) =>
        settings.setEditorLayout((prev) => ({ ...prev, sidebarWidth }))
      }
      onInspectorWidthChange={(inspectorWidth) =>
        settings.setEditorLayout((prev) => ({ ...prev, inspectorWidth }))
      }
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
          onCopySelectedCaptionsAsText={handleCopySelectedCaptionsAsText}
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
          draftElements={draftElements}
          dragPreview={dragPreview}
          dragAvatar={dragAvatar}
          snapGuide={snapGuide}
          tracksContainerRef={tracksContainerRef}
          playheadRef={playheadRef}
          onPlayheadPreviewSyncReady={(syncFn) => {
            syncPlayheadPreviewRef.current = syncFn;
          }}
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
          onToggleTrackEnabled={timelineDnd.handleToggleTrackEnabled}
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
        aiGenConfig={settings.aiGenConfig}
        setAiGenConfig={settings.setAiGenConfig}
        aspectRatio={projectSession.aspectRatio}
        setAspectRatio={projectSession.setAspectRatio}
        uiLanguage={settings.uiLanguage}
        setUiLanguage={settings.setUiLanguage}
        onAddProvider={settings.handleAddProvider}
        onUpdateProvider={settings.updateProvider}
        onSave={settings.handleSaveSettings}
      />

      <AIStudioModal
        activeFeature={aiStudio.activeAiFeature}
        onRequestClose={aiStudio.requestCloseAiFeature}
        isAudioSelected={aiStudio.isAudioSelected}
        audioGenParams={settings.audioGenParams}
        setAudioGenParams={settings.setAudioGenParams}
        captionParams={settings.captionParams}
        setCaptionParams={settings.setCaptionParams}
        aiGenConfig={settings.aiGenConfig}
        setAiGenConfig={settings.setAiGenConfig}
        onAITask={aiStudio.handleAITask}
        extractSourcePath={aiStudio.extractSourcePath}
        extractSourceName={aiStudio.extractSourceName}
        extractStatusMessage={aiStudio.extractStatusMessage}
        captionStatusMessage={aiStudio.captionStatusMessage}
        isCaptionGenerating={aiStudio.isCaptionGenerating}
        captionRewriteStatusMessage={aiStudio.captionRewriteStatusMessage}
        isCaptionRewriteRunning={aiStudio.isCaptionRewriteRunning}
        isExtractRunning={aiStudio.isExtractRunning}
        isVoiceGenerating={aiStudio.isVoiceGenerating}
        onSelectExtractSource={aiStudio.handleSelectExtractSource}
        onCancelExtract={aiStudio.cancelExtractTask}
        onCancelVoice={aiStudio.cancelVoiceTask}
        imagePromptDraft={aiStudio.imagePromptDraft}
        setImagePromptDraft={aiStudio.setImagePromptDraft}
        captionRewriteScriptDraft={aiStudio.captionRewriteScriptDraft}
        setCaptionRewriteScriptDraft={aiStudio.setCaptionRewriteScriptDraft}
        captionRewriteSrtDraft={aiStudio.captionRewriteSrtDraft}
        setCaptionRewriteSrtDraft={aiStudio.setCaptionRewriteSrtDraft}
        onRefillCaptionRewriteDrafts={aiStudio.refillCaptionRewriteDrafts}
        voiceStatusMessage={aiStudio.voiceStatusMessage}
        suggestions={aiStudio.aiSuggestions}
        imageGenerationItems={aiStudio.imageGenerationItems}
        imageGenerationJobId={aiStudio.imageGenerationJobId}
        imageGenerationPhase={aiStudio.imageGenerationPhase}
        summaryFailedItems={aiStudio.imageSummaryFailedItems}
        isImageGenerating={aiStudio.isImageGenerating}
        pendingCloseAfterCancel={aiStudio.pendingCloseAfterCancel}
        captionRewriteItems={aiStudio.captionRewriteItems}
        canRewriteCaptions={aiStudio.canRewriteCaptions}
        reviewTask={aiStudio.reviewTask}
        onSuggestionStatusChange={aiStudio.handleSuggestionStatusChange}
        onAcceptAllSuggestions={aiStudio.handleAcceptAllSuggestions}
        onRejectAllSuggestions={aiStudio.handleRejectAllSuggestions}
        onImportSuggestions={aiStudio.handleImportSuggestions}
        onCancelImageGeneration={aiStudio.handleCancelImageGeneration}
        onCancelImageItem={aiStudio.handleCancelImageItem}
        onRetryImageItem={aiStudio.handleRetryImageItem}
        isCloseConfirmOpen={aiStudio.showCloseImageConfirm}
        onCloseConfirmCancel={aiStudio.handleCloseImageConfirmCancel}
        onCloseConfirmAccept={aiStudio.cancelAndCloseImageFeature}
        onCaptionRewriteStatusChange={aiStudio.handleCaptionRewriteStatusChange}
        onAcceptAllCaptionRewriteItems={
          aiStudio.handleAcceptAllCaptionRewriteItems
        }
        onRejectAllCaptionRewriteItems={
          aiStudio.handleRejectAllCaptionRewriteItems
        }
        onImportCaptionRewriteItems={aiStudio.handleImportCaptionRewriteItems}
        aiTaskError={aiStudio.aiTaskError}
      />

      {aiStudio.isProcessingAI && (
        <BlockingOverlay
          icon={Cpu}
          iconClassName="text-pink-500 animate-pulse"
          message={t("Easy Studio is working...")}
          panelClassName="animate-in fade-in duration-300"
          spinnerClassName="shadow-[0_0_100px_rgba(236,72,153,0.3)]"
        />
      )}

      {projectSession.isRendering && (
        <BlockingOverlay
          icon={RefreshCw}
          iconClassName="text-blue-500 animate-spin"
          message={t("Rendering video...")}
        />
      )}

      {settings.settingsToast ? (
        <div className="pointer-events-none fixed left-1/2 top-14 z-[240] -translate-x-1/2 animate-in fade-in slide-in-from-top-2 zoom-in-95 duration-300 rounded-xl border border-emerald-500/30 bg-slate-950/95 px-3 py-2 text-[11px] font-semibold text-emerald-200 shadow-[0_12px_40px_rgba(15,23,42,0.45)] backdrop-blur-sm">
          {settings.settingsToast}
        </div>
      ) : null}
    </EditorTemplate>
  );
};

export default App;
