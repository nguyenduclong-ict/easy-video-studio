import { type RefObject } from "react";
import {
  Image as ImageIcon,
  MessageSquare,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  TimelineClip,
  TimelineRuler,
  TimelineToolbar,
  TrackHeader,
} from "../molecules";
import type {
  Project,
  ProjectElement,
  TimelineTrack,
  TrackKind,
} from "../../types";
import { PIXELS_PER_SECOND, TRACK_HEADER_WIDTH } from "../../constants";
import type { SnapGuideState } from "../../hooks/appShared";

interface SelectionBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface DragPreview {
  trackId: string;
  start: number;
  end: number;
  valid: boolean;
}

interface DragAvatar {
  x: number;
  y: number;
}

interface TimelineProps {
  project: Project;
  timelineTracks: TimelineTrack[];
  duration: number;
  currentTime: number;
  selectedIds: string[];
  canSplitSelected: boolean;
  selectionBox: SelectionBox | null;
  draftElement: ProjectElement | null;
  dragPreview: DragPreview | null;
  dragAvatar: DragAvatar | null;
  snapGuide: SnapGuideState | null;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
  playheadRef: RefObject<HTMLDivElement | null>;
  activeInteraction: string | null;
  onTimelineMouseDown: (e: React.MouseEvent) => void;
  onRulerMouseDown: (e: React.MouseEvent) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDragLeave: (e: React.DragEvent, trackId: string) => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  onTrackContextMenu: (e: React.MouseEvent, trackId: string) => void;
  onClipDragOver: (e: React.DragEvent, element: ProjectElement) => void;
  onClipDrop: (e: React.DragEvent, element: ProjectElement) => void;
  onRemoveSelected: () => void;
  onSplitSelected: () => void;
}

function trackMeta(kind: TrackKind) {
  if (kind === "visual") {
    return { title: "Visual", colorClass: "bg-purple-600", Icon: ImageIcon };
  }
  if (kind === "audio") {
    return { title: "Audio", colorClass: "bg-blue-600", Icon: Volume2 };
  }
  if (kind === "caption") {
    return {
      title: "Caption",
      colorClass: "bg-yellow-600",
      Icon: MessageSquare,
    };
  }
  return { title: "Empty Track", colorClass: "bg-slate-700", Icon: Sparkles };
}

function getTimelineClipMetrics(item: ProjectElement) {
  const visibleDuration = Math.max(item.end - item.start, 0.2);
  return { renderLeft: item.start, renderWidth: visibleDuration };
}

