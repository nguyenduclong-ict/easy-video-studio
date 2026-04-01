import { useEffect, useRef, useState, type RefObject } from "react";
import { Image as ImageIcon } from "lucide-react";
import { pyApi } from "../../api";
import { ratioStyles } from "../../constants";
import type { ElementStyle, ProjectElement } from "../../types";
import { debugLog, debugWarn } from "../../utils/debug";
import {
  composePreviewEffectStyle,
  getActiveEffectElementsAtTime,
  getEffectElementsForVisual,
} from "../../utils/effects";
import { toMediaSrc } from "../../utils/media";
import { getElementAssetPath } from "../../utils/projectAssets";
import {
  AspectRatioSelect,
  CaptionRenderer,
  PreviewTransport,
  TimecodeDisplay,
} from "../molecules";
import PreviewEditorLayer from "../molecules/preview/PreviewEditorLayer";
import { usePlaybackStore } from "../../stores/playbackStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useTimelineEditorStore } from "../../stores/timelineEditorStore";
import { useTimelineViewportStore } from "../../stores/timelineViewportStore";

function getCaptionPosition(position: ElementStyle["position"]) {
  if (Array.isArray(position) && position.length === 2) {
    return {
      justifyContent: "flex-start",
      alignItems: "flex-start",
      transform: `translate(${position[0]}px, ${position[1]}px)`,
    } as const;
  }
  switch (position) {
    case "top":
      return {
        paddingTop: "33.333%",
        justifyContent: "flex-start",
        alignItems: "center",
      } as const;
    case "left":
      return { justifyContent: "center", alignItems: "flex-start" } as const;
    case "right":
      return { justifyContent: "center", alignItems: "flex-end" } as const;
    case "center":
      return {
        justifyContent: "center",
        alignItems: "center",
      } as const;
    case "bottom":
    default:
      return {
        paddingTop: "66.667%",
        justifyContent: "flex-start",
        alignItems: "center",
      } as const;
  }
}

function getCaptionText(text: string) {
  return text;
}

function getCaptionVisibleWordCount(
  text: string,
  currentTime: number,
  start: number,
  end: number,
  effect: string | undefined,
) {
  if (effect !== "word-by-word") {
    return null;
  }
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return null;
  }
  const progress = (currentTime - start) / Math.max(end - start, 0.001);
  return Math.max(
    1,
    Math.min(words.length, Math.ceil(progress * words.length)),
  );
}

function getTransitionStrength(
  currentTime: number,
  start: number,
  end: number,
  edge: "start" | "end",
  duration?: number,
) {
  if (!duration || duration <= 0) {
    return 1;
  }
  if (edge === "start" && currentTime <= start + duration) {
    return Math.max(0, Math.min(1, (currentTime - start) / duration));
  }
  if (edge === "end" && currentTime >= end - duration) {
    return Math.max(0, Math.min(1, (end - currentTime) / duration));
  }
  return 1;
}

function getVisualTransitionFactors(
  visual: ProjectElement | null | undefined,
  currentTime: number,
) {
  if (!visual) {
    return { opacity: 1, brightness: 1, translateXPct: 0 };
  }
  let opacity = 1;
  let brightness = 1;
  let translateXPct = 0;
  const startTransition = visual.transitionStart;
  const endTransition = visual.transitionEnd;

  if (startTransition && typeof startTransition.duration === "number") {
    const strength = getTransitionStrength(
      currentTime,
      visual.start,
      visual.end,
      "start",
      startTransition.duration,
    );
    const transitionType = (startTransition.type ?? "").toLowerCase();
    if (transitionType === "fade") {
      brightness = Math.min(brightness, strength);
    } else if (transitionType === "slide") {
      translateXPct += -(1 - strength) * 100;
    } else {
      opacity = Math.min(opacity, strength);
    }
  }

  if (endTransition && typeof endTransition.duration === "number") {
    const strength = getTransitionStrength(
      currentTime,
      visual.start,
      visual.end,
      "end",
      endTransition.duration,
    );
    const transitionType = (endTransition.type ?? "").toLowerCase();
    if (transitionType === "fade") {
      brightness = Math.min(brightness, strength);
    } else if (transitionType === "slide") {
      translateXPct += (1 - strength) * 100;
    } else {
      opacity = Math.min(opacity, strength);
    }
  }

  return { opacity, brightness, translateXPct };
}

