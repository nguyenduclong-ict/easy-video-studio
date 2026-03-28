import { useState } from "react";
import { Layout, Monitor, Plus, Settings2, Square } from "lucide-react";
import { Button, ModalFrame, Select, TabButton } from "../atoms";
import {
  FeatureMappingRow,
  ProviderSelectRow,
  SettingsSection,
} from "../molecules";
import type { FeatureConfig, ProviderConfig } from "../../types";
import type { AiGenConfig, UiLanguage } from "../../hooks/aiStudio/appShared";
import { useI18n } from "../../i18n";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settingsTab: string;
  setSettingsTab: (v: string) => void;
  providers: ProviderConfig[];
  setProviders: React.Dispatch<React.SetStateAction<ProviderConfig[]>>;
  featureConfig: FeatureConfig;
  setFeatureConfig: React.Dispatch<React.SetStateAction<FeatureConfig>>;
  aiGenConfig: AiGenConfig;
  setAiGenConfig: React.Dispatch<React.SetStateAction<AiGenConfig>>;
  aspectRatio: string;
  setAspectRatio: (v: string) => void;
  uiLanguage: UiLanguage;
  setUiLanguage: React.Dispatch<React.SetStateAction<UiLanguage>>;
  onAddProvider: () => void;
  onUpdateProvider: (
    id: string,
    field: keyof ProviderConfig,
    value: string | string[],
  ) => void;
  onSave: () => void;
}

const SettingsTitleIcon = () => <Settings2 size={16} strokeWidth={2} />;

