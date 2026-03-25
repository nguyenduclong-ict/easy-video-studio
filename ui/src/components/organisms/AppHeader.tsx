import { type RefObject } from "react";
import {
  CheckCircle2,
  Download,
  HardDrive,
  LogOut,
  RefreshCw,
  Save,
  Settings2,
  Video,
} from "lucide-react";
import { Divider, WindowControls } from "../atoms";
import { MenuActionItem, ProjectMenuButton } from "../molecules";
import type { Project } from "../../types";

interface AppHeaderProps {
  project: Project;
  saveStatus: string;
  isProjectMenuOpen: boolean;
  setIsProjectMenuOpen: (v: boolean) => void;
  projectMenuRef?: RefObject<HTMLDivElement | null>;
  onSave: () => void;
  onExport: () => void;
  onOpenFolder: () => void;
  onSettings: () => void;
  onCloseProject: () => void;
}

const AppHeader: React.FC<AppHeaderProps> = ({
  project,
  saveStatus,
  isProjectMenuOpen,
  setIsProjectMenuOpen,
  projectMenuRef,
  onSave,
  onExport,
  onOpenFolder,
  onSettings,
  onCloseProject,
}) => {
  const runMenuAction = (action: () => void) => {
    setIsProjectMenuOpen(false);
    action();
  };

  return (
    <header className="border-b border-slate-800 bg-slate-900/90 z-[60] flex items-center justify-between shadow-lg shrink-0 pywebview-drag-region h-10">
      <div className="flex items-center h-full no-drag pl-2 gap-3">
        <div className="flex items-center gap-2">
          <div className="bg-pink-600 p-0.5 rounded text-white shadow-lg">
            <Video size={14} />
          </div>
          <span className="text-[10px] font-black text-white uppercase italic tracking-tighter">
            Easy Studio
          </span>
        </div>

        <Divider className="h-4 w-px mx-1 opacity-50" />

        <div className="relative" ref={projectMenuRef}>
          <ProjectMenuButton
            isOpen={isProjectMenuOpen}
            onToggle={() => setIsProjectMenuOpen(!isProjectMenuOpen)}
          />

          {isProjectMenuOpen ? (
            <div className="absolute top-full left-0 mt-1 w-52 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-1 z-[70] ring-1 ring-white/5">
              <div className="p-1.5 space-y-1">
                <MenuActionItem
                  icon={saveStatus === "saving" ? RefreshCw : Save}
                  label="Lưu dự án"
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
                  label="Xuất video"
                  onClick={() => runMenuAction(onExport)}
                />
                <MenuActionItem
                  icon={HardDrive}
                  label="Mở thư mục dự án"
                  onClick={() => runMenuAction(onOpenFolder)}
                />
                <MenuActionItem
                  icon={Settings2}
                  label="Cài đặt hệ thống"
                  onClick={() => runMenuAction(onSettings)}
                />
                <Divider className="my-1 mx-2" />
                <MenuActionItem
                  icon={LogOut}
                  label="Thoát dự án"
                  onClick={() => runMenuAction(onCloseProject)}
                  danger
                />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex-1 h-full flex items-center justify-center pointer-events-none">
        <span className="text-[8px] font-mono text-slate-600 uppercase tracking-[0.3em] opacity-40 truncate px-4">
          {project?.name || "Vô danh"}
        </span>
      </div>

      <div className="flex items-center h-full no-drag pr-1">
        <WindowControls />
      </div>
    </header>
  );
};

export default AppHeader;
