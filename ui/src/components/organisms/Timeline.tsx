import { memo, useEffect, useMemo, useState, type RefObject } from "react";
import { pyApi } from "../../api";
import {
  TimelineClip,
  TimelineSidebarRows,
  TimelineToolbar,
  TimelineViewportChrome,
} from "../molecules";
import type { ProjectElement, TimelineTrack, TrackKind } from "../../types";
import type { SnapGuideState } from "../../hooks/aiStudio/appShared";
import { usePlaybackStore } from "../../stores/playbackStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useTimelineEditorStore } from "../../stores/timelineEditorStore";
import {
  getTimelinePixelsPerSecond,
  useTimelineViewportStore,
} from "../../stores/timelineViewportStore";
import { getVisualIdsWithTimelineEffects } from "../../utils/effects";
import { toMediaSrc } from "../../utils/media";
import { getElementAssetPath } from "../../utils/projectAssets";
import "./Timeline.css";

interface SelectionBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface DragPreview {
  trackId: string | null;
  start: number;
  end: number;
  valid: boolean;
  insertIndex?: number | null;
}

interface TrackRowProps {
  dragPreview: DragPreview | null;
  enabled: boolean;
  isMovingDraft: boolean;
  items: ProjectElement[];
  movingDraftIds: Set<string>;
  thumbnailSrcById: Map<string, string>;
  visualsWithEffects: Set<string>;
  rowHeight: number;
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

const TRACK_ROW_HEIGHTS = {
  visual: 84,
  audio: 30,
  caption: 30,
  effect: 30,
  empty: 30,
};
function getTrackRowHeight(kind: TrackKind) {
  if (kind === "visual") return TRACK_ROW_HEIGHTS.visual;
  if (kind === "audio") return TRACK_ROW_HEIGHTS.audio;
  if (kind === "caption") return TRACK_ROW_HEIGHTS.caption;
  if (kind === "effect") return TRACK_ROW_HEIGHTS.effect;
  return TRACK_ROW_HEIGHTS.empty;
}

interface TimelineProps {
  snapGuide: SnapGuideState | null;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
  onTimelineMouseDown: (e: React.MouseEvent) => void;
  onTimelineWheel: (e: React.WheelEvent) => void;
  onRulerMouseDown: (e: React.MouseEvent) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDragLeave: (e: React.DragEvent, trackId: string) => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  onTrackGapDragOver: (e: React.DragEvent, insertIndex: number) => void;
  onTrackGapDragLeave: (e: React.DragEvent, insertIndex: number) => void;
  onTrackGapDrop: (e: React.DragEvent, insertIndex: number) => void;
  onTrackContextMenu: (e: React.MouseEvent, trackId: string) => void;
  onToggleTrackEnabled: (trackId: string) => void;
  onReorderTrack: (trackId: string, insertIndex: number) => void;
  onClipDragOver: (e: React.DragEvent, element: ProjectElement) => void;
  onClipDrop: (e: React.DragEvent, element: ProjectElement) => void;
  onRedo: () => void;
  onRemoveSelected: () => void;
  onSplitSelected: () => void;
  onTrimLeft: () => void;
  onTrimRight: () => void;
  onUndo: () => void;
  onZoomChange: (zoom: number) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
}

function getTimelineClipMetrics(item: ProjectElement) {
  const visibleDuration = Math.max(item.end - item.start, 0.2);
  return { renderLeft: item.start, renderWidth: visibleDuration };
}

function formatClipDurationTimecode(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const fps = 30;
  const totalFrames = Math.round(safeSeconds * fps);
  const frame = totalFrames % fps;
  const totalWholeSeconds = Math.floor(totalFrames / fps);
  const sec = totalWholeSeconds % 60;
  const min = Math.floor(totalWholeSeconds / 60) % 60;
  const hour = Math.floor(totalWholeSeconds / 3600);
  return `${hour.toString().padStart(2, "0")}:${min
    .toString()
    .padStart(2, "0")}:${sec.toString().padStart(2, "0")}:${frame
    .toString()
    .padStart(2, "0")}`;
}

const EMPTY_TRACK_ITEMS: ProjectElement[] = [];

const TrackRow = memo(
  ({
    dragPreview,
    enabled,
    isMovingDraft,
    items,
    movingDraftIds,
    thumbnailSrcById,
    visualsWithEffects,
    rowHeight,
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
    const pixelsPerSecond = useTimelineViewportStore((state) =>
      getTimelinePixelsPerSecond(state.zoom),
    );
    return (
      <div
        className="border-b border-slate-800/40 group/track relative text-white"
        data-track-id={trackId}
        style={{ minHeight: `${rowHeight}px` }}
        onContextMenu={(e) => onTrackContextMenu(e, trackId)}
      >
        <div
          className={`relative transition-colors ${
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
          style={{
            minWidth: `${timelineBodyWidth}px`,
            height: `${rowHeight}px`,
          }}
          onDragOver={(e) => onTrackDragOver(e, trackId)}
          onDragLeave={(e) => onTrackDragLeave(e, trackId)}
          onDrop={(e) => onTrackDrop(e, trackId)}
        >
          {dragPreview ? (
            <div
              className={`absolute top-0.5 bottom-0.5 rounded-md border-2 border-dashed pointer-events-none ${
                dragPreview.valid
                  ? "border-emerald-400 bg-emerald-400/10"
                  : "border-red-400 bg-red-400/10"
              }`}
              style={{
                left: `${dragPreview.start * pixelsPerSecond}px`,
                width: `${Math.max(
                  (dragPreview.end - dragPreview.start) * pixelsPerSecond,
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
            const renderLeftPx = clipMetrics.renderLeft * pixelsPerSecond;
            const renderWidthPx = clipMetrics.renderWidth * pixelsPerSecond;
            const clipHeightPx =
              item.type === "image" || item.type === "video"
                ? Math.max(rowHeight - 6, 40)
                : Math.max(rowHeight - 6, 24);
            const clipTopPx = Math.max((rowHeight - clipHeightPx) / 2, 1);
            const clipToneClass =
              item.type === "audio"
                ? "bg-blue-600/60 text-blue-50"
                : item.type === "image"
                  ? "bg-teal-900/90 text-teal-50"
                  : item.type === "video"
                    ? "bg-teal-800/90 text-teal-50"
                    : item.type === "caption"
                      ? "bg-amber-600/55 text-yellow-50"
                      : item.type === "effect"
                        ? "bg-violet-500/45 text-violet-50"
                        : "bg-green-600/50 text-green-50";

            return (
              <TimelineClip
                key={item.id}
                id={item.id}
                label={
                  item.type === "caption"
                    ? item.text || item.name
                    : item.name || item.text
                }
                type={item.type}
                durationLabel={formatClipDurationTimecode(
                  clipMetrics.renderWidth,
                )}
                leftPx={renderLeftPx}
                widthPx={renderWidthPx}
                topPx={clipTopPx}
                heightPx={clipHeightPx}
                clipToneClass={clipToneClass}
                thumbnailSrc={thumbnailSrcById.get(item.id)}
                isSelected={isSelected}
                isDraggingGhost={isDraggingGhost}
                isMuted={isMuted}
                hasEffect={visualsWithEffects.has(item.id)}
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
  dragPreview: DragPreview | null;
  isMovingDraft: boolean;
  movingDraftIds: Set<string>;
  onClipDragOver: (e: React.DragEvent, element: ProjectElement) => void;
  onClipDrop: (e: React.DragEvent, element: ProjectElement) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onTimelineMouseDown: (e: React.MouseEvent) => void;
  onTimelineWheel: (e: React.WheelEvent) => void;
  onTrackContextMenu: (e: React.MouseEvent, trackId: string) => void;
  onTrackDragLeave: (e: React.DragEvent, trackId: string) => void;
  onTrackDragOver: (e: React.DragEvent, trackId: string) => void;
  onTrackDrop: (e: React.DragEvent, trackId: string) => void;
  onTrackGapDragLeave: (e: React.DragEvent, insertIndex: number) => void;
  onTrackGapDragOver: (e: React.DragEvent, insertIndex: number) => void;
  onTrackGapDrop: (e: React.DragEvent, insertIndex: number) => void;
  selectedIdSet: Set<string>;
  selectionBox: SelectionBox | null;
  snapGuide: SnapGuideState | null;
  timelineBodyWidth: number;
  timelineContentWidth: number;
  timelineTracks: TimelineTrack[];
  trackStackHeight: number;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
  trackItemsById: Map<string, ProjectElement[]>;
  thumbnailSrcById: Map<string, string>;
  visualsWithEffects: Set<string>;
}

const TimelineBody = memo(
  ({
    dragPreview,
    isMovingDraft,
    movingDraftIds,
    onClipDragOver,
    onClipDrop,
    onInteractionStart,
    onTimelineMouseDown,
    onTimelineWheel,
    onTrackContextMenu,
    onTrackDragLeave,
    onTrackDragOver,
    onTrackDrop,
    onTrackGapDragLeave,
    onTrackGapDragOver,
    onTrackGapDrop,
    selectedIdSet,
    selectionBox,
    snapGuide,
    timelineBodyWidth,
    timelineContentWidth,
    timelineTracks,
    trackStackHeight,
    tracksContainerRef,
    trackItemsById,
    thumbnailSrcById,
    visualsWithEffects,
  }: TimelineBodyProps) => {
    const pixelsPerSecond = useTimelineViewportStore((state) =>
      getTimelinePixelsPerSecond(state.zoom),
    );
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
        onWheel={onTimelineWheel}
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
                transform: `translateX(${snapGuide.time * pixelsPerSecond}px)`,
              }}
            />
          ) : null}

          {timelineTracks.map((track, index) => {
            const items = trackItemsById.get(track.id) ?? EMPTY_TRACK_ITEMS;
            const showGap =
              index > 0 &&
              timelineTracks[index - 1]?.kind !== null &&
              track.kind !== null;

            return (
              <div key={track.id}>
                {showGap ? (
                  <div
                    className="relative h-px bg-slate-950/10"
                    data-track-gap="true"
                    data-insert-index={index}
                    onDragOver={(e) => onTrackGapDragOver(e, index)}
                    onDragLeave={(e) => onTrackGapDragLeave(e, index)}
                    onDrop={(e) => onTrackGapDrop(e, index)}
                  >
                    <div className="absolute inset-x-0 top-1/2 h-3 -translate-y-1/2" />
                    <div
                      className={`pointer-events-none absolute inset-x-0 top-1/2 h-px -translate-y-1/2 transition-opacity ${
                        dragPreview?.insertIndex === index
                          ? dragPreview.valid
                            ? "bg-cyan-400 opacity-100 shadow-[0_0_10px_rgba(34,211,238,0.45)]"
                            : "bg-red-400 opacity-100 shadow-[0_0_10px_rgba(248,113,113,0.45)]"
                          : "bg-slate-800/40 opacity-100"
                      }`}
                    />
                  </div>
                ) : null}
                <TrackRow
                  trackId={track.id}
                  enabled={track.enabled !== false}
                  items={items}
                  rowHeight={getTrackRowHeight(track.kind)}
                  dragPreview={
                    dragPreview?.trackId === track.id ? dragPreview : null
                  }
                  isMovingDraft={isMovingDraft}
                  movingDraftIds={movingDraftIds}
                  thumbnailSrcById={thumbnailSrcById}
                  onClipDragOver={onClipDragOver}
                  onClipDrop={onClipDrop}
                  onInteractionStart={onInteractionStart}
                  onTrackContextMenu={onTrackContextMenu}
                  onTrackDragLeave={onTrackDragLeave}
                  onTrackDragOver={onTrackDragOver}
                  onTrackDrop={onTrackDrop}
                  selectedIdSet={selectedIdSet}
                  timelineBodyWidth={timelineBodyWidth}
                  visualsWithEffects={visualsWithEffects}
                />
              </div>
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
  onTimelineWheel,
  onRulerMouseDown,
  onInteractionStart,
  onTrackDragOver,
  onTrackDragLeave,
  onTrackDrop,
  onTrackGapDragOver,
  onTrackGapDragLeave,
  onTrackGapDrop,
  onTrackContextMenu,
  onToggleTrackEnabled,
  onReorderTrack,
  onClipDragOver,
  onClipDrop,
  onRedo,
  onRemoveSelected,
  onSplitSelected,
  onTrimLeft,
  onTrimRight,
  onUndo,
  onZoomChange,
  onZoomIn,
  onZoomOut,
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
  const zoom = useTimelineViewportStore((state) => state.zoom);
  const activeInteraction = useTimelineEditorStore(
    (state) => state.activeInteraction,
  );
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const projectElements = useMemo(
    () => project?.elements ?? [],
    [project?.elements],
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await pyApi.getMediaServerInfo();
      if (!cancelled && result.success && result.serverUrl && result.token) {
        setMediaServerInfo({
          serverUrl: result.serverUrl,
          token: result.token,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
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
  const pixelsPerSecond = getTimelinePixelsPerSecond(zoom);
  const timelineContentWidth = Math.max(2000, duration * pixelsPerSecond);
  const tickWidth = 5 * pixelsPerSecond;
  const timelineBodyWidth = Math.max(tickWidth, timelineContentWidth);
  const tickCount = Math.max(1, Math.ceil(timelineBodyWidth / tickWidth));
  const [trackStackHeight, setTrackStackHeight] = useState(287);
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
  const visualsWithEffects = useMemo(() => {
    return getVisualIdsWithTimelineEffects(displayElements, timelineTracks);
  }, [displayElements, timelineTracks]);
  const thumbnailSrcById = useMemo(() => {
    const next = new Map<string, string>();
    for (const element of displayElements) {
      if (element.type !== "image" && element.type !== "video") {
        continue;
      }
      const assetPath = getElementAssetPath(project, element);
      const mediaSrc = toMediaSrc(assetPath, mediaServerInfo);
      if (mediaSrc) {
        next.set(element.id, mediaSrc);
      }
    }
    return next;
  }, [displayElements, mediaServerInfo, project]);

  return (
    <div className="relative h-80 border-t border-slate-800 bg-slate-900 flex flex-col overflow-hidden shadow-2xl z-40 text-white shrink-0">
      <TimelineToolbar
        canRedo={canRedo}
        hasSelection={selectedIds.length > 0}
        canTrimSelected={canTrimSelected}
        canUndo={canUndo}
        zoom={zoom}
        onRedo={onRedo}
        canSplitSelected={canSplitSelected}
        onRemoveSelected={onRemoveSelected}
        onSplitSelected={onSplitSelected}
        onTrimLeft={onTrimLeft}
        onTrimRight={onTrimRight}
        onUndo={onUndo}
        onZoomChange={onZoomChange}
        onZoomIn={onZoomIn}
        onZoomOut={onZoomOut}
      />
      <div
        ref={(el) => {
          // eslint-disable-next-line @typescript-eslint/no-unused-expressions
          el?.clientHeight && setTrackStackHeight(el.clientHeight - 8);
        }}
        className="flex flex-1 min-h-0 overflow-hidden"
      >
        <TimelineSidebarRows
          timelineTracks={timelineTracks}
          getTrackRowHeight={getTrackRowHeight}
          onToggleTrackEnabled={onToggleTrackEnabled}
          onReorderTrack={onReorderTrack}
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
            dragPreview={dragPreview}
            isMovingDraft={Boolean(isMovingDraft)}
            movingDraftIds={movingDraftIds}
            onClipDragOver={onClipDragOver}
            onClipDrop={onClipDrop}
            onInteractionStart={onInteractionStart}
            onTimelineMouseDown={onTimelineMouseDown}
            onTimelineWheel={onTimelineWheel}
            onTrackContextMenu={onTrackContextMenu}
            onTrackDragLeave={onTrackDragLeave}
            onTrackDragOver={onTrackDragOver}
            onTrackDrop={onTrackDrop}
            onTrackGapDragLeave={onTrackGapDragLeave}
            onTrackGapDragOver={onTrackGapDragOver}
            onTrackGapDrop={onTrackGapDrop}
            selectedIdSet={selectedIdSet}
            selectionBox={selectionBox}
            snapGuide={snapGuide}
            timelineBodyWidth={timelineBodyWidth}
            timelineContentWidth={timelineContentWidth}
            timelineTracks={timelineTracks}
            trackItemsById={displayElementsByTrackId}
            trackStackHeight={trackStackHeight}
            tracksContainerRef={tracksContainerRef}
            thumbnailSrcById={thumbnailSrcById}
            visualsWithEffects={visualsWithEffects}
          />
        </div>
      </div>
    </div>
  );
};

export default Timeline;
