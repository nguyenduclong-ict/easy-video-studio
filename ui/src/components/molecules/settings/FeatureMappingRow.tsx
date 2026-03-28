import { Select } from "../../atoms";
import SettingsSection from "./SettingsSection";
import { useI18n } from "../../../i18n";

interface Option {
  label: string;
  value: string;
}

interface FeatureMappingRowProps {
  title: string;
  providerValue: string;
  providerOptions: Option[];
  providerDisabled: boolean;
  modelValue: string;
  modelOptions: Option[];
  modelDisabled: boolean;
  onProviderChange: (value: string) => void;
  onModelChange: (value: string) => void;
}

const FeatureMappingRow: React.FC<FeatureMappingRowProps> = ({
  title,
  providerValue,
  providerOptions,
  providerDisabled,
  modelValue,
  modelOptions,
  modelDisabled,
  onProviderChange,
  onModelChange,
}) => {
  const { t } = useI18n();

  return (
    <SettingsSection
      title={
        <div className="text-slate-300 font-black uppercase text-[9px] border-b border-slate-800 pb-2">
          {title}
        </div>
      }
      className="bg-slate-950/50"
    >
      <div className="grid grid-cols-2 gap-4">
        <Select
          label={t("Provider")}
          value={providerValue}
          disabled={providerDisabled}
          onChange={(e) => onProviderChange(e.target.value)}
          options={providerOptions}
        />
        <Select
          label={t("Model")}
          value={modelValue}
          disabled={modelDisabled}
          onChange={(e) => onModelChange(e.target.value)}
          options={modelOptions}
        />
      </div>
    </SettingsSection>
  );
};

export default FeatureMappingRow;
