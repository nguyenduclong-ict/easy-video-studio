import { Pause, Play, Volume2, VolumeX } from "lucide-react";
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
  void onToggleFullscreen;

  return (
    <div className="flex items-center gap-4">
      <button
        onClick={onTogglePlay}
        className="text-slate-400 hover:text-white transition-colors"
        title={isPlaying ? t("Pause") : t("Play")}
      >
        {isPlaying ? <Pause size={12} /> : <Play size={12} />}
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
        {isMuted ? <VolumeX size={12} /> : <Volume2 size={12} />}
      </button>
      {/* <button
        className="text-slate-500 hover:text-slate-300 transition-colors"
        onClick={onToggleFullscreen}
        title={t("Fullscreen")}
      >
        <Maximize2 size={12} />
      </button> */}
    </div>
  );
};

export default PreviewTransport;