const Timeline: React.FC<TimelineProps> = ({
  project,
  timelineTracks,
  duration,
  currentTime,
  selectedIds,
  canSplitSelected,
  selectionBox,
  draftElement,
  dragPreview,
  dragAvatar,
  snapGuide,
  tracksContainerRef,
  playheadRef,
  activeInteraction,
  onTimelineMouseDown,
  onRulerMouseDown,
  onInteractionStart,
  onTrackDragOver,
  onTrackDragLeave,
  onTrackDrop,
  onTrackContextMenu,
  onClipDragOver,
  onClipDrop,
  onRemoveSelected,
  onSplitSelected,
}) => {
  const isMovingDraft = activeInteraction === "move" && draftElement;
  const timelineContentWidth = Math.max(
    2000,
    TRACK_HEADER_WIDTH + duration * PIXELS_PER_SECOND,
  );
  const tickWidth = 5 * PIXELS_PER_SECOND;
  const timelineBodyWidth = Math.max(
    tickWidth,
    timelineContentWidth - TRACK_HEADER_WIDTH,
  );
  const tickCount = Math.max(1, Math.ceil(timelineBodyWidth / tickWidth));
  const displayElements =
    draftElement && !isMovingDraft
      ? project.elements.map((element) =>
          element.id === draftElement.id ? draftElement : element,
        )
      : project.elements;

  const formatClock = (seconds: number) => {
    const totalSeconds = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(totalSeconds / 60);
    const remainingSeconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${remainingSeconds
      .toString()
      .padStart(2, "0")}`;
  };

  return (
    <div className="h-64 border-t border-slate-800 bg-slate-900 flex flex-col overflow-hidden shadow-2xl z-40 text-white shrink-0">
      <TimelineToolbar
        hasSelection={selectedIds.length > 0}
        canSplitSelected={canSplitSelected}
        onSplitSelected={onSplitSelected}
        onRemoveSelected={onRemoveSelected}
      />
      <div
        ref={tracksContainerRef}
        className="flex-1 overflow-auto custom-scrollbar bg-slate-950/20 relative"
        onMouseDown={onTimelineMouseDown}
      >
        <div
          className="relative h-full"
          data-timeline-area="true"
          style={{ minWidth: `${timelineContentWidth}px` }}
        >
          <TimelineRuler
            tickCount={tickCount}
            tickWidth={tickWidth}
            onMouseDown={onRulerMouseDown}
            formatClock={formatClock}
          />

          <div
            ref={playheadRef}
            className="absolute top-0 bottom-0 w-[1px] bg-pink-500 z-50 pointer-events-none shadow-[0_0_10px_rgba(236,72,153,0.5)]"
            style={{
              left: "0px",
              transform: `translateX(${TRACK_HEADER_WIDTH + currentTime * PIXELS_PER_SECOND}px)`,
              willChange: "transform",
            }}
            data-selection-ignore="true"
          >
            <div
              className="w-3 h-4 bg-pink-500 absolute -top-0 -left-[5.5px] rounded-b shadow-2xl flex items-center justify-center cursor-ew-resize pointer-events-auto"
              onMouseDown={onRulerMouseDown}
              data-selection-ignore="true"
            >
              <div className="w-[1px] h-2 bg-white/40" />
            </div>
          </div>

          {selectionBox ? (
            <div
              className="absolute z-[100] bg-blue-500/20 border border-blue-500 pointer-events-none"
              style={{
                left: Math.min(selectionBox.x1, selectionBox.x2),
                top: Math.min(selectionBox.y1, selectionBox.y2),
                width: Math.abs(selectionBox.x2 - selectionBox.x1),
                height: Math.abs(selectionBox.y2 - selectionBox.y1),
              }}
            />
          ) : null}

          {snapGuide?.active ? (
            <div
              className="absolute top-0 bottom-0 w-[1px] bg-cyan-300/90 z-[90] pointer-events-none shadow-[0_0_12px_rgba(103,232,249,0.55)]"
              style={{
                left: "0px",
                transform: `translateX(${TRACK_HEADER_WIDTH + snapGuide.time * PIXELS_PER_SECOND}px)`,
              }}
            />
          ) : null}

          {timelineTracks.map((track) => {
            const meta = trackMeta(track.kind);
            const items = displayElements.filter(
              (element) => element.trackId === track.id,
            );

            return (
              <div
                key={track.id}
                className="flex border-b border-slate-800/40 min-h-[36px] group/track relative text-white"
                data-track-id={track.id}
                onContextMenu={(e) => onTrackContextMenu(e, track.id)}
              >
                <TrackHeader
                  title={meta.title}
                  colorClass={meta.colorClass}
                  Icon={meta.Icon}
                />
                <div
                  className={`relative flex-1 h-9 flex items-center transition-colors ${
                    dragPreview?.trackId === track.id
                      ? dragPreview.valid
                        ? "bg-emerald-500/10"
                        : "bg-red-500/10"
                      : "bg-slate-950/10"
                  }`}
                  data-timeline-area="true"
                  data-track-row="true"
                  data-track-id={track.id}
                  style={{ minWidth: `${timelineBodyWidth}px` }}
                  onDragOver={(e) => onTrackDragOver(e, track.id)}
                  onDragLeave={(e) => onTrackDragLeave(e, track.id)}
                  onDrop={(e) => onTrackDrop(e, track.id)}
                >
                  {dragPreview?.trackId === track.id ? (
                    <div
                      className={`absolute top-1 bottom-1 rounded-lg border-2 border-dashed pointer-events-none ${
                        dragPreview.valid
                          ? "border-emerald-400 bg-emerald-400/10"
                          : "border-red-400 bg-red-400/10"
                      }`}
                      style={{
                        left: `${dragPreview.start * PIXELS_PER_SECOND}px`,
                        width: `${Math.max(
                          (dragPreview.end - dragPreview.start) *
                            PIXELS_PER_SECOND,
                          6,
                        )}px`,
                      }}
                    />
                  ) : null}
                  {items.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    const isMuted = Boolean(item.config?.mute);
                    const isDraggingGhost = Boolean(
                      isMovingDraft &&
                      draftElement &&
                      item.id === draftElement.id,
                    );
                    const clipMetrics = getTimelineClipMetrics(item);
                    const renderLeftPx =
                      clipMetrics.renderLeft * PIXELS_PER_SECOND;
                    const renderWidthPx =
                      clipMetrics.renderWidth * PIXELS_PER_SECOND;
                    const clipToneClass =
                      item.type === "audio"
                        ? "bg-blue-600/50 text-blue-50"
                        : item.type === "image"
                          ? "bg-purple-600/50 text-purple-50"
                          : item.type === "video"
                            ? "bg-cyan-600/50 text-cyan-50"
                            : item.type === "caption"
                              ? "bg-yellow-600/50 text-yellow-50"
                              : "bg-green-600/50 text-green-50";

                    return (
                      <TimelineClip
                        key={item.id}
                        id={item.id}
                        name={item.name}
                        text={item.text}
                        leftPx={renderLeftPx}
                        widthPx={renderWidthPx}
                        clipToneClass={clipToneClass}
                        isSelected={isSelected}
                        isDraggingGhost={isDraggingGhost}
                        isMuted={isMuted}
                        activeInteraction={activeInteraction}
                        hasEffect={Boolean(item.fx && item.fx !== "none")}
                        hasTransitionStart={Boolean(item.transitionStart)}
                        hasTransitionEnd={Boolean(item.transitionEnd)}
                        onMoveStart={(e) =>
                          onInteractionStart(e, item.id, "move")
                        }
                        onResizeStart={(e) =>
                          onInteractionStart(e, item.id, "resize-start")
                        }
                        onResizeEnd={(e) =>
                          onInteractionStart(e, item.id, "resize-end")
                        }
                        onDragOver={(e) => onClipDragOver(e, item)}
                        onDrop={(e) => onClipDrop(e, item)}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}

          {isMovingDraft && draftElement && dragAvatar ? (
            <div
              className={`fixed z-[115] h-7 rounded-lg border-2 border-white/70 shadow-2xl ring-2 ring-white/10 flex items-center pointer-events-none ${
                draftElement.type === "audio"
                  ? "bg-blue-600/80 text-blue-50"
                  : draftElement.type === "image"
                    ? "bg-purple-600/80 text-purple-50"
                    : draftElement.type === "video"
                      ? "bg-cyan-600/80 text-cyan-50"
                      : draftElement.type === "caption"
                        ? "bg-yellow-600/80 text-yellow-50"
                        : "bg-green-600/80 text-green-50"
              }`}
              style={{
                left: `${dragAvatar.x}px`,
                top: `${dragAvatar.y}px`,
                width: `${getTimelineClipMetrics(draftElement).renderWidth * PIXELS_PER_SECOND}px`,
              }}
            >
              <div className="w-0.5 h-3 bg-white/30 rounded-full mx-2 flex-shrink-0" />
              <div className="flex min-w-0 items-center gap-1 pr-3">
                {draftElement.config?.mute ? (
                  <VolumeX size={10} className="shrink-0 opacity-80" />
                ) : null}
                <span className="text-[8px] font-bold truncate">
                  {draftElement.name || draftElement.text}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default Timeline;
