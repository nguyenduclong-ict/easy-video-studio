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
} from "lucide-react";
import { Button, Input, ModalFrame, WindowControls } from "../atoms";
import type { RecentProject } from "../../types";
import { useI18n } from "../../i18n";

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
  const { t } = useI18n();

  return (
    <div className="relative flex h-screen flex-col overflow-hidden bg-slate-950 font-sans select-none">
      <div className="absolute left-0 right-0 top-0 z-50 flex h-10 justify-end p-1 pywebview-drag-region">
        <WindowControls transparent />
      </div>
      <div className="z-40 flex flex-1 flex-col items-center justify-center p-8">
        <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-12 md:grid-cols-2">
          <div className="space-y-6 text-center text-white md:text-left">
            <div className="flex items-center justify-center gap-4 md:justify-start">
              <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-2 shadow-2xl shadow-fuchsia-950/30 ring-1 ring-white/5 backdrop-blur">
                <img
                  src="/logo.svg"
                  alt="Easy Video Studio logo"
                  className="h-14 w-14"
                />
              </div>
              <div>
                <h1 className="text-4xl font-black uppercase italic leading-none tracking-tighter text-white">
                  {t("Easy Video Studio")}
                </h1>
                <p className="mt-2 font-mono text-xs uppercase tracking-widest text-slate-500">
                  {t("Smart AI video editing")}
                </p>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Button
                variant="primary"
                size="lg"
                className="px-10"
                onClick={() => setIsNewProjectModalOpen(true)}
              >
                <FolderPlus size={18} /> {t("New Project")}
              </Button>
              <Button
                variant="secondary"
                size="lg"
                className="px-10"
                onClick={onLoadProject}
              >
                <FolderOpen size={18} /> {t("Open Project")}
              </Button>
            </div>
          </div>
          <div className="flex flex-col space-y-6 rounded-3xl border border-slate-800 bg-slate-900/50 p-6">
            <div className="flex items-center gap-2 text-white">
              <Clock3 size={16} className="text-blue-400" />
              <h2 className="text-xs font-black uppercase tracking-widest text-slate-300">
                {t("Recent Projects")}
              </h2>
            </div>
            <div className="scrollbar max-h-[350px] space-y-2 overflow-y-auto pr-1">
              {recentProjects.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-center text-[11px] text-slate-500">
                  {t("No recent projects yet.")}
                </div>
              ) : null}
              {recentProjects.map((proj) => (
                <button
                  key={proj.projectFilePath ?? proj.id}
                  onClick={() => onOpenRecent(proj)}
                  className="group flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 text-white transition-all hover:bg-slate-800"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="rounded-lg bg-slate-950 p-2 text-white transition-colors group-hover:text-blue-400">
                      <FileText size={20} />
                    </div>
                    <div className="min-w-0 flex-1 overflow-hidden text-left">
                      <p className="truncate text-sm font-bold text-white">
                        {proj.name}
                      </p>
                      <p className="truncate font-mono text-[9px] text-slate-600">
                        {proj.path}
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-slate-700" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <ModalFrame
        isOpen={isNewProjectModalOpen}
        onClose={() => setIsNewProjectModalOpen(false)}
        title={t("New Project")}
        icon={Plus}
        width="w-[480px]"
        footer={
          <Button onClick={onNewProject} disabled={isCreatingProject}>
            {isCreatingProject ? t("Creating...") : t("Create now")}
          </Button>
        }
      >
        <div className="space-y-5">
          <Input
            label={t("Project Name")}
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            autoFocus
          />
          <div className="w-full space-y-1 text-white">
            <label className="ml-1 text-[8px] font-black uppercase tracking-widest text-slate-500">
              {t("Storage Directory")}
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  value={newProjectPath}
                  spellCheck={false}
                  onChange={(e) => setNewProjectPath(e.target.value)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-2.5 text-[10px] font-mono text-slate-300 shadow-inner outline-none transition-all focus:border-blue-500/40"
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
            <label className="ml-1 text-[8px] font-black uppercase tracking-widest text-slate-500">
              {t("Aspect Ratio")}
            </label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { val: "9:16", label: "TikTok/Reels" },
                { val: "16:9", label: "Widescreen" },
              ].map((r) => (
                <button
                  key={r.val}
                  onClick={() => setNewProjectRatio(r.val)}
                  className={`rounded-2xl border p-4 text-center transition-all ${
                    newProjectRatio === r.val
                      ? "border-blue-500 bg-blue-600/10 text-blue-400"
                      : "border border-slate-800 bg-slate-950 text-slate-500 hover:bg-slate-900"
                  }`}
                >
                  <div className="mb-2 flex shrink-0 justify-center">
                    {r.val === "9:16" ? (
                      <Layout className="rotate-90" />
                    ) : (
                      <Layout />
                    )}
                  </div>
                  <p className="text-[10px] font-black uppercase">{r.val}</p>
                  <p className="text-[8px] uppercase opacity-60">{r.label}</p>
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
