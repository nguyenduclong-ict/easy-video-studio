import { useEffect, useState } from "react";
import {
  FileAudio,
  LoaderCircle,
  MessageSquare,
  Mic2,
  Scissors,
} from "lucide-react";
import { pyApi } from "../../api";
import { AppSelect, Button, ModalFrame, Select } from "../atoms";
import { PromptSection } from "../molecules";
import type { TtsVoiceOption } from "../../types";
import type {
  AiFeature,
  AudioGenParams,
  CaptionParams,
  CaptionSplitParams,
} from "../../hooks/aiStudio/appShared";
import { useI18n } from "../../i18n";

interface AIStudioModalProps {
  activeFeature: AiFeature | null;
  onRequestClose: () => void;
  isAudioSelected: boolean;
  isCaptionSelection: boolean;
  audioGenParams: AudioGenParams;
  setAudioGenParams: React.Dispatch<React.SetStateAction<AudioGenParams>>;
  captionParams: CaptionParams;
  setCaptionParams: React.Dispatch<React.SetStateAction<CaptionParams>>;
  captionSplitParams: CaptionSplitParams;
  setCaptionSplitParams: React.Dispatch<
    React.SetStateAction<CaptionSplitParams>
  >;
  onAITask: (task: AiFeature) => void;
  extractSourcePath: string;
  extractSourceName: string;
  extractStatusMessage: string;
  captionStatusMessage: string;
  isCaptionGenerating: boolean;
  isExtractRunning: boolean;
  isVoiceGenerating: boolean;
  onSelectExtractSource: () => void;
  onCancelExtract: () => void;
  onCancelVoice: () => void;
  aiTaskError: string | null;
  voiceStatusMessage: string;
}

const sttModelOptions = [
  { label: "tiny", value: "tiny" },
  { label: "base", value: "base" },
  { label: "small", value: "small" },
  { label: "medium", value: "medium" },
  { label: "large", value: "large" },
];

const fallbackVoiceOptions: TtsVoiceOption[] = [
  {
    shortName: "vi-VN-HoaiMyNeural",
    displayName: "vi-VN-HoaiMyNeural",
    friendlyName: "Hoai My",
    gender: "Female",
    locale: "vi-VN",
  },
  {
    shortName: "vi-VN-NamMinhNeural",
    displayName: "vi-VN-NamMinhNeural",
    friendlyName: "Nam Minh",
    gender: "Male",
    locale: "vi-VN",
  },
];

function formatVoiceDisplayName(shortName: string) {
  const match = shortName.match(/^[a-z]{2}-[A-Z]{2}-(.+?)(?:Neural)?$/);
  return match?.[1] || shortName;
}

