import { memo, useEffect, useRef } from "react";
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
    getTrackRowHeight,
  }: TimelineSidebarRowsProps) => {
    const { t } = useI18n();
    const rowsRef = useRef<HTMLDivElement | null>(null);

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
            {timelineTracks.map((track) => {
              const meta = trackMeta(track.kind, t);
              const rowHeight = getTrackRowHeight(track.kind);

              return (
                <div
                  key={track.id}
                  className="border-b border-slate-800/40 text-white"
                  style={{ minHeight: `${rowHeight}px` }}
                >
                  <TrackHeader
                    title={meta.title}
                    colorClass={meta.colorClass}
                    Icon={meta.Icon}
                    enabled={track.enabled !== false}
                    heightPx={rowHeight}
                    onToggleEnabled={() => onToggleTrackEnabled(track.id)}
                  />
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
