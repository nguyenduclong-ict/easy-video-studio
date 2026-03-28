import { Pause, Play, Volume2, VolumeX, Maximize2 } from "lucide-react";
import { useI18n } from "../../../i18n";

interface PreviewTransportProps {
  isPlaying: boolean;
  onTogglePlay: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
}

const PreviewTransport: React.FC<PreviewTransportProps> = ({
  isPlaying,
  onTogglePlay,
  isMuted,
  onToggleMute,
  onToggleFullscreen,
}) => {
  const { t } = useI18n();

  return (
    <div className="flex items-center gap-4">
      <button
        onClick={onTogglePlay}
        className="text-slate-400 hover:text-white transition-colors"
        title={isPlaying ? t("Pause") : t("Play")}
      >
        {isPlaying ? <Pause size={18} /> : <Play size={18} />}
      </button>
      <button
        className={`transition-colors ${
          isMuted
            ? "text-pink-400 hover:text-pink-300"
            : "text-slate-500 hover:text-slate-300"
        }`}
        onClick={onToggleMute}
        title={isMuted ? t("Unmute audio") : t("Mute audio")}
      >
        {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
      <button
        className="text-slate-500 hover:text-slate-300 transition-colors"
        onClick={onToggleFullscreen}
        title={t("Fullscreen")}
      >
        <Maximize2 size={16} />
      </button>
    </div>
  );
};

export default PreviewTransport;