function setMediaCurrentTime(media: HTMLMediaElement, nextTime: number) {
  media.currentTime = nextTime;
}

function updateMediaRegistry(
  registry: Record<string, HTMLMediaElement>,
  id: string,
  media: HTMLMediaElement | null,
) {
  if (media) {
    registry[id] = media;
    return;
  }
  delete registry[id];
}

function getLayoutBoxStyle(layout: NonNullable<ElementStyle["layout"]>) {
  return {
    left: `${layout.xPct * 100}%`,
    top: `${layout.yPct * 100}%`,
    width: `${(layout.widthPct ?? 1) * 100}%`,
    height: `${(layout.heightPct ?? 1) * 100}%`,
  };
}

function hasCompleteLayout(
  layout: ElementStyle["layout"] | null | undefined,
): layout is NonNullable<ElementStyle["layout"]> & {
  widthPct: number;
  heightPct: number;
} {
  return Boolean(
    layout &&
    typeof layout.widthPct === "number" &&
    typeof layout.heightPct === "number",
  );
}

interface PreviewPanelProps {
  mediaRefs: RefObject<Record<string, HTMLMediaElement>>;
  onUpdateElement: (id: string, updates: Partial<ProjectElement>) => void;
  previewContainerRef: RefObject<HTMLDivElement | null>;
}

