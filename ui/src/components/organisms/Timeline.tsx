import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import {
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useI18n } from "../../i18n";
import {
  TimelineClip,
  TimelineToolbar,
  TimelineViewportChrome,
  TrackHeader,
} from "../molecules";
import type {
  Project,
  ProjectElement,
  TimelineTrack,
  TrackKind,
} from "../../types";
import { PIXELS_PER_SECOND } from "../../constants";
import type { SnapGuideState } from "../../hooks/aiStudio/appShared";
import "./Timeline.css";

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

interface TrackRowProps {
  activeInteraction: string | null;
  dragPreview: DragPreview | null;
  enabled: boolean;
  isMovingDraft: boolean;
  items: ProjectElement[];
  movingDraftIds: Set<string>;
  onClipDragOver: (e: React.DragEvent, element: ProjectElement) => void;
  onClipDrop: (e: React.DragEvent, element: ProjectElement) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onTrackContextMenu: (e: React.MouseEvent, trackId: string) => void;
  onTrackDragLeave: (e: React.DragEvent, trackId: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  selectedIdSet: Set<string>;
  trackId: string;
  timelineBodyWidth: number;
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
  draftElements: ProjectElement[] | null;
  dragPreview: DragPreview | null;
  dragAvatar: DragAvatar | null;
  snapGuide: SnapGuideState | null;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
  playheadRef: RefObject<HTMLDivElement | null>;
  onPlayheadPreviewSyncReady?:
    | ((syncFn: ((time: number) => void) | null) => void)
    | undefined;
  activeInteraction: string | null;
  onTimelineMouseDown: (e: React.MouseEvent) => void;
  onRulerMouseDown: (e: React.MouseEvent) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDragLeave: (e: React.DragEvent, trackId: string) => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  onTrackContextMenu: (e: React.MouseEvent, trackId: string) => void;
  onToggleTrackEnabled: (trackId: string) => void;
  onClipDragOver: (e: React.DragEvent, element: ProjectElement) => void;
  onClipDrop: (e: React.DragEvent, element: ProjectElement) => void;
  onRemoveSelected: () => void;
  onSplitSelected: () => void;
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
  return {
    title: t("Empty Track"),
    colorClass: "bg-slate-700",
    Icon: Sparkles,
  };
}

function getTimelineClipMetrics(item: ProjectElement) {
  const visibleDuration = Math.max(item.end - item.start, 0.2);
  return { renderLeft: item.start, renderWidth: visibleDuration };
}

const EMPTY_TRACK_ITEMS: ProjectElement[] = [];
const PLAYHEAD_HEAD_WIDTH = 16;

const TrackRow = memo(
  ({
    activeInteraction,
    dragPreview,
    enabled,
    isMovingDraft,
    items,
    movingDraftIds,
    onClipDragOver,
    onClipDrop,
    onInteractionStart,
    onTrackContextMenu,
    onTrackDragLeave,
    onTrackDragOver,
    onTrackDrop,
    selectedIdSet,
    trackId,
    timelineBodyWidth,
  }: TrackRowProps) => {
    return (
      <div
        className="border-b border-slate-800/40 min-h-[36px] group/track relative text-white"
        data-track-id={trackId}
        onContextMenu={(e) => onTrackContextMenu(e, trackId)}
      >
        <div
          className={`relative h-9 flex items-center transition-colors ${
            dragPreview
              ? dragPreview.valid
                ? "bg-emerald-500/10"
                : "bg-red-500/10"
              : enabled === false
                ? "bg-slate-950/50 opacity-50"
                : "bg-slate-950/10"
          }`}
          data-timeline-area="true"
          data-track-row="true"
          data-track-id={trackId}
          style={{ minWidth: `${timelineBodyWidth}px` }}
          onDragOver={(e) => onTrackDragOver(e, trackId)}
          onDragLeave={(e) => onTrackDragLeave(e, trackId)}
          onDrop={(e) => onTrackDrop(e, trackId)}
        >
          {dragPreview ? (
            <div
              className={`absolute top-1 bottom-1 rounded-lg border-2 border-dashed pointer-events-none ${
                dragPreview.valid
                  ? "border-emerald-400 bg-emerald-400/10"
                  : "border-red-400 bg-red-400/10"
              }`}
              style={{
                left: `${dragPreview.start * PIXELS_PER_SECOND}px`,
                width: `${Math.max(
                  (dragPreview.end - dragPreview.start) * PIXELS_PER_SECOND,
                  6,
                )}px`,
              }}
            />
          ) : null}
          {items.map((item) => {
            const isSelected = selectedIdSet.has(item.id);
            const isMuted = Boolean(item.config?.mute);
            const isDraggingGhost = Boolean(
              isMovingDraft && movingDraftIds.has(item.id),
            );
            const clipMetrics = getTimelineClipMetrics(item);
            const renderLeftPx = clipMetrics.renderLeft * PIXELS_PER_SECOND;
            const renderWidthPx = clipMetrics.renderWidth * PIXELS_PER_SECOND;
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
                onMoveStart={(e) => onInteractionStart(e, item.id, "move")}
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
  },
);

TrackRow.displayName = "TrackRow";

const Timeline: React.FC<TimelineProps> = ({
  project,
  timelineTracks,
  duration,
  currentTime,
  selectedIds,
  canSplitSelected,
  selectionBox,
  draftElement,
  draftElements,
  dragPreview,
  snapGuide,
  tracksContainerRef,
  playheadRef,
  onPlayheadPreviewSyncReady,
  activeInteraction,
  onTimelineMouseDown,
  onRulerMouseDown,
  onInteractionStart,
  onTrackDragOver,
  onTrackDragLeave,
  onTrackDrop,
  onTrackContextMenu,
  onToggleTrackEnabled,
  onClipDragOver,
  onClipDrop,
  onRemoveSelected,
  onSplitSelected,
}) => {
  const { t } = useI18n();
  const sidebarRowsRef = useRef<HTMLDivElement | null>(null);
  const rulerContentRef = useRef<HTMLDivElement | null>(null);
  const playheadHeadRef = useRef<HTMLDivElement | null>(null);
  const currentTimeRef = useRef(currentTime);
  const syncFrameRef = useRef<number | null>(null);
  const syncViewportChromeRef = useRef<() => void>(() => {});
  const isMovingDraft = activeInteraction === "move" && draftElement;
  const movingDraftIds = useMemo(
    () => new Set((draftElements ?? []).map((item) => item.id)),
    [draftElements],
  );
  const timelineContentWidth = Math.max(2000, duration * PIXELS_PER_SECOND);
  const tickWidth = 5 * PIXELS_PER_SECOND;
  const timelineBodyWidth = Math.max(tickWidth, timelineContentWidth);
  const tickCount = Math.max(1, Math.ceil(timelineBodyWidth / tickWidth));
  const trackStackHeight = Math.max(timelineTracks.length * 36, 36);
  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const displayElements = useMemo(() => {
    const draftMap = new Map<string, ProjectElement>();
    for (const element of draftElements ?? []) {
      draftMap.set(element.id, element);
    }
    if (draftElement && !draftMap.has(draftElement.id)) {
      draftMap.set(draftElement.id, draftElement);
    }
    return draftMap.size > 0
      ? project.elements.map((element) => draftMap.get(element.id) ?? element)
      : project.elements;
  }, [draftElement, draftElements, project.elements]);
  const displayElementsByTrackId = useMemo(() => {
    const grouped = new Map<string, ProjectElement[]>();
    for (const track of timelineTracks) {
      grouped.set(track.id, []);
    }
    for (const element of displayElements) {
      const trackItems = grouped.get(element.trackId!);
      if (trackItems) {
        trackItems.push(element);
      } else {
        grouped.set(element.trackId!, [element]);
      }
    }
    return grouped;
  }, [displayElements, timelineTracks]);

  const syncViewportChrome = useCallback(() => {
    const bodyViewport = tracksContainerRef.current;
    if (!bodyViewport) {
      return;
    }

    const scrollLeft = bodyViewport.scrollLeft;
    const scrollTop = bodyViewport.scrollTop;
    const playheadHeadX =
      currentTimeRef.current * PIXELS_PER_SECOND - scrollLeft;
    const playheadHeadOffset = PLAYHEAD_HEAD_WIDTH / 2;
    const isPlayheadVisible =
      playheadHeadX >= -playheadHeadOffset &&
      playheadHeadX <= bodyViewport.clientWidth + playheadHeadOffset;

    if (rulerContentRef.current) {
      rulerContentRef.current.style.transform = `translateX(${-scrollLeft}px)`;
    }
    if (sidebarRowsRef.current) {
      sidebarRowsRef.current.style.transform = `translateY(${-scrollTop}px)`;
    }
    if (playheadHeadRef.current) {
      playheadHeadRef.current.style.transform = `translateX(${playheadHeadX - playheadHeadOffset}px)`;
      playheadHeadRef.current.style.visibility = isPlayheadVisible
        ? "visible"
        : "hidden";
    }
    if (playheadRef.current) {
      playheadRef.current.style.transform = `translateX(${playheadHeadX}px)`;
      playheadRef.current.style.visibility = isPlayheadVisible
        ? "visible"
        : "hidden";
    }
  }, [tracksContainerRef, playheadRef]);

  useLayoutEffect(() => {
    syncViewportChromeRef.current = syncViewportChrome;
  }, [syncViewportChrome]);

  const requestViewportSync = useCallback(() => {
    if (syncFrameRef.current != null) {
      return;
    }

    syncFrameRef.current = window.requestAnimationFrame(() => {
      syncFrameRef.current = null;
      syncViewportChrome();
    });
  }, [syncViewportChrome]);

  const syncPlayheadPreview = useCallback(
    (time: number) => {
      currentTimeRef.current = time;
      syncViewportChrome();
    },
    [syncViewportChrome],
  );

  useEffect(() => {
    if (!onPlayheadPreviewSyncReady) {
      return;
    }

    onPlayheadPreviewSyncReady(syncPlayheadPreview);
    return () => {
      onPlayheadPreviewSyncReady(null);
    };
  }, [onPlayheadPreviewSyncReady, syncPlayheadPreview]);

  useEffect(() => {
    const bodyViewport = tracksContainerRef.current;
    if (!bodyViewport) {
      return;
    }

    const handleScroll = () => {
      syncViewportChromeRef.current();
    };

    requestViewportSync();
    bodyViewport.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      bodyViewport.removeEventListener("scroll", handleScroll);
      if (syncFrameRef.current != null) {
        window.cancelAnimationFrame(syncFrameRef.current);
        syncFrameRef.current = null;
      }
    };
  }, [requestViewportSync, tracksContainerRef]);

  useLayoutEffect(() => {
    currentTimeRef.current = currentTime;
    requestViewportSync();
  }, [currentTime, requestViewportSync]);

  useLayoutEffect(() => {
    requestViewportSync();
  }, [requestViewportSync, timelineContentWidth, timelineTracks.length]);

  return (
    <div className="relative h-64 border-t border-slate-800 bg-slate-900 flex flex-col overflow-hidden shadow-2xl z-40 text-white shrink-0">
      <TimelineToolbar
        hasSelection={selectedIds.length > 0}
        canSplitSelected={canSplitSelected}
        onSplitSelected={onSplitSelected}
        onRemoveSelected={onRemoveSelected}
      />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 relative z-20 flex flex-col">
          <div className="h-6 border-b border-slate-800/60 bg-slate-900 flex items-center justify-center z-30 shadow-sm">
            <Layers size={12} className="text-slate-700" />
          </div>
          <div className="relative flex-1 overflow-hidden">
            <div
              ref={sidebarRowsRef}
              className="absolute inset-x-0 top-0 will-change-transform"
            >
              {timelineTracks.map((track) => {
                const meta = trackMeta(track.kind, t);

                return (
                  <div
                    key={track.id}
                    className="border-b border-slate-800/40 min-h-[36px] text-white"
                  >
                    <TrackHeader
                      title={meta.title}
                      colorClass={meta.colorClass}
                      Icon={meta.Icon}
                      enabled={track.enabled !== false}
                      onToggleEnabled={() => onToggleTrackEnabled(track.id)}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="relative flex-1 min-w-0 flex flex-col">
          <TimelineViewportChrome
            currentTime={currentTime}
            onRulerMouseDown={onRulerMouseDown}
            playheadHeadRef={playheadHeadRef}
            rulerContentRef={rulerContentRef}
            tickCount={tickCount}
            tickWidth={tickWidth}
            timelineContentWidth={timelineContentWidth}
            trackStackHeight={trackStackHeight}
          />
          <div
            ref={tracksContainerRef}
            className="scrollbar timeline-container flex-1 h-full overflow-auto bg-slate-950/20 relative"
            onMouseDown={onTimelineMouseDown}
          >
            <div
              className="relative"
              data-timeline-area="true"
              style={{
                minWidth: `${timelineContentWidth}px`,
                minHeight: `${trackStackHeight}px`,
              }}
            >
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
                  className="absolute w-[1px] bg-cyan-300/90 z-[90] pointer-events-none shadow-[0_0_12px_rgba(103,232,249,0.55)]"
                  style={{
                    top: "0px",
                    height: `${trackStackHeight}px`,
                    left: "0px",
                    transform: `translateX(${snapGuide.time * PIXELS_PER_SECOND}px)`,
                  }}
                />
              ) : null}

              {timelineTracks.map((track) => {
                const items =
                  displayElementsByTrackId.get(track.id) ?? EMPTY_TRACK_ITEMS;

                return (
                  <TrackRow
                    key={track.id}
                    trackId={track.id}
                    enabled={track.enabled !== false}
                    items={items}
                    activeInteraction={activeInteraction}
                    dragPreview={
                      dragPreview?.trackId === track.id ? dragPreview : null
                    }
                    isMovingDraft={Boolean(isMovingDraft)}
                    movingDraftIds={movingDraftIds}
                    onClipDragOver={onClipDragOver}
                    onClipDrop={onClipDrop}
                    onInteractionStart={onInteractionStart}
                    onTrackContextMenu={onTrackContextMenu}
                    onTrackDragLeave={onTrackDragLeave}
                    onTrackDragOver={onTrackDragOver}
                    onTrackDrop={onTrackDrop}
                    selectedIdSet={selectedIdSet}
                    timelineBodyWidth={timelineBodyWidth}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Timeline;
