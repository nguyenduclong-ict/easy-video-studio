import React from "react";
import {
  ChevronRight,
  FileAudio,
  Image as ImageIcon,
  MessageSquare,
  Mic2,
  Music,
  Sparkles,
} from "lucide-react";
import Button from "../atoms/Button";
import Input from "../atoms/Input";
import ModalFrame from "../atoms/ModalFrame";
import Select from "../atoms/Select";
import type { AISuggestion } from "../types";

interface AIStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  isAudioSelected: boolean;
  audioGenParams: { voice: string; speed: string; pitch: number };
  setAudioGenParams: React.Dispatch<
    React.SetStateAction<{ voice: string; speed: string; pitch: number }>
  >;
  captionParams: { language: string; model: string };
  setCaptionParams: React.Dispatch<
    React.SetStateAction<{ language: string; model: string }>
  >;
  aiGenConfig: { targetDuration: number };
  setAiGenConfig: React.Dispatch<React.SetStateAction<{ targetDuration: number }>>;
  onAITask: (task: "extract" | "caption" | "image" | "audio" | "voice") => void;
  suggestions: AISuggestion[];
  reviewTask: "image" | "audio" | null;
  onSuggestionStatusChange: (
    suggestionId: string,
    status: "accepted" | "rejected",
  ) => void;
  onAcceptAllSuggestions: () => void;
  onRejectAllSuggestions: () => void;
  onImportSuggestions: () => void;
  aiTaskError: string | null;
}

