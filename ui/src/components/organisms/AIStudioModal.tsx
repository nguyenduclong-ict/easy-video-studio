import { useEffect, useState } from "react";
import {
  ClipboardPenLine,
  FileAudio,
  FolderOpen,
  LoaderCircle,
  Image as ImageIcon,
  MessageSquare,
  Mic2,
  Sparkles,
} from "lucide-react";
import { pyApi } from "../../api";
import {
  Button,
  ConfirmDialog,
  DualRangeSlider,
  IconButton,
  Input,
  ModalFrame,
  Select,
} from "../atoms";
import { PromptSection, ReviewToolbar, SuggestionCard } from "../molecules";
import { useRef } from "react";
import type {
  AICaptionRewriteItem,
  AIImageGenerationItem,
  AIImageReference,
  AISuggestion,
  ProjectAsset,
  TtsVoiceOption,
} from "../../types";
import type { AiFeature } from "../../hooks/aiStudio/appShared";
import { useI18n } from "../../i18n";
import { toMediaSrc } from "../../utils/media";

type ImageGenerationPhase =
  | "idle"
  | "summarizing"
  | "generating"
  | "cancelling";

interface ImageSummaryFailure {
  index: number;
  error: string;
}

interface AIStudioModalProps {
  activeFeature: AiFeature | null;
  onRequestClose: () => void;
  isAudioSelected: boolean;
  audioGenParams: { voice: string; speed: string; pitch: number };
  setAudioGenParams: React.Dispatch<
    React.SetStateAction<{ voice: string; speed: string; pitch: number }>
  >;
  captionParams: { language: string; model: string };
  setCaptionParams: React.Dispatch<
    React.SetStateAction<{ language: string; model: string }>
  >;
  captionRewriteConfig: {
    additionalPrompt: string;
  };
  setCaptionRewriteConfig: React.Dispatch<
    React.SetStateAction<{
      additionalPrompt: string;
    }>
  >;
  aiGenConfig: {
    targetDuration: number;
    desiredImageCountEnabled: boolean;
    desiredImageCountMin: number;
    desiredImageCountMax: number;
    imageParallelism: number;
    outputLanguage: string;
    additionalDescription: string;
  };
  setAiGenConfig: React.Dispatch<
    React.SetStateAction<{
      targetDuration: number;
      desiredImageCountEnabled: boolean;
      desiredImageCountMin: number;
      desiredImageCountMax: number;
      imageParallelism: number;
      outputLanguage: string;
      additionalDescription: string;
    }>
  >;
  onAITask: (task: AiFeature) => void;
  extractSourcePath: string;
  extractSourceName: string;
  extractStatusMessage: string;
  captionStatusMessage: string;
  isCaptionGenerating: boolean;
  captionRewriteStatusMessage: string;
  isCaptionRewriteRunning: boolean;
  isExtractRunning: boolean;
  isVoiceGenerating: boolean;
  onSelectExtractSource: () => void;
  onCancelExtract: () => void;
  onCancelVoice: () => void;
  imagePromptDraft: string;
  setImagePromptDraft: React.Dispatch<React.SetStateAction<string>>;
  projectAssets: ProjectAsset[];
  sceneReferencesEnabled: boolean;
  characterReferencesEnabled: boolean;
  sceneReferences: AIImageReference[];
  characterReferences: AIImageReference[];
  onSceneReferencesEnabledChange: React.Dispatch<React.SetStateAction<boolean>>;
  onCharacterReferencesEnabledChange: React.Dispatch<
    React.SetStateAction<boolean>
  >;
  onToggleSceneReference: (asset: ProjectAsset) => void;
  onToggleCharacterReference: (asset: ProjectAsset) => void;
  onCharacterReferenceNameChange: (assetId: string, value: string) => void;
  onUploadImageReferences: (
    role: "scene" | "character",
    files: File[],
  ) => Promise<void>;
  captionRewriteScriptDraft: string;
  setCaptionRewriteScriptDraft: React.Dispatch<React.SetStateAction<string>>;
  captionRewriteSrtDraft: string;
  setCaptionRewriteSrtDraft: React.Dispatch<React.SetStateAction<string>>;
  onRefillCaptionRewriteDrafts: () => void;
  suggestions: AISuggestion[];
  imageGenerationItems: AIImageGenerationItem[];
  imageGenerationJobId: string | null;
  imageGenerationPhase: ImageGenerationPhase;
  summaryFailedItems: ImageSummaryFailure[];
  isImageGenerating: boolean;
  pendingCloseAfterCancel: boolean;
  captionRewriteItems: AICaptionRewriteItem[];
  canRewriteCaptions: boolean;
  reviewTask: "image" | null;
  onSuggestionStatusChange: (
    suggestionId: string,
    status: "accepted" | "rejected",
  ) => void;
  onAcceptAllSuggestions: () => void;
  onRejectAllSuggestions: () => void;
  onImportSuggestions: () => void;
  onCancelImageGeneration: () => void;
  onCancelImageItem: (itemId: string) => void;
  onRetryImageItem: (itemId: string) => void;
  isCloseConfirmOpen: boolean;
  onCloseConfirmCancel: () => void;
  onCloseConfirmAccept: () => void;
  onCaptionRewriteStatusChange: (
    itemId: string,
    status: "accepted" | "rejected",
  ) => void;
  onAcceptAllCaptionRewriteItems: () => void;
  onRejectAllCaptionRewriteItems: () => void;
  onImportCaptionRewriteItems: () => void;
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

const AIStudioModal: React.FC<AIStudioModalProps> = ({
  activeFeature,
  onRequestClose,
  isAudioSelected,
  audioGenParams,
  setAudioGenParams,
  captionParams,
  setCaptionParams,
  captionRewriteConfig,
  setCaptionRewriteConfig,
  aiGenConfig,
  setAiGenConfig,
  onAITask,
  extractSourcePath,
  extractSourceName,
  extractStatusMessage,
  captionStatusMessage,
  isCaptionGenerating,
  captionRewriteStatusMessage,
  isCaptionRewriteRunning,
  isExtractRunning,
  isVoiceGenerating,
  onSelectExtractSource,
  onCancelExtract,
  onCancelVoice,
  imagePromptDraft,
  setImagePromptDraft,
  projectAssets,
  sceneReferencesEnabled,
  characterReferencesEnabled,
  sceneReferences,
  characterReferences,
  onSceneReferencesEnabledChange,
  onCharacterReferencesEnabledChange,
  onToggleSceneReference,
  onToggleCharacterReference,
  onCharacterReferenceNameChange,
  onUploadImageReferences,
  captionRewriteScriptDraft,
  setCaptionRewriteScriptDraft,
  captionRewriteSrtDraft,
  setCaptionRewriteSrtDraft,
  onRefillCaptionRewriteDrafts,
  suggestions,
  imageGenerationItems,
  imageGenerationJobId,
  imageGenerationPhase,
  summaryFailedItems,
  isImageGenerating,
  pendingCloseAfterCancel,
  captionRewriteItems,
  canRewriteCaptions,
  reviewTask,
  onSuggestionStatusChange,
  onAcceptAllSuggestions,
  onRejectAllSuggestions,
  onImportSuggestions,
  onCancelImageGeneration,
  onCancelImageItem,
  onRetryImageItem,
  isCloseConfirmOpen,
  onCloseConfirmCancel,
  onCloseConfirmAccept,
  onCaptionRewriteStatusChange,
  onAcceptAllCaptionRewriteItems,
  onRejectAllCaptionRewriteItems,
  onImportCaptionRewriteItems,
  aiTaskError,
  voiceStatusMessage,
}) => {
  const { t } = useI18n();
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const [previewSuggestion, setPreviewSuggestion] =
    useState<AISuggestion | null>(null);
  const [ttsVoiceOptions, setTtsVoiceOptions] =
    useState<TtsVoiceOption[]>(fallbackVoiceOptions);
  const [isLoadingTtsVoices, setIsLoadingTtsVoices] = useState(false);
  const [ttsVoiceLoadError, setTtsVoiceLoadError] = useState<string | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await pyApi.getMediaServerInfo();
      if (!cancelled && result.success && result.serverUrl && result.token) {
        setMediaServerInfo({
          serverUrl: result.serverUrl,
          token: result.token,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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
        return;
      }
      setTtsVoiceOptions(fallbackVoiceOptions);
      setTtsVoiceLoadError(
        result.error ?? t("Unable to load Edge TTS voices."),
      );
    };

    void loadVoices().finally(() => {
      if (!cancelled) {
        setIsLoadingTtsVoices(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [activeFeature, t]);

  const featureMeta: Record<
    AiFeature,
    {
      icon: typeof Sparkles;
      title: string;
      width: string;
    }
  > = {
    extract: {
      icon: FileAudio,
      title: t("Extract Script"),
      width: "w-[360px]",
    },
    caption: {
      icon: MessageSquare,
      title: t("Generate Captions"),
      width: "w-[380px]",
    },
    image: {
      icon: ImageIcon,
      title: t("Create Image"),
      width: "w-[560px]",
    },
    voice: {
      icon: Mic2,
      title: t("Generate Voice-over"),
      width: "w-[420px]",
    },
    captionRewrite: {
      icon: ClipboardPenLine,
      title: t("Rewrite Captions"),
      width: "w-[560px]",
    },
  };
  const feature = activeFeature;
  const isOpen = feature !== null;
  const meta = feature ? featureMeta[feature] : null;
  const isImageGenerationMode =
    feature === "image" &&
    (imageGenerationPhase !== "idle" ||
      Boolean(imageGenerationJobId) ||
      imageGenerationItems.length > 0);
  const isReviewMode =
    feature === "image" && reviewTask === "image" && !isImageGenerationMode;
  const isCaptionRewriteReview =
    feature === "captionRewrite" && captionRewriteItems.length > 0;
  const validSuggestions = suggestions.filter(
    (item) => item.status !== "invalid",
  );
  const acceptedSuggestions = validSuggestions.filter(
    (item) => item.status === "accepted",
  );
  const completedImageItems = imageGenerationItems.filter(
    (item) => item.generationState === "done" && item.suggestion,
  );
  const previewSuggestionSrc = previewSuggestion
    ? toMediaSrc(
        previewSuggestion.thumbnailUrl ?? previewSuggestion.url,
        mediaServerInfo,
      )
    : null;
  const isSummaryRunning = imageGenerationPhase === "summarizing";
  const isCancellingImage = imageGenerationPhase === "cancelling";
  const acceptedCaptionRewriteItems = captionRewriteItems.filter(
    (item) => item.status === "accepted",
  );
  const voiceOptions = ttsVoiceOptions.map((voice) => {
    const parts = [
      voice.friendlyName || voice.shortName,
      voice.locale,
      voice.gender,
    ].filter(Boolean);
    return {
      label: parts.join(" · "),
      value: voice.shortName,
    };
  });

  if (
    audioGenParams.voice &&
    !voiceOptions.some((option) => option.value === audioGenParams.voice)
  ) {
    voiceOptions.unshift({
      label: audioGenParams.voice,
      value: audioGenParams.voice,
    });
  }

  const sceneUploadInputRef = useRef<HTMLInputElement | null>(null);
  const characterUploadInputRef = useRef<HTMLInputElement | null>(null);

  async function handleUploadReferenceFiles(
    role: "scene" | "character",
    files: FileList | null,
  ) {
    if (!files || files.length === 0) {
      return;
    }
    try {
      await onUploadImageReferences(role, Array.from(files));
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  function renderReferencePicker(
    role: "scene" | "character",
    label: string,
    enabled: boolean,
    setEnabled: React.Dispatch<React.SetStateAction<boolean>>,
    selectedReferences: AIImageReference[],
  ) {
    const selectedAssetIds = new Set(
      selectedReferences.map((reference) => reference.assetId),
    );
    const inputRef =
      role === "scene" ? sceneUploadInputRef : characterUploadInputRef;
    return (
      <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500">
              {label}
            </div>
            <div className="text-[10px] text-slate-400">
              {role === "scene"
                ? t(
                    "Use one or more reference images to lock the scene context.",
                  )
                : t(
                    "Use one or more reference images to keep character consistency.",
                  )}
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((prev) => !prev)}
            disabled={isImageGenerating || isCancellingImage}
            className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
              enabled
                ? "border-pink-500/60 bg-pink-500/20"
                : "border-slate-700 bg-slate-900"
            } ${
              isImageGenerating || isCancellingImage
                ? "cursor-not-allowed opacity-60"
                : ""
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white transition ${
                enabled ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
        {enabled ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => inputRef.current?.click()}
                disabled={isImageGenerating || isCancellingImage}
              >
                {t("Upload images")}
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleUploadReferenceFiles(role, e.target.files);
                  e.currentTarget.value = "";
                }}
              />
              <span className="text-[10px] text-slate-500">
                {t("Uploaded images are also imported into project assets.")}
              </span>
            </div>
            {projectAssets.length > 0 ? (
              <div className="grid max-h-56 grid-cols-2 gap-2 overflow-y-auto pr-1">
                {projectAssets.map((asset) => {
                  const selected = selectedAssetIds.has(asset.id);
                  const previewSrc = toMediaSrc(asset.path, mediaServerInfo);
                  return (
                    <button
                      key={`${role}-${asset.id}`}
                      type="button"
                      onClick={() =>
                        role === "scene"
                          ? onToggleSceneReference(asset)
                          : onToggleCharacterReference(asset)
                      }
                      disabled={isImageGenerating || isCancellingImage}
                      className={`overflow-hidden rounded-xl border text-left transition ${
                        selected
                          ? "border-pink-500/70 bg-pink-500/10"
                          : "border-slate-800 bg-slate-950/70 hover:border-slate-600"
                      }`}
                    >
                      {previewSrc ? (
                        <img
                          src={previewSrc}
                          alt={asset.name}
                          className="h-24 w-full bg-slate-900 object-cover"
                        />
                      ) : (
                        <div className="flex h-24 items-center justify-center bg-slate-900 text-slate-500">
                          <ImageIcon size={20} />
                        </div>
                      )}
                      <div className="space-y-1 px-3 py-2">
                        <div className="truncate text-[10px] font-semibold text-white">
                          {asset.name}
                        </div>
                        <div className="text-[9px] text-slate-400">
                          {selected ? t("Selected") : t("Click to select")}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-400">
                {t(
                  "No image assets in this project yet. Upload one to get started.",
                )}
              </div>
            )}
            {role === "character" && selectedReferences.length > 0 ? (
              <div className="space-y-2">
                {selectedReferences.map((reference, index) => (
                  <Input
                    key={reference.assetId}
                    label={t("Character name {{index}}", { index: index + 1 })}
                    value={reference.characterName ?? ""}
                    onChange={(e) =>
                      onCharacterReferenceNameChange(
                        reference.assetId,
                        e.target.value,
                      )
                    }
                    disabled={isImageGenerating || isCancellingImage}
                    placeholder={t("Optional name, e.g. Alice")}
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  }

  if (!feature || !meta) {
    return null;
  }

  const renderSuggestionReview = () => (
    <div className="space-y-3 text-white">
      <ReviewToolbar
        reviewTask="image"
        onAcceptAll={onAcceptAllSuggestions}
        onRejectAll={onRejectAllSuggestions}
      />
      <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {suggestions.map((item) => (
          <SuggestionCard
            key={item.id}
            item={item}
            mediaServerInfo={mediaServerInfo}
            onPreviewImage={setPreviewSuggestion}
            onStatusChange={onSuggestionStatusChange}
          />
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-slate-800 pt-2">
        <span className="text-[10px] text-slate-500">
          {t("{{accepted}} selected / {{valid}} valid", {
            accepted: acceptedSuggestions.length,
            valid: validSuggestions.length,
          })}
        </span>
        <Button
          variant="primary"
          size="md"
          onClick={onImportSuggestions}
          disabled={acceptedSuggestions.length === 0}
        >
          {t("Import selected images")}
        </Button>
      </div>
    </div>
  );

  const renderImageGenerationMode = () => {
    const doneCount = imageGenerationItems.filter(
      (item) => item.generationState === "done",
    ).length;
    const failedCount = imageGenerationItems.filter(
      (item) => item.generationState === "failed",
    ).length;
    const cancelledCount = imageGenerationItems.filter(
      (item) => item.generationState === "cancelled",
    ).length;

    return (
      <div className="space-y-3 text-white">
        {aiTaskError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
            {aiTaskError}
          </div>
        ) : null}
        {summaryFailedItems.length > 0 ? (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-100">
            {t("{{count}} invalid image descriptions were skipped.", {
              count: summaryFailedItems.length,
            })}
          </div>
        ) : null}
        <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
          <div className="space-y-1">
            <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
              {t("Image generation progress")}
            </div>
            <div className="text-[11px] text-white">
              {t("Completed")} {doneCount} / {imageGenerationItems.length}
              {failedCount > 0 ? ` • ${t("errors")} ${failedCount}` : ""}
              {cancelledCount > 0
                ? ` • ${t("cancelled")} ${cancelledCount}`
                : ""}
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onCancelImageGeneration}
            disabled={!isImageGenerating || isCancellingImage}
          >
            {t("Cancel all")}
          </Button>
        </div>
        {isSummaryRunning || isCancellingImage ? (
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-4">
            <div className="flex items-center gap-3 text-[11px] text-slate-200">
              <LoaderCircle size={16} className="animate-spin text-pink-400" />
              <span>
                {isCancellingImage
                  ? t("Cancelling current task...")
                  : t("Analyzing the script to build the image list...")}
              </span>
            </div>
          </div>
        ) : null}
        <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {imageGenerationItems.map((item) =>
            item.generationState === "done" && item.suggestion ? (
              <SuggestionCard
                key={item.id}
                item={item.suggestion}
                mediaServerInfo={mediaServerInfo}
                onPreviewImage={setPreviewSuggestion}
                onStatusChange={onSuggestionStatusChange}
                footerActions={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onRetryImageItem(item.id)}
                  >
                    {t("Retry")}
                  </Button>
                }
              />
            ) : (
              <div
                key={item.id}
                className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                      {item.suggestedStart.toFixed(2)}s {"->"}{" "}
                      {item.suggestedEnd.toFixed(2)}s
                    </div>
                    <div className="text-[11px] leading-relaxed text-white">
                      {item.description}
                    </div>
                    <div
                      className={`text-[9px] ${
                        item.generationState === "failed"
                          ? "text-rose-300"
                          : item.generationState === "cancelled"
                            ? "text-amber-200"
                            : "text-slate-400"
                      }`}
                    >
                      {item.generationState === "queued"
                        ? t("Queued")
                        : item.generationState === "generating"
                          ? t("Generating image")
                          : item.generationState === "failed"
                            ? (item.error ?? t("Image generation failed"))
                            : t("Cancelled")}
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onRetryImageItem(item.id)}
                      disabled={item.generationState === "generating"}
                    >
                      {t("Retry")}
                    </Button>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {item.generationState === "generating" ? (
                      <LoaderCircle
                        size={14}
                        className="animate-spin text-pink-400"
                      />
                    ) : null}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onCancelImageItem(item.id)}
                      disabled={
                        isCancellingImage ||
                        (item.generationState !== "queued" &&
                          item.generationState !== "generating")
                      }
                    >
                      {t("Cancel")}
                    </Button>
                  </div>
                </div>
              </div>
            ),
          )}
        </div>
        <div className="flex items-center justify-between border-t border-slate-800 pt-2">
          <span className="text-[10px] text-slate-500">
            {t("{{accepted}} selected / {{completed}} completed", {
              accepted: acceptedSuggestions.length,
              completed: completedImageItems.length,
            })}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={onAcceptAllSuggestions}
              disabled={completedImageItems.length === 0}
            >
              {t("Accept all images")}
            </Button>
            <Button
              variant="primary"
              size="md"
              onClick={onImportSuggestions}
              disabled={
                acceptedSuggestions.length === 0 || pendingCloseAfterCancel
              }
            >
              {t("Import selected images")}
            </Button>
          </div>
        </div>
      </div>
    );
  };

  const renderCaptionRewriteReview = () => (
    <div className="space-y-3 text-white">
      <ReviewToolbar
        reviewTask="caption"
        onAcceptAll={onAcceptAllCaptionRewriteItems}
        onRejectAll={onRejectAllCaptionRewriteItems}
      />
      <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {captionRewriteItems.map((item) => (
          <div
            key={item.id}
            className={`rounded-xl border px-3 py-2 transition-colors ${
              item.status === "accepted"
                ? "border-emerald-500/30 bg-emerald-500/10"
                : item.status === "rejected"
                  ? "border-rose-500/30 bg-rose-500/10"
                  : "border-slate-800 bg-slate-950/60"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1 pr-2">
                <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                  {item.start.toFixed(2)}s {"->"} {item.end.toFixed(2)}s
                </div>
                <div className="text-[11px] leading-relaxed text-white">
                  {item.text}
                </div>
              </div>
              <div className="flex shrink-0 items-start gap-2">
                <Button
                  variant={item.status === "accepted" ? "primary" : "secondary"}
                  size="sm"
                  className="min-w-[108px] whitespace-nowrap"
                  onClick={() =>
                    onCaptionRewriteStatusChange(item.id, "accepted")
                  }
                >
                  {t("Accept")}
                </Button>
                <Button
                  variant={item.status === "rejected" ? "danger" : "secondary"}
                  size="sm"
                  className="min-w-[96px] whitespace-nowrap"
                  onClick={() =>
                    onCaptionRewriteStatusChange(item.id, "rejected")
                  }
                >
                  {t("Reject")}
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between border-t border-slate-800 pt-2">
        <span className="text-[10px] text-slate-500">
          {t("{{accepted}} selected / {{total}} items", {
            accepted: acceptedCaptionRewriteItems.length,
            total: captionRewriteItems.length,
          })}
        </span>
        <Button
          variant="primary"
          size="md"
          onClick={onImportCaptionRewriteItems}
          disabled={acceptedCaptionRewriteItems.length === 0}
        >
          {t("Create new caption track")}
        </Button>
      </div>
    </div>
  );

  const renderContent = () => {
    if (isCaptionRewriteReview) {
      return renderCaptionRewriteReview();
    }

    if (isImageGenerationMode) {
      return renderImageGenerationMode();
    }

    if (isReviewMode) {
      return renderSuggestionReview();
    }

    return (
      <div className="space-y-3 text-white">
        {aiTaskError ? (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[10px] text-red-200">
            {aiTaskError}
          </div>
        ) : null}

        {feature === "extract" ? (
          <PromptSection
            accentClass="border-l-blue-500 border-blue-500/30 shadow-sm"
            title={t("Extract Script")}
            icon={<FileAudio size={14} className="text-blue-400" />}
            action={
              <Button
                variant={isExtractRunning ? "secondary" : "primary"}
                size="sm"
                onClick={() =>
                  isExtractRunning ? onCancelExtract() : onAITask("extract")
                }
                disabled={!isExtractRunning && !extractSourcePath.trim()}
              >
                {isExtractRunning ? t("Cancel") : t("Run")}
              </Button>
            }
          >
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Input file")}
              </label>
              <div className="flex items-end gap-2">
                <Input
                  value={extractSourceName || extractSourcePath}
                  placeholder={t("Choose a source video or audio file")}
                  readOnly
                  disabled={isExtractRunning}
                />
                <IconButton
                  icon={FolderOpen}
                  title={t("Choose input file")}
                  onClick={onSelectExtractSource}
                  disabled={isExtractRunning}
                  className="mb-[2px] shrink-0 border border-slate-800 bg-slate-950"
                />
              </div>
            </div>
            <Select
              label={t("STT model")}
              value={captionParams.model}
              onChange={(e) =>
                setCaptionParams((prev) => ({ ...prev, model: e.target.value }))
              }
              disabled={isExtractRunning}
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

        {feature === "caption" ? (
          <PromptSection
            accentClass="border-l-blue-500 border-blue-500/30 shadow-sm"
            title={t("Generate Captions")}
            icon={<MessageSquare size={14} className="text-blue-400" />}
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
                {
                  label: t("Vietnamese (vi-VN)"),
                  value: "vi-VN",
                },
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

        {feature === "image" ? (
          <PromptSection
            accentClass="border-l-purple-500/50"
            title={t("Create Series Images")}
            icon={<ImageIcon size={14} className="text-purple-400" />}
            action={
              <Button variant="ai" size="sm" onClick={() => onAITask("image")}>
                {t("Create")}
              </Button>
            }
          >
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-3">
              <div className="flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[8px] font-bold uppercase tracking-widest text-slate-500">
                    {t("Limit image count")}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {t(
                      "Enable this when you want to condense the content into a target number of images.",
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={aiGenConfig.desiredImageCountEnabled}
                  onClick={() =>
                    setAiGenConfig((prev) => ({
                      ...prev,
                      desiredImageCountEnabled: !prev.desiredImageCountEnabled,
                    }))
                  }
                  disabled={isImageGenerating || isCancellingImage}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
                    aiGenConfig.desiredImageCountEnabled
                      ? "border-pink-500/60 bg-pink-500/20"
                      : "border-slate-700 bg-slate-900"
                  } ${
                    isImageGenerating || isCancellingImage
                      ? "cursor-not-allowed opacity-60"
                      : ""
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white transition ${
                      aiGenConfig.desiredImageCountEnabled
                        ? "translate-x-6"
                        : "translate-x-1"
                    }`}
                  />
                </button>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-black uppercase tracking-widest text-slate-500">
                    {t("Desired image count")}
                  </span>
                  <span className="text-pink-300">
                    {aiGenConfig.desiredImageCountMin} -{" "}
                    {aiGenConfig.desiredImageCountMax}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[9px] text-slate-400">
                    <span>
                      {t("From")} {aiGenConfig.desiredImageCountMin}
                    </span>
                    <span>
                      {t("To")} {aiGenConfig.desiredImageCountMax}
                    </span>
                  </div>
                  <DualRangeSlider
                    min={1}
                    max={50}
                    step={1}
                    startValue={aiGenConfig.desiredImageCountMin}
                    endValue={aiGenConfig.desiredImageCountMax}
                    onStartChange={(value) =>
                      setAiGenConfig((prev) => ({
                        ...prev,
                        desiredImageCountMin: Math.min(
                          prev.desiredImageCountMax,
                          Math.max(1, Math.round(value)),
                        ),
                      }))
                    }
                    onEndChange={(value) =>
                      setAiGenConfig((prev) => ({
                        ...prev,
                        desiredImageCountMax: Math.max(
                          prev.desiredImageCountMin,
                          Math.min(50, Math.round(value)),
                        ),
                      }))
                    }
                    disabled={
                      !aiGenConfig.desiredImageCountEnabled ||
                      isImageGenerating ||
                      isCancellingImage
                    }
                    fillClassName="bg-pink-500"
                  />
                  <div className="flex justify-between px-1 pt-2 text-[8px] font-mono text-slate-500">
                    <span>1</span>
                    <span>50</span>
                  </div>
                </div>
              </div>
            </div>
            {renderReferencePicker(
              "scene",
              t("Choose scene references"),
              sceneReferencesEnabled,
              onSceneReferencesEnabledChange,
              sceneReferences,
            )}
            {renderReferencePicker(
              "character",
              t("Choose character references"),
              characterReferencesEnabled,
              onCharacterReferencesEnabledChange,
              characterReferences,
            )}
            <Select
              label={t("Image description output language")}
              value={aiGenConfig.outputLanguage}
              onChange={(e) =>
                setAiGenConfig((prev) => ({
                  ...prev,
                  outputLanguage: e.target.value,
                }))
              }
              disabled={isImageGenerating || isCancellingImage}
              options={[
                { label: t("Follow script language"), value: "" },
                { label: t("Vietnamese"), value: "Vietnamese" },
                { label: "English", value: "English" },
                { label: "Japanese", value: "Japanese" },
                { label: "Chinese", value: "Chinese" },
              ]}
            />
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Additional image direction")}
              </label>
              <textarea
                value={aiGenConfig.additionalDescription}
                spellCheck={false}
                onChange={(e) =>
                  setAiGenConfig((prev) => ({
                    ...prev,
                    additionalDescription: e.target.value,
                  }))
                }
                disabled={isImageGenerating || isCancellingImage}
                placeholder={t(
                  "Example: cinematic lighting, realistic faces, warm color palette, ancient temple atmosphere...",
                )}
                className="scrollbar min-h-20 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-purple-500/30"
              />
            </div>
            {aiGenConfig.targetDuration < 0 ? (
              <Input
                label={t("Target duration (s)")}
                type="number"
                min={1}
                value={aiGenConfig.targetDuration}
                onChange={(e) =>
                  setAiGenConfig((prev) => ({
                    ...prev,
                    targetDuration:
                      Number.parseInt(e.target.value || "0", 10) || 0,
                  }))
                }
              />
            ) : null}
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Source script")}
              </label>
              <textarea
                value={imagePromptDraft}
                spellCheck={false}
                onChange={(e) => setImagePromptDraft(e.target.value)}
                className="scrollbar min-h-48 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-purple-500/30"
              />
            </div>
          </PromptSection>
        ) : null}

        {feature === "voice" ? (
          <PromptSection
            accentClass="border-l-green-500/50 shadow-sm"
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
              <Select
                label={t("Voice")}
                value={audioGenParams.voice}
                onChange={(e) =>
                  setAudioGenParams((prev) => ({
                    ...prev,
                    voice: e.target.value,
                  }))
                }
                disabled={isVoiceGenerating}
                options={voiceOptions}
              />
              <Select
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
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[8px] font-bold uppercase text-slate-500">
                <span>{t("Pitch")}</span>
                <span>{audioGenParams.pitch}</span>
              </div>
              <input
                type="range"
                spellCheck={false}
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

        {feature === "captionRewrite" ? (
          <PromptSection
            accentClass="border-l-cyan-500/40"
            title={t("Rewrite Captions")}
            icon={<ClipboardPenLine size={14} className="text-cyan-400" />}
            action={
              <Button
                variant="ai"
                size="sm"
                onClick={() => onAITask("captionRewrite")}
                disabled={!canRewriteCaptions || isCaptionRewriteRunning}
              >
                {t("Run")}
              </Button>
            }
          >
            {!canRewriteCaptions ? (
              <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-200">
                {t("A script and at least one selected caption are required.")}
              </div>
            ) : null}
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={onRefillCaptionRewriteDrafts}
                disabled={isCaptionRewriteRunning}
              >
                {t("Refill from selected captions")}
              </Button>
            </div>
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Canonical script")}
              </label>
              <textarea
                value={captionRewriteScriptDraft}
                spellCheck={false}
                disabled={isCaptionRewriteRunning}
                onChange={(e) => setCaptionRewriteScriptDraft(e.target.value)}
                className="scrollbar min-h-28 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] leading-relaxed text-slate-200 outline-none focus:border-cyan-500/30"
              />
            </div>
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Additional rewrite direction")}
              </label>
              <textarea
                value={captionRewriteConfig.additionalPrompt}
                spellCheck={false}
                disabled={isCaptionRewriteRunning}
                onChange={(e) =>
                  setCaptionRewriteConfig((prev) => ({
                    ...prev,
                    additionalPrompt: e.target.value,
                  }))
                }
                placeholder={t(
                  "Example: make captions shorter, keep a conversational tone, prioritize punchy phrasing, preserve key emotional beats...",
                )}
                className="scrollbar min-h-20 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] leading-relaxed text-slate-200 outline-none focus:border-cyan-500/30"
              />
            </div>
            <div className="space-y-1">
              <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
                {t("Selected captions (SRT)")}
              </label>
              <textarea
                value={captionRewriteSrtDraft}
                spellCheck={false}
                disabled={isCaptionRewriteRunning}
                onChange={(e) => setCaptionRewriteSrtDraft(e.target.value)}
                className="scrollbar min-h-48 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-cyan-500/30"
              />
            </div>
            {isCaptionRewriteRunning ? (
              <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-[10px] text-cyan-100">
                <div className="flex items-center gap-2">
                  <LoaderCircle size={12} className="animate-spin" />
                  <span>
                    {captionRewriteStatusMessage ||
                      t("Rewriting captions from the script...")}
                  </span>
                </div>
              </div>
            ) : null}
          </PromptSection>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <ModalFrame
        isOpen={isOpen}
        onClose={onRequestClose}
        title={meta.title}
        icon={meta.icon}
        width={meta.width}
      >
        {renderContent()}
      </ModalFrame>
      <ModalFrame
        isOpen={Boolean(previewSuggestion && previewSuggestionSrc)}
        onClose={() => setPreviewSuggestion(null)}
        title={
          previewSuggestion
            ? t("Preview: {{title}}", { title: previewSuggestion.title })
            : t("Preview")
        }
        icon={ImageIcon}
        width="w-[720px]"
      >
        {previewSuggestion && previewSuggestionSrc ? (
          <img
            src={previewSuggestionSrc}
            alt={previewSuggestion.title}
            className="w-full max-h-[70vh] rounded-xl bg-slate-950 object-contain"
          />
        ) : null}
      </ModalFrame>
      <ConfirmDialog
        isOpen={isCloseConfirmOpen}
        onClose={onCloseConfirmCancel}
        onConfirm={onCloseConfirmAccept}
        message={t(
          "Are you sure you want to close? This will cancel the current image generation task.",
        )}
        cancelLabel={t("Continue")}
        confirmLabel={t("Cancel and close")}
        width={360}
      />
    </>
  );
};

export default AIStudioModal;
