import { useEffect, useRef, useState } from "react";
import type { Project } from "../types";
import { debugLog, debugWarn } from "../utils/debug";

interface UsePlaybackControllerOptions {
  duration: number;
  playbackEnd: number;
  project: Project | null;
}

export function usePlaybackController({
  duration,
  playbackEnd,
  project,
}: UsePlaybackControllerOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPreviewMuted, setIsPreviewMuted] = useState(false);

  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const mediaRefs = useRef<Record<string, HTMLMediaElement>>({});
  const safeCurrentTime = Math.min(currentTime, duration);

  useEffect(() => {
    let animationFrame = 0;
    let lastTime = performance.now();

    const playLoop = (time: number) => {
      const delta = (time - lastTime) / 1000;
      lastTime = time;
      setCurrentTime((prev) => {
        const next = Math.min(prev, duration) + delta;
        if (next >= playbackEnd) {
          setIsPlaying(false);
          return playbackEnd;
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
  }, [duration, isPlaying, playbackEnd]);

  useEffect(() => {
    (project?.elements ?? []).forEach((el) => {
      if (
        (el.type === "audio" || el.type === "video") &&
        mediaRefs.current[el.id]
      ) {
        const media = mediaRefs.current[el.id];
        const mediaSrc = media.currentSrc || media.getAttribute("src") || "";
        const isElementMuted = Boolean(el.config?.mute);
        media.muted = isPreviewMuted || isElementMuted;
        // HTMLMediaElement is capped at 1.0, so preview playback cannot amplify
        // past 100% without a Web Audio gain stage. We still persist/export >100%.
        media.volume = isElementMuted
          ? 0
          : Math.max(0, Math.min((el.volume ?? 100) / 100, 1));
        if (!mediaSrc) {
          if (!media.paused) {
            media.pause();
          }
          debugWarn("Playback", "Skip media because src is empty", {
            id: el.id,
            type: el.type,
            currentTime: safeCurrentTime,
            start: el.start,
            end: el.end,
          });
          return;
        }
        if (isPlaying) {
          if (safeCurrentTime >= el.start && safeCurrentTime <= el.end) {
            const trimStart =
              typeof el.trimStart === "number" && Number.isFinite(el.trimStart)
                ? el.trimStart
                : 0;
            const expectedTime = trimStart + (safeCurrentTime - el.start);
            if (Math.abs(media.currentTime - expectedTime) > 0.3) {
              debugLog("Playback", "Seek media to expected time", {
                id: el.id,
                type: el.type,
                from: media.currentTime,
                to: expectedTime,
                currentTime: safeCurrentTime,
                trimStart,
              });
              media.currentTime = expectedTime;
            }
            if (media.paused) {
              debugLog("Playback", "Play media", {
                id: el.id,
                type: el.type,
                src: mediaSrc,
                currentTime: safeCurrentTime,
              });
              media.play().catch((error: unknown) => {
                if (
                  error instanceof DOMException &&
                  error.name === "AbortError"
                ) {
                  debugLog(
                    "Playback",
                    "Play interrupted by pause (AbortError)",
                    {
                      id: el.id,
                      type: el.type,
                      src: mediaSrc,
                      currentTime: safeCurrentTime,
                    },
                  );
                  return;
                }
                debugWarn("Playback", "Media play failed", {
                  id: el.id,
                  type: el.type,
                  src: mediaSrc,
                  error,
                });
              });
            }
          } else if (!media.paused) {
            debugLog("Playback", "Pause media (out of active range)", {
              id: el.id,
              type: el.type,
              currentTime: safeCurrentTime,
              start: el.start,
              end: el.end,
            });
            media.pause();
          }
        } else if (!media.paused) {
          debugLog("Playback", "Pause media (global isPlaying=false)", {
            id: el.id,
            type: el.type,
            currentTime: safeCurrentTime,
          });
          media.pause();
        }
      }
    });
  }, [duration, isPlaying, isPreviewMuted, project?.elements, safeCurrentTime]);

  function resetPlayback() {
    setIsPlaying(false);
    setCurrentTime(0);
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

  return {
    currentTime: safeCurrentTime,
    isPlaying,
    isPreviewMuted,
    mediaRefs,
    previewContainerRef,
    resetPlayback,
    setCurrentTime,
    setIsPlaying,
    togglePreviewFullscreen,
    togglePreviewMute,
  };
}
