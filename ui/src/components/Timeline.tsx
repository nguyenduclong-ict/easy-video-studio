import React, { type RefObject } from "react";
import {
  Clock,
  Image as ImageIcon,
  Layers,
  ListMusic,
  MessageSquare,
  Scissors,
  Stars,
  Trash2,
  Volume2,
} from "lucide-react";
import IconButton from "../atoms/IconButton";
// eslint-disable-next-line @typescript-eslint/no-unused-vars
import type { Project, ProjectElement } from "../types/index";
import { PIXELS_PER_SECOND, TRACK_HEADER_WIDTH } from "../constants";

interface SelectionBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface TimelineProps {
  project: Project;
  currentTime: number;
  selectedIds: string[];
  setSelectedIds: (ids: string[]) => void;
  selectionBox: SelectionBox | null;
  draftElement: ProjectElement | null;
  tracksContainerRef: RefObject<HTMLDivElement | null>;
  playheadRef: RefObject<HTMLDivElement | null>;
  activeInteraction: string | null;
  onTimelineMouseDown: (e: React.MouseEvent) => void;
  onRulerMouseDown: (e: React.MouseEvent) => void;
  onInteractionStart: (e: React.MouseEvent, id: string, type: string) => void;
  onDropOnTimeline: (
    e: React.DragEvent,
    trackType: string,
    trackSubType: string | null,
  ) => void;
  onRemoveSelected: () => void;
}

