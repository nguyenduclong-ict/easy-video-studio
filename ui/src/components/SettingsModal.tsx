import React from "react";
import { Layout, Monitor, Plus, Settings2, Square, Trash2 } from "lucide-react";
import Button from "../atoms/Button";
import IconButton from "../atoms/IconButton";
import Input from "../atoms/Input";
import ModalFrame from "../atoms/ModalFrame";
import Select from "../atoms/Select";

interface Provider {
  id: string;
  name: string;
  type: string;
  models: string[];
  apiKeys: string;
  endpoint: string;
}

interface FeatureConfig {
  [key: string]: { providerId: string; model: string };
}

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settingsTab: string;
  setSettingsTab: (v: string) => void;
  providers: Provider[];
  setProviders: (updater: (prev: Provider[]) => Provider[]) => void;
  featureConfig: FeatureConfig;
  setFeatureConfig: (updater: (prev: FeatureConfig) => FeatureConfig) => void;
  aspectRatio: string;
  setAspectRatio: (v: string) => void;
  onAddProvider: () => void;
  onUpdateProvider: (id: string, field: string, value: any) => void;
}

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
}) => {
  return (
    <ModalFrame
      isOpen={isOpen}
      onClose={onClose}
      title="Cài đặt hệ thống"
      icon={Settings2}
      width="w-[640px]"
      footer={
        <Button variant="primary" size="md" onClick={onClose}>
          LƯU THAY ĐỔI
        </Button>
      }
    >
      <div className="flex bg-slate-950/50 border-b border-slate-800 -mx-4 -mt-5 px-5 gap-6 mb-6 shrink-0">
        <button
          onClick={() => setSettingsTab("providers")}
          className={`py-3 text-[9px] font-black uppercase tracking-widest transition-all relative ${settingsTab === "providers" ? "text-pink-500" : "text-slate-500 hover:text-slate-300"}`}
        >
          AI Providers
          {settingsTab === "providers" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          )}
        </button>
        <button
          onClick={() => setSettingsTab("features")}
          className={`py-3 text-[9px] font-black uppercase tracking-widest transition-all relative ${settingsTab === "features" ? "text-pink-500" : "text-slate-500 hover:text-slate-300"}`}
        >
          Cài đặt tính năng
          {settingsTab === "features" && (
            <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-pink-500" />
          )}
        </button>
      </div>
      {settingsTab === "providers" ? (
        <div className="space-y-4 text-white">
          <div className="flex justify-between items-center">
            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
              Danh sách Nhà cung cấp
            </span>
            <Button variant="secondary" size="sm" onClick={onAddProvider}>
              <Plus size={12} /> THÊM MỚI
            </Button>
          </div>
          {providers.map((p) => (
            <div
              key={p.id}
              className="p-4 bg-slate-950/50 border border-slate-800 rounded-xl space-y-4 relative group/p text-white"
            >
              <IconButton
                icon={Trash2}
                onClick={() =>
                  setProviders((prev) =>
                    prev.filter((item) => item.id !== p.id),
                  )
                }
                className="absolute top-4 right-4 hover:text-red-400"
              />
              <div className="grid grid-cols-2 gap-4">
                <Input
                  label="Tên Provider"
                  value={p.name}
                  onChange={(e) =>
                    onUpdateProvider(p.id, "name", e.target.value)
                  }
                />
                <Select
                  label="Loại"
                  value={p.type}
                  onChange={(e) =>
                    onUpdateProvider(p.id, "type", e.target.value)
                  }
                  options={[
                    { label: "OpenAI", value: "openai" },
                    { label: "Google AI", value: "googleai" },
                  ]}
                />
              </div>
              <Input
                label="Models (Dấu phẩy)"
                value={p.models.join(", ")}
                onChange={(e) =>
                  onUpdateProvider(
                    p.id,
                    "models",
                    e.target.value.split(",").map((s) => s.trim()),
                  )
                }
              />
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[8px] font-black text-slate-500 uppercase ml-1 tracking-widest">
                    API Keys
                  </label>
                  <textarea
                    value={p.apiKeys}
                    onChange={(e) =>
                      onUpdateProvider(p.id, "apiKeys", e.target.value)
                    }
                    className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-[10px] font-mono outline-none focus:border-blue-500/30 shadow-inner h-20 resize-none"
                  />
                </div>
                <Input
                  label="Custom Endpoint"
                  value={p.endpoint}
                  onChange={(e) =>
                    onUpdateProvider(p.id, "endpoint", e.target.value)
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
              <Monitor size={14} /> Tỉ lệ khung hình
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
          {Object.entries({
            imageSearch: "Tìm hình ảnh",
            musicSearch: "Tìm nhạc nền",
          }).map(([k, l]) => (
            <div
              key={k}
              className="p-4 bg-slate-950/50 border border-slate-800 rounded-xl space-y-4 text-white"
            >
              <div className="text-slate-300 font-black uppercase text-[9px] border-b border-slate-800 pb-2">
                {l}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Provider"
                  value={featureConfig[k].providerId}
                  onChange={(e) =>
                    setFeatureConfig((prev) => ({
                      ...prev,
                      [k]: { ...prev[k], providerId: e.target.value },
                    }))
                  }
                  options={providers.map((p) => ({
                    label: p.name,
                    value: p.id,
                  }))}
                />
                <Select
                  label="Model"
                  value={featureConfig[k].model}
                  onChange={(e) =>
                    setFeatureConfig((prev) => ({
                      ...prev,
                      [k]: { ...prev[k], model: e.target.value },
                    }))
                  }
                  options={
                    providers
                      .find((p) => p.id === featureConfig[k].providerId)
                      ?.models.map((m) => ({ label: m, value: m })) || []
                  }
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </ModalFrame>
  );
};

export default SettingsModal;
