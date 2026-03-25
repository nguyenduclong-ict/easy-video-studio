import React, { type RefObject } from "react";
import {
  ChevronDown,
  Image as ImageIcon,
  Maximize2,
  Monitor,
  Pause,
  Play,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ratioStyles } from "../constants";
import type { Project } from "../types";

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
  const activeVideo = project.elements.find(
    (el) =>
      el.type === "video" && currentTime >= el.start && currentTime <= el.end,
  );
  const activeImage = project.elements.find(
    (el) =>
      el.type === "image" && currentTime >= el.start && currentTime <= el.end,
  );
  const activeCaption = project.elements.find(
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
            <div className="hidden">
              {project.elements.map((el) => {
                if (el.type === "audio" && el.url) {
                  return (
                    <audio
                      key={el.id}
                      src={el.url}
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
              {activeVideo?.url ? (
                <video
                  src={activeVideo.url}
                  ref={(ref) => {
                    // eslint-disable-next-line react-hooks/immutability
                    if (ref) mediaRefs.current[activeVideo.id] = ref;
                    else delete mediaRefs.current[activeVideo.id];
                  }}
                  className="w-full h-full object-cover"
                  muted={isMuted}
                  playsInline
                />
              ) : activeImage?.url ? (
                <img
                  src={activeImage.url}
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
            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="text-slate-400 hover:text-white transition-colors"
            >
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <div className="text-[9px] font-mono font-black text-pink-500 bg-pink-500/5 px-2 py-0.5 rounded border border-pink-500/10 shadow-sm">
              {currentTime.toFixed(1)}s / {duration}s
            </div>
            <div className="h-4 w-px bg-slate-800 mx-1" />
            <div className="flex items-center gap-2 group relative text-slate-400">
              <Monitor size={12} />
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value)}
                className="bg-transparent text-[9px] font-black uppercase outline-none cursor-pointer hover:text-white appearance-none pr-5 py-1 pl-2 rounded custom-select-dark"
              >
                <option value="9:16">9:16</option>
                <option value="16:9">16:9</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
              </select>
              <ChevronDown
                size={10}
                className="absolute right-0 pointer-events-none group-hover:text-white"
              />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              className={`transition-colors ${isMuted ? "text-pink-400 hover:text-pink-300" : "text-slate-500 hover:text-slate-300"}`}
              onClick={onToggleMute}
              title={isMuted ? "Bật âm thanh" : "Tắt âm thanh"}
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button
              className="text-slate-500 hover:text-slate-300 transition-colors"
              onClick={onToggleFullscreen}
              title="Toàn màn hình"
            >
              <Maximize2 size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PreviewPanel;