const AIStudioModal: React.FC<AIStudioModalProps> = ({
  isOpen,
  onClose,
  isAudioSelected,
  audioGenParams,
  setAudioGenParams,
  captionParams,
  setCaptionParams,
  aiGenConfig,
  setAiGenConfig,
  onAITask,
  suggestions,
  reviewTask,
  onSuggestionStatusChange,
  onAcceptAllSuggestions,
  onRejectAllSuggestions,
  onImportSuggestions,
  aiTaskError,
}) => {
  const isReviewMode = reviewTask !== null;
  const validSuggestions = suggestions.filter((item) => item.status !== "invalid");
  const acceptedSuggestions = validSuggestions.filter(
    (item) => item.status === "accepted",
  );

  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title="AI Studio"
      icon={Sparkles}
      width="w-[420px]"
    >
      {isReviewMode ? (
        <div className="space-y-3 text-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Duyệt gợi ý {reviewTask === "image" ? "hình ảnh" : "nhạc"}
              </p>
              <p className="text-[10px] text-slate-500">
                Chọn các mục muốn nhập vào dự án.
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" onClick={onAcceptAllSuggestions}>
                Chấp nhận tất cả
              </Button>
              <Button variant="secondary" size="sm" onClick={onRejectAllSuggestions}>
                Từ chối tất cả
              </Button>
            </div>
          </div>
          <div className="max-h-[420px] overflow-y-auto custom-scrollbar space-y-2 pr-1">
            {suggestions.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 space-y-2 ${
                  item.status === "invalid"
                    ? "border-red-500/30 bg-red-500/5"
                    : "border-slate-800 bg-slate-950/60"
                }`}
              >
                <div className="flex items-start gap-3">
                  {item.kind === "image" && item.thumbnailUrl ? (
                    <img
                      src={item.thumbnailUrl}
                      alt={item.title}
                      className="w-16 h-16 rounded-xl object-cover border border-slate-800"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center">
                      {item.kind === "image" ? (
                        <ImageIcon size={20} className="text-slate-500" />
                      ) : (
                        <Music size={20} className="text-slate-500" />
                      )}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-black text-slate-100 truncate">
                        {item.title}
                      </p>
                      <span className="text-[8px] uppercase text-slate-500 shrink-0">
                        {item.suggestedStart.toFixed(1)}s - {item.suggestedEnd.toFixed(1)}s
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      {item.reason}
                    </p>
                    {item.status === "invalid" ? (
                      <p className="text-[10px] text-red-300">
                        {item.validationError ?? "Không thể dùng gợi ý này"}
                      </p>
                    ) : (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[10px] text-blue-400 truncate block"
                      >
                        {item.url}
                      </a>
                    )}
                  </div>
                </div>
                {item.status !== "invalid" && (
                  <div className="flex gap-2">
                    <Button
                      variant={item.status === "accepted" ? "primary" : "secondary"}
                      size="sm"
                      onClick={() => onSuggestionStatusChange(item.id, "accepted")}
                    >
                      Chấp nhận
                    </Button>
                    <Button
                      variant={item.status === "rejected" ? "danger" : "secondary"}
                      size="sm"
                      onClick={() => onSuggestionStatusChange(item.id, "rejected")}
                    >
                      Từ chối
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-slate-800">
            <span className="text-[10px] text-slate-500">
              {acceptedSuggestions.length} đã chọn / {validSuggestions.length} hợp lệ
            </span>
            <Button
              variant="primary"
              size="md"
              onClick={onImportSuggestions}
              disabled={acceptedSuggestions.length === 0}
            >
              Nhập mục đã chọn
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-2 pr-1 text-white">
          {aiTaskError && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
              {aiTaskError}
            </div>
          )}

          <button
            onClick={() => onAITask("extract")}
            className="w-full group p-2.5 rounded-xl bg-slate-800/40 border border-slate-700/50 hover:bg-blue-500/10 transition-all flex items-center gap-3 text-left shadow-sm"
          >
            <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl group-hover:bg-blue-600 text-slate-400 group-hover:text-white transition-colors">
              <FileAudio size={14} />
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200">
                Chọn file và tách kịch bản
              </p>
            </div>
            <ChevronRight size={12} className="text-slate-700" />
          </button>
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-2.5">
            <Select
              label="Model STT"
              value={captionParams.model}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  model: e.target.value,
                }))
              }
              options={[
                { label: "tiny", value: "tiny" },
                { label: "base", value: "base" },
                { label: "small", value: "small" },
                { label: "medium", value: "medium" },
                { label: "large", value: "large" },
              ]}
            />
          </div>

          {isAudioSelected && (
            <div className="p-2.5 rounded-2xl bg-slate-800/40 border border-blue-500/30 space-y-2 border-l-2 border-l-blue-500 shadow-sm">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl text-blue-400">
                  <MessageSquare size={14} />
                </div>
                <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200 flex-1">
                  Tạo phụ đề
                </p>
                <Button variant="primary" size="sm" onClick={() => onAITask("caption")}>
                  Chạy
                </Button>
              </div>
              <Select
                label="Ngôn ngữ audio"
                value={captionParams.language}
                onChange={(e) =>
                  setCaptionParams((prev) => ({
                    ...prev,
                    language: e.target.value,
                  }))
                }
                options={[
                  { label: "Tiếng Việt (vi-VN)", value: "vi-VN" },
                  { label: "English (en-US)", value: "en-US" },
                  { label: "Japanese (ja-JP)", value: "ja-JP" },
                  { label: "Chinese (zh-CN)", value: "zh-CN" },
                ]}
              />
            </div>
          )}

          <div className="p-2.5 rounded-2xl bg-slate-800/40 border border-slate-700/50 space-y-2 border-l-2 border-l-purple-500/50">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl text-purple-400">
                <ImageIcon size={14} />
              </div>
              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200 flex-1">
                Tìm hình ảnh
              </p>
              <Button variant="ai" size="sm" onClick={() => onAITask("image")}>
                Chạy
              </Button>
            </div>
            <Input
              label="Thời lượng mục tiêu (s)"
              type="number"
              min={1}
              value={aiGenConfig.targetDuration}
              onChange={(e) =>
                setAiGenConfig((prev) => ({
                  ...prev,
                  targetDuration: Number.parseInt(e.target.value || "0", 10) || 0,
                }))
              }
            />
          </div>

          <button
            onClick={() => onAITask("audio")}
            className="w-full group p-2.5 rounded-xl bg-slate-800/40 border border-slate-700/50 hover:bg-pink-500/10 transition-all flex items-center gap-3 text-left shadow-sm"
          >
            <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl group-hover:bg-pink-600 text-slate-400 group-hover:text-white transition-colors">
              <Music size={14} />
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200">
                Tìm nhạc nền
              </p>
            </div>
            <ChevronRight size={12} className="text-slate-700" />
          </button>

          <div className="p-2.5 rounded-2xl bg-slate-800/40 border border-slate-700/50 space-y-2 border-l-2 border-l-green-500/50 shadow-sm">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl text-green-400">
                <Mic2 size={14} />
              </div>
              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200 flex-1">
                Tạo giọng đọc
              </p>
              <Button variant="primary" size="sm" onClick={() => onAITask("voice")}>
                Tạo
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select
                label="Giọng đọc"
                value={audioGenParams.voice}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    voice: e.target.value,
                  }))
                }
                options={[
                  { label: "Hoài My (Nữ)", value: "vi-VN-HoaiMyNeural" },
                  { label: "Nam Minh (Nam)", value: "vi-VN-NamMinhNeural" },
                ]}
              />
              <Select
                label="Tốc độ"
                value={audioGenParams.speed}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    speed: e.target.value,
                  }))
                }
                options={[
                  { label: "0.5x", value: "0.5" },
                  { label: "0.75x", value: "0.75" },
                  { label: "1x", value: "1" },
                  { label: "1.5x", value: "1.5" },
                  { label: "2x", value: "2" },
                ]}
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex justify-between items-center text-[8px] font-black text-slate-500 uppercase">
                <span>Pitch</span>
                <span>{audioGenParams.pitch}</span>
              </div>
              <input
                type="range"
                min="-10"
                max="10"
                step="1"
                value={audioGenParams.pitch}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    pitch: Number.parseInt(e.target.value, 10),
                  }))
                }
                className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-blue-500"
              />
            </div>
          </div>
        </div>
      )}
    </ModalFrame>
  );
};

export default AIStudioModal;
