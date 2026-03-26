import {
  FileAudio,
  Image as ImageIcon,
  MessageSquare,
  Mic2,
  Music,
  Sparkles,
} from "lucide-react";
import { Button, Input, ModalFrame, Select } from "../atoms";
import { PromptSection, ReviewToolbar, SuggestionCard } from "../molecules";
import type { AISuggestion } from "../../types";
import type { AiFeature } from "../../hooks/appShared";

interface AIStudioModalProps {
  activeFeature: AiFeature | null;
  onClose: () => void;
  isAudioSelected: boolean;
  isProcessingAI: boolean;
  audioGenParams: { voice: string; speed: string; pitch: number };
  setAudioGenParams: React.Dispatch<
    React.SetStateAction<{ voice: string; speed: string; pitch: number }>
  >;
  captionParams: { language: string; model: string };
  setCaptionParams: React.Dispatch<
    React.SetStateAction<{ language: string; model: string }>
  >;
  aiGenConfig: { targetDuration: number };
  setAiGenConfig: React.Dispatch<
    React.SetStateAction<{ targetDuration: number }>
  >;
  onAITask: (task: AiFeature) => void;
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

const sttModelOptions = [
  { label: "tiny", value: "tiny" },
  { label: "base", value: "base" },
  { label: "small", value: "small" },
  { label: "medium", value: "medium" },
  { label: "large", value: "large" },
];

const featureMeta: Record<
  AiFeature,
  {
    icon: typeof Sparkles;
    title: string;
    width: string;
  }
> = {
  extract: { icon: FileAudio, title: "Tách kịch bản", width: "w-[360px]" },
  caption: { icon: MessageSquare, title: "Tạo phụ đề", width: "w-[380px]" },
  image: { icon: ImageIcon, title: "Tìm hình ảnh", width: "w-[420px]" },
  audio: { icon: Music, title: "Tìm nhạc nền", width: "w-[420px]" },
  voice: { icon: Mic2, title: "Tạo giọng đọc", width: "w-[420px]" },
};

const AIStudioModal: React.FC<AIStudioModalProps> = ({
  activeFeature,
  onClose,
  isAudioSelected,
  isProcessingAI,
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
  const feature = activeFeature;
  const isOpen = feature !== null;
  const meta = feature ? featureMeta[feature] : null;
  const isReviewMode =
    feature !== null &&
    (reviewTask === feature || (feature === "audio" && reviewTask === "audio"));
  const validSuggestions = suggestions.filter(
    (item) => item.status !== "invalid",
  );
  const acceptedSuggestions = validSuggestions.filter(
    (item) => item.status === "accepted",
  );

  if (!feature || !meta) {
    return null;
  }

  const renderReview = () => (
    <div className="space-y-3 text-white">
      <ReviewToolbar
        reviewTask={reviewTask!}
        onAcceptAll={onAcceptAllSuggestions}
        onRejectAll={onRejectAllSuggestions}
      />
      <div className="max-h-[420px] overflow-y-auto custom-scrollbar space-y-2 pr-1">
        {suggestions.map((item) => (
          <SuggestionCard
            key={item.id}
            item={item}
            onStatusChange={onSuggestionStatusChange}
          />
        ))}
      </div>
      <div className="flex items-center justify-between pt-2 border-t border-slate-800">
        <span className="text-[10px] text-slate-500">
          {acceptedSuggestions.length} đã chọn / {validSuggestions.length} hợp
          lệ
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
  );

  const renderContent = () => {
    if (isReviewMode) {
      return renderReview();
    }

    if (feature === "audio") {
      return (
        <div className="space-y-3 text-white">
          {aiTaskError ? (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
              {aiTaskError}
            </div>
          ) : null}
          <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 px-3 py-4 text-[11px] text-slate-300">
            {isProcessingAI
              ? "AI đang tìm nhạc nền phù hợp..."
              : "Đang chuẩn bị danh sách nhạc nền phù hợp."}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-3 text-white">
        {aiTaskError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
            {aiTaskError}
          </div>
        ) : null}

        {feature === "extract" ? (
          <PromptSection
            accentClass="border-l-blue-500 shadow-sm border-blue-500/30"
            title="Tách kịch bản"
            icon={<FileAudio size={14} className="text-blue-400" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("extract")}
              >
                Chạy
              </Button>
            }
          >
            <Select
              label="Model STT"
              value={captionParams.model}
              onChange={(e) =>
                setCaptionParams((prev) => ({ ...prev, model: e.target.value }))
              }
              options={sttModelOptions}
            />
          </PromptSection>
        ) : null}

        {feature === "caption" ? (
          <PromptSection
            accentClass="border-l-blue-500 shadow-sm border-blue-500/30"
            title="Tạo phụ đề"
            icon={<MessageSquare size={14} className="text-blue-400" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("caption")}
                disabled={!isAudioSelected}
              >
                Chạy
              </Button>
            }
          >
            {!isAudioSelected ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-200">
                Chọn đúng 1 audio clip để tạo phụ đề.
              </div>
            ) : null}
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
            <Select
              label="Model STT"
              value={captionParams.model}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  model: e.target.value,
                }))
              }
              options={sttModelOptions}
            />
          </PromptSection>
        ) : null}

        {feature === "image" ? (
          <PromptSection
            accentClass="border-l-purple-500/50"
            title="Tìm hình ảnh"
            icon={<ImageIcon size={14} className="text-purple-400" />}
            action={
              <Button variant="ai" size="sm" onClick={() => onAITask("image")}>
                Chạy
              </Button>
            }
          >
            <Input
              label="Thời lượng mục tiêu (s)"
              type="number"
              min={1}
              value={aiGenConfig.targetDuration}
              onChange={(e) =>
                setAiGenConfig((prev) => ({
                  ...prev,
                  targetDuration:
                    Number.parseInt(e.target.value || "0", 10) || 0,
                }))
              }
            />
          </PromptSection>
        ) : null}

        {feature === "voice" ? (
          <PromptSection
            accentClass="border-l-green-500/50 shadow-sm"
            title="Tạo giọng đọc"
            icon={<Mic2 size={14} className="text-green-400" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("voice")}
              >
                Tạo
              </Button>
            }
          >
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
          </PromptSection>
        ) : null}
      </div>
    );
  };

  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title={meta.title}
      icon={meta.icon}
      width={meta.width}
    >
      {renderContent()}
    </ModalFrame>
  );
};

export default AIStudioModal;
