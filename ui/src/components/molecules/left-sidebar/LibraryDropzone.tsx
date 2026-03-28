import { useI18n } from "../../../i18n";

interface LibraryDropzoneProps {
  active: boolean;
  onClick?: () => void;
}

const LibraryDropzone: React.FC<LibraryDropzoneProps> = ({
  active,
  onClick,
}) => {
  const { t } = useI18n();

  return (
    <div
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={() => onClick?.()}
      onKeyDown={(e) => {
        if (!onClick) {
          return;
        }
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className={`rounded-xl border border-dashed px-3 py-3 text-center text-[9px] font-black uppercase tracking-[0.18em] transition-all ${
        active
          ? "border-pink-500 bg-pink-500/10 text-pink-300"
          : "border-slate-700 bg-slate-950/40 text-slate-500"
      } ${
        onClick
          ? "cursor-pointer hover:border-pink-500/50 hover:text-slate-300 focus:outline-none focus:border-pink-500/50"
          : ""
      }`}
    >
      {t("Drag files here or click to browse")}
    </div>
  );
};

export default LibraryDropzone;
