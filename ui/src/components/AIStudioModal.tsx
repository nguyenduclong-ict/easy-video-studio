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
import type { Project } from "../types/index";

interface AIStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  isAudioSelected: boolean;
  audioGenParams: { voice: string; speed: string; pitch: number };
  setAudioGenParams: (v: any) => void;
  captionParams: { language: string };
  setCaptionParams: (v: any) => void;
  aiGenConfig: { targetDuration: number };
  setAiGenConfig: (updater: (prev: any) => any) => void;
  onAITask: (task: string) => void;
}

const AIStudioModal: React.FC<AIStudioModalProps> = ({
  isOpen,
  onClose,
  project,
  isAudioSelected,
  audioGenParams,
  setAudioGenParams,
  captionParams,
  setCaptionParams,
  aiGenConfig,
  setAiGenConfig,
  onAITask,
}) => {
  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title="AI Studio"
      icon={Sparkles}
      width="w-[340px]"
    >
      <div className="space-y-2 pr-1 text-white">
        {project.sourceVideo && (
          <button
            onClick={() => onAITask("extract")}
            className="w-full group p-2.5 rounded-xl bg-slate-800/40 border border-slate-700/50 hover:bg-blue-500/10 transition-all flex items-center gap-3 text-left shadow-sm"
          >
            <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl group-hover:bg-blue-600 text-slate-400 group-hover:text-white transition-colors">
              <FileAudio size={14} />
            </div>
            <div className="flex-1 overflow-hidden">
              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200">
                Tách nội dung
              </p>
            </div>
            <ChevronRight size={12} className="text-slate-700" />
          </button>
        )}

        {isAudioSelected && (
          <div className="p-2.5 rounded-2xl bg-slate-800/40 border border-blue-500/30 space-y-2 border-l-2 border-l-blue-500 shadow-sm animate-in fade-in">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-slate-800 border border-slate-700 rounded-xl text-blue-400">
                <MessageSquare size={14} />
              </div>
              <p className="text-[10px] font-black uppercase tracking-tighter text-slate-200 flex-1">
                Tạo phụ đề
              </p>
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("caption")}
              >
                CHẠY
              </Button>
            </div>
            <Select
              label="Ngôn ngữ audio"
              value={captionParams.language}
              onChange={(e) =>
                setCaptionParams({
                  ...captionParams,
                  language: e.target.value,
                })
              }
              options={[
                { label: "Tiếng Việt (vi-VN)", value: "vi-VN" },
                { label: "Tiếng Anh (en-US)", value: "en-US" },
                { label: "Tiếng Nhật (ja-JP)", value: "ja-JP" },
                { label: "Tiếng Trung (zh-CN)", value: "zh-CN" },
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
              Tìm kiếm ảnh
            </p>
            <Button variant="ai" size="sm" onClick={() => onAITask("image")}>
              CHẠY
            </Button>
          </div>
          <Input
            label="Độ dài video (s)"
            type="number"
            value={aiGenConfig.targetDuration}
            onChange={(e) =>
              setAiGenConfig((prev) => ({
                ...prev,
                targetDuration: parseInt(e.target.value),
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
              Tạo audio
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => onAITask("voice")}
            >
              TẠO
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select
              label="Giọng đọc"
              value={audioGenParams.voice}
              onChange={(e) =>
                setAudioGenParams({
                  ...audioGenParams,
                  voice: e.target.value,
                })
              }
              options={[
                { label: "Hoài Mỹ (Nữ)", value: "vi-VN-HoaiMyNeural" },
                { label: "Nam Minh (Nam)", value: "vi-VN-NamMinhNeural" },
              ]}
            />
            <Select
              label="Tốc độ"
              value={audioGenParams.speed}
              onChange={(e) =>
                setAudioGenParams({
                  ...audioGenParams,
                  speed: e.target.value,
                })
              }
              options={[
                { label: "0.5x", value: "0.5" },
                { label: "0.75x", value: "0.75" },
                { label: "1x (Mặc định)", value: "1" },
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
                setAudioGenParams({
                  ...audioGenParams,
                  pitch: parseInt(e.target.value),
                })
              }
              className="w-full h-1 bg-slate-900 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
          </div>
        </div>
      </div>
    </ModalFrame>
  );
};

export default AIStudioModal;
