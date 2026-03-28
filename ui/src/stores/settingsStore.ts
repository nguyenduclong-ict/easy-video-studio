import { create } from "zustand";
import type { FeatureConfig, ProviderConfig } from "../types";
import type {
  AiGenConfig,
  AudioGenParams,
  CaptionParams,
  ExportDefaults,
  UiLanguage,
} from "../hooks/aiStudio/appShared";

interface SettingsStoreState {
  aiGenConfig: AiGenConfig | null;
  audioGenParams: AudioGenParams | null;
  captionParams: CaptionParams | null;
  editorLayout: {
    sidebarWidth: number;
    inspectorWidth: number;
  } | null;
  exportDefaults: ExportDefaults | null;
  featureConfig: FeatureConfig | null;
  handleAddProvider: (() => void) | null;
  handleSaveSettings: (() => Promise<void>) | null;
  isSettingsModalOpen: boolean;
  providers: ProviderConfig[];
  setAiGenConfig: React.Dispatch<React.SetStateAction<AiGenConfig>> | null;
  setAudioGenParams: React.Dispatch<
    React.SetStateAction<AudioGenParams>
  > | null;
  setCaptionParams: React.Dispatch<React.SetStateAction<CaptionParams>> | null;
  setEditorLayout: React.Dispatch<
    React.SetStateAction<{
      sidebarWidth: number;
      inspectorWidth: number;
    }>
  > | null;
  setExportDefaults: React.Dispatch<
    React.SetStateAction<ExportDefaults>
  > | null;
  setFeatureConfig: React.Dispatch<React.SetStateAction<FeatureConfig>> | null;
  setIsSettingsModalOpen: ((value: boolean) => void) | null;
  setProviders: React.Dispatch<React.SetStateAction<ProviderConfig[]>> | null;
  setSettingsTab: ((value: string) => void) | null;
  setUiLanguage: React.Dispatch<React.SetStateAction<UiLanguage>> | null;
  settingsTab: string;
  settingsToast: string | null;
  syncSettings: (state: Partial<SettingsStoreState>) => void;
  uiLanguage: UiLanguage;
  updateProvider:
    | ((
        id: string,
        field: keyof ProviderConfig,
        value: string | string[],
      ) => void)
    | null;
}

export const useSettingsStore = create<SettingsStoreState>((set) => ({
  aiGenConfig: null,
  audioGenParams: null,
  captionParams: null,
  editorLayout: null,
  exportDefaults: null,
  featureConfig: null,
  handleAddProvider: null,
  handleSaveSettings: null,
  isSettingsModalOpen: false,
  providers: [],
  setAiGenConfig: null,
  setAudioGenParams: null,
  setCaptionParams: null,
  setEditorLayout: null,
  setExportDefaults: null,
  setFeatureConfig: null,
  setIsSettingsModalOpen: null,
  setProviders: null,
  setSettingsTab: null,
  setUiLanguage: null,
  settingsTab: "providers",
  settingsToast: null,
  syncSettings: (state) => set(state),
  uiLanguage: "en",
  updateProvider: null,
}));
