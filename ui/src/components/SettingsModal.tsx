import React from "react";
import { Layout, Monitor, Plus, Settings2, Square, Trash2 } from "lucide-react";
import Button from "../atoms/Button";
import IconButton from "../atoms/IconButton";
import Input from "../atoms/Input";
import ModalFrame from "../atoms/ModalFrame";
import Select from "../atoms/Select";
import type { FeatureConfig, ProviderConfig } from "../types";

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
  const [modelDraftByProvider, setModelDraftByProvider] = React.useState<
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
        <button
          onClick={() => setSettingsTab("providers")}
          className={`py-3 text-[9px] font-black uppercase tracking-widest transition-all relative ${settingsTab === "providers" ? "text-pink-500" : "text-slate-500 hover:text-slate-300"}`}
        >
          AI provider
          {settingsTab === "providers" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          )}
        </button>
        <button
          onClick={() => setSettingsTab("features")}
          className={`py-3 text-[9px] font-black uppercase tracking-widest transition-all relative ${settingsTab === "features" ? "text-pink-500" : "text-slate-500 hover:text-slate-300"}`}
        >
          Cấu hình tính năng
          {settingsTab === "features" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          )}
        </button>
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
            <div
              key={provider.id}
              className="p-4 bg-slate-950/50 border border-slate-800 rounded-xl space-y-4 relative text-white"
            >
              <IconButton
                icon={Trash2}
                onClick={() =>
                  setProviders((prev) =>
                    prev.filter((item) => item.id !== provider.id),
                  )
                }
                className="absolute top-4 right-4 hover:text-red-400"
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Tên provider"
                  value={provider.name}
                  onChange={(e) =>
                    onUpdateProvider(provider.id, "name", e.target.value)
                  }
                />
                <Select
                  label="Type"
                  value={provider.type}
                  onChange={(e) =>
                    onUpdateProvider(provider.id, "type", e.target.value)
                  }
                  options={[
                    { label: "OpenAI", value: "openai" },
                    { label: "Google AI", value: "googleai" },
                  ]}
                />
              </div>
              <Input
                label="Models"
                placeholder="Nhập model và nhấn Enter (ví dụ: gpt-4.1-mini)"
                value={modelDraftByProvider[provider.id] ?? ""}
                onChange={(e) =>
                  setModelDraftByProvider((prev) => ({
                    ...prev,
                    [provider.id]: e.target.value,
                  }))
                }
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  addModel(
                    provider.id,
                    modelDraftByProvider[provider.id] ?? "",
                  );
                }}
              />
              <div className="min-h-7 flex flex-wrap gap-2">
                {provider.models.map((model) => (
                  <span
                    key={`${provider.id}-${model}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 border border-slate-700 text-[10px] font-mono text-slate-200"
                  >
                    <span className="select-text cursor-text">{model}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProvider(
                          provider.id,
                          "models",
                          provider.models.filter((item) => item !== model),
                        )
                      }
                      className="text-slate-400 hover:text-red-400 leading-none"
                      aria-label={`Xóa model ${model}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-slate-500 uppercase ml-1 tracking-widest">
                    API keys
                  </label>
                  <textarea
                    value={provider.apiKeys}
                    onChange={(e) =>
                      onUpdateProvider(provider.id, "apiKeys", e.target.value)
                    }
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-[10px] font-mono outline-none focus:border-blue-500/30 shadow-inner h-20 resize-none"
                  />
                </div>
                <Input
                  label="Endpoint tùy chỉnh"
                  placeholder="Ví dụ: https://api.openai.com/v1/chat/completions"
                  value={provider.endpoint}
                  onChange={(e) =>
                    onUpdateProvider(provider.id, "endpoint", e.target.value)
                  }
                />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="p-4 bg-slate-950 border border-slate-800 rounded-xl space-y-4 shadow-xl text-white">
            <div className="flex items-center gap-2 text-pink-500 font-black uppercase text-[9px] border-b border-slate-800 pb-2">
              <Monitor size={14} /> Tỉ lệ khung hình mặc định
            </div>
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
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border transition-all ${aspectRatio === item.val ? "bg-pink-600/10 border-pink-500 text-pink-500 shadow-inner" : "bg-slate-900 border-slate-800 text-slate-500 hover:border-slate-600"}`}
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
          </div>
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
                <div
                  key={key}
                  className="p-4 bg-slate-950/50 border border-slate-800 rounded-xl space-y-4 text-white"
                >
                  <div className="text-slate-300 font-black uppercase text-[9px] border-b border-slate-800 pb-2">
                    {featureLabels[key]}
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <Select
                      label="Provider"
                      value={featureConfig[key].providerId}
                      disabled={noProviders}
                      onChange={(e) =>
                        setFeatureConfig((prev) => ({
                          ...prev,
                          [key]: {
                            ...prev[key],
                            providerId: e.target.value,
                            model:
                              providers.find(
                                (provider) => provider.id === e.target.value,
                              )?.models[0] ?? "",
                          },
                        }))
                      }
                      options={providerOptions}
                    />
                    <Select
                      label="Model"
                      value={featureConfig[key].model}
                      disabled={modelDisabled}
                      onChange={(e) =>
                        setFeatureConfig((prev) => ({
                          ...prev,
                          [key]: { ...prev[key], model: e.target.value },
                        }))
                      }
                      options={
                        modelOptions.length > 0
                          ? modelOptions
                          : noProviders
                            ? [{ label: "Chưa có provider", value: "" }]
                            : !selectedProvider
                              ? [{ label: "Chưa chọn provider", value: "" }]
                              : [{ label: "Provider chưa có model", value: "" }]
                      }
                    />
                  </div>
                </div>
              );
            },
          )}
        </div>
      )}
    </ModalFrame>
  );
};

export default SettingsModal;
