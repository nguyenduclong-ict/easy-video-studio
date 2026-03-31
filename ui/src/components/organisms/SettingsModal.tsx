import { Layout, Monitor, Settings2, Square } from "lucide-react";
import { Button, ModalFrame, Select } from "../atoms";
import { SettingsSection } from "../molecules";
import type { UiLanguage } from "../../hooks/aiStudio/appShared";
import { useI18n } from "../../i18n";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  aspectRatio: string;
  setAspectRatio: (v: string) => void;
  uiLanguage: UiLanguage;
  setUiLanguage: React.Dispatch<React.SetStateAction<UiLanguage>>;
  onSave: () => void;
}

const SettingsTitleIcon = () => <Settings2 size={16} strokeWidth={2} />;

const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  aspectRatio,
  setAspectRatio,
  uiLanguage,
  setUiLanguage,
  onSave,
}) => {
  const { t } = useI18n();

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
      </div>
    </ModalFrame>
  );
};

export default SettingsModal;