const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settingsTab,
  setSettingsTab,
  providers,
  setProviders,
  featureConfig,
  setFeatureConfig,
  aiGenConfig,
  setAiGenConfig,
  aspectRatio,
  setAspectRatio,
  uiLanguage,
  setUiLanguage,
  onAddProvider,
  onUpdateProvider,
  onSave,
}) => {
  const { t } = useI18n();
  const noProviders = providers.length === 0;
  const [modelDraftByProvider, setModelDraftByProvider] = useState<
    Record<string, string>
  >({});

  const featureLabels: Record<keyof FeatureConfig, string> = {
    imageSummary: t("Image summary model"),
    imageGeneration: t("Image generation model"),
    captionRewrite: t("Caption rewrite"),
  };

  const addModel = (providerId: string, rawValue: string) => {
    const model = rawValue.trim();
    if (!model) return;
    const provider = providers.find((item) => item.id === providerId);
    if (!provider) return;
    if (provider.models.includes(model)) {
      setModelDraftByProvider((prev) => ({ ...prev, [providerId]: "" }));
      return;
    }
    onUpdateProvider(providerId, "models", [...provider.models, model]);
    setModelDraftByProvider((prev) => ({ ...prev, [providerId]: "" }));
  };

  const renderFeatureMappingRow = (key: keyof FeatureConfig) => {
    const selectedProvider = providers.find(
      (provider) => provider.id === featureConfig[key].providerId,
    );
    const providerOptions = noProviders
      ? [{ label: t("No provider yet"), value: "" }]
      : [
          { label: t("Select provider"), value: "" },
          ...providers.map((provider) => ({
            label: provider.name,
            value: provider.id,
          })),
        ];
    const modelOptions =
      selectedProvider?.models.map((model) => ({
        label: model,
        value: model,
      })) ?? [];
    const modelDisabled = noProviders || !selectedProvider;

    return (
      <FeatureMappingRow
        key={key}
        title={featureLabels[key]}
        providerValue={featureConfig[key].providerId}
        providerOptions={providerOptions}
        providerDisabled={noProviders}
        modelValue={featureConfig[key].model}
        modelOptions={
          modelOptions.length > 0
            ? modelOptions
            : noProviders
              ? [{ label: t("No provider yet"), value: "" }]
              : !selectedProvider
                ? [{ label: t("Select provider"), value: "" }]
                : [{ label: t("Provider has no model yet"), value: "" }]
        }
        modelDisabled={modelDisabled}
        onProviderChange={(value) =>
          setFeatureConfig((prev) => ({
            ...prev,
            [key]: {
              ...prev[key],
              providerId: value,
              model:
                providers.find((provider) => provider.id === value)
                  ?.models[0] ?? "",
            },
          }))
        }
        onModelChange={(value) =>
          setFeatureConfig((prev) => ({
            ...prev,
            [key]: { ...prev[key], model: value },
          }))
        }
      />
    );
  };

  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title={t("System Settings")}
      icon={SettingsTitleIcon}
      width="w-[640px]"
      footer={
        <Button variant="primary" size="md" onClick={onSave}>
          {t("Save Changes")}
        </Button>
      }
    >
      <div className="-mx-4 -mt-5 mb-6 flex shrink-0 gap-6 border-b border-slate-800 bg-slate-950/50 px-5">
        <TabButton
          active={settingsTab === "providers"}
          onClick={() => setSettingsTab("providers")}
          className="relative py-3"
        >
          {t("AI Provider")}
          {settingsTab === "providers" ? (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          ) : null}
        </TabButton>
        <TabButton
          active={settingsTab === "features"}
          onClick={() => setSettingsTab("features")}
          className="relative py-3"
        >
          {t("Feature Configuration")}
          {settingsTab === "features" ? (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          ) : null}
        </TabButton>
      </div>
      {settingsTab === "providers" ? (
        <div className="space-y-4 text-white">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
              {t("Provider list")}
            </span>
            <Button variant="secondary" size="sm" onClick={onAddProvider}>
              <Plus size={12} /> {t("Add provider")}
            </Button>
          </div>
          {providers.map((provider) => (
            <ProviderSelectRow
              key={provider.id}
              provider={provider}
              modelDraft={modelDraftByProvider[provider.id] ?? ""}
              onModelDraftChange={(value) =>
                setModelDraftByProvider((prev) => ({
                  ...prev,
                  [provider.id]: value,
                }))
              }
              onAddModel={() =>
                addModel(provider.id, modelDraftByProvider[provider.id] ?? "")
              }
              onUpdateProvider={onUpdateProvider}
              onRemoveProvider={() =>
                setProviders((prev) =>
                  prev.filter((item) => item.id !== provider.id),
                )
              }
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <SettingsSection
            title={
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2 text-[9px] font-black uppercase text-pink-500">
                <Monitor size={14} /> {t("App Language")}
              </div>
            }
          >
            <Select
              value={uiLanguage}
              onChange={(e) => setUiLanguage(e.target.value as UiLanguage)}
              options={[
                { label: t("English"), value: "en" },
                { label: t("Vietnamese"), value: "vi" },
              ]}
            />
          </SettingsSection>

          <SettingsSection
            title={
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2 text-[9px] font-black uppercase text-pink-500">
                <Monitor size={14} /> {t("Default Aspect Ratio")}
              </div>
            }
          >
            <div className="grid grid-cols-4 gap-3">
              {[
                { val: "9:16", icon: Layout },
                { val: "16:9", icon: Layout },
                { val: "1:1", icon: Square },
                { val: "4:5", icon: Layout },
              ].map((item) => (
                <button
                  key={item.val}
                  onClick={() => setAspectRatio(item.val)}
                  className={`flex flex-col items-center gap-2 rounded-xl border p-3 transition-all ${
                    aspectRatio === item.val
                      ? "border-pink-500 bg-pink-600/10 text-pink-500 shadow-inner"
                      : "border-slate-800 bg-slate-900 text-slate-500 hover:border-slate-600"
                  }`}
                >
                  <item.icon
                    size={16}
                    className={item.val === "9:16" ? "rotate-90" : ""}
                  />
                  <span className="text-[8px] font-bold uppercase tracking-tighter">
                    {item.val}
                  </span>
                </button>
              ))}
            </div>
          </SettingsSection>

          <SettingsSection
            title={
              <div className="flex items-center gap-2 border-b border-slate-800 pb-2 text-[9px] font-black uppercase text-pink-500">
                <Monitor size={14} /> {t("AI Image Generation")}
              </div>
            }
          >
            <div className="space-y-4">
              {renderFeatureMappingRow("imageSummary")}
              {renderFeatureMappingRow("imageGeneration")}
              <label className="flex flex-col gap-1 text-[10px] text-slate-300">
                <span className="font-black uppercase tracking-widest text-slate-500">
                  {t("Parallel Jobs")}
                </span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={aiGenConfig.imageParallelism}
                  onChange={(e) =>
                    setAiGenConfig((prev) => ({
                      ...prev,
                      imageParallelism:
                        Number.parseInt(e.target.value || "1", 10) || 1,
                    }))
                  }
                  className="h-9 rounded-xl border border-slate-800 bg-slate-950 px-3 text-[11px] text-white outline-none focus:border-pink-500/40"
                />
              </label>
            </div>
          </SettingsSection>

          <SettingsSection>
            {renderFeatureMappingRow("captionRewrite")}
          </SettingsSection>
        </div>
      )}
    </ModalFrame>
  );
};

export default SettingsModal;
