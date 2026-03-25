import React, { type RefObject } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Download,
  HardDrive,
  LogOut,
  Menu as MenuIcon,
  RefreshCw,
  Save,
  Settings2,
  Video,
} from "lucide-react";
import WindowControls from "../atoms/WindowControls";
import type { Project } from "../types/index";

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

        <div className="h-4 w-px bg-slate-800 mx-1 opacity-50" />

        <div className="relative" ref={projectMenuRef}>
          <button
            onClick={() => setIsProjectMenuOpen(!isProjectMenuOpen)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg transition-all ${isProjectMenuOpen ? "bg-slate-800 text-white shadow-inner" : "hover:bg-slate-800/50 text-slate-400 hover:text-slate-200"}`}
          >
            <MenuIcon size={14} />
            <span className="text-[9px] font-black uppercase tracking-widest">Menu</span>
            <ChevronDown
              size={10}
              className={`transition-transform duration-200 ${isProjectMenuOpen ? "rotate-180" : ""}`}
            />
          </button>

          {isProjectMenuOpen && (
            <div className="absolute top-full left-0 mt-1 w-52 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-1 z-[70] ring-1 ring-white/5">
              <div className="p-1.5 space-y-1">
                <button
                  onClick={() => runMenuAction(onSave)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-all group text-left"
                >
                  <div className="flex items-center gap-2">
                    {saveStatus === "saving" ? (
                      <RefreshCw size={14} className="animate-spin text-blue-400" />
                    ) : (
                      <Save size={14} className="group-hover:text-blue-400" />
                    )}
                    <span className="font-bold">Lưu dự án</span>
                  </div>
                  {saveStatus === "success" && (
                    <CheckCircle2 size={12} className="text-emerald-500" />
                  )}
                </button>
                <button
                  onClick={() => runMenuAction(onExport)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-all group text-left"
                >
                  <Download size={14} className="group-hover:text-blue-400" />
                  <span className="font-bold">Xuất video</span>
                </button>
                <button
                  onClick={() => runMenuAction(onOpenFolder)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-all group text-left"
                >
                  <HardDrive size={14} className="group-hover:text-blue-400" />
                  <span className="font-bold text-white">Mở thư mục dự án</span>
                </button>
                <button
                  onClick={() => runMenuAction(onSettings)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-all group text-left"
                >
                  <Settings2 size={14} className="group-hover:text-blue-400" />
                  <span className="font-bold">Cài đặt hệ thống</span>
                </button>
                <div className="h-px bg-slate-800 my-1 mx-2" />
                <button
                  onClick={() => runMenuAction(onCloseProject)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-red-500/10 text-red-400 hover:text-red-300 transition-all group text-left"
                >
                  <LogOut size={14} />
                  <span className="font-bold">Thoát dự án</span>
                </button>
              </div>
            </div>
          )}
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
