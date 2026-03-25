import React from "react";
import {
  ChevronRight,
  Clock3,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Layout,
  Plus,
  SearchCode,
  Video,
} from "lucide-react";
import Button from "../atoms/Button";
import Input from "../atoms/Input";
import ModalFrame from "../atoms/ModalFrame";
import WindowControls from "../atoms/WindowControls";
import type { RecentProject } from "../types/index";

interface WelcomeScreenProps {
  onNewProject: () => void | Promise<void>;
  onLoadProject: () => void | Promise<void>;
  onOpenRecent: (proj: RecentProject) => void | Promise<void>;
  onBrowseProjectPath: () => void | Promise<void>;
  isNewProjectModalOpen: boolean;
  setIsNewProjectModalOpen: (v: boolean) => void;
  newProjectName: string;
  setNewProjectName: (v: string) => void;
  newProjectPath: string;
  setNewProjectPath: (v: string) => void;
  newProjectRatio: string;
  setNewProjectRatio: (v: string) => void;
  recentProjects: RecentProject[];
  isCreatingProject: boolean;
}

const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  onNewProject,
  onLoadProject,
  onOpenRecent,
  onBrowseProjectPath,
  isNewProjectModalOpen,
  setIsNewProjectModalOpen,
  newProjectName,
  setNewProjectName,
  newProjectPath,
  setNewProjectPath,
  newProjectRatio,
  setNewProjectRatio,
  recentProjects,
  isCreatingProject,
}) => {
  return (
    <div className="h-screen bg-slate-950 flex flex-col overflow-hidden select-none font-sans relative">
      <div className="absolute top-0 left-0 right-0 h-10 pywebview-drag-region z-50 flex justify-end p-1">
        <WindowControls transparent />
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-8 z-40">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-12 items-center">
          <div className="space-y-6 text-center md:text-left text-white">
            <div className="flex items-center gap-4 justify-center md:justify-start">
              <div className="p-3 bg-pink-600 rounded-2xl shadow-2xl shadow-pink-900/40">
                <Video size={48} />
              </div>
              <div>
                <h1 className="text-4xl font-black text-white uppercase tracking-tighter italic leading-none">
                  Easy Video Studio
                </h1>
                <p className="text-slate-500 font-mono text-xs uppercase tracking-widest mt-2">
                  Biên tập video AI thông minh
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <Button
                variant="primary"
                size="lg"
                className="px-10"
                onClick={() => setIsNewProjectModalOpen(true)}
              >
                <FolderPlus size={18} /> Dự án mới
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="px-10"
                onClick={onLoadProject}
              >
                <FolderOpen size={18} /> Mở dự án
              </Button>
            </div>
          </div>
          <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-6 space-y-6 flex flex-col">
            <div className="flex items-center gap-2 text-white">
              <Clock3 size={16} className="text-blue-400" />
              <h2 className="text-xs font-black text-slate-300 uppercase tracking-widest">
                Dự án gần đây
              </h2>
            </div>
            <div className="space-y-2 overflow-y-auto custom-scrollbar max-h-[350px] pr-1">
              {recentProjects.length === 0 && (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-center text-slate-500 text-[11px]">
                  Chưa có dự án gần đây.
                </div>
              )}
              {recentProjects.map((proj) => (
                <button
                  key={proj.projectFilePath ?? proj.id}
                  onClick={() => onOpenRecent(proj)}
                  className="w-full p-4 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-2xl flex items-center justify-between group transition-all text-white"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-slate-950 rounded-lg group-hover:text-blue-400 transition-colors text-white">
                      <FileText size={20} />
                    </div>
                    <div className="text-left overflow-hidden">
                      <p className="text-sm font-bold text-white truncate">
                        {proj.name}
                      </p>
                      <p className="text-[9px] text-slate-600 font-mono truncate">
                        {proj.path}
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-slate-700 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <ModalFrame
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
        title="Dự án mới"
        icon={Plus}
        width="w-[480px]"
        footer={
          <Button onClick={onNewProject} disabled={isCreatingProject}>
            {isCreatingProject ? "Đang khởi tạo..." : "Khởi tạo ngay"}
          </Button>
        }
      >
        <div className="space-y-5">
          <Input
            label="Tên dự án"
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            autoFocus
          />
          <div className="space-y-1 w-full text-white">
            <label className="text-[8px] font-black text-slate-500 uppercase ml-1 tracking-widest">
              Thư mục lưu trữ
            </label>
            <div className="flex gap-2">
              <div className="flex-1 relative">
                <input
                  value={newProjectPath}
                  onChange={(e) => setNewProjectPath(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-2.5 py-1.5 text-[10px] font-mono text-slate-300 outline-none focus:border-blue-500/40 transition-all shadow-inner"
                />
                <Folder
                  size={12}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-600"
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={onBrowseProjectPath}
              >
                <SearchCode size={14} />
              </Button>
            </div>
          </div>
          <div className="space-y-2 text-white">
            <label className="text-[8px] font-black text-slate-500 uppercase ml-1 tracking-widest">
              Tỉ lệ khung hình
            </label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { val: "9:16", label: "TikTok/Reels" },
                { val: "16:9", label: "Widescreen" },
              ].map((r) => (
                <button
                  key={r.val}
                  onClick={() => setNewProjectRatio(r.val)}
                  className={`p-4 rounded-2xl border text-center transition-all ${newProjectRatio === r.val ? "bg-blue-600/10 border-blue-500 text-blue-400" : "bg-slate-950 border border-slate-800 text-slate-500 hover:bg-slate-900"}`}
                >
                  <div className="flex justify-center mb-2 shrink-0">
                    {r.val === "9:16" ? (
                      <Layout className="rotate-90" />
                    ) : (
                      <Layout />
                    )}
                  </div>
                  <p className="text-[10px] font-black uppercase">{r.val}</p>
                  <p className="text-[8px] opacity-60 uppercase">{r.label}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </ModalFrame>
    </div>
  );
};

export default WelcomeScreen;