const AIStudioModal: React.FC<AIStudioModalProps> = ({
  activeFeature,
  onRequestClose,
  isAudioSelected,
  isCaptionSelection,
  audioGenParams,
  setAudioGenParams,
  captionParams,
  setCaptionParams,
  captionSplitParams,
  setCaptionSplitParams,
  onAITask,
  extractSourcePath,
  extractSourceName,
  extractStatusMessage,
  captionStatusMessage,
  isCaptionGenerating,
  isExtractRunning,
  isVoiceGenerating,
  onSelectExtractSource,
  onCancelExtract,
  onCancelVoice,
  aiTaskError,
  voiceStatusMessage,
}) => {
  const { t } = useI18n();
  const [ttsVoiceOptions, setTtsVoiceOptions] =
    useState<TtsVoiceOption[]>(fallbackVoiceOptions);
  const [isLoadingTtsVoices, setIsLoadingTtsVoices] = useState(false);
  const [ttsVoiceLoadError, setTtsVoiceLoadError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    if (activeFeature !== "voice") {
      return;
    }
    let cancelled = false;
    const loadVoices = async () => {
      setIsLoadingTtsVoices(true);
      setTtsVoiceLoadError(null);
      const result = await pyApi.getTtsVoices();
      if (cancelled) {
        return;
      }
      if (
        result.success &&
        Array.isArray(result.data) &&
        result.data.length > 0
      ) {
        setTtsVoiceOptions(result.data);
      } else {
        setTtsVoiceOptions(fallbackVoiceOptions);
        setTtsVoiceLoadError(
          result.error ?? t("Unable to load Edge TTS voices."),
        );
      }
      setIsLoadingTtsVoices(false);
    };

    void loadVoices();
    return () => {
      cancelled = true;
    };
  }, [activeFeature, t]);

  if (!activeFeature) {
    return null;
  }

  const featureMeta: Record<
    AiFeature,
    {
      icon: typeof FileAudio;
      title: string;
      width: string;
    }
  > = {
    extract: {
      icon: FileAudio,
      title: t("Extract Script"),
      width: "w-[380px]",
    },
    caption: {
      icon: MessageSquare,
      title: t("Generate Captions"),
      width: "w-[400px]",
    },
    voice: {
      icon: Mic2,
      title: t("Generate Voice-over"),
      width: "w-[440px]",
    },
    caption_split: {
      icon: Scissors,
      title: t("Split Captions"),
      width: "w-[420px]",
    },
  };

  const voiceOptions = ttsVoiceOptions.map((voice) => ({
    label: [voice.friendlyName || voice.shortName, voice.locale, voice.gender]
      .filter(Boolean)
      .join(" · "),
    value: voice.shortName,
  }));

  console.log("TTS Voice Options:", voiceOptions);

  const compactVoiceOptions = voiceOptions.map((option) => ({
    ...option,
    label: option.label
      .replace("Microsoft ", "")
      .replace(" Online (Natural) ", " "),
  }));

  if (
    audioGenParams.voice &&
    !voiceOptions.some((option) => option.value === audioGenParams.voice)
  ) {
    voiceOptions.unshift({
      label: audioGenParams.voice,
      value: audioGenParams.voice,
    });
    compactVoiceOptions.unshift({
      label: formatVoiceDisplayName(audioGenParams.voice),
      value: audioGenParams.voice,
    });
  }

  return (
    <ModalFrame
      isOpen
      onClose={onRequestClose}
      title={featureMeta[activeFeature].title}
      icon={featureMeta[activeFeature].icon}
      width={featureMeta[activeFeature].width}
    >
      <div className="space-y-3 text-white">
        {aiTaskError ? (
          <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-[10px] text-rose-100">
            {aiTaskError}
          </div>
        ) : null}

        {activeFeature === "extract" ? (
          <PromptSection
            accentClass="border-l-blue-500/50"
            title={t("Extract Script")}
            icon={<FileAudio size={14} className="text-blue-400" />}
            action={
              <Button
                variant={isExtractRunning ? "secondary" : "primary"}
                size="sm"
                onClick={() =>
                  isExtractRunning ? onCancelExtract() : onAITask("extract")
                }
              >
                {isExtractRunning ? t("Cancel") : t("Run")}
              </Button>
            }
          >
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-3">
              <div className="text-[10px] text-slate-300">
                {extractSourcePath
                  ? extractSourceName
                  : t("Choose an audio or video file to extract script from.")}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onSelectExtractSource}
                  disabled={isExtractRunning}
                >
                  {t("Choose file")}
                </Button>
              </div>
            </div>
            <Select
              label={t("Audio language")}
              value={captionParams.language}
              disabled={isExtractRunning}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  language: e.target.value,
                }))
              }
              options={[
                { label: t("Vietnamese (vi-VN)"), value: "vi-VN" },
                { label: "English (en-US)", value: "en-US" },
                { label: "Japanese (ja-JP)", value: "ja-JP" },
                { label: "Chinese (zh-CN)", value: "zh-CN" },
              ]}
            />
            <Select
              label={t("STT model")}
              value={captionParams.model}
              disabled={isExtractRunning}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  model: e.target.value,
                }))
              }
              options={sttModelOptions}
            />
            {isExtractRunning ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-[10px] text-blue-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {extractStatusMessage ||
                      t("Extracting script from the selected file...")}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}

        {activeFeature === "caption" ? (
          <PromptSection
            accentClass="border-l-amber-500/50"
            title={t("Generate Captions")}
            icon={<MessageSquare size={14} className="text-amber-300" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("caption")}
                disabled={!isAudioSelected || isCaptionGenerating}
              >
                {t("Run")}
              </Button>
            }
          >
            {!isAudioSelected ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-200">
                {t("Select exactly one audio clip to generate captions.")}
              </div>
            ) : null}
            <Select
              label={t("Audio language")}
              value={captionParams.language}
              disabled={isCaptionGenerating}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  language: e.target.value,
                }))
              }
              options={[
                { label: t("Vietnamese (vi-VN)"), value: "vi-VN" },
                { label: "English (en-US)", value: "en-US" },
                { label: "Japanese (ja-JP)", value: "ja-JP" },
                { label: "Chinese (zh-CN)", value: "zh-CN" },
              ]}
            />
            <Select
              label={t("STT model")}
              value={captionParams.model}
              disabled={isCaptionGenerating}
              onChange={(e) =>
                setCaptionParams((prev) => ({
                  ...prev,
                  model: e.target.value,
                }))
              }
              options={sttModelOptions}
            />
            {isCaptionGenerating ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-[10px] text-blue-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {captionStatusMessage ||
                      t("Generating captions from the selected audio...")}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}

        {activeFeature === "voice" ? (
          <PromptSection
            accentClass="border-l-green-500/50"
            title={t("Generate Voice-over")}
            icon={<Mic2 size={14} className="text-green-400" />}
            action={
              <Button
                variant={isVoiceGenerating ? "secondary" : "primary"}
                size="sm"
                onClick={() =>
                  isVoiceGenerating ? onCancelVoice() : onAITask("voice")
                }
              >
                {isVoiceGenerating ? t("Cancel") : t("Create")}
              </Button>
            }
          >
            <div className="grid grid-cols-2 gap-2">
              <AppSelect
                label={t("Voice")}
                value={audioGenParams.voice}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    voice: e.target.value,
                  }))
                }
                disabled={isVoiceGenerating}
                loading={isLoadingTtsVoices}
                placeholder={t("Loading voices...")}
                options={compactVoiceOptions}
              />
              <AppSelect
                label={t("Speech rate")}
                value={audioGenParams.speed}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    speed: e.target.value,
                  }))
                }
                disabled={isVoiceGenerating}
                options={[
                  { label: "0.5x", value: "0.5" },
                  { label: "0.75x", value: "0.75" },
                  { label: "1x", value: "1" },
                  { label: "1.5x", value: "1.5" },
                  { label: "2x", value: "2" },
                ]}
              />
            </div>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-2 text-[10px] text-slate-300">
              <span>{t("Auto-create captions from voice")}</span>
              <input
                type="checkbox"
                checked={audioGenParams.generateCaptions}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    generateCaptions: e.target.checked,
                  }))
                }
                disabled={isVoiceGenerating}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-blue-500 focus:ring-blue-500/40"
              />
            </label>
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[8px] font-bold uppercase text-slate-500">
                <span>{t("Pitch")}</span>
                <span>{audioGenParams.pitch}</span>
              </div>
              <input
                type="range"
                min="-10"
                max="10"
                step="1"
                value={audioGenParams.pitch}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    pitch: Number.parseInt(e.target.value, 10),
                  }))
                }
                disabled={isVoiceGenerating}
                className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-slate-900 accent-blue-500"
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[8px] font-bold uppercase text-slate-500">
                <span>{t("Volume")}</span>
                <span>{audioGenParams.volume}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="150"
                step="1"
                value={audioGenParams.volume}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    volume: Number.parseInt(e.target.value, 10),
                  }))
                }
                disabled={isVoiceGenerating}
                className="h-1 w-full cursor-pointer appearance-none rounded-lg bg-slate-900 accent-pink-500"
              />
            </div>
            {isVoiceGenerating ? (
              <div className="rounded-xl border border-green-500/20 bg-green-500/10 px-3 py-2 text-[10px] text-green-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {voiceStatusMessage || t("Generating voice-over file...")}
                  </span>
                </div>
              </div>
            ) : null}
            {isLoadingTtsVoices ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[10px] text-slate-300">
                {t("Loading Edge TTS voices...")}
              </div>
            ) : null}
            {ttsVoiceLoadError ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-200">
                {ttsVoiceLoadError}
              </div>
            ) : null}
          </PromptSection>
        ) : null}

        {activeFeature === "caption_split" ? (
          <PromptSection
            accentClass="border-l-cyan-500/50"
            title={t("Split Captions")}
            icon={<Scissors size={14} className="text-cyan-300" />}
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAITask("caption_split")}
                disabled={!isCaptionSelection}
              >
                {t("Run")}
              </Button>
            }
          >
            {!isCaptionSelection ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-200">
                {t("Select one or more caption items first.")}
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="ml-1 text-[8px] font-bold tracking-widest text-slate-500">
                  {t("Max words")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={captionSplitParams.maxWords}
                  onChange={(e) =>
                    setCaptionSplitParams((prev) => ({
                      ...prev,
                      maxWords: Number.parseInt(e.target.value, 10) || 1,
                    }))
                  }
                  className="w-full rounded border border-slate-800 bg-[#020617] px-2.5 py-1.5 text-[10px] text-slate-300 outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="ml-1 text-[8px] font-bold tracking-widest text-slate-500">
                  {t("Max chars")}
                </label>
                <input
                  type="number"
                  min={1}
                  max={300}
                  value={captionSplitParams.maxChars}
                  onChange={(e) =>
                    setCaptionSplitParams((prev) => ({
                      ...prev,
                      maxChars: Number.parseInt(e.target.value, 10) || 1,
                    }))
                  }
                  className="w-full rounded border border-slate-800 bg-[#020617] px-2.5 py-1.5 text-[10px] text-slate-300 outline-none"
                />
              </div>
            </div>
          </PromptSection>
        ) : null}
      </div>
    </ModalFrame>
  );
};

export default AIStudioModal;
