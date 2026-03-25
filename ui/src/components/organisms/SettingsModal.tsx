import { useState } from "react";
import { Layout, Monitor, Plus, Settings2, Square } from "lucide-react";
import { Button, ModalFrame, TabButton } from "../atoms";
import {
  FeatureMappingRow,
  ProviderSelectRow,
  SettingsSection,
} from "../molecules";
import type { FeatureConfig, ProviderConfig } from "../../types";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settingsTab: string;
  setSettingsTab: (v: string) => void;
  providers: ProviderConfig[];
  setProviders: React.Dispatch<React.SetStateAction<ProviderConfig[]>>;
  featureConfig: FeatureConfig;
  setFeatureConfig: React.Dispatch<React.SetStateAction<FeatureConfig>>;
  aspectRatio: string;
  setAspectRatio: (v: string) => void;
  onAddProvider: () => void;
  onUpdateProvider: (
    id: string,
    field: keyof ProviderConfig,
    value: string | string[],
  ) => void;
  onSave: () => void;
}

const featureLabels: Record<keyof FeatureConfig, string> = {
  imageSearch: "Tìm hình ảnh",
  musicSearch: "Tìm nhạc nền",
};

const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settingsTab,
  setSettingsTab,
  providers,
  setProviders,
  featureConfig,
  setFeatureConfig,
  aspectRatio,
  setAspectRatio,
  onAddProvider,
  onUpdateProvider,
  onSave,
}) => {
  const noProviders = providers.length === 0;
  const [modelDraftByProvider, setModelDraftByProvider] = useState<
    Record<string, string>
  >({});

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

  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title="Cài đặt hệ thống"
      icon={Settings2}
      width="w-[640px]"
      footer={
        <Button variant="primary" size="md" onClick={onSave}>
          Lưu thay đổi
        </Button>
      }
    >
      <div className="flex bg-slate-950/50 border-b border-slate-800 -mx-4 -mt-5 px-5 gap-6 mb-6 shrink-0">
        <TabButton
          active={settingsTab === "providers"}
          onClick={() => setSettingsTab("providers")}
          className="py-3 relative"
        >
          AI provider
          {settingsTab === "providers" ? (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          ) : null}
        </TabButton>
        <TabButton
          active={settingsTab === "features"}
          onClick={() => setSettingsTab("features")}
          className="py-3 relative"
        >
          Cấu hình tính năng
          {settingsTab === "features" ? (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          ) : null}
        </TabButton>
      </div>
      {settingsTab === "providers" ? (
        <div className="space-y-4 text-white">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
              Danh sách provider
            </span>
            <Button variant="secondary" size="sm" onClick={onAddProvider}>
              <Plus size={12} /> Thêm provider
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
              <div className="flex items-center gap-2 text-pink-500 font-black uppercase text-[9px] border-b border-slate-800 pb-2">
                <Monitor size={14} /> Tỉ lệ khung hình mặc định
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
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${
                    aspectRatio === item.val
                      ? "bg-pink-600/10 border-pink-500 text-pink-500 shadow-inner"
                      : "bg-slate-900 border-slate-800 text-slate-500 hover:border-slate-600"
                  }`}
                >
                  <item.icon
                    size={16}
                    className={item.val === "9:16" ? "rotate-90" : ""}
                  />
                  <span className="text-[8px] font-black uppercase tracking-tighter">
                    {item.val}
                  </span>
                </button>
              ))}
            </div>
          </SettingsSection>
          {(Object.keys(featureLabels) as Array<keyof FeatureConfig>).map(
            (key) => {
              const selectedProvider = providers.find(
                (provider) => provider.id === featureConfig[key].providerId,
              );
              const providerOptions = noProviders
                ? [{ label: "Chưa có provider", value: "" }]
                : [
                    { label: "Chọn provider", value: "" },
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
                        ? [{ label: "Chưa có provider", value: "" }]
                        : !selectedProvider
                          ? [{ label: "Chưa chọn provider", value: "" }]
                          : [{ label: "Provider chưa có model", value: "" }]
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
            },
          )}
        </div>
      )}
    </ModalFrame>
  );
};

export default SettingsModal;
