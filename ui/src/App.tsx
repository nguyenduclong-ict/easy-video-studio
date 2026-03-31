import { Cpu, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef } from "react";
import "./App.css";
import {
  AIStudioModal,
  AppHeader,
  BlockingOverlay,
  EditorTemplate,
  ExportVideoResultDialog,
  ExportVideoModal,
  LeftSidebar,
  PreviewPanel,
  PropertyInspector,
  SettingsModal,
  Timeline,
  TrackContextMenu,
  WelcomeScreen,
} from "./components";
import { pyApi } from "./api";
import { generateId } from "./constants";
import {
  useAIStudio,
  useEditorSettings,
  useLibraryManager,
  usePlaybackController,
  useProjectSession,
  useTimeline,
  useTimelineViewportController,
  useTimelineDnd,
  useTimelineKeyboardShortcuts,
} from "./hooks";
import {
  removeProjectAssetRecord,
  upsertProjectAssets,
} from "./utils/projectAssets";
import {
  captionsToSrt,
  copyTextToClipboard,
  createDefaultCaptionStyle,
} from "./utils/captions";
import { filesToUploads } from "./utils/uploads";
import { useI18n } from "./i18n";
import { useAiStudioStore } from "./stores/aiStudioStore";
import { useLibraryStore } from "./stores/libraryStore";
import { usePlaybackStore } from "./stores/playbackStore";
import { useProjectSessionStore } from "./stores/projectSessionStore";
import { useSettingsStore } from "./stores/settingsStore";
import { useTimelineEditorStore } from "./stores/timelineEditorStore";

