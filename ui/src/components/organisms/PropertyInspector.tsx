import { useEffect, useRef, useState } from "react";
import { MousePointer2, Settings, Stars, Trash2, Wind } from "lucide-react";
import { Button, Input, SectionHeader, Select } from "../atoms";
import {
  ElementSummaryCard,
  PropertySection,
  TrimControl,
  VolumeControl,
} from "../molecules";
import type { ProjectElement } from "../../types";

const MIN_TRIM_WINDOW = 0.2;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getTrimWindow(element: ProjectElement | undefined) {
  const timelineDuration =
    element && Number.isFinite(element.end - element.start)
      ? Math.max(MIN_TRIM_WINDOW, element.end - element.start)
      : MIN_TRIM_WINDOW;
  const originalDuration =
    typeof element?.originalDuration === "number" &&
    Number.isFinite(element.originalDuration)
      ? element.originalDuration
      : null;
  const trimStart =
    typeof element?.trimStart === "number" && Number.isFinite(element.trimStart)
      ? element.trimStart
      : 0;
  const trimEnd =
    typeof element?.trimEnd === "number" && Number.isFinite(element.trimEnd)
      ? element.trimEnd
      : trimStart + timelineDuration;
  const sliderMax =
    originalDuration && originalDuration > 0
      ? Math.max(originalDuration, MIN_TRIM_WINDOW)
      : Math.max(trimEnd, timelineDuration, MIN_TRIM_WINDOW);
  return { trimStart, trimEnd, sliderMax };
}

interface PropertyInspectorProps {
  selectedIds: string[];
  selectedElements: ProjectElement[];
  selectedElementData: ProjectElement | undefined;
  draftElement: ProjectElement | null;
  areSelectedSameType: boolean;
  isVisualSelected: boolean;
  onUpdateElement: (id: string, updates: Partial<ProjectElement>) => void;
  onBulkUpdate: (updates: Partial<ProjectElement>) => void;
  onRemoveSelected: () => void;
}

