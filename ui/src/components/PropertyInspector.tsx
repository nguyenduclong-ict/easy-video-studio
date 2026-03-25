import React from "react";
import {
  Image as ImageIcon,
  Layers,
  MessageSquare,
  MousePointer2,
  Music,
  Settings,
  Stars,
  Trash2,
  Wind,
} from "lucide-react";
import Button from "../atoms/Button";
import Input from "../atoms/Input";
import Select from "../atoms/Select";
import SectionHeader from "../atoms/SectionHeader";
import type { ProjectElement } from "../types/index";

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
  return (
    <div className="w-64 bg-slate-900/40 flex flex-col shadow-2xl shrink-0">
      <SectionHeader
        icon={Settings}
        title={selectedIds.length > 1 ? `Thuộc tính (${selectedIds.length})` : "Thuộc tính"}
      />
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2 text-white">
        {selectedIds.length > 0 ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2">
            <div className="bg-slate-900 p-2 rounded-xl border border-slate-800 shadow-xl space-y-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-slate-800 rounded-lg ring-1 ring-white/5">
                  {selectedIds.length === 1 ? (
                    selectedElementData?.type === "audio" ? (
                      <Music size={18} className="text-blue-400" />
                    ) : selectedElementData?.type === "image" ? (
                      <ImageIcon size={18} className="text-purple-400" />
                    ) : selectedElementData?.type === "caption" ? (
                      <MessageSquare size={18} className="text-yellow-400" />
                    ) : (
                      <Stars size={18} className="text-green-400" />
                    )
                  ) : (
                    <Layers size={18} className="text-blue-400" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[10px] font-black truncate uppercase tracking-tighter">
                    {selectedIds.length === 1
                      ? selectedElementData?.name || selectedElementData?.type
                      : "Nhiều đối tượng"}
                  </p>
                  <span className="text-[7px] text-slate-500 font-mono italic">
                    {selectedIds.length === 1
                      ? `ID: ${selectedElementData?.id}`
                      : `${selectedIds.length} item đã chọn`}
                  </span>
                </div>
              </div>
            </div>
            {selectedIds.length === 1 && (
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
                {(selectedElementData?.type === "audio" ||
                  selectedElementData?.type === "video") && (
                  <div className="grid grid-cols-2 gap-2">
                    <Input
                      label="Source Start (s)"
                      type="number"
                      step="0.1"
                      value={(selectedElementData?.sourceStart ?? 0).toFixed(1)}
                      onChange={(e) =>
                        onUpdateElement(selectedElementData!.id, {
                          sourceStart: parseFloat(e.target.value),
                        })
                      }
                    />
                    <Input
                      label="Source End (s)"
                      type="number"
                      step="0.1"
                      value={(selectedElementData?.sourceEnd ?? 0).toFixed(1)}
                      onChange={(e) =>
                        onUpdateElement(selectedElementData!.id, {
                          sourceEnd: parseFloat(e.target.value),
                        })
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {isVisualSelected && (
              <div className="space-y-4 animate-in fade-in">
                <div className="space-y-2 p-2 bg-slate-900/50 rounded-xl border border-slate-800 shadow-inner">
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <Stars size={10} className="text-purple-400" />
                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">
                      Hiệu ứng video
                    </span>
                  </div>
                  <Select
                    value={
                      selectedElements.every((el) => el.fx === selectedElements[0].fx)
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
                </div>
                <div className="space-y-2 p-2 bg-slate-900/50 rounded-xl border border-slate-800 shadow-inner">
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <Wind size={10} className="text-blue-400" />
                    <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest">
                      Chuyển cảnh
                    </span>
                  </div>
                  <Select
                    label="Cơ chế"
                    value={
                      selectedElements.every(
                        (el) => el.transitionType === selectedElements[0].transitionType,
                      )
                        ? selectedElements[0].transitionType
                        : "none"
                    }
                    onChange={(e) => onBulkUpdate({ transitionType: e.target.value })}
                    options={[
                      { label: "Không chuyển cảnh", value: "none" },
                      { label: "Chồng mờ vào", value: "crossfadein" },
                      { label: "Chồng mờ ra", value: "crossfadeout" },
                      { label: "Mờ dần vào", value: "fadein" },
                      { label: "Mờ dần ra", value: "fadeout" },
                    ]}
                  />
                  {selectedElements[0].transitionType !== "none" && (
                    <Input
                      label="Thời lượng (giây)"
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={selectedElements[0].transitionDuration || 1.0}
                      onChange={(e) =>
                        onBulkUpdate({
                          transitionDuration: parseFloat(e.target.value),
                        })
                      }
                    />
                  )}
                </div>
              </div>
            )}

            {areSelectedSameType && (
              <div className="space-y-4">
                {selectedElements[0]?.type === "audio" && (
                  <div className="space-y-2 p-2 bg-slate-900/50 rounded-xl border border-slate-800 shadow-inner">
                    <div className="flex justify-between items-center text-[8px] font-black text-slate-400 uppercase">
                      <span>Âm lượng</span>
                      <span className="text-pink-500 text-[10px] font-mono">
                        {selectedElements[0]?.volume}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={selectedElements[0]?.volume}
                      onChange={(e) =>
                        onBulkUpdate({
                          volume: parseInt(e.target.value, 10),
                        })
                      }
                      className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-pink-500"
                    />
                  </div>
                )}
                {selectedElements[0]?.type === "caption" && (
                  <div className="space-y-1">
                    <label className="text-[8px] text-slate-600 font-black uppercase tracking-widest ml-1">
                      Nội dung phụ đề
                    </label>
                    <textarea
                      value={
                        selectedElements.every((el) => el.text === selectedElements[0].text)
                          ? selectedElements[0].text
                          : ""
                      }
                      onChange={(e) => onBulkUpdate({ text: e.target.value })}
                      placeholder="..."
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl p-2 text-[10px] outline-none font-mono h-32 shadow-inner leading-relaxed"
                    />
                  </div>
                )}
              </div>
            )}
            <Button variant="danger" size="md" className="w-full mt-2" onClick={onRemoveSelected}>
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
