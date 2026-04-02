import { useEffect, type RefObject } from "react";
import {
  Bot,
  CheckCircle2,
  Download,
  FileAudio,
  HardDrive,
  LogOut,
  MessageSquare,
  Mic2,
  RefreshCw,
  Redo2,
  Scissors,
  Save,
  Settings2,
  Undo2,
} from "lucide-react";
import logoUrl from "/logo.svg";
import { Divider, WindowControls } from "../atoms";
import { MenuActionItem, ProjectMenuButton } from "../molecules";
import { useI18n } from "../../i18n";
import { useAiStudioStore } from "../../stores/aiStudioStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useSettingsStore } from "../../stores/settingsStore";
import { useShellUiStore } from "../../stores/shellUiStore";

interface AppHeaderProps {
  aiMenuRef?: RefObject<HTMLDivElement | null>;
  projectMenuRef?: RefObject<HTMLDivElement | null>;
}

const AppHeader: React.FC<AppHeaderProps> = ({ aiMenuRef, projectMenuRef }) => {
  const { t } = useI18n();
  const project = useProjectSessionStore((state) => state.project);
  const saveStatus = useProjectSessionStore((state) => state.saveStatus);
  const isProjectMenuOpen = useProjectSessionStore(
    (state) => state.isProjectMenuOpen,
  );
  const setIsProjectMenuOpen = useProjectSessionStore(
    (state) => state.setIsProjectMenuOpen,
  );
  const handleSaveProject = useProjectSessionStore(
    (state) => state.handleSaveProject,
  );
  const handleExportVideo = useProjectSessionStore(
    (state) => state.handleExportVideo,
  );
  const handleOpenFolder = useProjectSessionStore(
    (state) => state.handleOpenFolder,
  );
  const refreshProject = useProjectSessionStore(
    (state) => state.refreshProject,
  );
  const canRedo = useProjectSessionStore((state) => state.canRedo);
  const canUndo = useProjectSessionStore((state) => state.canUndo);
  const closeProject = useProjectSessionStore((state) => state.closeProject);
  const redoProjectChange = useProjectSessionStore(
    (state) => state.redoProjectChange,
  );
  const undoProjectChange = useProjectSessionStore(
    (state) => state.undoProjectChange,
  );
  const activeAiFeature = useAiStudioStore((state) => state.activeAiFeature);
  const openAiFeature = useAiStudioStore((state) => state.openAiFeature);
  const isAiMenuOpen = useShellUiStore((state) => state.isAiMenuOpen);
  const setIsAiMenuOpen = useShellUiStore((state) => state.setIsAiMenuOpen);
  const setIsSettingsModalOpen = useSettingsStore(
    (state) => state.setIsSettingsModalOpen,
  );

  const runMenuAction = (action: () => void) => {
    setIsProjectMenuOpen?.(false);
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
        setIsProjectMenuOpen?.(false);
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
          <div className="rounded-md border border-white/10 bg-slate-950/90 p-0.5 shadow-lg ring-1 ring-white/5">
            <img
              src={logoUrl}
              alt="Easy Video Studio logo"
              className="h-4 w-4"
            />
          </div>
          <span className="text-[10px] font-black uppercase italic tracking-tighter text-white">
            Easy Studio
          </span>
        </div>

        <Divider className="mx-1 h-4 w-px opacity-50" />

        <div className="relative" ref={projectMenuRef}>
          <ProjectMenuButton
            isOpen={isProjectMenuOpen}
            onToggle={() => setIsProjectMenuOpen?.(!isProjectMenuOpen)}
          />

          {isProjectMenuOpen ? (
            <div className="absolute left-0 top-full z-[70] mt-1 w-52 overflow-hidden rounded-xl border border-slate-800 bg-slate-900 shadow-2xl ring-1 ring-white/5 animate-in fade-in slide-in-from-top-1">
              <div className="space-y-1 p-1.5">
                <MenuActionItem
                  icon={saveStatus === "saving" ? RefreshCw : Save}
                  label={t("Save project")}
                  onClick={() =>
                    handleSaveProject
                      ? runMenuAction(() => void handleSaveProject())
                      : undefined
                  }
                  spinning={saveStatus === "saving"}
                  rightSlot={
                    saveStatus === "success" ? (
                      <CheckCircle2 size={12} className="text-emerald-500" />
                    ) : null
                  }
                />
                <MenuActionItem
                  icon={Undo2}
                  label={t("Undo")}
                  onClick={
                    undoProjectChange
                      ? () => runMenuAction(undoProjectChange)
                      : undefined
                  }
                  disabled={!canUndo}
                />
                <MenuActionItem
                  icon={Redo2}
                  label={t("Redo")}
                  onClick={
                    redoProjectChange
                      ? () => runMenuAction(redoProjectChange)
                      : undefined
                  }
                  disabled={!canRedo}
                />
                <Divider className="mx-2 my-1" />
                <MenuActionItem
                  icon={Download}
                  label={t("Export video")}
                  onClick={() =>
                    handleExportVideo
                      ? runMenuAction(() => void handleExportVideo())
                      : undefined
                  }
                />
                <MenuActionItem
                  icon={RefreshCw}
                  label={t("Refresh project")}
                  onClick={() =>
                    refreshProject
                      ? runMenuAction(() => void refreshProject())
                      : undefined
                  }
                />
                <MenuActionItem
                  icon={HardDrive}
                  label={t("Open project folder")}
                  onClick={() =>
                    handleOpenFolder
                      ? runMenuAction(() => void handleOpenFolder())
                      : undefined
                  }
                />
                <MenuActionItem
                  icon={Settings2}
                  label={t("System Settings")}
                  onClick={() =>
                    setIsSettingsModalOpen
                      ? runMenuAction(() => setIsSettingsModalOpen?.(true))
                      : undefined
                  }
                />
                <Divider className="mx-2 my-1" />
                <MenuActionItem
                  icon={LogOut}
                  label={t("Close project")}
                  onClick={() =>
                    closeProject ? runMenuAction(closeProject) : undefined
                  }
                  danger
                />
              </div>
            </div>
          ) : null}
        </div>

        <div className="relative" ref={aiMenuRef}>
          <ProjectMenuButton
            label={t("AI")}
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
                  onClick={() =>
                    openAiFeature
                      ? runAiAction(() => openAiFeature("extract"))
                      : undefined
                  }
                />
                <MenuActionItem
                  icon={MessageSquare}
                  label={t("Generate Captions")}
                  onClick={() =>
                    openAiFeature
                      ? runAiAction(() => openAiFeature("caption"))
                      : undefined
                  }
                />
                <MenuActionItem
                  icon={Mic2}
                  label={t("Generate Voice-over")}
                  onClick={() =>
                    openAiFeature
                      ? runAiAction(() => openAiFeature("voice"))
                      : undefined
                  }
                />
                <MenuActionItem
                  icon={Scissors}
                  label={t("Split Captions")}
                  onClick={() =>
                    openAiFeature
                      ? runAiAction(() => openAiFeature("caption_split"))
                      : undefined
                  }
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
