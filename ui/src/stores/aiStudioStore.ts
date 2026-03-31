import { create } from "zustand";
import type { AiFeature } from "../hooks/aiStudio/appShared";

interface AiStudioStoreState {
  activeAiFeature: AiFeature | null;
  aiTaskError: string | null;
  cancelExtractTask: (() => void) | null;
  cancelVoiceTask: (() => void) | null;
  captionStatusMessage: string;
  extractSourceName: string;
  extractSourcePath: string;
  extractStatusMessage: string;
  handleAITask: ((task: AiFeature) => void) | null;
  handleSelectExtractSource: (() => void) | null;
  isAudioSelected: boolean;
  isCaptionGenerating: boolean;
  isExtractRunning: boolean;
  isProcessingAI: boolean;
  isVoiceGenerating: boolean;
  openAiFeature: ((feature: AiFeature) => void) | null;
  requestCloseAiFeature: (() => void) | null;
  syncAiStudio: (state: Partial<AiStudioStoreState>) => void;
  voiceStatusMessage: string;
}

export const useAiStudioStore = create<AiStudioStoreState>((set) => ({
  activeAiFeature: null,
  aiTaskError: null,
  cancelExtractTask: null,
  cancelVoiceTask: null,
  captionStatusMessage: "",
  extractSourceName: "",
  extractSourcePath: "",
  extractStatusMessage: "",
  handleAITask: null,
  handleSelectExtractSource: null,
  isAudioSelected: false,
  isCaptionGenerating: false,
  isExtractRunning: false,
  isProcessingAI: false,
  isVoiceGenerating: false,
  openAiFeature: null,
  requestCloseAiFeature: null,
  syncAiStudio: (state) => set(state),
  voiceStatusMessage: "",
}));
