import { useEffect, useState } from "react";
import {
  ClipboardPenLine,
  FileAudio,
  FolderOpen,
  LoaderCircle,
  Image as ImageIcon,
  MessageSquare,
  Mic2,
  Sparkles,
} from "lucide-react";
import { pyApi } from "../../api";
import {
  Button,
  ConfirmDialog,
  DualRangeSlider,
  IconButton,
  Input,
  ModalFrame,
  Select,
} from "../atoms";
import { PromptSection, ReviewToolbar, SuggestionCard } from "../molecules";
import type {
  AICaptionRewriteItem,
  AIImageGenerationItem,
  AISuggestion,
} from "../../types";
import type { AiFeature } from "../../hooks/aiStudio/appShared";
import { toMediaSrc } from "../../utils/media";

type ImageGenerationPhase =
  | "idle"
  | "summarizing"
  | "generating"
  | "cancelling";

interface ImageSummaryFailure {
  index: number;
  error: string;
}

interface AIStudioModalProps {
  activeFeature: AiFeature | null;
  onRequestClose: () => void;
  isAudioSelected: boolean;
  audioGenParams: { voice: string; speed: string; pitch: number };
  setAudioGenParams: React.Dispatch<
    React.SetStateAction<{ voice: string; speed: string; pitch: number }>
  >;
  captionParams: { language: string; model: string };
  setCaptionParams: React.Dispatch<
    React.SetStateAction<{ language: string; model: string }>
  >;
  aiGenConfig: {
    targetDuration: number;
    desiredImageCountEnabled: boolean;
    desiredImageCountMin: number;
    desiredImageCountMax: number;
    imageParallelism: number;
    outputLanguage: string;
  };
  setAiGenConfig: React.Dispatch<
    React.SetStateAction<{
      targetDuration: number;
      desiredImageCountEnabled: boolean;
      desiredImageCountMin: number;
      desiredImageCountMax: number;
      imageParallelism: number;
      outputLanguage: string;
    }>
  >;
  onAITask: (task: AiFeature) => void;
  extractSourcePath: string;
  extractSourceName: string;
  extractStatusMessage: string;
  captionStatusMessage: string;
  isCaptionGenerating: boolean;
  captionRewriteStatusMessage: string;
  isCaptionRewriteRunning: boolean;
  isExtractRunning: boolean;
  isVoiceGenerating: boolean;
  onSelectExtractSource: () => void;
  onCancelExtract: () => void;
  onCancelVoice: () => void;
  imagePromptDraft: string;
  setImagePromptDraft: React.Dispatch<React.SetStateAction<string>>;
  captionRewriteScriptDraft: string;
  setCaptionRewriteScriptDraft: React.Dispatch<React.SetStateAction<string>>;
  captionRewriteSrtDraft: string;
  setCaptionRewriteSrtDraft: React.Dispatch<React.SetStateAction<string>>;
  onRefillCaptionRewriteDrafts: () => void;
  suggestions: AISuggestion[];
  imageGenerationItems: AIImageGenerationItem[];
  imageGenerationJobId: string | null;
  imageGenerationPhase: ImageGenerationPhase;
  summaryFailedItems: ImageSummaryFailure[];
  isImageGenerating: boolean;
  pendingCloseAfterCancel: boolean;
  captionRewriteItems: AICaptionRewriteItem[];
  canRewriteCaptions: boolean;
  reviewTask: "image" | null;
  onSuggestionStatusChange: (
    suggestionId: string,
    status: "accepted" | "rejected",
  ) => void;
  onAcceptAllSuggestions: () => void;
  onRejectAllSuggestions: () => void;
  onImportSuggestions: () => void;
  onCancelImageGeneration: () => void;
  onCancelImageItem: (itemId: string) => void;
  onRetryImageItem: (itemId: string) => void;
  isCloseConfirmOpen: boolean;
  onCloseConfirmCancel: () => void;
  onCloseConfirmAccept: () => void;
  onCaptionRewriteStatusChange: (
    itemId: string,
    status: "accepted" | "rejected",
  ) => void;
  onAcceptAllCaptionRewriteItems: () => void;
  onRejectAllCaptionRewriteItems: () => void;
  onImportCaptionRewriteItems: () => void;
  aiTaskError: string | null;
  voiceStatusMessage: string;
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
  extract: {
    icon: FileAudio,
    title:
      "TÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ch kÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n",
    width: "w-[360px]",
  },
  caption: {
    icon: MessageSquare,
    title:
      "TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o phÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â",
    width: "w-[380px]",
  },
  image: {
    icon: ImageIcon,
    title: "TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh",
    width: "w-[560px]",
  },
  voice: {
    icon: Mic2,
    title:
      "TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o giÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âng ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âc",
    width: "w-[420px]",
  },
  captionRewrite: {
    icon: ClipboardPenLine,
    title:
      "ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â°nh lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i phÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â",
    width: "w-[560px]",
  },
};

