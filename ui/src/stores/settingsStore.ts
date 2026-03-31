import { create } from "zustand";
import type {
  AudioGenParams,
  CaptionParams,
  ExportDefaults,
  UiLanguage,
} from "../hooks/aiStudio/appShared";

interface SettingsStoreState {
  audioGenParams: AudioGenParams | null;
  captionParams: CaptionParams | null;
  editorLayout: {
    sidebarWidth: number;
    inspectorWidth: number;
  } | null;
  exportDefaults: ExportDefaults | null;
  handleSaveSettings: (() => Promise<void>) | null;
  isSettingsModalOpen: boolean;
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
  setIsSettingsModalOpen: ((value: boolean) => void) | null;
  setUiLanguage: React.Dispatch<React.SetStateAction<UiLanguage>> | null;
  settingsToast: string | null;
  syncSettings: (state: Partial<SettingsStoreState>) => void;
  uiLanguage: UiLanguage;
}

export const useSettingsStore = create<SettingsStoreState>((set) => ({
  audioGenParams: null,
  captionParams: null,
  editorLayout: null,
  exportDefaults: null,
  handleSaveSettings: null,
  isSettingsModalOpen: false,
  setAudioGenParams: null,
  setCaptionParams: null,
  setEditorLayout: null,
  setExportDefaults: null,
  setIsSettingsModalOpen: null,
  setUiLanguage: null,
  settingsToast: null,
  syncSettings: (state) => set(state),
  uiLanguage: "en",
}));
