import { memo, useMemo, type RefObject } from "react";
import {
  TimelineClip,
  TimelineSidebarRows,
  TimelineToolbar,
  TimelineViewportChrome,
} from "../molecules";
import type { ProjectElement, TimelineTrack } from "../../types";
import { PIXELS_PER_SECOND } from "../../constants";
import type { SnapGuideState } from "../../hooks/aiStudio/appShared";
import { usePlaybackStore } from "../../stores/playbackStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useTimelineEditorStore } from "../../stores/timelineEditorStore";
import { useTimelineViewportStore } from "../../stores/timelineViewportStore";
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
  snapGuide: SnapGuideState | null;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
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
  onRedo: () => void;
  onRemoveSelected: () => void;
  onSplitSelected: () => void;
  onTrimLeft: () => void;
  onTrimRight: () => void;
  onUndo: () => void;
}

function getTimelineClipMetrics(item: ProjectElement) {
  const visibleDuration = Math.max(item.end - item.start, 0.2);
  return { renderLeft: item.start, renderWidth: visibleDuration };
}

const EMPTY_TRACK_ITEMS: ProjectElement[] = [];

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

interface TimelineBodyProps {
  activeInteraction: string | null;
  dragPreview: DragPreview | null;
  isMovingDraft: boolean;
  movingDraftIds: Set<string>;
  onClipDragOver: (e: React.DragEvent, element: ProjectElement) => void;
  onClipDrop: (e: React.DragEvent, element: ProjectElement) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onTimelineMouseDown: (e: React.MouseEvent) => void;
  onTrackContextMenu: (e: React.MouseEvent, trackId: string) => void;
  onTrackDragLeave: (e: React.DragEvent, trackId: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  selectedIdSet: Set<string>;
  selectionBox: SelectionBox | null;
  snapGuide: SnapGuideState | null;
  timelineBodyWidth: number;
  timelineContentWidth: number;
  timelineTracks: TimelineTrack[];
  trackStackHeight: number;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
  trackItemsById: Map<string, ProjectElement[]>;
}

const TimelineBody = memo(
  ({
    activeInteraction,
    dragPreview,
    isMovingDraft,
    movingDraftIds,
    onClipDragOver,
    onClipDrop,
    onInteractionStart,
    onTimelineMouseDown,
    onTrackContextMenu,
    onTrackDragLeave,
    onTrackDragOver,
    onTrackDrop,
    selectedIdSet,
    selectionBox,
    snapGuide,
    timelineBodyWidth,
    timelineContentWidth,
    timelineTracks,
    trackStackHeight,
    tracksContainerRef,
    trackItemsById,
  }: TimelineBodyProps) => {
    const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
      const target = e.currentTarget;
      useTimelineViewportStore
        .getState()
        .setScroll(target.scrollLeft, target.scrollTop);
    };

    return (
      <div
        ref={tracksContainerRef}
        className="scrollbar timeline-container flex-1 h-full overflow-auto bg-slate-950/20 relative"
        onMouseDown={onTimelineMouseDown}
        onScroll={handleScroll}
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
            const items = trackItemsById.get(track.id) ?? EMPTY_TRACK_ITEMS;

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
                isMovingDraft={isMovingDraft}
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
    );
  },
);

TimelineBody.displayName = "TimelineBody";

const Timeline: React.FC<TimelineProps> = ({
  snapGuide,
  tracksContainerRef,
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
  onRedo,
  onRemoveSelected,
  onSplitSelected,
  onTrimLeft,
  onTrimRight,
  onUndo,
}) => {
  const project = useProjectSessionStore((state) => state.project);
  const timelineTracks = useProjectSessionStore(
    (state) => state.timelineTracks,
  );
  const duration = useProjectSessionStore((state) => state.duration);
  const canRedo = useProjectSessionStore((state) => state.canRedo);
  const canUndo = useProjectSessionStore((state) => state.canUndo);
  const currentTime = usePlaybackStore((state) => state.currentTime);
  const selectedIds = useTimelineEditorStore((state) => state.selectedIds);
  const selectionBox = useTimelineEditorStore((state) => state.selectionBox);
  const draftElement = useTimelineEditorStore((state) => state.draftElement);
  const draftElements = useTimelineEditorStore((state) => state.draftElements);
  const dragPreview = useTimelineEditorStore((state) => state.dragPreview);
  const activeInteraction = useTimelineEditorStore(
    (state) => state.activeInteraction,
  );
  const projectElements = useMemo(
    () => project?.elements ?? [],
    [project?.elements],
  );
  const selectedElements = projectElements.filter((element) =>
    selectedIds.includes(element.id),
  );
  const canSplitSelected = selectedElements.some(
    (element) =>
      currentTime > element.start + 0.001 && currentTime < element.end - 0.001,
  );
  const canTrimSelected = selectedElements.some(
    (element) =>
      currentTime > element.start + 0.001 && currentTime < element.end - 0.001,
  );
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
    if (!project) {
      return [];
    }
    const draftMap = new Map<string, ProjectElement>();
    for (const element of draftElements ?? []) {
      draftMap.set(element.id, element);
    }
    if (draftElement && !draftMap.has(draftElement.id)) {
      draftMap.set(draftElement.id, draftElement);
    }
    return draftMap.size > 0
      ? projectElements.map((element) => draftMap.get(element.id) ?? element)
      : projectElements;
  }, [draftElement, draftElements, project, projectElements]);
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

  return (
    <div className="relative h-64 border-t border-slate-800 bg-slate-900 flex flex-col overflow-hidden shadow-2xl z-40 text-white shrink-0">
      <TimelineToolbar
        canRedo={canRedo}
        hasSelection={selectedIds.length > 0}
        canTrimSelected={canTrimSelected}
        canUndo={canUndo}
        onRedo={onRedo}
        canSplitSelected={canSplitSelected}
        onRemoveSelected={onRemoveSelected}
        onSplitSelected={onSplitSelected}
        onTrimLeft={onTrimLeft}
        onTrimRight={onTrimRight}
        onUndo={onUndo}
      />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <TimelineSidebarRows
          timelineTracks={timelineTracks}
          onToggleTrackEnabled={onToggleTrackEnabled}
        />
        <div className="relative flex-1 min-w-0 flex flex-col">
          <TimelineViewportChrome
            currentTime={currentTime}
            onRulerMouseDown={onRulerMouseDown}
            tickCount={tickCount}
            tickWidth={tickWidth}
            timelineContentWidth={timelineContentWidth}
            trackStackHeight={trackStackHeight}
          />
          <TimelineBody
            activeInteraction={activeInteraction}
            dragPreview={dragPreview}
            isMovingDraft={Boolean(isMovingDraft)}
            movingDraftIds={movingDraftIds}
            onClipDragOver={onClipDragOver}
            onClipDrop={onClipDrop}
            onInteractionStart={onInteractionStart}
            onTimelineMouseDown={onTimelineMouseDown}
            onTrackContextMenu={onTrackContextMenu}
            onTrackDragLeave={onTrackDragLeave}
            onTrackDragOver={onTrackDragOver}
            onTrackDrop={onTrackDrop}
            selectedIdSet={selectedIdSet}
            selectionBox={selectionBox}
            snapGuide={snapGuide}
            timelineBodyWidth={timelineBodyWidth}
            timelineContentWidth={timelineContentWidth}
            timelineTracks={timelineTracks}
            trackItemsById={displayElementsByTrackId}
            trackStackHeight={trackStackHeight}
            tracksContainerRef={tracksContainerRef}
          />
        </div>
      </div>
    </div>
  );
};

export default Timeline;
