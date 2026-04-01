import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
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
  if (edge === "start") {
    const windowEnd = Math.min(start + duration, end);
    const effectiveDuration = Math.max(windowEnd - start, 0.001);
    if (currentTime >= start && currentTime <= windowEnd) {
      return Math.max(
        0,
        Math.min(1, (currentTime - start) / effectiveDuration),
      );
    }
    return 1;
  }
  if (edge === "end") {
    const windowStart = Math.max(end - duration, start);
    const effectiveDuration = Math.max(end - windowStart, 0.001);
    if (currentTime >= windowStart && currentTime <= end) {
      return Math.max(0, Math.min(1, (end - currentTime) / effectiveDuration));
    }
    return 1;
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
  const translateXPct = 0;
  const startTransition = normalizeTransition(visual.transitionStart);
  const endTransition = normalizeTransition(visual.transitionEnd);

  if (startTransition) {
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
    } else if (transitionType === "fadein" || transitionType === "fade-in") {
      opacity = Math.min(opacity, strength);
    } else if (
      transitionType === "crossfade" ||
      transitionType === "cross-fade"
    ) {
      opacity = Math.min(opacity, strength);
    } else {
      opacity = Math.min(opacity, strength);
    }
  }

  if (endTransition) {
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
    } else if (transitionType === "fadeout" || transitionType === "fade-out") {
      opacity = Math.min(opacity, strength);
    } else if (
      transitionType === "crossfade" ||
      transitionType === "cross-fade"
    ) {
      opacity = Math.min(opacity, strength);
    } else {
      opacity = Math.min(opacity, strength);
    }
  }

  return { opacity, brightness, translateXPct };
}

function normalizeTransition(
  transition:
    | ProjectElement["transitionStart"]
    | ProjectElement["transitionEnd"]
    | null
    | undefined,
) {
  if (
    !transition ||
    typeof transition.duration !== "number" ||
    transition.duration <= 0
  ) {
    return null;
  }
  const normalizedType = String(transition.type ?? "").toLowerCase();
  return {
    type: normalizedType,
    duration: Math.max(0, transition.duration),
  };
}

