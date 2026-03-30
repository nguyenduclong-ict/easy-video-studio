import React from "react";
import { useI18n } from "../../i18n";

interface EditorTemplateProps {
  header: React.ReactNode;
  sidebar: React.ReactNode;
  preview: React.ReactNode;
  inspector: React.ReactNode;
  timeline: React.ReactNode;
  children?: React.ReactNode;
  sidebarWidth: number;
  inspectorWidth: number;
  minSidebarWidth: number;
  minPreviewWidth: number;
  minInspectorWidth: number;
  onSidebarWidthChange: (width: number) => void;
  onInspectorWidthChange: (width: number) => void;
}

const EditorTemplate: React.FC<EditorTemplateProps> = ({
  header,
  sidebar,
  preview,
  inspector,
  timeline,
  children,
  sidebarWidth,
  inspectorWidth,
  minSidebarWidth,
  minPreviewWidth,
  minInspectorWidth,
  onSidebarWidthChange,
  onInspectorWidthChange,
}) => {
  const { t } = useI18n();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [hoveredResizer, setHoveredResizer] = React.useState<
    "sidebar" | "inspector" | null
  >(null);
  const [activeResizer, setActiveResizer] = React.useState<
    "sidebar" | "inspector" | null
  >(null);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const clampLayout = () => {
      const totalWidth = container.clientWidth;
      const maxSidebar = Math.max(
        minSidebarWidth,
        totalWidth - minPreviewWidth - inspectorWidth,
      );
      const nextSidebar = Math.min(sidebarWidth, maxSidebar);
      if (nextSidebar !== sidebarWidth) {
        onSidebarWidthChange(nextSidebar);
      }

      const maxInspector = Math.max(
        minInspectorWidth,
        totalWidth - minPreviewWidth - nextSidebar,
      );
      const nextInspector = Math.min(inspectorWidth, maxInspector);
      if (nextInspector !== inspectorWidth) {
        onInspectorWidthChange(nextInspector);
      }
    };

    clampLayout();
    const observer = new ResizeObserver(clampLayout);
    observer.observe(container);
    return () => observer.disconnect();
  }, [
    inspectorWidth,
    minInspectorWidth,
    minPreviewWidth,
    minSidebarWidth,
    onInspectorWidthChange,
    onSidebarWidthChange,
    sidebarWidth,
  ]);

  const startResize = React.useCallback(
    (type: "sidebar" | "inspector", event: React.MouseEvent) => {
      event.preventDefault();
      setActiveResizer(type);
      const startX = event.clientX;
      const startSidebar = sidebarWidth;
      const startInspector = inspectorWidth;

      const handleMove = (moveEvent: MouseEvent) => {
        const container = containerRef.current;
        if (!container) {
          return;
        }
        const totalWidth = container.clientWidth;
        const delta = moveEvent.clientX - startX;
        if (type === "sidebar") {
          const maxSidebar = totalWidth - minPreviewWidth - inspectorWidth;
          const nextSidebar = Math.min(
            Math.max(startSidebar + delta, minSidebarWidth),
            Math.max(minSidebarWidth, maxSidebar),
          );
          onSidebarWidthChange(nextSidebar);
          return;
        }
        const maxInspector = totalWidth - minPreviewWidth - sidebarWidth;
        const nextInspector = Math.min(
          Math.max(startInspector - delta, minInspectorWidth),
          Math.max(minInspectorWidth, maxInspector),
        );
        onInspectorWidthChange(nextInspector);
      };

      const handleUp = () => {
        setActiveResizer(null);
        window.removeEventListener("mousemove", handleMove);
        window.removeEventListener("mouseup", handleUp);
      };

      window.addEventListener("mousemove", handleMove);
      window.addEventListener("mouseup", handleUp);
    },
    [
      inspectorWidth,
      minInspectorWidth,
      minPreviewWidth,
      minSidebarWidth,
      onInspectorWidthChange,
      onSidebarWidthChange,
      sidebarWidth,
    ],
  );

  return (
    <div className="h-screen bg-slate-950 text-slate-200 flex flex-col font-sans overflow-hidden select-none text-xs">
      {header}
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        <div
          className="h-full shrink-0 overflow-hidden relative"
          style={{
            width: `${sidebarWidth}px`,
            minWidth: `${minSidebarWidth}px`,
          }}
        >
          {sidebar}
          <button
            type="button"
            aria-label={t("Resize sidebar")}
            className="absolute top-0 -right-3 z-20 h-full w-6 cursor-col-resize bg-transparent focus:outline-none"
            onMouseDown={(event) => startResize("sidebar", event)}
            onMouseEnter={() => setHoveredResizer("sidebar")}
            onMouseLeave={() =>
              setHoveredResizer((prev) => (prev === "sidebar" ? null : prev))
            }
          >
            <span
              className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 rounded-full transition-all ${
                hoveredResizer === "sidebar" || activeResizer === "sidebar"
                  ? "bg-pink-400/50 shadow-[0_0_10px_rgba(244,114,182,0.2)]"
                  : "bg-transparent"
              }`}
            />
          </button>
        </div>
        <div
          className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden"
          style={{ minWidth: `${minPreviewWidth}px` }}
        >
          {preview}
          <button
            type="button"
            aria-label={t("Resize inspector")}
            className="absolute top-0 -right-3 z-20 h-full w-6 cursor-col-resize bg-transparent focus:outline-none"
            onMouseDown={(event) => startResize("inspector", event)}
            onMouseEnter={() => setHoveredResizer("inspector")}
            onMouseLeave={() =>
              setHoveredResizer((prev) => (prev === "inspector" ? null : prev))
            }
          >
            <span
              className={`pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 rounded-full transition-all ${
                hoveredResizer === "inspector" || activeResizer === "inspector"
                  ? "bg-pink-400/50 shadow-[0_0_10px_rgba(244,114,182,0.2)]"
                  : "bg-transparent"
              }`}
            />
          </button>
        </div>
        <div
          className="h-full shrink-0 overflow-hidden"
          style={{
            width: `${inspectorWidth}px`,
            minWidth: `${minInspectorWidth}px`,
          }}
        >
          {inspector}
        </div>
      </div>
      {timeline}
      {children}
    </div>
  );
};

export default EditorTemplate;
