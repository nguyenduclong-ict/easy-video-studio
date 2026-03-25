interface LibraryDropzoneProps {
  active: boolean;
}

const LibraryDropzone: React.FC<LibraryDropzoneProps> = ({ active }) => (
  <div
    className={`rounded-xl border border-dashed px-3 py-3 text-center text-[9px] font-black uppercase tracking-[0.18em] transition-all ${
      active
        ? "border-pink-500 bg-pink-500/10 text-pink-300"
        : "border-slate-700 bg-slate-950/40 text-slate-500"
    }`}
  >
    Kéo file vào đây hoặc bấm nút thêm
  </div>
);

export default LibraryDropzone;
