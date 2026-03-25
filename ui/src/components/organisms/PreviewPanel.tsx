import { useEffect, useState, type RefObject } from "react";
import { Image as ImageIcon, Pause, Play } from "lucide-react";
import { pyApi } from "../../api";
import { ratioStyles } from "../../constants";
import type { Project } from "../../types";
import { debugLog, debugWarn } from "../../utils/debug";
import { toMediaSrc } from "../../utils/media";
import {
  AspectRatioSelect,
  PreviewTransport,
  TimecodeDisplay,
} from "../molecules";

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

  const elements = Array.isArray(project?.elements) ? project.elements : [];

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

  const activeVideo = elements.find(
    (el) =>
      el.type === "video" && currentTime >= el.start && currentTime <= el.end,
  );
  const activeImage = elements.find(
    (el) =>
      el.type === "image" && currentTime >= el.start && currentTime <= el.end,
  );
  const activeCaption = elements.find(
    (el) =>
      el.type === "caption" && currentTime >= el.start && currentTime <= el.end,
  );

  return (
    <div className="flex-1 bg-slate-950 flex flex-col relative overflow-hidden shadow-inner border-r border-slate-800 items-center shrink-0">
      <div className="flex-1 w-full max-w-[900px] flex flex-col mx-auto h-full">
        <div
          ref={previewContainerRef}
          className="flex-1 flex items-center justify-center relative p-0 overflow-hidden bg-slate-900/10"
        >
          <div
            className={`${ratioStyles[aspectRatio]} bg-slate-900 shadow-[0_0_120px_rgba(0,0,0,1)] rounded-none overflow-hidden flex flex-col relative group/preview transition-all duration-500`}
          >
            <div className="absolute w-0 h-0 overflow-hidden opacity-0 pointer-events-none">
              {elements.map((el) => {
                if (el.type === "audio" && el.url) {
                  const mediaSrc = toMediaSrc(el.url, mediaServerInfo);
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
              {activeVideo?.url &&
              toMediaSrc(activeVideo.url, mediaServerInfo) ? (
                <video
                  src={toMediaSrc(activeVideo.url, mediaServerInfo)}
                  ref={(ref) => {
                    // eslint-disable-next-line react-hooks/immutability
                    if (ref) mediaRefs.current[activeVideo.id] = ref;
                    else delete mediaRefs.current[activeVideo.id];
                  }}
                  className="w-full h-full object-cover"
                  muted={isMuted}
                  playsInline
                />
              ) : activeImage?.url &&
                toMediaSrc(activeImage.url, mediaServerInfo) ? (
                <img
                  src={toMediaSrc(activeImage.url, mediaServerInfo)}
                  className="w-full h-full object-cover animate-in fade-in"
                  alt={activeImage.name ?? "scene"}
                />
              ) : (
                <ImageIcon size={60} className="text-slate-800 opacity-20" />
              )}
            </div>
            <div className="absolute bottom-12 left-0 right-0 px-4 text-center z-20 pointer-events-none">
              <span className="bg-black/90 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold shadow-2xl border border-white/5 inline-block max-w-[90%] tracking-tight leading-relaxed">
                {activeCaption?.text ?? ""}
              </span>
            </div>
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
