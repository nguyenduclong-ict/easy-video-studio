import { create } from "zustand";
import type {
  AICaptionRewriteItem,
  AIImageGenerationItem,
  AISuggestion,
} from "../types";
import type { AiFeature } from "../hooks/aiStudio/appShared";

interface AiStudioStoreState {
  activeAiFeature: AiFeature | null;
  aiSuggestions: AISuggestion[];
  aiTaskError: string | null;
  cancelAndCloseImageFeature: (() => void) | null;
  canRewriteCaptions: boolean;
  cancelExtractTask: (() => void) | null;
  cancelVoiceTask: (() => void) | null;
  captionRewriteItems: AICaptionRewriteItem[];
  captionRewriteScriptDraft: string;
  captionRewriteStatusMessage: string;
  captionRewriteSrtDraft: string;
  captionStatusMessage: string;
  closeAiFeature: (() => void) | null;
  extractSourceName: string;
  extractSourcePath: string;
  extractStatusMessage: string;
  handleAITask: ((task: AiFeature) => void) | null;
  handleAcceptAllCaptionRewriteItems: (() => void) | null;
  handleAcceptAllSuggestions: (() => void) | null;
  handleCancelImageGeneration: (() => void) | null;
  handleCancelImageItem: ((itemId: string) => void) | null;
  handleCaptionRewriteStatusChange:
    | ((itemId: string, status: "accepted" | "rejected") => void)
    | null;
  handleCloseImageConfirmCancel: (() => void) | null;
  handleImportCaptionRewriteItems: (() => void) | null;
  handleImportSuggestions: (() => void) | null;
  handleRejectAllCaptionRewriteItems: (() => void) | null;
  handleRejectAllSuggestions: (() => void) | null;
  handleRetryImageItem: ((itemId: string) => void) | null;
  handleSelectExtractSource: (() => void) | null;
  handleSuggestionStatusChange:
    | ((suggestionId: string, status: "accepted" | "rejected") => void)
    | null;
  imageGenerationItems: AIImageGenerationItem[];
  imageGenerationJobId: string | null;
  imageGenerationPhase: string;
  imagePromptDraft: string;
  imageSummaryFailedItems: Array<{ index: number; error: string }>;
  isAudioSelected: boolean;
  isCaptionGenerating: boolean;
  isCaptionRewriteRunning: boolean;
  isExtractRunning: boolean;
  isImageGenerating: boolean;
  isProcessingAI: boolean;
  isVoiceGenerating: boolean;
  openAiFeature: ((feature: AiFeature) => void) | null;
  pendingCloseAfterCancel: boolean;
  refillCaptionRewriteDrafts: (() => void) | null;
  requestCloseAiFeature: (() => void) | null;
  reviewTask: "image" | null;
  setCaptionRewriteScriptDraft: React.Dispatch<
    React.SetStateAction<string>
  > | null;
  setCaptionRewriteSrtDraft: React.Dispatch<
    React.SetStateAction<string>
  > | null;
  setImagePromptDraft: React.Dispatch<React.SetStateAction<string>> | null;
  showCloseImageConfirm: boolean;
  syncAiStudio: (state: Partial<AiStudioStoreState>) => void;
  voiceStatusMessage: string;
}

export const useAiStudioStore = create<AiStudioStoreState>((set) => ({
  activeAiFeature: null,
  aiSuggestions: [],
  aiTaskError: null,
  cancelAndCloseImageFeature: null,
  canRewriteCaptions: false,
  cancelExtractTask: null,
  cancelVoiceTask: null,
  captionRewriteItems: [],
  captionRewriteScriptDraft: "",
  captionRewriteStatusMessage: "",
  captionRewriteSrtDraft: "",
  captionStatusMessage: "",
  closeAiFeature: null,
  extractSourceName: "",
  extractSourcePath: "",
  extractStatusMessage: "",
  handleAITask: null,
  handleAcceptAllCaptionRewriteItems: null,
  handleAcceptAllSuggestions: null,
  handleCancelImageGeneration: null,
  handleCancelImageItem: null,
  handleCaptionRewriteStatusChange: null,
  handleCloseImageConfirmCancel: null,
  handleImportCaptionRewriteItems: null,
  handleImportSuggestions: null,
  handleRejectAllCaptionRewriteItems: null,
  handleRejectAllSuggestions: null,
  handleRetryImageItem: null,
  handleSelectExtractSource: null,
  handleSuggestionStatusChange: null,
  imageGenerationItems: [],
  imageGenerationJobId: null,
  imageGenerationPhase: "idle",
  imagePromptDraft: "",
  imageSummaryFailedItems: [],
  isAudioSelected: false,
  isCaptionGenerating: false,
  isCaptionRewriteRunning: false,
  isExtractRunning: false,
  isImageGenerating: false,
  isProcessingAI: false,
  isVoiceGenerating: false,
  openAiFeature: null,
  pendingCloseAfterCancel: false,
  refillCaptionRewriteDrafts: null,
  requestCloseAiFeature: null,
  reviewTask: null,
  setCaptionRewriteScriptDraft: null,
  setCaptionRewriteSrtDraft: null,
  setImagePromptDraft: null,
  showCloseImageConfirm: false,
  syncAiStudio: (state) => set(state),
  voiceStatusMessage: "",
}));
