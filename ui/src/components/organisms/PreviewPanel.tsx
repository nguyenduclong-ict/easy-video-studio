import { useEffect, useState, type RefObject } from "react";
import { Image as ImageIcon, Pause, Play } from "lucide-react";
import { pyApi } from "../../api";
import { ratioStyles } from "../../constants";
import type { ElementStyle, Project } from "../../types";
import { debugLog, debugWarn } from "../../utils/debug";
import { toMediaSrc } from "../../utils/media";
import { getElementAssetPath } from "../../utils/projectAssets";
import {
  AspectRatioSelect,
  PreviewTransport,
  TimecodeDisplay,
} from "../molecules";
import clsx from "clsx";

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
        flexDirection: "column",
        justifyContent: "flex-start",
        alignItems: "center",
      } as const;
    case "left":
      return { justifyContent: "center", alignItems: "flex-start" } as const;
    case "right":
      return { justifyContent: "center", alignItems: "flex-end" } as const;
    case "center":
      return {
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
      } as const;
    case "bottom":
    default:
      return {
        flexDirection: "column",
        justifyContent: "flex-end",
        alignItems: "center",
      } as const;
  }
}

function getCaptionText(
  text: string,
  currentTime: number,
  start: number,
  end: number,
  effect: string | undefined,
) {
  if (effect !== "word-by-word") {
    return text;
  }
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return text;
  }
  const progress = (currentTime - start) / Math.max(end - start, 0.001);
  const visibleCount = Math.max(
    1,
    Math.min(words.length, Math.ceil(progress * words.length)),
  );
  return words.slice(0, visibleCount).join(" ");
}

function getEffectStyle(effect: string | undefined) {
  switch (effect) {
    case "blackwhite":
      return { filter: "grayscale(1)" };
    case "invert":
      return { filter: "invert(1)" };
    case "gamma":
      return { filter: "contrast(1.15) saturate(1.15)" };
    case "painting":
      return { filter: "saturate(1.3) contrast(1.08)" };
    case "noise":
      return { filter: "contrast(1.1) brightness(1.05)" };
    case "mirror_x":
      return { transform: "scaleX(-1)" };
    case "mirror_y":
      return { transform: "scaleY(-1)" };
    default:
      return {};
  }
}

function getTransitionOpacity(
  currentTime: number,
  start: number,
  end: number,
  duration?: number,
) {
  if (!duration || duration <= 0) {
    return 1;
  }
  if (currentTime <= start + duration) {
    return Math.max(0, Math.min(1, (currentTime - start) / duration));
  }
  if (currentTime >= end - duration) {
    return Math.max(0, Math.min(1, (end - currentTime) / duration));
  }
  return 1;
}

interface PreviewPanelProps {
  project: Project;
  currentTime: number;
  isPlaying: boolean;
  setIsPlaying: (v: boolean) => void;
  aspectRatio: string;
  setAspectRatio: (v: string) => void;
  duration: number;
  mediaRefs: RefObject<Record<string, HTMLMediaElement>>;
  isMuted: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  previewContainerRef: RefObject<HTMLDivElement | null>;
}

