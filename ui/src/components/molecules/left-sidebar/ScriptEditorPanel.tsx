import { FileText, Sparkles } from "lucide-react";
import { IconButton, SectionHeader } from "../../atoms";

interface ScriptEditorPanelProps {
  script: string;
  onChange: (nextValue: string) => void;
  onOpenAIStudio: () => void;
}

const ScriptEditorPanel: React.FC<ScriptEditorPanelProps> = ({
  script,
  onChange,
  onOpenAIStudio,
}) => (
  <div className="flex-1 flex flex-col">
    <SectionHeader icon={FileText} title="Script">
      <IconButton icon={Sparkles} onClick={onOpenAIStudio} title="AI Studio" />
    </SectionHeader>
    <div className="px-2 py-1.5 space-y-2 flex-1 flex flex-col min-h-0">
      <textarea
        className="flex-1 bg-slate-950/60 border border-slate-800 rounded-xl p-2 outline-none focus:border-pink-500/30 font-mono leading-relaxed resize-none shadow-inner custom-scrollbar text-white text-[10px]"
        value={script}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Nhập kịch bản..."
      />
    </div>
  </div>
);

export default ScriptEditorPanel;
