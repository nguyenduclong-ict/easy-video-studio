import React, { RefObject } from "react";
import {
  FileText,
  Image as ImageIcon,
  Move,
  Music,
  Music2,
  Sparkles,
  Upload,
  Wand,
} from "lucide-react";
import IconButton from "../atoms/IconButton";
import SectionHeader from "../atoms/SectionHeader";
import { Project, ProjectElement } from "../types/index";

const libraryItems = [
  {
    id: "lib1",
    type: "image",
    name: "Nature_HD.jpg",
    url: "https://images.unsplash.com/photo-1441974231531-c6227db76b6e?w=800",
  },
  { id: "lib2", type: "audio", name: "Chill_BGM.mp3" },
  {
    id: "lib3",
    type: "image",
    name: "Cyberpunk_City.jpg",
    url: "https://images.unsplash.com/photo-1470252649378-9c29740c9fa8?w=800",
  },
  { id: "lib6", type: "effect", name: "Flash_Transition" },
];

interface LeftSidebarProps {
  project: Project;
  setProject: (updater: (prev: Project | null) => Project | null) => void;
  leftSidebarTab: string;
  setLeftSidebarTab: (v: string) => void;
  libraryFilter: string;
  setLibraryFilter: (v: string) => void;
  fileInputRef: RefObject<HTMLInputElement | null>;
  setIsAssetGenModalOpen: (v: boolean) => void;
  onLibraryDragStart: (e: React.DragEvent, item: any) => void;
}

const LeftSidebar: React.FC<LeftSidebarProps> = ({
  project,
  setProject,
  leftSidebarTab,
  setLeftSidebarTab,
  libraryFilter,
  setLibraryFilter,
  fileInputRef,
  setIsAssetGenModalOpen,
  onLibraryDragStart,
}) => {
  return (
    <div className="w-80 border-r border-slate-800 flex flex-col bg-slate-900/40 z-30 shadow-2xl">
      <div className="flex bg-slate-900/80 p-1 border-b border-slate-800 shrink-0">
        <button
          onClick={() => setLeftSidebarTab("script")}
          className={`flex-1 py-1 rounded text-[8px] font-black uppercase tracking-widest transition-none border ${leftSidebarTab === "script" ? "bg-slate-800 text-pink-500 shadow-sm border-white/5" : "text-slate-500 hover:text-slate-300 border-transparent"}`}
        >
          Kịch bản
        </button>
        <button
          onClick={() => setLeftSidebarTab("library")}
          className={`flex-1 py-1 rounded text-[8px] font-black uppercase tracking-widest transition-none border ${leftSidebarTab === "library" ? "bg-slate-800 text-pink-500 shadow-sm border-white/5" : "text-slate-500 hover:text-slate-300 border-transparent"}`}
        >
          Thư viện
        </button>
      </div>
      <div className="flex-1 flex flex-col overflow-hidden">
        {leftSidebarTab === "script" ? (
          <div className="flex-1 flex flex-col">
            <SectionHeader icon={FileText} title="Dữ liệu nguồn">
              <IconButton
                icon={Upload}
                onClick={() => fileInputRef.current!.click()}
                title="Upload Video"
              />
              <IconButton
                icon={Sparkles}
                onClick={() => setIsAssetGenModalOpen(true)}
                title="AI Studio"
              />
            </SectionHeader>
            <div className="px-2 py-1.5 space-y-2 flex-1 flex flex-col min-h-0">
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                onChange={(e) =>
                  e.target.files &&
                  e.target.files[0] &&
                  setProject((prev) =>
                    prev
                      ? {
                          ...prev,
                          sourceVideo: e.target.files![0].name,
                        }
                      : null,
                  )
                }
              />
              {project.sourceVideo && (
                <div className="flex items-center gap-2 px-2 py-1 bg-slate-950/80 rounded-lg border border-slate-800 shadow-inner font-bold text-slate-300 truncate">
                  {project.sourceVideo}
                </div>
              )}
              <textarea
                className="flex-1 bg-slate-950/60 border border-slate-800 rounded-xl p-2 outline-none focus:border-pink-500/30 font-mono leading-relaxed resize-none shadow-inner custom-scrollbar text-white text-[10px]"
                value={project.script}
                onChange={(e) =>
                  setProject((prev) =>
                    prev
                      ? {
                          ...prev,
                          script: e.target.value,
                        }
                      : null,
                  )
                }
                placeholder="Nhập kịch bản..."
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 flex overflow-hidden">
              <div className="w-14 flex-shrink-0 bg-slate-900/60 border-r border-slate-800 flex flex-col py-3 items-center gap-4">
                {[
                  { id: "image", icon: ImageIcon, label: "Ảnh" },
                  { id: "audio", icon: Music2, label: "Audio" },
                  { id: "effect", icon: Wand, label: "H.Ứng" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setLibraryFilter(tab.id)}
                    className={`group flex flex-col items-center gap-1 transition-all ${libraryFilter === tab.id ? "text-pink-500" : "text-slate-600 hover:text-slate-400"}`}
                  >
                    <div
                      className={`p-2 rounded-xl transition-all ${libraryFilter === tab.id ? "bg-pink-500/10 shadow-inner" : "group-hover:bg-slate-800"}`}
                    >
                      <tab.icon size={16} />
                    </div>
                    <span className="text-[7px] font-black uppercase tracking-tighter">
                      {tab.label}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-2 grid grid-cols-2 gap-2 content-start">
                {libraryItems
                  .filter((item) => item.type === libraryFilter)
                  .map((item) => (
                    <div
                      key={item.id}
                      draggable
                      onDragStart={(e) => onLibraryDragStart(e, item)}
                      className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden group hover:border-pink-500/50 transition-all relative shadow-lg aspect-square cursor-grab active:cursor-grabbing"
                    >
                      <div className="w-full h-full bg-slate-800 flex items-center justify-center relative overflow-hidden">
                        {item.type === "image" ? (
                          <img
                            src={(item as any).url}
                            className="w-full h-full object-cover opacity-60 group-hover:scale-105 transition-transform"
                            alt="t"
                          />
                        ) : (
                          <div className="flex flex-col items-center gap-1.5 opacity-40">
                            <Music size={24} className="text-blue-500" />
                            <span className="text-[6px] font-bold uppercase">
                              MP3
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center p-2 transition-all backdrop-blur-[1px] text-white font-black text-center">
                          <Move size={14} className="mb-1" />
                          <span className="text-[6px] uppercase leading-tight">
                            Kéo vào Timeline
                          </span>
                        </div>
                      </div>
                      <div className="absolute bottom-0 left-0 right-0 p-1 bg-slate-950/80 backdrop-blur-md border-t border-slate-800 text-center">
                        <p className="text-[7px] font-bold truncate text-slate-300 uppercase">
                          {item.name}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LeftSidebar;