const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  selectedIds,
  selectedElements,
  selectedElementData,
  areSelectedSameType,
  isVisualSelected,
  onUpdateElement,
  onBulkUpdate,
  onRemoveSelected,
}) => {
  const trimWindow = getTrimWindow(selectedElementData);
  const [trimDraft, setTrimDraft] = useState<{
    elementId: string;
    trimStart: number;
    trimEnd: number;
  } | null>(null);
  const trimCommitTimerRef = useRef<number | null>(null);
  const activeTrimWindow =
    trimDraft && trimDraft.elementId === selectedElementData?.id
      ? {
          ...trimWindow,
          trimStart: trimDraft.trimStart,
          trimEnd: trimDraft.trimEnd,
        }
      : trimWindow;
  const trimStartPercent =
    (activeTrimWindow.trimStart / activeTrimWindow.sliderMax) * 100;
  const trimEndPercent =
    (activeTrimWindow.trimEnd / activeTrimWindow.sliderMax) * 100;
  const isMuted =
    selectedElements.length > 0 &&
    selectedElements.every((element) => Boolean(element.config?.mute)) &&
    Boolean(selectedElements[0]?.config?.mute);

  useEffect(() => {
    return () => {
      if (trimCommitTimerRef.current) {
        window.clearTimeout(trimCommitTimerRef.current);
      }
    };
  }, []);

  function getClampedTrimWindow(nextTrimStart: number, nextTrimEnd: number) {
    const sliderMax = Math.max(
      activeTrimWindow.sliderMax,
      nextTrimEnd,
      nextTrimStart + MIN_TRIM_WINDOW,
    );
    const clampedStart = clamp(
      nextTrimStart,
      0,
      Math.max(0, sliderMax - MIN_TRIM_WINDOW),
    );
    const clampedEnd = clamp(
      nextTrimEnd,
      clampedStart + MIN_TRIM_WINDOW,
      sliderMax,
    );
    return { trimStart: clampedStart, trimEnd: clampedEnd };
  }

  function commitTrimWindow(nextTrimStart: number, nextTrimEnd: number) {
    if (!selectedElementData) return;
    onUpdateElement(
      selectedElementData.id,
      getClampedTrimWindow(nextTrimStart, nextTrimEnd),
    );
  }

  function scheduleTrimCommit(nextTrimStart: number, nextTrimEnd: number) {
    if (trimCommitTimerRef.current) {
      window.clearTimeout(trimCommitTimerRef.current);
    }
    trimCommitTimerRef.current = window.setTimeout(() => {
      commitTrimWindow(nextTrimStart, nextTrimEnd);
      trimCommitTimerRef.current = null;
    }, 180);
  }

  function updateTrimWindow(
    nextTrimStart: number,
    nextTrimEnd: number,
    options?: { immediate?: boolean; deferCommit?: boolean },
  ) {
    if (!selectedElementData) return;
    const nextWindow = getClampedTrimWindow(nextTrimStart, nextTrimEnd);
    setTrimDraft({ elementId: selectedElementData.id, ...nextWindow });
    if (options?.deferCommit) return;
    if (options?.immediate) {
      if (trimCommitTimerRef.current) {
        window.clearTimeout(trimCommitTimerRef.current);
        trimCommitTimerRef.current = null;
      }
      commitTrimWindow(nextWindow.trimStart, nextWindow.trimEnd);
      return;
    }
    scheduleTrimCommit(nextWindow.trimStart, nextWindow.trimEnd);
  }

  return (
    <div className="w-64 bg-slate-900/40 flex flex-col shadow-2xl shrink-0">
      <SectionHeader
        icon={Settings}
        title={
          selectedIds.length > 1
            ? `Thuộc tính (${selectedIds.length})`
            : "Thuộc tính"
        }
      />
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2 text-white">
        {selectedIds.length > 0 ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2">
            <ElementSummaryCard
              selectedCount={selectedIds.length}
              selectedElement={selectedElementData}
            />
            {selectedIds.length === 1 ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label="Bắt đầu (s)"
                    type="number"
                    step="0.1"
                    value={selectedElementData?.start.toFixed(1)}
                    onChange={(e) =>
                      onUpdateElement(selectedElementData!.id, {
                        start: parseFloat(e.target.value),
                      })
                    }
                  />
                  <Input
                    label="Kết thúc (s)"
                    type="number"
                    step="0.1"
                    value={selectedElementData?.end.toFixed(1)}
                    onChange={(e) =>
                      onUpdateElement(selectedElementData!.id, {
                        end: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
                {selectedElementData?.type === "audio" ||
                selectedElementData?.type === "video" ? (
                  <TrimControl
                    trimStart={activeTrimWindow.trimStart}
                    trimEnd={activeTrimWindow.trimEnd}
                    sliderMax={trimWindow.sliderMax}
                    trimStartPercent={trimStartPercent}
                    trimEndPercent={trimEndPercent}
                    onChange={updateTrimWindow}
                  />
                ) : null}
              </div>
            ) : null}

            {isVisualSelected ? (
              <div className="space-y-4 animate-in fade-in">
                <PropertySection title="Hiệu ứng video">
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <Stars size={10} className="text-purple-400" />
                  </div>
                  <Select
                    value={
                      selectedElements.every(
                        (el) => el.fx === selectedElements[0].fx,
                      )
                        ? selectedElements[0].fx
                        : "none"
                    }
                    onChange={(e) => onBulkUpdate({ fx: e.target.value })}
                    options={[
                      { label: "Không hiệu ứng", value: "none" },
                      { label: "Trắng đen (B&W)", value: "blackwhite" },
                      { label: "Đảo màu (Invert)", value: "invert" },
                      { label: "Gương dọc (Mirror X)", value: "mirror_x" },
                      { label: "Gương ngang (Mirror Y)", value: "mirror_y" },
                      { label: "Gamma (1.5)", value: "gamma" },
                      { label: "Painting Style", value: "painting" },
                      { label: "Nhiễu hạt (Noise)", value: "noise" },
                    ]}
                  />
                </PropertySection>
                <PropertySection title="Chuyển cảnh">
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <Wind size={10} className="text-blue-400" />
                  </div>
                  <Select
                    label="Cơ chế"
                    value={
                      selectedElements.every(
                        (el) =>
                          el.transitionType ===
                          selectedElements[0].transitionType,
                      )
                        ? selectedElements[0].transitionType
                        : "none"
                    }
                    onChange={(e) =>
                      onBulkUpdate({ transitionType: e.target.value })
                    }
                    options={[
                      { label: "Không chuyển cảnh", value: "none" },
                      { label: "Chồng mờ vào", value: "crossfadein" },
                      { label: "Chồng mờ ra", value: "crossfadeout" },
                      { label: "Mờ dần vào", value: "fadein" },
                      { label: "Mờ dần ra", value: "fadeout" },
                    ]}
                  />
                  {selectedElements[0].transitionType !== "none" ? (
                    <Input
                      label="Thời lượng (giây)"
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={selectedElements[0].transitionDuration || 1}
                      onChange={(e) =>
                        onBulkUpdate({
                          transitionDuration: parseFloat(e.target.value),
                        })
                      }
                    />
                  ) : null}
                </PropertySection>
              </div>
            ) : null}

            {areSelectedSameType ? (
              <div className="space-y-4">
                {selectedElements[0]?.type === "audio" ? (
                  <VolumeControl
                    value={selectedElements[0]?.volume ?? 0}
                    muted={isMuted}
                    onToggleMute={() =>
                      onBulkUpdate({ config: { mute: !isMuted } })
                    }
                    onChange={(value) => onBulkUpdate({ volume: value })}
                  />
                ) : null}
                {selectedElements[0]?.type === "caption" ? (
                  <div className="space-y-1">
                    <label className="text-[8px] text-slate-600 font-black uppercase tracking-widest ml-1">
                      Nội dung phụ đề
                    </label>
                    <textarea
                      value={
                        selectedElements.every(
                          (el) => el.text === selectedElements[0].text,
                        )
                          ? selectedElements[0].text
                          : ""
                      }
                      onChange={(e) => onBulkUpdate({ text: e.target.value })}
                      placeholder="..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-[10px] outline-none font-mono h-32 shadow-inner leading-relaxed"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
            <Button
              variant="danger"
              size="md"
              className="w-full mt-2"
              onClick={onRemoveSelected}
            >
              <Trash2 size={12} /> Xóa đã chọn
            </Button>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center opacity-10 text-center text-white">
            <MousePointer2 size={32} className="mb-4 text-slate-600" />
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-center">
              Chọn phần tử để tùy chỉnh
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PropertyInspector;