const Timeline: React.FC<TimelineProps> = ({
  project,
  currentTime,
  selectedIds,
  setSelectedIds,
  selectionBox,
  draftElement,
  tracksContainerRef,
  playheadRef,
  activeInteraction,
  onTimelineMouseDown,
  onRulerMouseDown,
  onInteractionStart,
  onDropOnTimeline,
  onRemoveSelected,
}) => {
  const renderLayerTrack = (
    filterFn: (el: ProjectElement) => boolean,
    title: string,
    Icon: any,
    colorClass: string,
    trackType: string,
    trackSubType: string | null,
  ) => {
    const items = (project?.elements ?? [])
      .filter(filterFn)
      .map((el) =>
        draftElement && el.id === draftElement.id ? draftElement : el,
      );
    return (
      <div className="flex border-b border-slate-800/40 min-h-[36px] group/track relative text-white">
        <div className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex items-center px-2 gap-1.5 sticky left-0 z-20 shadow-lg">
          <div className={`${colorClass} p-1 rounded scale-75`}>
            <Icon size={12} />
          </div>
          <span className="text-[8px] font-black text-slate-500 uppercase truncate">
            {title}
          </span>
        </div>
        <div
          className="relative flex-1 bg-slate-950/10 min-w-[2000px] h-9 flex items-center"
          data-timeline-area="true"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => onDropOnTimeline(e, trackType, trackSubType!)}
        >
          {items.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            return (
              <div
                key={item.id}
                onMouseDown={(e) => onInteractionStart(e, item.id, "move")}
                onClick={(e) => e.stopPropagation()}
                className={`absolute h-7 rounded-lg border-2 flex items-center select-none group/item ${isSelected ? "border-white z-30 ring-2 ring-white/10 shadow-2xl bg-white/10" : "border-transparent opacity-80 hover:opacity-100"} ${item.type === "audio" ? "bg-blue-600/50 text-blue-50" : item.type === "image" ? "bg-purple-600/50 text-purple-50" : item.type === "caption" ? "bg-yellow-600/50 text-yellow-50" : (item.type as string) === "effect" ? "bg-green-600/50 text-green-50" : "bg-slate-600/50 text-slate-50"}`}
                style={{
                  left: `${item.start * PIXELS_PER_SECOND}px`,
                  width: `${(item.end - item.start) * PIXELS_PER_SECOND}px`,
                  cursor:
                    activeInteraction === "move" && isSelected
                      ? "grabbing"
                      : "grab",
                }}
              >
                {isSelected && (
                  <>
                    <div
                      className="absolute left-0 top-0 bottom-0 w-3 -left-1 cursor-ew-resize z-50 flex items-center justify-start pl-1"
                      onMouseDown={(e) =>
                        onInteractionStart(e, item.id, "resize-start")
                      }
                    >
                      <div className="w-1 h-3 bg-white rounded-full opacity-50" />
                    </div>
                    <div
                      className="absolute right-0 top-0 bottom-0 w-3 -right-1 cursor-ew-resize z-50 flex items-center justify-end pr-1"
                      onMouseDown={(e) =>
                        onInteractionStart(e, item.id, "resize-end")
                      }
                    >
                      <div className="w-1 h-3 bg-white rounded-full opacity-50" />
                    </div>
                  </>
                )}
                <div className="w-0.5 h-3 bg-white/30 rounded-full mx-2 flex-shrink-0" />
                <span className="text-[8px] font-bold truncate pointer-events-none pr-3">
                  {item.name || item.text}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="h-64 border-t border-slate-800 bg-slate-900 flex flex-col overflow-hidden shadow-2xl z-40 text-white shrink-0">
      <div className="h-8 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-3 py-1 shrink-0">
        <div className="flex items-center gap-4">
          <IconButton icon={Scissors} title="Cắt clip" />
          {selectedIds.length > 0 && (
            <IconButton
              icon={Trash2}
              variant="danger"
              title="Xóa đã chọn"
              onClick={onRemoveSelected}
            />
          )}
          <div className="flex items-center gap-2 px-3 py-0.5 bg-slate-950 rounded-full border border-slate-800 font-mono font-black text-pink-500 tracking-tighter text-[10px]">
            <Clock size={12} /> 00:{currentTime.toFixed(0).padStart(2, "0")}s
          </div>
        </div>
        <div className="opacity-40 text-[7px] font-mono tracking-widest uppercase">
          Kéo chuột để chọn nhiều
        </div>
      </div>
      <div
        ref={tracksContainerRef}
        className="flex-1 overflow-auto custom-scrollbar bg-slate-950/20 relative"
        onMouseDown={onTimelineMouseDown}
        onClick={(e) => {
          if (!e.ctrlKey && !e.metaKey) setSelectedIds([]);
        }}
      >
        <div
          className="relative min-w-[2000px] h-full"
          data-timeline-area="true"
        >
          {/* Ruler */}
          <div
            className="h-6 flex border-b border-slate-800/60 bg-slate-900 sticky top-0 z-30 shadow-sm cursor-crosshair"
            onMouseDown={onRulerMouseDown}
          >
            <div className="w-32 flex-shrink-0 bg-slate-900 border-r border-slate-800 flex items-center justify-center pointer-events-none">
              <Layers size={12} className="text-slate-700" />
            </div>
            {Array.from({ length: 41 }).map((_, i) => (
              <div
                key={`tick-${i}`}
                className="flex-1 border-r border-slate-800/30 text-[8px] text-slate-600 pl-1.5 pt-1.5 font-mono select-none opacity-60"
              >
                {(i * 5).toString().padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {/* Playhead */}
          <div
            ref={playheadRef}
            className="absolute top-0 bottom-0 w-[1px] bg-pink-500 z-50 pointer-events-none shadow-[0_0_10px_rgba(236,72,153,0.5)]"
            style={{
              left: "0px",
              transform: `translateX(${TRACK_HEADER_WIDTH + currentTime * PIXELS_PER_SECOND}px)`,
              willChange: "transform",
            }}
          >
            <div
              className="w-3 h-4 bg-pink-500 absolute -top-0 -left-[5.5px] rounded-b shadow-2xl flex items-center justify-center cursor-ew-resize pointer-events-auto"
              onMouseDown={onRulerMouseDown}
            >
              <div className="w-[1px] h-2 bg-white/40" />
            </div>
          </div>

          {/* Selection box */}
          {selectionBox && (
            <div
              className="absolute z-[100] bg-blue-500/20 border border-blue-500 pointer-events-none"
              style={{
                left: Math.min(selectionBox.x1, selectionBox.x2),
                top: Math.min(selectionBox.y1, selectionBox.y2),
                width: Math.abs(selectionBox.x2 - selectionBox.x1),
                height: Math.abs(selectionBox.y2 - selectionBox.y1),
              }}
            />
          )}

          {/* Tracks */}
          {renderLayerTrack(
            (el) => el.type === "image",
            "Hình ảnh",
            ImageIcon,
            "bg-purple-600",
            "image",
            null,
          )}
          {renderLayerTrack(
            (el) => el.type === "effect",
            "Hiệu ứng",
            Stars,
            "bg-green-600",
            "effect",
            null,
          )}
          {renderLayerTrack(
            (el) => el.type === "audio" && el.subType === "voice",
            "Giọng đọc",
            Volume2,
            "bg-blue-600",
            "audio",
            "voice",
          )}
          {renderLayerTrack(
            (el) => el.type === "audio" && el.subType === "bgm",
            "Nhạc nền",
            ListMusic,
            "bg-indigo-600",
            "audio",
            "bgm",
          )}
          {renderLayerTrack(
            (el) => el.type === "caption",
            "Phụ đề",
            MessageSquare,
            "bg-yellow-600",
            "caption",
            null,
          )}
        </div>
      </div>
    </div>
  );
};

export default Timeline;