const PreviewPanel: React.FC<PreviewPanelProps> = ({
  mediaRefs,
  onUpdateElement,
  previewContainerRef,
}) => {
  const mediaElements = mediaRefs.current;
  const project = useProjectSessionStore((state) => state.project);
  const aspectRatio = useProjectSessionStore((state) => state.aspectRatio);
  const setAspectRatio = useProjectSessionStore(
    (state) => state.setAspectRatio,
  );
  const duration = useProjectSessionStore((state) => state.duration);
  const currentTime = usePlaybackStore((state) => state.currentTime);
  const isPlaying = usePlaybackStore((state) => state.isPlaying);
  const setIsPlaying = usePlaybackStore((state) => state.setIsPlaying);
  const isMuted = usePlaybackStore((state) => state.isPreviewMuted);
  const onToggleMute = usePlaybackStore((state) => state.togglePreviewMute);
  const onToggleFullscreen = usePlaybackStore(
    (state) => state.togglePreviewFullscreen,
  );
  const selectedIds = useTimelineEditorStore((state) => state.selectedIds);
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const [previewTime, setPreviewTime] = useState(currentTime);
  const [draftLayout, setDraftLayout] = useState<{
    elementId: string;
    layout: ElementStyle["layout"];
  } | null>(null);
  const [imageAspectRatio, setImageAspectRatio] = useState<number | null>(null);
  const previewFrameRef = useRef<number | null>(null);
  const previewTimeRef = useRef(currentTime);
  const previewStageRef = useRef<HTMLDivElement | null>(null);
  const activeCaptionContentRef = useRef<HTMLDivElement | null>(null);
  const activeVisualContentRef = useRef<HTMLElement | null>(null);
  const activeImageRef = useRef<HTMLImageElement | null>(null);

  const timelineTracks = project?.config?.timelineTracks ?? [];
  const enabledTrackIds = new Set(
    timelineTracks
      .filter((track) => track.enabled !== false)
      .map((track) => track.id),
  );
  const elements = Array.isArray(project?.elements)
    ? project.elements.filter((element) =>
        element.trackId
          ? timelineTracks.length === 0 || enabledTrackIds.has(element.trackId)
          : true,
      )
    : [];

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let timer: number | undefined;
    const maxAttempts = 40;

    const loadMediaServerInfo = async () => {
      const result = await pyApi.getMediaServerInfo();
      if (cancelled) return;
      if (!result.success || !result.serverUrl || !result.token) {
        debugWarn("PreviewPanel", "Failed to load media server info", {
          error: result.error,
          attempts,
        });
        if (attempts < maxAttempts) {
          attempts += 1;
          timer = window.setTimeout(() => {
            void loadMediaServerInfo();
          }, 250);
        }
        return;
      }
      debugLog("PreviewPanel", "Loaded media server info", {
        serverUrl: result.serverUrl,
      });
      setMediaServerInfo({
        serverUrl: result.serverUrl,
        token: result.token,
      });
    };

    const onBridgeReady = () => {
      attempts = 0;
      void loadMediaServerInfo();
    };

    void loadMediaServerInfo();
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
    const schedulePreviewTime = (nextPreviewTime: number) => {
      previewTimeRef.current = nextPreviewTime;
      if (previewFrameRef.current != null) {
        return;
      }
      previewFrameRef.current = requestAnimationFrame(() => {
        previewFrameRef.current = null;
        setPreviewTime(previewTimeRef.current);
      });
    };

    schedulePreviewTime(currentTime);

    const unsubscribe = useTimelineViewportStore.subscribe((state) => {
      if (state.isDraggingPlayhead && state.playheadPreviewTime != null) {
        schedulePreviewTime(state.playheadPreviewTime);
        return;
      }
      schedulePreviewTime(currentTime);
    });

    return () => {
      unsubscribe();
      if (previewFrameRef.current != null) {
        cancelAnimationFrame(previewFrameRef.current);
        previewFrameRef.current = null;
      }
    };
  }, [currentTime]);

  useEffect(() => {
    if (useTimelineViewportStore.getState().isDraggingPlayhead) {
      return;
    }
    previewTimeRef.current = currentTime;
    const syncFrame = requestAnimationFrame(() => {
      setPreviewTime(currentTime);
    });
    return () => cancelAnimationFrame(syncFrame);
  }, [currentTime]);

  const activeVideo = [...elements]
    .reverse()
    .find(
      (el) =>
        el.type === "video" && previewTime >= el.start && previewTime <= el.end,
    );
  const activeImage = [...elements]
    .reverse()
    .find(
      (el) =>
        el.type === "image" && previewTime >= el.start && previewTime <= el.end,
    );
  const activeCaption = elements.find(
    (el) =>
      el.type === "caption" && previewTime >= el.start && previewTime <= el.end,
  );

  const activeCaptionStyle =
    activeCaption?.style && typeof activeCaption.style === "object"
      ? activeCaption.style
      : undefined;
  const effectiveCaptionLayout =
    draftLayout != null &&
    activeCaption != null &&
    draftLayout.elementId === activeCaption.id &&
    selectedIds.length > 0
      ? draftLayout.layout
      : activeCaptionStyle?.layout;
  const hasRenderableCaptionLayout = hasCompleteLayout(effectiveCaptionLayout);
  const captionText = activeCaption
    ? getCaptionText(activeCaption.text ?? "")
    : "";
  const captionVisibleWordCount = activeCaption
    ? getCaptionVisibleWordCount(
        activeCaption.text ?? "",
        previewTime,
        activeCaption.start,
        activeCaption.end,
        activeCaptionStyle?.textEffect,
      )
    : null;
  const captionPosition = getCaptionPosition(activeCaptionStyle?.position);

  const activeVisual = activeVideo ?? activeImage;
  const activeVisualPath =
    project && activeVisual ? getElementAssetPath(project, activeVisual) : null;
  const activeDraftLayout =
    selectedIds.length > 0 &&
    draftLayout &&
    (draftLayout.elementId === activeCaption?.id ||
      draftLayout.elementId === activeVisual?.id)
      ? draftLayout
      : null;
  const effectiveVisualLayout =
    activeDraftLayout != null &&
    activeVisual != null &&
    activeDraftLayout.elementId === activeVisual.id
      ? activeDraftLayout.layout
      : activeVisual?.style?.layout;
  const transitionFactors = getVisualTransitionFactors(
    activeVisual,
    previewTime,
  );
  const activeVisualEffects = activeVisual
    ? getActiveEffectElementsAtTime(
        getEffectElementsForVisual(elements, activeVisual),
        previewTime,
      )
    : [];
  const basePreviewStyle = composePreviewEffectStyle(
    activeVisualEffects,
    activeVisual ? previewTime - activeVisual.start : 0,
  );
  const visualStyle = {
    ...basePreviewStyle,
    transform:
      Math.abs(transitionFactors.translateXPct) > 0.001
        ? `${basePreviewStyle.transform ? `${basePreviewStyle.transform} ` : ""}translateX(${transitionFactors.translateXPct.toFixed(3)}%)`
        : basePreviewStyle.transform,
    opacity: transitionFactors.opacity,
    filter:
      transitionFactors.brightness < 0.999
        ? `${basePreviewStyle.filter ? `${basePreviewStyle.filter} ` : ""}brightness(${transitionFactors.brightness.toFixed(4)})`
        : basePreviewStyle.filter,
  };
  const activeVideoMedia =
    activeVideo != null ? mediaElements[activeVideo.id] : undefined;

  const mediaAspectRatio =
    activeVideoMedia instanceof HTMLVideoElement &&
    activeVideoMedia.videoWidth > 0 &&
    activeVideoMedia.videoHeight > 0
      ? activeVideoMedia.videoWidth / activeVideoMedia.videoHeight
      : imageAspectRatio;

  useEffect(() => {
    if (activeImageRef.current) {
      const { naturalWidth, naturalHeight } = activeImageRef.current;
      if (naturalWidth > 0 && naturalHeight > 0) {
        setImageAspectRatio(naturalWidth / naturalHeight);
      }
    }
  }, [activeImage?.id, activeVisualPath]);

  useEffect(() => {
    if (isPlaying || !activeVideo) {
      return;
    }
    const media = mediaElements[activeVideo.id];
    if (!media) {
      return;
    }
    const trimStart =
      typeof activeVideo.trimStart === "number" &&
      Number.isFinite(activeVideo.trimStart)
        ? activeVideo.trimStart
        : 0;
    const expectedTime = trimStart + (previewTime - activeVideo.start);
    if (Math.abs(media.currentTime - expectedTime) > 0.033) {
      setMediaCurrentTime(media, expectedTime);
    }
  }, [activeVideo, isPlaying, mediaElements, previewTime]);

  return (
    <div className="relative flex h-full min-h-0 w-full shrink-0 flex-col items-center overflow-hidden bg-slate-950 shadow-inner">
      <div className="mx-auto flex h-full min-h-0 w-full flex-1 flex-col">
        <div
          ref={previewContainerRef}
          className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-slate-800 p-0"
        >
          <div
            ref={previewStageRef}
            className={`${ratioStyles[aspectRatio]} group/preview relative flex flex-col overflow-visible rounded-none bg-slate-900 shadow-[0_0_120px_rgba(0,0,0,1)] transition-all duration-500`}
          >
            <div className="pointer-events-none absolute h-0 w-0 overflow-hidden opacity-0">
              {elements.map((el) => {
                const assetPath = getElementAssetPath(project, el);
                if (el.type === "audio" && assetPath) {
                  const mediaSrc = toMediaSrc(assetPath, mediaServerInfo);
                  if (!mediaSrc) {
                    return null;
                  }
                  return (
                    <audio
                      key={el.id}
                      preload="auto"
                      ref={(ref) =>
                        updateMediaRegistry(mediaElements, el.id, ref)
                      }
                      src={mediaSrc}
                    />
                  );
                }
                return null;
              })}
            </div>

            <div className="absolute inset-0 overflow-hidden">
              <div className="relative flex h-full flex-1 bg-black">
                {activeVideo &&
                activeVisualPath &&
                toMediaSrc(activeVisualPath, mediaServerInfo) ? (
                  effectiveVisualLayout ? (
                    <div
                      ref={(ref) => {
                        activeVisualContentRef.current = ref;
                      }}
                      className="absolute overflow-hidden"
                      style={getLayoutBoxStyle(effectiveVisualLayout)}
                    >
                      <video
                        ref={(ref) =>
                          updateMediaRegistry(
                            mediaElements,
                            activeVideo.id,
                            ref,
                          )
                        }
                        className="h-full w-full object-cover"
                        muted={isMuted}
                        playsInline
                        src={toMediaSrc(activeVisualPath, mediaServerInfo)}
                        style={visualStyle}
                      />
                    </div>
                  ) : (
                    <video
                      ref={(ref) => {
                        updateMediaRegistry(mediaElements, activeVideo.id, ref);
                        activeVisualContentRef.current = ref;
                      }}
                      className="h-full w-full object-cover"
                      muted={isMuted}
                      playsInline
                      src={toMediaSrc(activeVisualPath, mediaServerInfo)}
                      style={visualStyle}
                    />
                  )
                ) : activeImage &&
                  activeVisualPath &&
                  toMediaSrc(activeVisualPath, mediaServerInfo) ? (
                  effectiveVisualLayout ? (
                    <div
                      ref={(ref) => {
                        activeVisualContentRef.current = ref;
                      }}
                      className="absolute overflow-hidden"
                      style={getLayoutBoxStyle(effectiveVisualLayout)}
                    >
                      <img
                        ref={activeImageRef}
                        alt={activeImage.name ?? "scene"}
                        className="h-full w-full animate-in object-fill fade-in"
                        src={toMediaSrc(activeVisualPath, mediaServerInfo)}
                        style={visualStyle}
                      />
                    </div>
                  ) : (
                    <img
                      ref={(ref) => {
                        activeImageRef.current = ref;
                        activeVisualContentRef.current = ref;
                      }}
                      alt={activeImage.name ?? "scene"}
                      className="h-full w-full animate-in object-cover fade-in"
                      src={toMediaSrc(activeVisualPath, mediaServerInfo)}
                      style={visualStyle}
                    />
                  )
                ) : (
                  <div
                    ref={(ref) => {
                      activeVisualContentRef.current = ref;
                    }}
                    className="flex h-full w-full items-center justify-center"
                  >
                    <ImageIcon
                      size={60}
                      className="text-slate-800 opacity-20"
                    />
                  </div>
                )}
              </div>

              {captionText ? (
                <CaptionRenderer
                  contentRef={activeCaptionContentRef}
                  layout={
                    hasRenderableCaptionLayout
                      ? effectiveCaptionLayout
                      : undefined
                  }
                  positionStyle={captionPosition}
                  style={activeCaptionStyle}
                  text={captionText}
                  visibleWordCount={captionVisibleWordCount}
                />
              ) : null}
            </div>

            <PreviewEditorLayer
              captionContentRef={activeCaptionContentRef}
              captionElement={activeCaption ?? null}
              draftLayout={activeDraftLayout}
              mediaAspectRatio={mediaAspectRatio}
              onCommitLayout={(elementId, layout) => {
                onUpdateElement(elementId, {
                  style: {
                    layout,
                  },
                });
              }}
              previewStageRef={previewStageRef}
              setDraftLayout={setDraftLayout}
              visualContentRef={activeVisualContentRef}
              visualElement={activeVisual ?? null}
            />
          </div>
        </div>
        <div className="flex h-8 w-full shrink-0 items-center justify-between border-t border-slate-800 bg-slate-900/95 px-4 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <PreviewTransport
              isMuted={isMuted}
              isPlaying={isPlaying}
              onToggleFullscreen={() => void onToggleFullscreen?.()}
              onToggleMute={() => onToggleMute?.()}
              onTogglePlay={() => setIsPlaying?.(!isPlaying)}
            />
            <TimecodeDisplay currentTime={previewTime} duration={duration} />
            <div className="mx-1 h-4 w-px bg-slate-800" />
            <AspectRatioSelect
              onChange={(value) => setAspectRatio?.(value)}
              value={aspectRatio}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PreviewPanel;