const AIStudioModal: React.FC<AIStudioModalProps> = ({
  activeFeature,
  onRequestClose,
  isAudioSelected,
  audioGenParams,
  setAudioGenParams,
  captionParams,
  setCaptionParams,
  aiGenConfig,
  setAiGenConfig,
  onAITask,
  extractSourcePath,
  extractSourceName,
  extractStatusMessage,
  captionStatusMessage,
  isCaptionGenerating,
  captionRewriteStatusMessage,
  isCaptionRewriteRunning,
  isExtractRunning,
  isVoiceGenerating,
  onSelectExtractSource,
  onCancelExtract,
  onCancelVoice,
  imagePromptDraft,
  setImagePromptDraft,
  captionRewriteScriptDraft,
  setCaptionRewriteScriptDraft,
  captionRewriteSrtDraft,
  setCaptionRewriteSrtDraft,
  onRefillCaptionRewriteDrafts,
  suggestions,
  imageGenerationItems,
  imageGenerationJobId,
  imageGenerationPhase,
  summaryFailedItems,
  isImageGenerating,
  pendingCloseAfterCancel,
  captionRewriteItems,
  canRewriteCaptions,
  reviewTask,
  onSuggestionStatusChange,
  onAcceptAllSuggestions,
  onRejectAllSuggestions,
  onImportSuggestions,
  onCancelImageGeneration,
  onCancelImageItem,
  onRetryImageItem,
  isCloseConfirmOpen,
  onCloseConfirmCancel,
  onCloseConfirmAccept,
  onCaptionRewriteStatusChange,
  onAcceptAllCaptionRewriteItems,
  onRejectAllCaptionRewriteItems,
  onImportCaptionRewriteItems,
  aiTaskError,
  voiceStatusMessage,
}) => {
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const [previewSuggestion, setPreviewSuggestion] =
    useState<AISuggestion | null>(null);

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

  const feature = activeFeature;
  const isOpen = feature !== null;
  const meta = feature ? featureMeta[feature] : null;
  const isImageGenerationMode =
    feature === "image" &&
    (imageGenerationPhase !== "idle" ||
      Boolean(imageGenerationJobId) ||
      imageGenerationItems.length > 0);
  const isReviewMode =
    feature === "image" && reviewTask === "image" && !isImageGenerationMode;
  const isCaptionRewriteReview =
    feature === "captionRewrite" && captionRewriteItems.length > 0;
  const validSuggestions = suggestions.filter(
    (item) => item.status !== "invalid",
  );
  const acceptedSuggestions = validSuggestions.filter(
    (item) => item.status === "accepted",
  );
  const completedImageItems = imageGenerationItems.filter(
    (item) => item.generationState === "done" && item.suggestion,
  );
  const previewSuggestionSrc = previewSuggestion
    ? toMediaSrc(
        previewSuggestion.thumbnailUrl ?? previewSuggestion.url,
        mediaServerInfo,
      )
    : null;
  const isSummaryRunning = imageGenerationPhase === "summarizing";
  const isCancellingImage = imageGenerationPhase === "cancelling";
  const acceptedCaptionRewriteItems = captionRewriteItems.filter(
    (item) => item.status === "accepted",
  );

  if (!feature || !meta) {
    return null;
  }

  const renderSuggestionReview = () => (
    <div className="space-y-3 text-white">
      <ReviewToolbar
        reviewTask="image"
        onAcceptAll={onAcceptAllSuggestions}
        onRejectAll={onRejectAllSuggestions}
      />
      <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {suggestions.map((item) => (
          <SuggestionCard
            key={item.id}
            item={item}
            mediaServerInfo={mediaServerInfo}
            onPreviewImage={setPreviewSuggestion}
            onStatusChange={onSuggestionStatusChange}
          />
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-slate-800 pt-2">
        <span className="text-[10px] text-slate-500">
          {acceptedSuggestions.length}{" "}
          ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
          chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân / {validSuggestions.length}{" "}
          hÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â£p lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡
        </span>
        <Button
          variant="primary"
          size="md"
          onClick={onImportSuggestions}
          disabled={acceptedSuggestions.length === 0}
        >
          NhÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â­p ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
          ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
          chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân
        </Button>
      </div>
    </div>
  );

  const renderImageGenerationMode = () => {
    const doneCount = imageGenerationItems.filter(
      (item) => item.generationState === "done",
    ).length;
    const failedCount = imageGenerationItems.filter(
      (item) => item.generationState === "failed",
    ).length;
    const cancelledCount = imageGenerationItems.filter(
      (item) => item.generationState === "cancelled",
    ).length;

    return (
      <div className="space-y-3 text-white">
        {aiTaskError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
            {aiTaskError}
          </div>
        ) : null}
        {summaryFailedItems.length > 0 ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-100">
            {`CÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â³ ${summaryFailedItems.length} mÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â´ tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£ ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh khÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â´ng hÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â£p lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£ bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â qua.`}
          </div>
        ) : null}
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
          <div className="space-y-1">
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
              TiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¿n trÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¬nh
              tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
            </div>
            <div className="text-[11px] text-white">
              HoÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â n thÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â nh {doneCount} /{" "}
              {imageGenerationItems.length}
              {failedCount > 0
                ? ` ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢ lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Âi ${failedCount}`
                : ""}
              {cancelledCount > 0
                ? ` ÃƒÆ’Ã‚Â¢ÃƒÂ¢Ã¢â‚¬Å¡Ã‚Â¬Ãƒâ€šÃ‚Â¢ huÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â· ${cancelledCount}`
                : ""}
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onCancelImageGeneration}
            disabled={!isImageGenerating || isCancellingImage}
          >
            HÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â§y tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¥t
            cÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£
          </Button>
        </div>
        {isSummaryRunning || isCancellingImage ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-4">
            <div className="flex items-center gap-3 text-[11px] text-slate-200">
              <LoaderCircle size={16} className="animate-spin text-pink-400" />
              <span>
                {isCancellingImage
                  ? "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang huÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â· tiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¿n trÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¬nh hiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡n tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i..."
                  : "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang phÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¢n tÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­ch kÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€ Ã¢â‚¬â„¢ tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o danh sÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ch ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh..."}
              </span>
            </div>
          </div>
        ) : null}
        <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {imageGenerationItems.map((item) =>
            item.generationState === "done" && item.suggestion ? (
              <SuggestionCard
                key={item.id}
                item={item.suggestion}
                mediaServerInfo={mediaServerInfo}
                onPreviewImage={setPreviewSuggestion}
                onStatusChange={onSuggestionStatusChange}
                footerActions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onRetryImageItem(item.id)}
                  >
                    TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i
                  </Button>
                }
              />
            ) : (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                      {item.suggestedStart.toFixed(2)}s {"->"}{" "}
                      {item.suggestedEnd.toFixed(2)}s
                    </div>
                    <div className="text-[11px] leading-relaxed text-white">
                      {item.description}
                    </div>
                    <div
                      className={`text-[9px] ${
                        item.generationState === "failed"
                          ? "text-rose-300"
                          : item.generationState === "cancelled"
                            ? "text-amber-200"
                            : "text-slate-400"
                      }`}
                    >
                      {item.generationState === "queued"
                        ? "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â"
                        : item.generationState === "generating"
                          ? "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh"
                          : item.generationState === "failed"
                            ? (item.error ??
                              "TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh thÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¥t bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i")
                            : "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚ÂÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£ hÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â§y"}
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onRetryImageItem(item.id)}
                      disabled={item.generationState === "generating"}
                    >
                      TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i
                    </Button>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.generationState === "generating" ? (
                      <LoaderCircle
                        size={14}
                        className="animate-spin text-pink-400"
                      />
                    ) : null}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onCancelImageItem(item.id)}
                      disabled={
                        isCancellingImage ||
                        (item.generationState !== "queued" &&
                          item.generationState !== "generating")
                      }
                    >
                      HÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â§y
                    </Button>
                  </div>
                </div>
              </div>
            ),
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-800 pt-2">
          <span className="text-[10px] text-slate-500">
            {acceptedSuggestions.length}{" "}
            ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
            chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân / {completedImageItems.length}{" "}
            ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
            ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£ xong
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={onAcceptAllSuggestions}
              disabled={completedImageItems.length === 0}
            >
              ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¥p nhÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â­n
              tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¥t cÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£
              ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={onImportSuggestions}
              disabled={
                acceptedSuggestions.length === 0 || pendingCloseAfterCancel
              }
            >
              NhÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â­p ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
              ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
              chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderCaptionRewriteReview = () => (
    <div className="space-y-3 text-white">
      <ReviewToolbar
        reviewTask="image"
        onAcceptAll={onAcceptAllCaptionRewriteItems}
        onRejectAll={onRejectAllCaptionRewriteItems}
      />
      <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {captionRewriteItems.map((item) => (
          <div
            key={item.id}
            className={`rounded-xl border px-3 py-2 transition-colors ${
              item.status === "accepted"
                ? "border-emerald-500/30 bg-emerald-500/10"
                : item.status === "rejected"
                  ? "border-rose-500/30 bg-rose-500/10"
                  : "border-slate-800 bg-slate-950/60"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                  {item.start.toFixed(2)}s {"->"} {item.end.toFixed(2)}s
                </div>
                <div className="text-[11px] leading-relaxed text-white">
                  {item.text}
                </div>
              </div>
              <div className="flex gap-1">
                <Button
                  variant={item.status === "accepted" ? "primary" : "secondary"}
                  size="sm"
                  onClick={() =>
                    onCaptionRewriteStatusChange(item.id, "accepted")
                  }
                >
                  NhÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â­n
                </Button>
                <Button
                  variant={item.status === "rejected" ? "danger" : "secondary"}
                  size="sm"
                  onClick={() =>
                    onCaptionRewriteStatusChange(item.id, "rejected")
                  }
                >
                  BÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-slate-800 pt-2">
        <span className="text-[10px] text-slate-500">
          {acceptedCaptionRewriteItems.length}{" "}
          ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
          chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân / {captionRewriteItems.length}{" "}
          mÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥c
        </span>
        <Button
          variant="primary"
          size="md"
          onClick={onImportCaptionRewriteItems}
          disabled={acceptedCaptionRewriteItems.length === 0}
        >
          TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o track caption
          mÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Âºi
        </Button>
      </div>
    </div>
  );

  const renderContent = () => {
    if (isCaptionRewriteReview) {
      return renderCaptionRewriteReview();
    }

    if (isImageGenerationMode) {
      return renderImageGenerationMode();
    }

    if (isReviewMode) {
      return renderSuggestionReview();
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
            accentClass="border-l-blue-500 border-blue-500/30 shadow-sm"
            title="TÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ch kÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n"
            icon={<FileAudio size={14} className="text-blue-400" />}
            action={
              <Button
                variant={isExtractRunning ? "secondary" : "primary"}
                size="sm"
                onClick={() =>
                  isExtractRunning ? onCancelExtract() : onAITask("extract")
                }
                disabled={!isExtractRunning && !extractSourcePath.trim()}
              >
                {isExtractRunning
                  ? "HuÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â·"
                  : "ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡y"}
              </Button>
            }
          >
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                File ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â§u
                vÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â o
              </label>
              <div className="flex items-end gap-2">
                <Input
                  value={extractSourceName || extractSourcePath}
                  placeholder="ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân file video hoÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â·c audio nguÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œn"
                  readOnly
                  disabled={isExtractRunning}
                />
                <IconButton
                  icon={FolderOpen}
                  title="ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân file ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â§u vÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â o"
                  onClick={onSelectExtractSource}
                  disabled={isExtractRunning}
                  className="mb-[2px] shrink-0 border border-slate-800 bg-slate-950"
                />
              </div>
            </div>
            <Select
              label="Model STT"
              value={captionParams.model}
              onChange={(e) =>
                setCaptionParams((prev) => ({ ...prev, model: e.target.value }))
              }
              disabled={isExtractRunning}
              options={sttModelOptions}
            />
            {isExtractRunning ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-[10px] text-blue-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {extractStatusMessage ||
                      "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang tÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¡ch kÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â« file ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£ chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân..."}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}

        {feature === "caption" ? (
          <PromptSection
            accentClass="border-l-blue-500 border-blue-500/30 shadow-sm"
            title="TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o phÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â"
            icon={<MessageSquare size={14} className="text-blue-400" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("caption")}
                disabled={!isAudioSelected || isCaptionGenerating}
              >
                ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡y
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
              disabled={isCaptionGenerating}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  language: e.target.value,
                }))
              }
              options={[
                {
                  label:
                    "TiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¿ng ViÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡t (vi-VN)",
                  value: "vi-VN",
                },
                { label: "English (en-US)", value: "en-US" },
                { label: "Japanese (ja-JP)", value: "ja-JP" },
                { label: "Chinese (zh-CN)", value: "zh-CN" },
              ]}
            />
            <Select
              label="Model STT"
              value={captionParams.model}
              disabled={isCaptionGenerating}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  model: e.target.value,
                }))
              }
              options={sttModelOptions}
            />
            {isCaptionGenerating ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-[10px] text-blue-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {captionStatusMessage ||
                      "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o phÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â« audio ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£ chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân..."}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}

        {feature === "image" ? (
          <PromptSection
            accentClass="border-l-purple-500/50"
            title="TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh"
            icon={<ImageIcon size={14} className="text-purple-400" />}
            action={
              <Button variant="ai" size="sm" onClick={() => onAITask("image")}>
                TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o
              </Button>
            }
          >
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500">
                    GiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Âºi
                    hÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡n
                    sÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ lÃƒÆ’Ã¢â‚¬Â
                    Ãƒâ€šÃ‚Â°ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â£ng
                    ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
                  </div>
                  <div className="text-[10px] text-slate-400">
                    BÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â­t khi
                    muÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“n gom
                    nÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢i dung thÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â
                    nh ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­t ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh
                    hÃƒÆ’Ã¢â‚¬Â Ãƒâ€šÃ‚Â¡n.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiGenConfig.desiredImageCountEnabled}
                  onClick={() =>
                    setAiGenConfig((prev) => ({
                      ...prev,
                      desiredImageCountEnabled: !prev.desiredImageCountEnabled,
                    }))
                  }
                  disabled={isImageGenerating || isCancellingImage}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
                    aiGenConfig.desiredImageCountEnabled
                      ? "border-pink-500/60 bg-pink-500/20"
                      : "border-slate-700 bg-slate-900"
                  } ${
                    isImageGenerating || isCancellingImage
                      ? "cursor-not-allowed opacity-60"
                      : ""
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white transition ${
                      aiGenConfig.desiredImageCountEnabled
                        ? "translate-x-6"
                        : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-black uppercase tracking-widest text-slate-500">
                    SÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ lÃƒÆ’Ã¢â‚¬Â
                    Ãƒâ€šÃ‚Â°ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â£ng
                    ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh mong
                    muÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“n
                  </span>
                  <span className="text-pink-300">
                    {aiGenConfig.desiredImageCountMin} -{" "}
                    {aiGenConfig.desiredImageCountMax}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                    <span>
                      TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â«{" "}
                      {aiGenConfig.desiredImageCountMin}
                    </span>
                    <span>
                      ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚ÂÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¿n{" "}
                      {aiGenConfig.desiredImageCountMax}
                    </span>
                  </div>
                  <DualRangeSlider
                    min={1}
                    max={50}
                    step={1}
                    startValue={aiGenConfig.desiredImageCountMin}
                    endValue={aiGenConfig.desiredImageCountMax}
                    onStartChange={(value) =>
                      setAiGenConfig((prev) => ({
                        ...prev,
                        desiredImageCountMin: Math.min(
                          prev.desiredImageCountMax,
                          Math.max(1, Math.round(value)),
                        ),
                      }))
                    }
                    onEndChange={(value) =>
                      setAiGenConfig((prev) => ({
                        ...prev,
                        desiredImageCountMax: Math.max(
                          prev.desiredImageCountMin,
                          Math.min(50, Math.round(value)),
                        ),
                      }))
                    }
                    disabled={
                      !aiGenConfig.desiredImageCountEnabled ||
                      isImageGenerating ||
                      isCancellingImage
                    }
                    fillClassName="bg-pink-500"
                  />
                  <div className="flex justify-between px-1 pt-2 text-[8px] font-mono text-slate-500">
                    <span>1</span>
                    <span>50</span>
                  </div>
                </div>
              </div>
            </div>
            <Select
              label="Ngôn ngữ output mô tả ảnh"
              value={aiGenConfig.outputLanguage}
              onChange={(e) =>
                setAiGenConfig((prev) => ({
                  ...prev,
                  outputLanguage: e.target.value,
                }))
              }
              disabled={isImageGenerating || isCancellingImage}
              options={[
                { label: "Theo ngôn ngữ script", value: "" },
                { label: "Tiếng Việt", value: "Vietnamese" },
                { label: "English", value: "English" },
                { label: "Japanese", value: "Japanese" },
                { label: "Chinese", value: "Chinese" },
              ]}
            />
            {aiGenConfig.targetDuration < 0 ? (
              <Input
                label="ThÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âi lÃƒÆ’Ã¢â‚¬Â Ãƒâ€šÃ‚Â°ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â£ng mÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥c tiÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Âªu (s)"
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
            ) : null}
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                KÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n
                nguÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã…â€œn
              </label>
              <textarea
                value={imagePromptDraft}
                spellCheck={false}
                onChange={(e) => setImagePromptDraft(e.target.value)}
                className="scrollbar min-h-48 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-purple-500/30"
              />
            </div>
          </PromptSection>
        ) : null}

        {feature === "voice" ? (
          <PromptSection
            accentClass="border-l-green-500/50 shadow-sm"
            title="TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o giÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âng ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âc"
            icon={<Mic2 size={14} className="text-green-400" />}
            action={
              <Button
                variant={isVoiceGenerating ? "secondary" : "primary"}
                size="sm"
                onClick={() =>
                  isVoiceGenerating ? onCancelVoice() : onAITask("voice")
                }
              >
                {isVoiceGenerating
                  ? "HuÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â·"
                  : "TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o"}
              </Button>
            }
          >
            <div className="grid grid-cols-2 gap-2">
              <Select
                label="GiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âng ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âc"
                value={audioGenParams.voice}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    voice: e.target.value,
                  }))
                }
                disabled={isVoiceGenerating}
                options={[
                  {
                    label:
                      "HoÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â i My (NÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¯)",
                    value: "vi-VN-HoaiMyNeural",
                  },
                  { label: "Nam Minh (Nam)", value: "vi-VN-NamMinhNeural" },
                ]}
              />
              <Select
                label="TÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“c ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢"
                value={audioGenParams.speed}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    speed: e.target.value,
                  }))
                }
                disabled={isVoiceGenerating}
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
              <div className="flex items-center justify-between text-[8px] font-bold uppercase text-slate-500">
                <span>Pitch</span>
                <span>{audioGenParams.pitch}</span>
              </div>
              <input
                type="range"
                spellCheck={false}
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
                disabled={isVoiceGenerating}
                className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-slate-900 accent-blue-500"
              />
            </div>
            {isVoiceGenerating ? (
              <div className="rounded-xl border border-green-500/20 bg-green-500/10 px-3 py-2 text-[10px] text-green-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {voiceStatusMessage ||
                      "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o file giÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âng ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Âc..."}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}

        {feature === "captionRewrite" ? (
          <PromptSection
            accentClass="border-l-cyan-500/40"
            title="ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â°nh lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i phÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â"
            icon={<ClipboardPenLine size={14} className="text-cyan-400" />}
            action={
              <Button
                variant="ai"
                size="sm"
                onClick={() => onAITask("captionRewrite")}
                disabled={!canRewriteCaptions || isCaptionRewriteRunning}
              >
                ChÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡y
              </Button>
            }
          >
            {!canRewriteCaptions ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-200">
                CÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â§n cÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â³
                kÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n
                vÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â­t
                nhÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¥t mÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â‚¬Å¾Ã‚Â¢t
                caption ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ang
                chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân.
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={onRefillCaptionRewriteDrafts}
                disabled={isCaptionRewriteRunning}
              >
                ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚ÂiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân
                lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â« caption
                ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
                chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân
              </Button>
            </div>
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                KÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n
                chuÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â©n
              </label>
              <textarea
                value={captionRewriteScriptDraft}
                spellCheck={false}
                disabled={isCaptionRewriteRunning}
                onChange={(e) => setCaptionRewriteScriptDraft(e.target.value)}
                className="scrollbar min-h-28 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] leading-relaxed text-slate-200 outline-none focus:border-cyan-500/30"
              />
            </div>
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                Caption ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â£
                chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Ân (SRT)
              </label>
              <textarea
                value={captionRewriteSrtDraft}
                spellCheck={false}
                disabled={isCaptionRewriteRunning}
                onChange={(e) => setCaptionRewriteSrtDraft(e.target.value)}
                className="scrollbar min-h-48 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-cyan-500/30"
              />
            </div>
            {isCaptionRewriteRunning ? (
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-[10px] text-cyan-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {captionRewriteStatusMessage ||
                      "ÃƒÆ’Ã¢â‚¬Å¾Ãƒâ€šÃ‚Âang chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â°nh lÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i phÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥ ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â theo kÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¹ch bÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£n..."}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <ModalFrame
        isOpen={isOpen}
        onClose={onRequestClose}
        title={meta.title}
        icon={meta.icon}
        width={meta.width}
      >
        {renderContent()}
      </ModalFrame>
      <ModalFrame
        isOpen={Boolean(previewSuggestion && previewSuggestionSrc)}
        onClose={() => setPreviewSuggestion(null)}
        title={
          previewSuggestion ? `Preview: ${previewSuggestion.title}` : "Preview"
        }
        icon={ImageIcon}
        width="w-[720px]"
      >
        {previewSuggestion && previewSuggestionSrc ? (
          <img
            src={previewSuggestionSrc}
            alt={previewSuggestion.title}
            className="w-full max-h-[70vh] rounded-xl bg-slate-950 object-contain"
          />
        ) : null}
      </ModalFrame>
      <ConfirmDialog
        isOpen={isCloseConfirmOpen}
        onClose={onCloseConfirmCancel}
        onConfirm={onCloseConfirmAccept}
        message="BÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡n cÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â³ chÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¯c muÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“n ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â³ng? ViÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡c nÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â y sÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â½ huÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â· tiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¿n trÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â¬nh tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡o ÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â£nh hiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»ÃƒÂ¢Ã¢â€šÂ¬Ã‚Â¡n tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¡i."
        cancelLabel="TiÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚ÂºÃƒâ€šÃ‚Â¿p tÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â¥c"
        confirmLabel="HuÃƒÆ’Ã‚Â¡Ãƒâ€šÃ‚Â»Ãƒâ€šÃ‚Â· vÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â  ÃƒÆ’Ã¢â‚¬Å¾ÃƒÂ¢Ã¢â€šÂ¬Ã‹Å“ÃƒÆ’Ã†â€™Ãƒâ€šÃ‚Â³ng"
        width={360}
      />
    </>
  );
};

export default AIStudioModal;
