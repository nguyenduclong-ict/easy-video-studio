import { memo, useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useI18n } from "../../../i18n";
import type { TimelineTrack, TrackKind } from "../../../types";
import { useTimelineViewportStore } from "../../../stores/timelineViewportStore";
import TrackHeader from "./TrackHeader";

interface TimelineSidebarRowsProps {
  timelineTracks: TimelineTrack[];
  onToggleTrackEnabled: (trackId: string) => void;
  onReorderTrack: (trackId: string, insertIndex: number) => void;
  getTrackRowHeight: (kind: TrackKind) => number;
}

function trackMeta(kind: TrackKind, t: (key: string) => string) {
  if (kind === "visual") {
    return {
      title: t("Visual"),
      colorClass: "bg-purple-600",
      Icon: ImageIcon,
    };
  }
  if (kind === "audio") {
    return { title: t("Audio"), colorClass: "bg-blue-600", Icon: Volume2 };
  }
  if (kind === "caption") {
    return {
      title: t("Caption"),
      colorClass: "bg-yellow-600",
      Icon: MessageSquare,
    };
  }
  if (kind === "effect") {
    return {
      title: t("Effect"),
      colorClass: "bg-emerald-600",
      Icon: Clapperboard,
    };
  }
  return {
    title: t("Empty Track"),
    colorClass: "bg-slate-700",
    Icon: Sparkles,
  };
}

const TimelineSidebarRows = memo(
  ({
    timelineTracks,
    onToggleTrackEnabled,
    onReorderTrack,
    getTrackRowHeight,
  }: TimelineSidebarRowsProps) => {
    const { t } = useI18n();
    const rowsRef = useRef<HTMLDivElement | null>(null);
    const [draggedTrackId, setDraggedTrackId] = useState<string | null>(null);
    const [dropIndex, setDropIndex] = useState<number | null>(null);

    useEffect(() => {
      const syncScrollTop = (scrollTop: number) => {
        if (!rowsRef.current) {
          return;
        }
        rowsRef.current.style.transform = `translateY(${-scrollTop}px)`;
      };

      syncScrollTop(useTimelineViewportStore.getState().scrollTop);

      const unsubscribe = useTimelineViewportStore.subscribe((state) => {
        syncScrollTop(state.scrollTop);
      });

      return unsubscribe;
    }, []);

    return (
      <div className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 relative z-20 flex flex-col">
        <div className="h-6 border-b border-slate-800/60 bg-slate-900 flex items-center justify-center z-30 shadow-sm">
          <Layers size={12} className="text-slate-700" />
        </div>
        <div className="relative flex-1 overflow-hidden">
          <div
            ref={rowsRef}
            className="absolute inset-x-0 top-0 will-change-transform"
          >
            {timelineTracks.map((track, trackIndex) => {
              const meta = trackMeta(track.kind, t);
              const rowHeight = getTrackRowHeight(track.kind);
              const showGap =
                trackIndex > 0 &&
                timelineTracks[trackIndex - 1]?.kind !== null &&
                track.kind !== null;

              return (
                <div key={track.id}>
                  {showGap ? (
                    <div className="relative h-px bg-slate-900">
                      <div className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2" />
                      <div
                        className={`pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 transition-opacity ${
                          dropIndex === trackIndex && draggedTrackId
                            ? "bg-cyan-400 opacity-100 shadow-[0_0_10px_rgba(34,211,238,0.45)]"
                            : "bg-slate-800/40 opacity-100"
                        }`}
                      />
                    </div>
                  ) : null}
                  <div
                    className="relative border-b border-slate-800/40 text-white"
                    style={{ minHeight: `${rowHeight}px` }}
                    draggable={track.kind !== null}
                    onDragStart={(e) => {
                      if (track.kind === null) {
                        e.preventDefault();
                        return;
                      }
                      setDraggedTrackId(track.id);
                      setDropIndex(trackIndex);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", track.id);
                    }}
                    onDragOver={(e) => {
                      if (!draggedTrackId || draggedTrackId === track.id) {
                        return;
                      }
                      e.preventDefault();
                      const rect = (
                        e.currentTarget as HTMLDivElement
                      ).getBoundingClientRect();
                      setDropIndex(
                        e.clientY <= rect.top + rect.height / 2
                          ? trackIndex
                          : trackIndex + 1,
                      );
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (!draggedTrackId || dropIndex == null) {
                        return;
                      }
                      onReorderTrack(draggedTrackId, dropIndex);
                      setDraggedTrackId(null);
                      setDropIndex(null);
                    }}
                    onDragEnd={() => {
                      setDraggedTrackId(null);
                      setDropIndex(null);
                    }}
                  >
                    <TrackHeader
                      title={meta.title}
                      colorClass={meta.colorClass}
                      Icon={meta.Icon}
                      enabled={track.enabled !== false}
                      heightPx={rowHeight}
                      onToggleEnabled={() => onToggleTrackEnabled(track.id)}
                    />
                    {dropIndex === trackIndex + 1 &&
                    draggedTrackId &&
                    trackIndex === timelineTracks.length - 1 ? (
                      <div className="absolute inset-x-1 bottom-0 h-0.5 rounded-full bg-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.5)]" />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  },
);

TimelineSidebarRows.displayName = "TimelineSidebarRows";

export default TimelineSidebarRows;