const PreviewPanel: React.FC<PreviewPanelProps> = ({
  project,
  currentTime,
  isPlaying,
  setIsPlaying,
  aspectRatio,
  setAspectRatio,
  duration,
  mediaRefs,
  isMuted,
  onToggleMute,
  onToggleFullscreen,
  previewContainerRef,
}) => {
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);

  const timelineTracks = project.config?.timelineTracks ?? [];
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

  const activeVideo = [...elements]
    .reverse()
    .find(
      (el) =>
        el.type === "video" && currentTime >= el.start && currentTime <= el.end,
    );
  const activeImage = [...elements]
    .reverse()
    .find(
      (el) =>
        el.type === "image" && currentTime >= el.start && currentTime <= el.end,
    );
  const activeCaption = elements.find(
    (el) =>
      el.type === "caption" && currentTime >= el.start && currentTime <= el.end,
  );
  const activeCaptionStyle =
    activeCaption?.style && typeof activeCaption.style === "object"
      ? activeCaption.style
      : undefined;
  const captionText = activeCaption
    ? getCaptionText(
        activeCaption.text ?? "",
        currentTime,
        activeCaption.start,
        activeCaption.end,
        activeCaptionStyle?.textEffect,
      )
    : "";
  const captionPosition = getCaptionPosition(activeCaptionStyle?.position);
  const captionWrap = activeCaptionStyle?.backgroundWrap ?? true;

  const activeVisual = activeVideo ?? activeImage;
  const activeVisualPath = getElementAssetPath(project, activeVisual);
  const transitionOpacity = activeVisual
    ? Math.min(
        activeVisual.transitionStart
          ? getTransitionOpacity(
              currentTime,
              activeVisual.start,
              activeVisual.end,
              activeVisual.transitionStart.duration,
            )
          : 1,
        activeVisual.transitionEnd
          ? getTransitionOpacity(
              currentTime,
              activeVisual.start,
              activeVisual.end,
              activeVisual.transitionEnd.duration,
            )
          : 1,
      )
    : 1;
  const visualStyle = {
    ...getEffectStyle(activeVisual?.fx),
    opacity: transitionOpacity,
  };

  return (
    <div className="h-full w-full bg-slate-950 flex flex-col relative overflow-hidden shadow-inner items-center shrink-0">
      <div className="flex-1 w-full flex flex-col mx-auto h-full">
        <div
          ref={previewContainerRef}
          className="flex-1 flex items-center justify-center relative p-0 overflow-hidden bg-slate-900/10"
        >
          <div
            className={`${ratioStyles[aspectRatio]} bg-slate-900 shadow-[0_0_120px_rgba(0,0,0,1)] rounded-none overflow-hidden flex flex-col relative group/preview transition-all duration-500`}
          >
            <div className="absolute w-0 h-0 overflow-hidden opacity-0 pointer-events-none">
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
                      src={mediaSrc}
                      preload="auto"
                      ref={(ref) => {
                        if (ref) mediaRefs.current[el.id] = ref;
                        else delete mediaRefs.current[el.id];
                      }}
                    />
                  );
                }
                return null;
              })}
            </div>

            <div className="flex-1 flex items-center justify-center bg-black">
              {activeVideo &&
              activeVisualPath &&
              toMediaSrc(activeVisualPath, mediaServerInfo) ? (
                <video
                  src={toMediaSrc(activeVisualPath, mediaServerInfo)}
                  ref={(ref) => {
                    // eslint-disable-next-line react-hooks/immutability
                    if (ref) mediaRefs.current[activeVideo.id] = ref;
                    else delete mediaRefs.current[activeVideo.id];
                  }}
                  className="w-full h-full object-cover"
                  style={visualStyle}
                  muted={isMuted}
                  playsInline
                />
              ) : activeImage &&
                activeVisualPath &&
                toMediaSrc(activeVisualPath, mediaServerInfo) ? (
                <img
                  src={toMediaSrc(activeVisualPath, mediaServerInfo)}
                  className="w-full h-full object-cover animate-in fade-in"
                  style={visualStyle}
                  alt={activeImage.name ?? "scene"}
                />
              ) : (
                <ImageIcon size={60} className="text-slate-800 opacity-20" />
              )}
            </div>
            {captionText && (
              <div
                className="absolute inset-0 z-20 pointer-events-none flex px-4 py-6"
                style={captionPosition}
              >
                <span
                  className={clsx(
                    "inline-block px-3 py-1.5 rounded-lg text-[11px] font-bold tracking-tight line-clamp-2 leading-[1.625em]",
                    activeCaptionStyle?.backgroundColor &&
                      "shadow-2xl border border-white/5",
                  )}
                  style={{
                    width: "-webkit-fill-available",
                    background:
                      activeCaptionStyle?.backgroundEnabled === false
                        ? "transparent"
                        : (activeCaptionStyle?.backgroundColor ?? "#000000"),
                    color: activeCaptionStyle?.color ?? "#FFFFFF",
                    fontSize: `${activeCaptionStyle?.fontSize ?? 11}px`,
                    fontFamily: activeCaptionStyle?.fontFamily ?? "Arial",
                    textAlign: activeCaptionStyle?.textAlign ?? "center",
                    whiteSpace: captionWrap ? "normal" : "nowrap",
                    maxWidth: captionWrap ? "90%" : "none",
                    minHeight: `calc(2 * 1.625em + 0.375rem * 2)`,
                  }}
                >
                  {captionText}
                </span>
              </div>
            )}
            <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover/preview:opacity-100 transition-opacity bg-black/30 z-30">
              <button
                onClick={() => setIsPlaying(!isPlaying)}
                className="w-16 h-16 bg-white/10 backdrop-blur-xl border border-white/20 rounded-full flex items-center justify-center text-white shadow-2xl active:scale-90 transition-transform"
              >
                {isPlaying ? (
                  <Pause size={32} />
                ) : (
                  <Play size={32} className="ml-1" />
                )}
              </button>
            </div>
          </div>
        </div>
        <div className="h-10 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between px-4 backdrop-blur-md w-full shrink-0">
          <div className="flex items-center gap-4">
            <PreviewTransport
              isPlaying={isPlaying}
              onTogglePlay={() => setIsPlaying(!isPlaying)}
              isMuted={isMuted}
              onToggleMute={onToggleMute}
              onToggleFullscreen={onToggleFullscreen}
            />
            <TimecodeDisplay currentTime={currentTime} duration={duration} />
            <div className="h-4 w-px bg-slate-800 mx-1" />
            <AspectRatioSelect value={aspectRatio} onChange={setAspectRatio} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PreviewPanel;
