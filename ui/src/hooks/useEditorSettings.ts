import { useCallback, useEffect, useRef, useState } from "react";
import { pyApi } from "../api";
import {
  defaultAudioGenParams,
  defaultCaptionParams,
  defaultEditorLayout,
  defaultExportDefaults,
  defaultUiLanguage,
  parseAiDefaults,
  type ExportDefaults,
  type UiLanguage,
} from "./aiStudio/appShared";
import { useI18n } from "../i18n";

export function useEditorSettings() {
  const { t } = useI18n();
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [audioGenParams, setAudioGenParams] = useState(defaultAudioGenParams);
  const [captionParams, setCaptionParams] = useState(defaultCaptionParams);
  const [editorLayout, setEditorLayout] = useState(defaultEditorLayout);
  const [exportDefaults, setExportDefaults] = useState<ExportDefaults>(
    defaultExportDefaults,
  );
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>(defaultUiLanguage);
  const [settingsToast, setSettingsToast] = useState<string | null>(null);

  const hasLoadedSettingsRef = useRef(false);
  const settingsSnapshotRef = useRef("");
  const saveTimerRef = useRef<number | undefined>(undefined);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const buildSettingsPayload = useCallback(
    () => ({
      defaults: {
        tts: audioGenParams,
        caption: captionParams,
        whisper: { model: captionParams.model },
        editorLayout,
        export: exportDefaults,
        ui: {
          language: uiLanguage,
        },
      },
    }),
    [audioGenParams, captionParams, editorLayout, exportDefaults, uiLanguage],
  );

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const maxAttempts = 40;

    async function loadSettings() {
      const res = await pyApi.getSettings();
      if (!cancelled && res.success && res.data) {
        const aiDefaults = parseAiDefaults(res.data.defaults);
        setAudioGenParams(aiDefaults.audioGenParams);
        setCaptionParams(aiDefaults.captionParams);
        setEditorLayout(aiDefaults.editorLayout);
        setExportDefaults(aiDefaults.exportDefaults);
        setUiLanguage(aiDefaults.uiLanguage);
        hasLoadedSettingsRef.current = true;
        settingsSnapshotRef.current = JSON.stringify({
          defaults: {
            tts: aiDefaults.audioGenParams,
            caption: aiDefaults.captionParams,
            whisper: { model: aiDefaults.captionParams.model },
            editorLayout: aiDefaults.editorLayout,
            export: aiDefaults.exportDefaults,
            ui: {
              language: aiDefaults.uiLanguage,
            },
          },
        });
        return;
      }

      if (cancelled || attempts >= maxAttempts) {
        return;
      }

      attempts += 1;
      timer = window.setTimeout(() => {
        void loadSettings();
      }, 250);
    }

    const onBridgeReady = () => {
      attempts = 0;
      void loadSettings();
    };

    void loadSettings();
    window.addEventListener("pywebviewready", onBridgeReady);
    return () => {
      cancelled = true;
      window.removeEventListener("pywebviewready", onBridgeReady);
      if (timer) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasLoadedSettingsRef.current) return;
    const payload = buildSettingsPayload();
    const snapshot = JSON.stringify(payload);
    if (snapshot === settingsSnapshotRef.current) return;

    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void (async () => {
        const res = await pyApi.saveSettings(payload);
        if (res.success) {
          settingsSnapshotRef.current = snapshot;
        }
      })();
    }, 200);

    return () => {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, [buildSettingsPayload]);

  useEffect(
    () => () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    },
    [],
  );

  async function handleSaveSettings() {
    const payload = buildSettingsPayload();
    const res = await pyApi.saveSettings(payload);
    if (!res.success) {
      alert(res.error ?? t("Save failed"));
      return;
    }
    settingsSnapshotRef.current = JSON.stringify(payload);
    hasLoadedSettingsRef.current = true;
    setSettingsToast(t("Project saved"));
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setSettingsToast(null);
    }, 2200);
  }

  return {
    audioGenParams,
    captionParams,
    handleSaveSettings,
    editorLayout,
    exportDefaults,
    isSettingsModalOpen,
    setAudioGenParams,
    setCaptionParams,
    setEditorLayout,
    setExportDefaults,
    setIsSettingsModalOpen,
    setUiLanguage,
    settingsToast,
    uiLanguage,
  };
}