const App = () => {
  const { locale, setLocale, t } = useI18n();
  const MIN_SIDEBAR_WIDTH = 340;
  const MIN_PREVIEW_WIDTH = 420;
  const MIN_INSPECTOR_WIDTH = 260;
  const selectedIds = useTimelineEditorStore((state) => state.selectedIds);
  const setSelectedIds = useTimelineEditorStore(
    (state) => state.setSelectedIds,
  );
  const selectionBox = useTimelineEditorStore((state) => state.selectionBox);
  const setSelectionBox = useTimelineEditorStore(
    (state) => state.setSelectionBox,
  );
  const setActiveInteraction = useTimelineEditorStore(
    (state) => state.setActiveInteraction,
  );
  const draftElement = useTimelineEditorStore((state) => state.draftElement);
  const setDraftElement = useTimelineEditorStore(
    (state) => state.setDraftElement,
  );
  const draftElements = useTimelineEditorStore((state) => state.draftElements);
  const setDraftElements = useTimelineEditorStore(
    (state) => state.setDraftElements,
  );
  const setDragPreview = useTimelineEditorStore(
    (state) => state.setDragPreview,
  );
  const dragPreview = useTimelineEditorStore((state) => state.dragPreview);

  const aiMenuRef = useRef<HTMLDivElement | null>(null);
  const projectMenuRef = useRef<HTMLDivElement | null>(null);
  const tracksContainerRef = useRef<HTMLDivElement | null>(null);

  const settings = useEditorSettings();
  const projectSession = useProjectSession();
  const project = projectSession.project;
  const projectId = projectSession.project?.id;
  const setProjectSessionExportSettings = projectSession.setExportSettings;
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
    handleRulerMouseDown,
    handleTimelineWheel,
    setZoom,
    zoomIn,
    zoomOut,
  } = useTimelineViewportController({
    currentTime: playback.currentTime,
    duration: projectSession.duration,
    setCurrentTime: playback.setCurrentTime,
    tracksContainerRef,
  });

  const {
    handleInteractionStart,
    handleTimelineMouseDown,
    snapGuide: interactionSnapGuide,
  } = useTimeline({
    applyProjectUpdate: projectSession.applyProjectUpdate,
    project: projectSession.project,
    timelineTracks: projectSession.timelineTracks,
    generateTrackId: projectSession.generateTrackId,
    currentTime: playback.currentTime,
    tracksContainerRef,
    selectionBox,
    setSelectionBox,
    setSelectedIds,
    setDraftElement,
    setDraftElements,
    setActiveInteraction,
    setDragPreview,
    draftElement,
    draftElements,
    dragPreview,
  });

  const selectedElements = useMemo(
    () =>
      (projectSession.project?.elements ?? []).filter((el) =>
        selectedIds.includes(el.id),
      ),
    [projectSession.project?.elements, selectedIds],
  );

  const selectedElementData = useMemo(() => {
    if (draftElement && selectedIds.includes(draftElement.id)) {
      return draftElement;
    }
    return selectedElements[0];
  }, [draftElement, selectedElements, selectedIds]);

  const projectImageAdditionalDescription = useMemo(() => {
    const imageSearch = projectSession.project?.config?.imageSearch;
    if (
      imageSearch &&
      typeof imageSearch === "object" &&
      typeof (imageSearch as { additionalDescription?: unknown })
        .additionalDescription === "string"
    ) {
      return (imageSearch as { additionalDescription: string })
        .additionalDescription;
    }
    return "";
  }, [projectSession.project?.config?.imageSearch]);

  const aiGenConfig = useMemo(
    () => ({
      ...settings.aiGenConfig,
      additionalDescription: projectImageAdditionalDescription,
    }),
    [projectImageAdditionalDescription, settings.aiGenConfig],
  );

  const setAiGenConfig = useCallback<
    React.Dispatch<React.SetStateAction<typeof aiGenConfig>>
  >(
    (value) => {
      const prev = aiGenConfig;
      const next = typeof value === "function" ? value(prev) : value;

      if (
        next.targetDuration !== prev.targetDuration ||
        next.desiredImageCountEnabled !== prev.desiredImageCountEnabled ||
        next.desiredImageCountMin !== prev.desiredImageCountMin ||
        next.desiredImageCountMax !== prev.desiredImageCountMax ||
        next.imageParallelism !== prev.imageParallelism ||
        next.outputLanguage !== prev.outputLanguage
      ) {
        settings.setAiGenConfig((current) => ({
          ...current,
          targetDuration: next.targetDuration,
          desiredImageCountEnabled: next.desiredImageCountEnabled,
          desiredImageCountMin: next.desiredImageCountMin,
          desiredImageCountMax: next.desiredImageCountMax,
          imageParallelism: next.imageParallelism,
          outputLanguage: next.outputLanguage,
        }));
      }

      if (!projectSession.project) {
        return;
      }

      if (next.additionalDescription !== prev.additionalDescription) {
        projectSession.applyProjectUpdate((project) => ({
          ...project,
          config: {
            ...(project.config ?? {}),
            imageSearch: {
              ...(project.config?.imageSearch &&
              typeof project.config.imageSearch === "object"
                ? project.config.imageSearch
                : {}),
              additionalDescription: next.additionalDescription,
            },
          },
        }));
      }
    },
    [aiGenConfig, projectSession, settings],
  );

  const aiStudio = useAIStudio({
    aiGenConfig,
    aspectRatio: projectSession.aspectRatio,
    applyProjectUpdate: projectSession.applyProjectUpdate,
    audioGenParams: settings.audioGenParams,
    captionParams: settings.captionParams,
    captionRewriteConfig: settings.captionRewriteConfig,
    currentTime: playback.currentTime,
    project: projectSession.project,
    selectedElementData,
    selectedIds,
    setAiGenConfig,
    setAudioGenParams: settings.setAudioGenParams,
    setCaptionParams: settings.setCaptionParams,
    setProject: projectSession.setProject,
  });

  useEffect(() => {
    useProjectSessionStore.getState().syncProjectSession({
      applyProjectUpdate: projectSession.applyProjectUpdate,
      aspectRatio: projectSession.aspectRatio,
      canRedo: projectSession.canRedo,
      canUndo: projectSession.canUndo,
      cancelExportVideo: projectSession.cancelExportVideo,
      closeExportResult: projectSession.closeExportResult,
      closeProject: projectSession.closeProject,
      exportElapsedSeconds: projectSession.exportElapsedSeconds,
      exportProgress: projectSession.exportProgress,
      exportResult: projectSession.exportResult,
      duration: projectSession.duration,
      generateTrackId: projectSession.generateTrackId,
      handleBrowseProjectDirectory: projectSession.handleBrowseProjectDirectory,
      confirmExportVideo: projectSession.confirmExportVideo,
      exportSettings: projectSession.exportSettings,
      handleExportVideo: projectSession.handleExportVideo,
      handleLoadProject: projectSession.handleLoadProject,
      handleOpenFolder: projectSession.handleOpenFolder,
      handleSaveProject: projectSession.handleSaveProject,
      handleStartNewProject: projectSession.handleStartNewProject,
      isCreatingProject: projectSession.isCreatingProject,
      isCancellingExport: projectSession.isCancellingExport,
      isExportModalOpen: projectSession.isExportModalOpen,
      isNewProjectModalOpen: projectSession.isNewProjectModalOpen,
      isProjectMenuOpen: projectSession.isProjectMenuOpen,
      isRendering: projectSession.isRendering,
      newProjectName: projectSession.newProjectName,
      newProjectPath: projectSession.newProjectPath,
      newProjectRatio: projectSession.newProjectRatio,
      openExportResultFolder: projectSession.openExportResultFolder,
      openRecentProject: projectSession.openRecentProject,
      playbackEnd: projectSession.playbackEnd,
      project: projectSession.project,
      redoProjectChange: projectSession.redoProjectChange,
      recentProjects: projectSession.recentProjects,
      resetProjectHistory: projectSession.resetProjectHistory,
      saveStatus: projectSession.saveStatus,
      setAspectRatio: projectSession.setAspectRatio,
      setExportSettings: projectSession.setExportSettings,
      setIsExportModalOpen: projectSession.setIsExportModalOpen,
      setIsNewProjectModalOpen: projectSession.setIsNewProjectModalOpen,
      setIsProjectMenuOpen: projectSession.setIsProjectMenuOpen,
      setNewProjectName: projectSession.setNewProjectName,
      setNewProjectPath: projectSession.setNewProjectPath,
      setNewProjectRatio: projectSession.setNewProjectRatio,
      setProject: projectSession.setProject,
      timelineTracks: projectSession.timelineTracks,
      undoProjectChange: projectSession.undoProjectChange,
    });
  }, [projectSession]);

  useEffect(() => {
    if (!project) {
      if (selectedIds.length > 0) {
        setSelectedIds([]);
      }
      return;
    }
    const validIds = new Set(project.elements.map((element) => element.id));
    const nextSelectedIds = selectedIds.filter((id) => validIds.has(id));
    if (nextSelectedIds.length !== selectedIds.length) {
      setSelectedIds(nextSelectedIds);
    }
  }, [project, selectedIds, setSelectedIds]);

  useEffect(() => {
    useSettingsStore.getState().syncSettings({
      aiGenConfig,
      audioGenParams: settings.audioGenParams,
      captionParams: settings.captionParams,
      editorLayout: settings.editorLayout,
      exportDefaults: settings.exportDefaults,
      featureConfig: settings.featureConfig,
      handleAddProvider: settings.handleAddProvider,
      handleSaveSettings: settings.handleSaveSettings,
      isSettingsModalOpen: settings.isSettingsModalOpen,
      providers: settings.providers,
      setAiGenConfig,
      setAudioGenParams: settings.setAudioGenParams,
      setCaptionParams: settings.setCaptionParams,
      setEditorLayout: settings.setEditorLayout,
      setExportDefaults: settings.setExportDefaults,
      setFeatureConfig: settings.setFeatureConfig,
      setIsSettingsModalOpen: settings.setIsSettingsModalOpen,
      setProviders: settings.setProviders,
      setSettingsTab: settings.setSettingsTab,
      setUiLanguage: settings.setUiLanguage,
      settingsTab: settings.settingsTab,
      settingsToast: settings.settingsToast,
      uiLanguage: settings.uiLanguage,
      updateProvider: settings.updateProvider,
    });
  }, [aiGenConfig, setAiGenConfig, settings]);

  useEffect(() => {
    if (!setProjectSessionExportSettings) {
      return;
    }
    setProjectSessionExportSettings((prev) => ({
      ...prev,
      outputDirectory:
        settings.exportDefaults.outputDirectory || prev.outputDirectory,
    }));
  }, [
    projectId,
    setProjectSessionExportSettings,
    settings.exportDefaults.outputDirectory,
  ]);

  useEffect(() => {
    usePlaybackStore.getState().syncPlayback({
      currentTime: playback.currentTime,
      isPlaying: playback.isPlaying,
      isPreviewMuted: playback.isPreviewMuted,
      resetPlayback: playback.resetPlayback,
      setCurrentTime: playback.setCurrentTime,
      setIsPlaying: playback.setIsPlaying,
      togglePreviewFullscreen: playback.togglePreviewFullscreen,
      togglePreviewMute: playback.togglePreviewMute,
    });
  }, [playback]);

  useEffect(() => {
    useLibraryStore.getState().syncLibrary({
      activeLibraryDragPayload: library.activeLibraryDragPayload,
      clearActiveLibraryDragPayload: library.clearActiveLibraryDragPayload,
      getDragPayload: library.getDragPayload,
      getProjectAssetDragItem: library.getProjectAssetDragItem,
      handleAddLibraryAssets: library.handleAddLibraryAssets,
      handleLibraryDragEnd: library.handleLibraryDragEnd,
      handleLibraryDragStart: library.handleLibraryDragStart,
      handleRemoveLibraryAsset: library.handleRemoveLibraryAsset,
      handleUploadLibraryFiles: library.handleUploadLibraryFiles,
      libraryAssets: library.libraryAssets,
      refreshLibraryAssets: library.refreshLibraryAssets,
    });
  }, [library]);

  useEffect(() => {
    useAiStudioStore.getState().syncAiStudio({
      activeAiFeature: aiStudio.activeAiFeature,
      aiSuggestions: aiStudio.aiSuggestions,
      aiTaskError: aiStudio.aiTaskError,
      cancelAndCloseImageFeature: aiStudio.cancelAndCloseImageFeature,
      canRewriteCaptions: aiStudio.canRewriteCaptions,
      cancelExtractTask: aiStudio.cancelExtractTask,
      cancelVoiceTask: aiStudio.cancelVoiceTask,
      captionRewriteItems: aiStudio.captionRewriteItems,
      captionRewriteScriptDraft: aiStudio.captionRewriteScriptDraft,
      captionRewriteStatusMessage: aiStudio.captionRewriteStatusMessage,
      captionRewriteSrtDraft: aiStudio.captionRewriteSrtDraft,
      captionStatusMessage: aiStudio.captionStatusMessage,
      closeAiFeature: aiStudio.closeAiFeature,
      extractSourceName: aiStudio.extractSourceName,
      extractSourcePath: aiStudio.extractSourcePath,
      extractStatusMessage: aiStudio.extractStatusMessage,
      handleAITask: aiStudio.handleAITask,
      handleAcceptAllCaptionRewriteItems:
        aiStudio.handleAcceptAllCaptionRewriteItems,
      handleAcceptAllSuggestions: aiStudio.handleAcceptAllSuggestions,
      handleCancelImageGeneration: aiStudio.handleCancelImageGeneration,
      handleCancelImageItem: aiStudio.handleCancelImageItem,
      handleCaptionRewriteStatusChange:
        aiStudio.handleCaptionRewriteStatusChange,
      handleCloseImageConfirmCancel: aiStudio.handleCloseImageConfirmCancel,
      handleImportCaptionRewriteItems: aiStudio.handleImportCaptionRewriteItems,
      handleImportSuggestions: aiStudio.handleImportSuggestions,
      handleRejectAllCaptionRewriteItems:
        aiStudio.handleRejectAllCaptionRewriteItems,
      handleRejectAllSuggestions: aiStudio.handleRejectAllSuggestions,
      handleRetryImageItem: aiStudio.handleRetryImageItem,
      handleSelectExtractSource: aiStudio.handleSelectExtractSource,
      handleSuggestionStatusChange: aiStudio.handleSuggestionStatusChange,
      imageGenerationItems: aiStudio.imageGenerationItems,
      imageGenerationJobId: aiStudio.imageGenerationJobId,
      imageGenerationPhase: aiStudio.imageGenerationPhase,
      imagePromptDraft: aiStudio.imagePromptDraft,
      imageSummaryFailedItems: aiStudio.imageSummaryFailedItems,
      isAudioSelected: aiStudio.isAudioSelected,
      isCaptionGenerating: aiStudio.isCaptionGenerating,
      isCaptionRewriteRunning: aiStudio.isCaptionRewriteRunning,
      isExtractRunning: aiStudio.isExtractRunning,
      isImageGenerating: aiStudio.isImageGenerating,
      isProcessingAI: aiStudio.isProcessingAI,
      isVoiceGenerating: aiStudio.isVoiceGenerating,
      openAiFeature: aiStudio.openAiFeature,
      pendingCloseAfterCancel: aiStudio.pendingCloseAfterCancel,
      refillCaptionRewriteDrafts: aiStudio.refillCaptionRewriteDrafts,
      requestCloseAiFeature: aiStudio.requestCloseAiFeature,
      reviewTask: aiStudio.reviewTask,
      setCaptionRewriteScriptDraft: aiStudio.setCaptionRewriteScriptDraft,
      setCaptionRewriteSrtDraft: aiStudio.setCaptionRewriteSrtDraft,
      setImagePromptDraft: aiStudio.setImagePromptDraft,
      showCloseImageConfirm: aiStudio.showCloseImageConfirm,
      voiceStatusMessage: aiStudio.voiceStatusMessage,
    });
  }, [aiStudio]);

  function resetTransientTimelineState() {
    useTimelineEditorStore.getState().resetTransientTimelineState();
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

  async function handlePasteSrtToTrack(trackId: string) {
    useTimelineEditorStore.getState().setTrackContextMenu(null);
    if (!project) {
      return;
    }
    if (!navigator.clipboard?.readText) {
      alert(t("Could not read clipboard."));
      return;
    }

    let srtText = "";
    try {
      srtText = await navigator.clipboard.readText();
    } catch {
      alert(t("Could not read clipboard."));
      return;
    }

    const result = await pyApi.parseSrtText(srtText);
    if (!result.success || !result.segments?.length) {
      alert(result.error ?? t("Could not parse the SRT content."));
      return;
    }

    const captionElements = result.segments.map((segment) => ({
      id: generateId("caption"),
      type: "caption" as const,
      name: `${t("Caption")} ${segment.start.toFixed(1)}s`,
      text: segment.text,
      start: segment.start,
      end: segment.end,
      trackId,
      style: createDefaultCaptionStyle(),
    }));

    projectSession.applyProjectUpdate(
      (prev) => ({
        ...prev,
        elements: [...prev.elements, ...captionElements],
      }),
      { history: "push" },
    );
  }

  const snapGuide = timelineDnd.snapGuide ?? interactionSnapGuide;

  useTimelineKeyboardShortcuts({
    canRedo: projectSession.canRedo,
    canUndo: projectSession.canUndo,
    hasProject: Boolean(project),
    isModalOpen:
      settings.isSettingsModalOpen ||
      projectSession.isExportModalOpen ||
      Boolean(projectSession.exportResult?.isOpen) ||
      projectSession.isNewProjectModalOpen ||
      aiStudio.activeAiFeature !== null,
    onCopy: timelineDnd.copySelectedElements,
    onDelete: timelineDnd.removeSelectedElements,
    onPaste: timelineDnd.pasteCopiedElements,
    onRedo: projectSession.redoProjectChange,
    onTrimLeft: timelineDnd.trimSelectedLeftToPlayhead,
    onTrimRight: timelineDnd.trimSelectedRightToPlayhead,
    onUndo: projectSession.undoProjectChange,
  });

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
        <AppHeader aiMenuRef={aiMenuRef} projectMenuRef={projectMenuRef} />
      }
      sidebar={
        <LeftSidebar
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
          mediaRefs={playback.mediaRefs}
          onUpdateElement={timelineDnd.updateElement}
          previewContainerRef={playback.previewContainerRef}
        />
      }
      inspector={
        <PropertyInspector
          onUpdateElement={timelineDnd.updateElement}
          onBulkUpdate={timelineDnd.bulkUpdateElements}
          onCopySelectedCaptionsAsText={handleCopySelectedCaptionsAsText}
          onExportSelectedCaptions={handleExportSelectedCaptions}
        />
      }
      timeline={
        <Timeline
          snapGuide={snapGuide}
          tracksContainerRef={tracksContainerRef}
          onTimelineMouseDown={(e) => {
            handleTimelineMouseDown(e, setSelectionBox, setSelectedIds);
          }}
          onTimelineWheel={handleTimelineWheel}
          onRulerMouseDown={(e) => {
            playback.setIsPlaying(false);
            handleRulerMouseDown(e);
          }}
          onInteractionStart={(e, id, type) => {
            playback.setIsPlaying(false);
            handleInteractionStart(e, id, type, selectedIds);
          }}
          onTrackDragOver={timelineDnd.handleTrackDragOver}
          onTrackDragLeave={timelineDnd.handleTrackDragLeave}
          onTrackDrop={timelineDnd.handleTrackDrop}
          onTrackGapDragOver={timelineDnd.handleTrackGapDragOver}
          onTrackGapDragLeave={timelineDnd.handleTrackGapDragLeave}
          onTrackGapDrop={timelineDnd.handleTrackGapDrop}
          onTrackContextMenu={timelineDnd.handleTrackContextMenu}
          onToggleTrackEnabled={timelineDnd.handleToggleTrackEnabled}
          onReorderTrack={timelineDnd.handleReorderTrack}
          onClipDragOver={timelineDnd.handleClipDragOver}
          onClipDrop={timelineDnd.handleClipDrop}
          onRedo={projectSession.redoProjectChange}
          onRemoveSelected={timelineDnd.removeSelectedElements}
          onSplitSelected={timelineDnd.splitSelectedAtPlayhead}
          onTrimLeft={timelineDnd.trimSelectedLeftToPlayhead}
          onTrimRight={timelineDnd.trimSelectedRightToPlayhead}
          onUndo={projectSession.undoProjectChange}
          onZoomChange={setZoom}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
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
          onPasteSrt={() =>
            void handlePasteSrtToTrack(timelineDnd.trackContextMenu!.trackId)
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
        aiGenConfig={aiGenConfig}
        setAiGenConfig={setAiGenConfig}
        aspectRatio={projectSession.aspectRatio}
        setAspectRatio={projectSession.setAspectRatio}
        uiLanguage={settings.uiLanguage}
        setUiLanguage={settings.setUiLanguage}
        onAddProvider={settings.handleAddProvider}
        onUpdateProvider={settings.updateProvider}
        onSave={settings.handleSaveSettings}
      />

      <ExportVideoModal />
      <ExportVideoResultDialog />

      <AIStudioModal
        activeFeature={aiStudio.activeAiFeature}
        onRequestClose={aiStudio.requestCloseAiFeature}
        isAudioSelected={aiStudio.isAudioSelected}
        audioGenParams={settings.audioGenParams}
        setAudioGenParams={settings.setAudioGenParams}
        captionParams={settings.captionParams}
        setCaptionParams={settings.setCaptionParams}
        captionRewriteConfig={settings.captionRewriteConfig}
        setCaptionRewriteConfig={settings.setCaptionRewriteConfig}
        aiGenConfig={aiGenConfig}
        setAiGenConfig={setAiGenConfig}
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
        projectAssets={(project.assets ?? []).filter(
          (asset) => asset.kind === "image",
        )}
        sceneReferencesEnabled={aiStudio.sceneReferencesEnabled}
        characterReferencesEnabled={aiStudio.characterReferencesEnabled}
        sceneReferences={aiStudio.sceneReferences}
        characterReferences={aiStudio.characterReferences}
        onSceneReferencesEnabledChange={aiStudio.setSceneReferencesEnabled}
        onCharacterReferencesEnabledChange={
          aiStudio.setCharacterReferencesEnabled
        }
        onAddReferenceAssets={aiStudio.addReferenceAssetIds}
        onRemoveReference={aiStudio.removeReference}
        onCharacterReferenceNameChange={aiStudio.updateCharacterReferenceName}
        onUploadImageReferences={aiStudio.uploadImageReferences}
        referenceGenerationJobs={aiStudio.referenceGenerationJobs}
        onStartReferenceImageGeneration={aiStudio.startReferenceImageGeneration}
        onCancelReferenceImageGeneration={
          aiStudio.cancelReferenceImageGeneration
        }
        onDismissReferenceGenerationJob={aiStudio.dismissReferenceGenerationJob}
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

      {projectSession.isRendering && !projectSession.isExportModalOpen && (
        <BlockingOverlay
          icon={RefreshCw}
          iconClassName={
            projectSession.isCancellingExport
              ? "text-blue-500 animate-pulse"
              : "text-blue-500 animate-spin"
          }
          message={
            projectSession.exportProgress
              ? `${projectSession.exportProgress.message} (${projectSession.exportProgress.percent}%)`
              : t("Rendering video...")
          }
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
