import { Trash2 } from "lucide-react";
import { Badge, IconButton, Input, Select } from "../../atoms";
import SettingsSection from "./SettingsSection";
import type { ProviderConfig } from "../../../types";
import { useI18n } from "../../../i18n";

interface ProviderSelectRowProps {
  provider: ProviderConfig;
  modelDraft: string;
  onModelDraftChange: (value: string) => void;
  onAddModel: () => void;
  onUpdateProvider: (
    id: string,
    field: keyof ProviderConfig,
    value: string | string[],
  ) => void;
  onRemoveProvider: () => void;
}

const ProviderSelectRow: React.FC<ProviderSelectRowProps> = ({
  provider,
  modelDraft,
  onModelDraftChange,
  onAddModel,
  onUpdateProvider,
  onRemoveProvider,
}) => {
  const { t } = useI18n();

  return (
    <SettingsSection className="relative bg-slate-950/50">
      <IconButton
        icon={Trash2}
        onClick={onRemoveProvider}
        className="absolute top-4 right-4 hover:text-red-400"
      />
      <div className="grid grid-cols-2 gap-4">
        <Input
          label={t("Provider Name")}
          value={provider.name}
          onChange={(e) =>
            onUpdateProvider(provider.id, "name", e.target.value)
          }
        />
        <Select
          label={t("Type")}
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
        label={t("Models")}
        placeholder={t(
          "Enter a model and press Enter (for example: gpt-4.1-mini)",
        )}
        value={modelDraft}
        onChange={(e) => onModelDraftChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          onAddModel();
        }}
      />
      <div className="min-h-7 flex flex-wrap gap-2">
        {provider.models.map((model) => (
          <Badge
            key={`${provider.id}-${model}`}
            className="gap-1 border border-slate-700 bg-slate-900 text-slate-200"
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
              aria-label={t("Remove model {{model}}", { model })}
            >
              ×
            </button>
          </Badge>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-[8px] font-bold text-slate-500 ml-1 tracking-widest">
            {t("API keys")}
          </label>
          <textarea
            value={provider.apiKeys}
            spellCheck={false}
            onChange={(e) =>
              onUpdateProvider(provider.id, "apiKeys", e.target.value)
            }
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2.5 py-2 text-[10px] font-mono outline-none focus:border-blue-500/30 shadow-inner h-20 resize-none"
          />
        </div>
        <Input
          label={t("Custom Endpoint")}
          placeholder={t(
            "For example: https://api.openai.com/v1/chat/completions",
          )}
          value={provider.endpoint}
          onChange={(e) =>
            onUpdateProvider(provider.id, "endpoint", e.target.value)
          }
        />
      </div>
    </SettingsSection>
  );
};

export default ProviderSelectRow;
