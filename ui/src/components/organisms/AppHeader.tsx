import { useEffect, type RefObject } from "react";
import {
  Bot,
  CheckCircle2,
  ClipboardPenLine,
  Download,
  FileAudio,
  HardDrive,
  ImagePlus,
  LogOut,
  MessageSquare,
  Mic2,
  RefreshCw,
  Save,
  Settings2,
  Video,
} from "lucide-react";
import { Divider, WindowControls } from "../atoms";
import { MenuActionItem, ProjectMenuButton } from "../molecules";
import type { Project } from "../../types";
import type { AiFeature } from "../../hooks/aiStudio/appShared";
import { useI18n } from "../../i18n";

interface AppHeaderProps {
  project: Project;
  saveStatus: string;
  activeAiFeature: AiFeature | null;
  isAiMenuOpen: boolean;
  isProjectMenuOpen: boolean;
  setIsAiMenuOpen: (v: boolean) => void;
  setIsProjectMenuOpen: (v: boolean) => void;
  aiMenuRef?: RefObject<HTMLDivElement | null>;
  projectMenuRef?: RefObject<HTMLDivElement | null>;
  onOpenAiFeature: (feature: AiFeature) => void;
  onSave: () => void;
  onExport: () => void;
  onOpenFolder: () => void;
  onSettings: () => void;
  onCloseProject: () => void;
}

const AppHeader: React.FC<AppHeaderProps> = ({
  project,
  saveStatus,
  activeAiFeature,
  isAiMenuOpen,
  isProjectMenuOpen,
  setIsAiMenuOpen,
  setIsProjectMenuOpen,
  aiMenuRef,
  projectMenuRef,
  onOpenAiFeature,
  onSave,
  onExport,
  onOpenFolder,
  onSettings,
  onCloseProject,
}) => {
  const { t } = useI18n();

  const runMenuAction = (action: () => void) => {
    setIsProjectMenuOpen(false);
    action();
  };

  const runAiAction = (action: () => void) => {
    setIsAiMenuOpen(false);
    action();
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node | null;

      if (
        isProjectMenuOpen &&
        projectMenuRef?.current &&
        target &&
        !projectMenuRef.current.contains(target)
      ) {
        setIsProjectMenuOpen(false);
      }

      if (
        isAiMenuOpen &&
        aiMenuRef?.current &&
        target &&
        !aiMenuRef.current.contains(target)
      ) {
        setIsAiMenuOpen(false);
      }
    }

    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [
    aiMenuRef,
    isAiMenuOpen,
    isProjectMenuOpen,
    projectMenuRef,
    setIsAiMenuOpen,
    setIsProjectMenuOpen,
  ]);

  return (
    <header className="z-[60] flex h-10 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/90 pywebview-drag-region shadow-lg">
      <div className="flex h-full items-center gap-3 pl-2 no-drag">
        <div className="flex items-center gap-2">
          <div className="rounded bg-pink-600 p-0.5 text-white shadow-lg">
            <Video size={14} />
          </div>
          <span className="text-[10px] font-black uppercase italic tracking-tighter text-white">
            Easy Studio
          </span>
        </div>

        <Divider className="mx-1 h-4 w-px opacity-50" />

        <div className="relative" ref={projectMenuRef}>
          <ProjectMenuButton
            isOpen={isProjectMenuOpen}
            onToggle={() => setIsProjectMenuOpen(!isProjectMenuOpen)}
          />

          {isProjectMenuOpen ? (
            <div className="absolute left-0 top-full z-[70] mt-1 w-52 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl ring-1 ring-white/5 animate-in fade-in slide-in-from-top-1">
              <div className="space-y-1 p-1.5">
                <MenuActionItem
                  icon={saveStatus === "saving" ? RefreshCw : Save}
                  label={t("Save project")}
                  onClick={() => runMenuAction(onSave)}
                  spinning={saveStatus === "saving"}
                  rightSlot={
                    saveStatus === "success" ? (
                      <CheckCircle2 size={12} className="text-emerald-500" />
                    ) : null
                  }
                />
                <MenuActionItem
                  icon={Download}
                  label={t("Export video")}
                  onClick={() => runMenuAction(onExport)}
                />
                <MenuActionItem
                  icon={HardDrive}
                  label={t("Open project folder")}
                  onClick={() => runMenuAction(onOpenFolder)}
                />
                <MenuActionItem
                  icon={Settings2}
                  label={t("System Settings")}
                  onClick={() => runMenuAction(onSettings)}
                />
                <Divider className="mx-2 my-1" />
                <MenuActionItem
                  icon={LogOut}
                  label={t("Close project")}
                  onClick={() => runMenuAction(onCloseProject)}
                  danger
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative" ref={aiMenuRef}>
          <ProjectMenuButton
            label="AI"
            icon={Bot}
            isOpen={isAiMenuOpen}
            onToggle={() => setIsAiMenuOpen(!isAiMenuOpen)}
            active={activeAiFeature !== null}
          />

          {isAiMenuOpen ? (
            <div className="absolute left-0 top-full z-[70] mt-1 w-52 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl ring-1 ring-white/5 animate-in fade-in slide-in-from-top-1">
              <div className="space-y-1 p-1.5">
                <MenuActionItem
                  icon={FileAudio}
                  label={t("Extract Script")}
                  onClick={() => runAiAction(() => onOpenAiFeature("extract"))}
                />
                <MenuActionItem
                  icon={MessageSquare}
                  label={t("Generate Captions")}
                  onClick={() => runAiAction(() => onOpenAiFeature("caption"))}
                />
                <MenuActionItem
                  icon={ClipboardPenLine}
                  label={t("Rewrite Captions")}
                  onClick={() =>
                    runAiAction(() => onOpenAiFeature("captionRewrite"))
                  }
                />
                <MenuActionItem
                  icon={ImagePlus}
                  label={t("Create Image")}
                  onClick={() => runAiAction(() => onOpenAiFeature("image"))}
                />
                <MenuActionItem
                  icon={Mic2}
                  label={t("Generate Voice-over")}
                  onClick={() => runAiAction(() => onOpenAiFeature("voice"))}
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="pointer-events-none flex h-full flex-1 items-center justify-center">
        <span className="truncate px-4 text-[8px] font-mono uppercase tracking-[0.3em] text-slate-300 opacity-40">
          {project?.name}
        </span>
      </div>

      <div className="flex h-full items-center pr-1 no-drag">
        <WindowControls />
      </div>
    </header>
  );
};

export default AppHeader;
