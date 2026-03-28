import { useEffect, useState } from "react";
import { useI18n } from "../../../i18n";

interface ScriptEditorPanelProps {
  script: string;
  onChange: (nextValue: string) => void;
}

const ScriptEditorPanel: React.FC<ScriptEditorPanelProps> = ({
  script,
  onChange,
}) => {
  const { t } = useI18n();
  const [draft, setDraft] = useState(script);

  useEffect(() => {
    setDraft(script);
  }, [script]);

  useEffect(() => {
    if (draft === script) {
      return;
    }
    const timeoutId = window.setTimeout(() => {
      onChange(draft);
    }, 250);
    return () => window.clearTimeout(timeoutId);
  }, [draft, onChange, script]);

  return (
    <div className="flex-1 flex flex-col">
      <div className="py-1 space-y-2 flex-1 flex flex-col min-h-0">
        <textarea
          className="scrollbar flex-1 bg-slate-950/60 border border-slate-800 rounded-xl p-2 outline-none focus:border-pink-500/30 font-mono leading-relaxed resize-none shadow-inner text-white text-[10px]"
          value={draft}
          spellCheck={false}
          onBlur={() => {
            if (draft !== script) {
              onChange(draft);
            }
          }}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t("Enter script...")}
        />
      </div>
    </div>
  );
};

export default ScriptEditorPanel;