function isVisualActiveAtTime(visual: ProjectElement, currentTime: number) {
  return currentTime >= visual.start && currentTime <= visual.end;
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

  const timelineTracks = useMemo(
    () => project?.config?.timelineTracks ?? [],
    [project?.config?.timelineTracks],
  );
  const enabledTrackIds = useMemo(
    () =>
      new Set(
        timelineTracks
          .filter((track) => track.enabled !== false)
          .map((track) => track.id),
      ),
    [timelineTracks],
  );
  const elements = useMemo(
    () =>
      Array.isArray(project?.elements)
        ? project.elements.filter((element) =>
            element.trackId
              ? timelineTracks.length === 0 ||
                enabledTrackIds.has(element.trackId)
              : true,
          )
        : [],
    [enabledTrackIds, project, timelineTracks],
  );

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

  const visualElements = useMemo(
    () => elements.filter((el) => el.type === "video" || el.type === "image"),
    [elements],
  );
  const activeVisuals = visualElements.filter((el) =>
    isVisualActiveAtTime(el, previewTime),
  );
  const activeVisual = [...activeVisuals].reverse()[0];
  const activeVideo = activeVisual?.type === "video" ? activeVisual : undefined;
  const activeImage = activeVisual?.type === "image" ? activeVisual : undefined;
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

  const activeDraftLayout =
    selectedIds.length > 0 &&
    draftLayout &&
    (draftLayout.elementId === activeCaption?.id ||
      draftLayout.elementId === activeVisual?.id)
      ? draftLayout
      : null;
  const activeVideoMedia =
    activeVideo != null ? mediaElements[activeVideo.id] : undefined;
  const activeImagePath =
    project && activeImage ? getElementAssetPath(project, activeImage) : null;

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
  }, [activeImage?.id, activeImagePath]);

  useEffect(() => {
    if (isPlaying) {
      return;
    }
    for (const visual of activeVisuals) {
      if (visual.type !== "video") {
        continue;
      }
      const media = mediaElements[visual.id];
      if (!media) {
        continue;
      }
      const trimStart =
        typeof visual.trimStart === "number" &&
        Number.isFinite(visual.trimStart)
          ? visual.trimStart
          : 0;
      const localTime = Math.max(
        0,
        Math.min(
          previewTime - visual.start,
          Math.max(visual.end - visual.start, 0),
        ),
      );
      const expectedTime = trimStart + localTime;
      if (Math.abs(media.currentTime - expectedTime) > 0.033) {
        setMediaCurrentTime(media, expectedTime);
      }
    }
  }, [activeVisuals, isPlaying, mediaElements, previewTime]);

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
                {activeVisuals.length > 0 ? (
                  activeVisuals.map((visual) => {
                    const visualPath = getElementAssetPath(project, visual);
                    const mediaSrc = toMediaSrc(visualPath, mediaServerInfo);
                    if (!visualPath || !mediaSrc) {
                      return null;
                    }
                    const isTopVisual = visual.id === activeVisual?.id;
                    const visualLayout =
                      activeDraftLayout != null &&
                      isTopVisual &&
                      activeVisual != null &&
                      activeDraftLayout.elementId === activeVisual.id
                        ? activeDraftLayout.layout
                        : visual.style?.layout;
                    const factors = getVisualTransitionFactors(
                      visual,
                      previewTime,
                    );
                    const visualEffects = getActiveEffectElementsAtTime(
                      getEffectElementsForVisual(elements, visual),
                      previewTime,
                    );
                    const baseStyle = composePreviewEffectStyle(
                      visualEffects,
                      previewTime - visual.start,
                    );
                    const layerStyle = {
                      ...baseStyle,
                      transform:
                        Math.abs(factors.translateXPct) > 0.001
                          ? `${baseStyle.transform ? `${baseStyle.transform} ` : ""}translateX(${factors.translateXPct.toFixed(3)}%)`
                          : baseStyle.transform,
                      opacity: factors.opacity,
                      filter:
                        factors.brightness < 0.999
                          ? `${baseStyle.filter ? `${baseStyle.filter} ` : ""}brightness(${factors.brightness.toFixed(4)})`
                          : baseStyle.filter,
                    };
                    if (visual.type === "video") {
                      return visualLayout ? (
                        <div
                          key={visual.id}
                          ref={
                            isTopVisual
                              ? (ref) => {
                                  activeVisualContentRef.current = ref;
                                }
                              : undefined
                          }
                          className="absolute overflow-hidden"
                          style={getLayoutBoxStyle(visualLayout)}
                        >
                          <video
                            ref={(ref) =>
                              updateMediaRegistry(mediaElements, visual.id, ref)
                            }
                            className="h-full w-full object-cover"
                            muted={isMuted}
                            playsInline
                            src={mediaSrc}
                            style={layerStyle}
                          />
                        </div>
                      ) : (
                        <video
                          key={visual.id}
                          ref={(ref) => {
                            updateMediaRegistry(mediaElements, visual.id, ref);
                            if (isTopVisual) {
                              activeVisualContentRef.current = ref;
                            }
                          }}
                          className="h-full w-full object-cover"
                          muted={isMuted}
                          playsInline
                          src={mediaSrc}
                          style={layerStyle}
                        />
                      );
                    }

                    return visualLayout ? (
                      <div
                        key={visual.id}
                        ref={
                          isTopVisual
                            ? (ref) => {
                                activeVisualContentRef.current = ref;
                              }
                            : undefined
                        }
                        className="absolute overflow-hidden"
                        style={getLayoutBoxStyle(visualLayout)}
                      >
                        <img
                          ref={
                            isTopVisual
                              ? (ref) => {
                                  activeImageRef.current = ref;
                                }
                              : undefined
                          }
                          alt={visual.name ?? "scene"}
                          className="h-full w-full animate-in object-fill fade-in"
                          src={mediaSrc}
                          style={layerStyle}
                        />
                      </div>
                    ) : (
                      <img
                        key={visual.id}
                        ref={
                          isTopVisual
                            ? (ref) => {
                                activeImageRef.current = ref;
                                activeVisualContentRef.current = ref;
                              }
                            : undefined
                        }
                        alt={visual.name ?? "scene"}
                        className="h-full w-full animate-in object-cover fade-in"
                        src={mediaSrc}
                        style={layerStyle}
                      />
                    );
                  })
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
