import { useCallback, useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../api";
import { generateId } from "../constants";
import type { FeatureConfig, ProviderConfig } from "../types";
import {
  defaultAiGenConfig,
  defaultAudioGenParams,
  defaultCaptionParams,
  emptyFeatureConfig,
  parseAiDefaults,
} from "./appShared";

function normalizeFeatureConfigForProviders(
  config: FeatureConfig,
  providers: ProviderConfig[],
) {
  let changed = false;
  const next: FeatureConfig = { ...config };

  (Object.keys(config) as Array<keyof FeatureConfig>).forEach((key) => {
    const current = config[key];
    const provider = providers.find((item) => item.id === current.providerId);
    if (!provider) {
      if (current.providerId || current.model) {
        next[key] = { providerId: "", model: "" };
        changed = true;
      }
      return;
    }

    if (current.model && !provider.models.includes(current.model)) {
      next[key] = { ...current, model: "" };
      changed = true;
    }
  });

  return changed ? next : config;
}

export function useEditorSettings() {
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState("providers");
  const [providersState, setProvidersState] = useState<ProviderConfig[]>([]);
  const [featureConfig, setFeatureConfig] =
    useState<FeatureConfig>(emptyFeatureConfig());
  const [audioGenParams, setAudioGenParams] = useState(defaultAudioGenParams);
  const [captionParams, setCaptionParams] = useState(defaultCaptionParams);
  const [aiGenConfig, setAiGenConfig] = useState(defaultAiGenConfig);

  const hasLoadedSettingsRef = useRef(false);
  const settingsSnapshotRef = useRef("");

  const buildSettingsPayload = useCallback(
    () => ({
      providers: providersState,
      featureConfig,
      defaults: {
        tts: audioGenParams,
        caption: captionParams,
        whisper: { model: captionParams.model },
        imageSearch: { targetDuration: aiGenConfig.targetDuration },
      },
    }),
    [providersState, featureConfig, audioGenParams, captionParams, aiGenConfig],
  );

  const setProviders: Dispatch<SetStateAction<ProviderConfig[]>> = useCallback(
    (value) => {
      setProvidersState((prevProviders) => {
        const nextProviders =
          typeof value === "function" ? value(prevProviders) : value;
        setFeatureConfig((prevConfig) =>
          normalizeFeatureConfigForProviders(prevConfig, nextProviders),
        );
        return nextProviders;
      });
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const maxAttempts = 40;

    async function loadSettings() {
      const res = await pyApi.getSettings();
      if (!cancelled && res.success && res.data) {
        const nextProviders = res.data.providers ?? [];
        const nextFeatureConfig =
          res.data.featureConfig ?? emptyFeatureConfig();
        const aiDefaults = parseAiDefaults(res.data.defaults);
        setProvidersState(nextProviders);
        setFeatureConfig(
          normalizeFeatureConfigForProviders(nextFeatureConfig, nextProviders),
        );
        setAudioGenParams(aiDefaults.audioGenParams);
        setCaptionParams(aiDefaults.captionParams);
        setAiGenConfig(aiDefaults.aiGenConfig);
        hasLoadedSettingsRef.current = true;
        settingsSnapshotRef.current = JSON.stringify({
          providers: nextProviders,
          featureConfig: nextFeatureConfig,
          defaults: {
            tts: aiDefaults.audioGenParams,
            caption: aiDefaults.captionParams,
            whisper: { model: aiDefaults.captionParams.model },
            imageSearch: {
              targetDuration: aiDefaults.aiGenConfig.targetDuration,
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

    void (async () => {
      const res = await pyApi.saveSettings(payload);
      if (res.success) {
        settingsSnapshotRef.current = snapshot;
      }
    })();
  }, [buildSettingsPayload]);

  function handleAddProvider() {
    setProviders((prev) => [
      ...prev,
      {
        id: generateId("provider"),
        name: "New Provider",
        type: "openai",
        models: [],
        apiKeys: "",
        endpoint: "",
      },
    ]);
  }

  function updateProvider(
    id: string,
    field: keyof ProviderConfig,
    value: string | string[],
  ) {
    setProviders((prev) =>
      prev.map((provider) =>
        provider.id === id ? { ...provider, [field]: value } : provider,
      ),
    );
  }

  async function handleSaveSettings() {
    const payload = buildSettingsPayload();
    const res = await pyApi.saveSettings(payload);
    if (!res.success) {
      alert(res.error ?? "Could not save settings");
      return;
    }
    settingsSnapshotRef.current = JSON.stringify(payload);
    hasLoadedSettingsRef.current = true;
    setIsSettingsModalOpen(false);
  }

  return {
    aiGenConfig,
    audioGenParams,
    captionParams,
    featureConfig,
    handleAddProvider,
    handleSaveSettings,
    isSettingsModalOpen,
    providers: providersState,
    setAiGenConfig,
    setAudioGenParams,
    setCaptionParams,
    setFeatureConfig,
    setIsSettingsModalOpen,
    setProviders,
    setSettingsTab,
    settingsTab,
    updateProvider,
  };
}
