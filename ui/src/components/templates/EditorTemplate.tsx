interface EditorTemplateProps {
  header: React.ReactNode;
  sidebar: React.ReactNode;
  preview: React.ReactNode;
  inspector: React.ReactNode;
  timeline: React.ReactNode;
  children?: React.ReactNode;
}

const EditorTemplate: React.FC<EditorTemplateProps> = ({
  header,
  sidebar,
  preview,
  inspector,
  timeline,
  children,
}) => (
  <div className="h-screen bg-slate-950 text-slate-200 flex flex-col font-sans overflow-hidden select-none text-xs">
    {header}
    <div className="flex-1 flex overflow-hidden">
      {sidebar}
      {preview}
      {inspector}
    </div>
    {timeline}
    {children}
  </div>
);

export default EditorTemplate;
