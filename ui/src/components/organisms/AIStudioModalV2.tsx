import { useEffect, useMemo, useRef, useState } from "react";
import {
  ClipboardPenLine,
  FileAudio,
  FolderOpen,
  Image as ImageIcon,
  LoaderCircle,
  MessageSquare,
  Mic2,
  Sparkles,
  Upload,
  User,
  X,
} from "lucide-react";
import { pyApi } from "../../api";
import {
  Button,
  ConfirmDialog,
  DualRangeSlider,
  Input,
  ModalFrame,
  Select,
} from "../atoms";
import { PromptSection, ReviewToolbar, SuggestionCard } from "../molecules";
import type {
  AICaptionRewriteItem,
  AIReferenceGenerationJob,
  AIImageGenerationItem,
  AIImageReference,
  AISuggestion,
  ProjectAsset,
  TtsVoiceOption,
} from "../../types";
import type { AiFeature } from "../../hooks/aiStudio/appShared";
import { useI18n } from "../../i18n";
import { toMediaSrc } from "../../utils/media";
import clsx from "clsx";

type ImageGenerationPhase =
  | "idle"
  | "summarizing"
  | "generating"
  | "cancelling";

interface ImageSummaryFailure {
  index: number;
  error: string;
}

const voiceRegionLabelOverrides: Record<string, string> = {
  VN: "VietNam",
};

function formatVoiceShortName(shortName: string, locale?: string) {
  const normalizedShortName = shortName.trim();
  if (!normalizedShortName) {
    return "";
  }
  const localePrefix = locale?.trim() ? `${locale.trim()}-` : "";
  const withoutLocale = localePrefix
    ? normalizedShortName.replace(new RegExp(`^${localePrefix}`), "")
    : normalizedShortName;
  return withoutLocale.replace(/(Multilingual)?Neural$/i, "");
}

function formatVoiceRegion(locale?: string) {
  const regionCode = locale?.split("-")[1]?.toUpperCase();
  if (!regionCode) {
    return "";
  }
  return voiceRegionLabelOverrides[regionCode] ?? regionCode;
}

function formatVoiceOptionLabel(voice: TtsVoiceOption) {
  const shortNameLabel = formatVoiceShortName(voice.shortName, voice.locale);
  const displayName =
    shortNameLabel ||
    voice.friendlyName?.trim() ||
    voice.displayName?.trim() ||
    voice.shortName;
  const regionLabel = formatVoiceRegion(voice.locale);
  return [displayName, regionLabel, voice.locale?.trim()]
    .filter(Boolean)
    .join(" - ");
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
  captionRewriteConfig: { additionalPrompt: string };
  setCaptionRewriteConfig: React.Dispatch<
    React.SetStateAction<{ additionalPrompt: string }>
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
  onSceneReferencesEnabledChange: (
    value: React.SetStateAction<boolean>,
  ) => void;
  onCharacterReferencesEnabledChange: (
    value: React.SetStateAction<boolean>,
  ) => void;
  onAddReferenceAssets: (
    role: "scene" | "character",
    assetIds: string[],
  ) => void;
  onRemoveReference: (role: "scene" | "character", assetId: string) => void;
  onCharacterReferenceNameChange: (assetId: string, value: string) => void;
  onUploadImageReferences: (
    role: "scene" | "character",
    files: File[],
  ) => Promise<void>;
  referenceGenerationJobs: AIReferenceGenerationJob[];
  onStartReferenceImageGeneration: (
    role: "scene" | "character",
    prompt: string,
  ) => Promise<void>;
  onCancelReferenceImageGeneration: (jobId: string) => Promise<void>;
  onDismissReferenceGenerationJob: (jobId: string) => void;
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

const AIStudioModal: React.FC<AIStudioModalProps> = (props) => {
  const { t } = useI18n();
  const [mediaServerInfo, setMediaServerInfo] = useState<{
    serverUrl: string;
    token: string;
  } | null>(null);
  const [previewSuggestion, setPreviewSuggestion] =
    useState<AISuggestion | null>(null);
  const [previewReference, setPreviewReference] = useState<{
    name: string;
    src: string;
  } | null>(null);
  const [ttsVoiceOptions, setTtsVoiceOptions] =
    useState<TtsVoiceOption[]>(fallbackVoiceOptions);
  const [assetPickerRole, setAssetPickerRole] = useState<
    "scene" | "character" | null
  >(null);
  const [assetPickerSelection, setAssetPickerSelection] = useState<string[]>(
    [],
  );
  const [referencePromptRole, setReferencePromptRole] = useState<
    "scene" | "character" | null
  >(null);
  const [referencePromptDraft, setReferencePromptDraft] = useState("");
  const sceneUploadInputRef = useRef<HTMLInputElement | null>(null);
  const characterUploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void (async () => {
      const result = await pyApi.getMediaServerInfo();
      if (result.success && result.serverUrl && result.token) {
        setMediaServerInfo({
          serverUrl: result.serverUrl,
          token: result.token,
        });
      }
    })();
  }, []);

  useEffect(() => {
    if (props.activeFeature !== "voice") {
      return;
    }
    void (async () => {
      const result = await pyApi.getTtsVoices();
      if (
        result.success &&
        Array.isArray(result.data) &&
        result.data.length > 0
      ) {
        setTtsVoiceOptions(result.data);
      }
    })();
  }, [props.activeFeature]);

  const featureMeta: Record<
    AiFeature,
    { icon: typeof Sparkles; title: string; width: string }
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
      title: t("Create Series Images"),
      width: "w-[1040px]",
    },
    voice: {
      icon: Mic2,
      title: t("Generate Voice-over"),
      width: "w-[420px]",
    },
    captionRewrite: {
      icon: ClipboardPenLine,
      title: t("Rewrite Captions"),
      width: "w-[640px]",
    },
  };
  const feature = props.activeFeature;
  const isImageGenerationMode =
    feature === "image" &&
    (props.imageGenerationPhase !== "idle" ||
      Boolean(props.imageGenerationJobId) ||
      props.imageGenerationItems.length > 0);
  const isReviewMode =
    feature === "image" &&
    props.reviewTask === "image" &&
    !isImageGenerationMode;
  const isCaptionRewriteReview =
    feature === "captionRewrite" &&
    props.captionRewriteItems.length > 0 &&
    !props.isCaptionRewriteRunning;
  const previewSuggestionSrc = previewSuggestion
    ? toMediaSrc(
        previewSuggestion.thumbnailUrl ?? previewSuggestion.url,
        mediaServerInfo,
      )
    : null;
  const isCancellingImage = props.imageGenerationPhase === "cancelling";
  const voiceOptions = ttsVoiceOptions.map((voice) => ({
    label: formatVoiceOptionLabel(voice),
    value: voice.shortName,
  }));
  const acceptedSuggestions = props.suggestions.filter(
    (item) => item.status === "accepted",
  );
  const completedImageItems = props.imageGenerationItems.filter(
    (item) => item.generationState === "done" && item.suggestion,
  );
  const failedImageCount = props.imageGenerationItems.filter(
    (item) => item.generationState === "failed",
  ).length;
  const cancelledImageCount = props.imageGenerationItems.filter(
    (item) => item.generationState === "cancelled",
  ).length;
  const acceptedCaptionRewriteItems = props.captionRewriteItems.filter(
    (item) => item.status === "accepted",
  );
  const assetPickerAssets = useMemo(
    () => props.projectAssets.filter((asset) => asset.kind === "image"),
    [props.projectAssets],
  );
  const projectAssetsById = useMemo(
    () =>
      new Map(props.projectAssets.map((asset) => [asset.id, asset] as const)),
    [props.projectAssets],
  );
  if (!feature) {
    return null;
  }
  const meta =
    feature === "image" && isImageGenerationMode
      ? { ...featureMeta[feature], width: "w-[520px]" }
      : featureMeta[feature];

  function openAssetPicker(role: "scene" | "character") {
    setAssetPickerRole(role);
    setAssetPickerSelection(
      (role === "scene"
        ? props.sceneReferences
        : props.characterReferences
      ).map((item) => item.assetId),
    );
  }

  function openReferencePrompt(role: "scene" | "character") {
    setReferencePromptRole(role);
    setReferencePromptDraft("");
  }

  async function handleUpload(
    role: "scene" | "character",
    files: FileList | null,
  ) {
    if (!files || files.length === 0) {
      return;
    }
    try {
      await props.onUploadImageReferences(role, Array.from(files));
    } catch (error) {
      alert(error instanceof Error ? error.message : String(error));
    }
  }

  async function handleStartReferencePrompt() {
    if (!referencePromptRole) {
      return;
    }
    try {
      await props.onStartReferenceImageGeneration(
        referencePromptRole,
        referencePromptDraft,
      );
      setReferencePromptRole(null);
      setReferencePromptDraft("");
    } catch (error) {
      alert(error instanceof Error ? error.message : String(error));
    }
  }

  function renderSelectedReferenceList(
    role: "scene" | "character",
    references: AIImageReference[],
  ) {
    if (references.length === 0) {
      return (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-3 py-4 text-[10px] text-slate-400">
          {t("No images selected yet.")}
        </div>
      );
    }
    return (
      <div className="scrollbar max-h-64 space-y-2 overflow-y-auto pr-1">
        {references.map((reference, index) => {
          const assetPath =
            projectAssetsById.get(reference.assetId)?.path ?? reference.path;
          const src = toMediaSrc(assetPath, mediaServerInfo);
          return (
            <div
              key={`${role}-${reference.assetId}`}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-2"
            >
              <div className="flex gap-3">
                {src ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewReference({
                        name: reference.name,
                        src,
                      })
                    }
                    className="rounded-lg transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400/70"
                  >
                    <img
                      src={src}
                      alt={reference.name}
                      className="h-16 w-16 rounded-lg bg-slate-900 object-cover"
                    />
                  </button>
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-slate-900 text-slate-500">
                    <ImageIcon size={18} />
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold text-white">
                        {reference.name}
                      </div>
                      <div className="text-[9px] text-slate-500">
                        {role === "scene"
                          ? t("Used as scene context")
                          : t("Used as character reference")}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        props.onRemoveReference(role, reference.assetId)
                      }
                      className="rounded-lg border border-slate-700 p-1 text-slate-400 transition hover:border-rose-400 hover:text-rose-200"
                    >
                      <X size={12} />
                    </button>
                  </div>
                  {role === "character" ? (
                    <Input
                      label={t("Character name {{index}}", {
                        index: index + 1,
                      })}
                      value={reference.characterName ?? ""}
                      onChange={(e) =>
                        props.onCharacterReferenceNameChange(
                          reference.assetId,
                          e.target.value,
                        )
                      }
                      placeholder={t("Optional name, e.g. Alice")}
                    />
                  ) : null}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  function renderReferenceActions(
    role: "scene" | "character",
    enabled: boolean,
  ) {
    const inputRef =
      role === "scene" ? sceneUploadInputRef : characterUploadInputRef;
    return (
      <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-slate-300">
              {role === "scene" ? <ImageIcon size={14} /> : <User size={14} />}
              <span>
                {role === "scene"
                  ? t("Choose scene references")
                  : t("Choose character references")}
              </span>
            </div>
            <p className="text-[10px] text-slate-400">
              {role === "scene"
                ? t(
                    "Keep backgrounds and locations consistent across the image series.",
                  )
                : t(
                    "Keep recurring characters visually consistent across the image series.",
                  )}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() =>
              role === "scene"
                ? props.onSceneReferencesEnabledChange((prev) => !prev)
                : props.onCharacterReferencesEnabledChange((prev) => !prev)
            }
            className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
              enabled
                ? "border-pink-500/60 bg-pink-500/20"
                : "border-slate-700 bg-slate-900"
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
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => openAssetPicker(role)}
              >
                {t("Choose from assets")}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => inputRef.current?.click()}
              >
                <Upload size={12} className="mr-1" />
                {t("Upload")}
              </Button>
              <Button
                variant="ai"
                size="sm"
                onClick={() => openReferencePrompt(role)}
              >
                {t("Gen image")}
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleUpload(role, e.target.files);
                  e.currentTarget.value = "";
                }}
              />
            </div>
            {renderSelectedReferenceList(
              role,
              role === "scene"
                ? props.sceneReferences
                : props.characterReferences,
            )}
          </>
        ) : null}
      </div>
    );
  }

  function renderReferenceJobBadges() {
    if (props.referenceGenerationJobs.length === 0) {
      return null;
    }
    return (
      <div className="space-y-2">
        {props.referenceGenerationJobs.map((job) => (
          <div
            key={job.jobId}
            className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-[10px] text-cyan-100"
          >
            <div className="flex min-w-0 items-center gap-2">
              <LoaderCircle
                size={12}
                className={clsx(
                  job.status === "failed" ? "" : "animate-spin",
                  "flex-none",
                )}
              />
              <div className="min-w-0">
                <div className="truncate font-semibold">
                  {job.role === "scene"
                    ? t("Generating scene reference")
                    : t("Generating character reference")}
                </div>
                <div className="truncate text-cyan-200/80">
                  {job.error ?? job.prompt}
                </div>
              </div>
            </div>
            {job.status === "queued" || job.status === "generating" ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  void props.onCancelReferenceImageGeneration(job.jobId)
                }
              >
                {t("Cancel")}
              </Button>
            ) : (
              <button
                type="button"
                onClick={() => props.onDismissReferenceGenerationJob(job.jobId)}
                className="rounded-lg border border-cyan-500/20 p-1 text-cyan-100 transition hover:border-cyan-300/60 hover:text-white"
                aria-label={t("Close")}
              >
                <X size={12} />
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }

  const renderImageBody = () => (
    <PromptSection
      accentClass="border-l-purple-500/50"
      title={t("Create Series Images")}
      icon={<ImageIcon size={14} className="text-purple-400" />}
      action={
        <Button variant="ai" size="sm" onClick={() => props.onAITask("image")}>
          {t("Create")}
        </Button>
      }
    >
      {renderReferenceJobBadges()}
      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-3">
          <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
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
                aria-checked={props.aiGenConfig.desiredImageCountEnabled}
                onClick={() =>
                  props.setAiGenConfig((prev) => ({
                    ...prev,
                    desiredImageCountEnabled: !prev.desiredImageCountEnabled,
                  }))
                }
                className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
                  props.aiGenConfig.desiredImageCountEnabled
                    ? "border-pink-500/60 bg-pink-500/20"
                    : "border-slate-700 bg-slate-900"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition ${
                    props.aiGenConfig.desiredImageCountEnabled
                      ? "translate-x-6"
                      : "translate-x-1"
                  }`}
                />
              </button>
            </div>
            <DualRangeSlider
              min={1}
              max={50}
              step={1}
              startValue={props.aiGenConfig.desiredImageCountMin}
              endValue={props.aiGenConfig.desiredImageCountMax}
              onStartChange={(value) =>
                props.setAiGenConfig((prev) => ({
                  ...prev,
                  desiredImageCountMin: Math.min(
                    prev.desiredImageCountMax,
                    Math.max(1, Math.round(value)),
                  ),
                }))
              }
              onEndChange={(value) =>
                props.setAiGenConfig((prev) => ({
                  ...prev,
                  desiredImageCountMax: Math.max(
                    prev.desiredImageCountMin,
                    Math.min(50, Math.round(value)),
                  ),
                }))
              }
              disabled={
                !props.aiGenConfig.desiredImageCountEnabled ||
                props.isImageGenerating ||
                isCancellingImage
              }
              fillClassName="bg-pink-500"
            />
          </div>
          <Select
            label={t("Image description output language")}
            value={props.aiGenConfig.outputLanguage}
            onChange={(e) =>
              props.setAiGenConfig((prev) => ({
                ...prev,
                outputLanguage: e.target.value,
              }))
            }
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
              value={props.aiGenConfig.additionalDescription}
              onChange={(e) =>
                props.setAiGenConfig((prev) => ({
                  ...prev,
                  additionalDescription: e.target.value,
                }))
              }
              className="scrollbar min-h-24 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono text-slate-200 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="ml-1 text-[8px] font-bold uppercase tracking-widest text-slate-500">
              {t("Source script")}
            </label>
            <textarea
              value={props.imagePromptDraft}
              onChange={(e) => props.setImagePromptDraft(e.target.value)}
              className="scrollbar min-h-72 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono text-slate-200 outline-none"
            />
          </div>
        </div>
        <div className="space-y-3">
          {renderReferenceActions("scene", props.sceneReferencesEnabled)}
          {renderReferenceActions(
            "character",
            props.characterReferencesEnabled,
          )}
        </div>
      </div>
    </PromptSection>
  );

  const renderContent = () => {
    if (isCaptionRewriteReview) {
      return (
        <div className="space-y-3 text-white">
          <ReviewToolbar
            reviewTask="caption"
            onAcceptAll={props.onAcceptAllCaptionRewriteItems}
            onRejectAll={props.onRejectAllCaptionRewriteItems}
          />
          <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {props.captionRewriteItems.map((item) => (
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
                      variant={
                        item.status === "accepted" ? "primary" : "secondary"
                      }
                      size="sm"
                      className="min-w-[108px] whitespace-nowrap"
                      onClick={() =>
                        props.onCaptionRewriteStatusChange(item.id, "accepted")
                      }
                    >
                      {t("Accept")}
                    </Button>
                    <Button
                      variant={
                        item.status === "rejected" ? "danger" : "secondary"
                      }
                      size="sm"
                      className="min-w-[96px] whitespace-nowrap"
                      onClick={() =>
                        props.onCaptionRewriteStatusChange(item.id, "rejected")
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
                total: props.captionRewriteItems.length,
              })}
            </span>
            <Button
              variant="primary"
              size="md"
              onClick={props.onImportCaptionRewriteItems}
              disabled={acceptedCaptionRewriteItems.length === 0}
            >
              {t("Create new caption track")}
            </Button>
          </div>
        </div>
      );
    }
    if (isReviewMode) {
      return (
        <div className="space-y-3 text-white">
          <ReviewToolbar
            reviewTask="image"
            onAcceptAll={props.onAcceptAllSuggestions}
            onRejectAll={props.onRejectAllSuggestions}
          />
          <div className="scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
            {props.suggestions.map((item) => (
              <SuggestionCard
                key={item.id}
                item={item}
                mediaServerInfo={mediaServerInfo}
                onPreviewImage={setPreviewSuggestion}
                onStatusChange={props.onSuggestionStatusChange}
              />
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-slate-800 pt-2">
            <span className="text-[10px] text-slate-500">
              {t("{{accepted}} selected", {
                accepted: acceptedSuggestions.length,
              })}
            </span>
            <Button
              variant="primary"
              size="md"
              onClick={props.onImportSuggestions}
              disabled={acceptedSuggestions.length === 0}
            >
              {t("Import selected images")}
            </Button>
          </div>
        </div>
      );
    }
    if (isImageGenerationMode) {
      return (
        <div className="space-y-3 text-white">
          {props.summaryFailedItems.length > 0 ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10px] text-amber-100">
              {t("{{count}} invalid image descriptions were skipped.", {
                count: props.summaryFailedItems.length,
              })}
            </div>
          ) : null}
          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
            <div className="space-y-1">
              <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                {t("Image generation progress")}
              </div>
              <div className="text-[11px] text-white">
                {t("Completed")} {completedImageItems.length} /{" "}
                {props.imageGenerationItems.length}
                {failedImageCount > 0
                  ? ` • ${t("errors")} ${failedImageCount}`
                  : ""}
                {cancelledImageCount > 0
                  ? ` • ${t("cancelled")} ${cancelledImageCount}`
                  : ""}
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={props.onCancelImageGeneration}
              disabled={!props.isImageGenerating || isCancellingImage}
            >
              {t("Cancel all")}
            </Button>
          </div>
          {props.imageGenerationPhase === "summarizing" || isCancellingImage ? (
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-4">
              <div className="flex items-center gap-3 text-[11px] text-slate-200">
                <LoaderCircle
                  size={16}
                  className="animate-spin text-pink-400"
                />
                <span>
                  {isCancellingImage
                    ? t("Cancelling current task...")
                    : t("Analyzing the script to build the image list...")}
                </span>
              </div>
            </div>
          ) : null}
          <div className="scrollbar max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {props.imageGenerationItems.map((item) =>
              item.generationState === "done" && item.suggestion ? (
                <SuggestionCard
                  key={item.id}
                  item={item.suggestion}
                  mediaServerInfo={mediaServerInfo}
                  onPreviewImage={setPreviewSuggestion}
                  onStatusChange={props.onSuggestionStatusChange}
                  footerActions={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => props.onRetryImageItem(item.id)}
                    >
                      {t("Retry")}
                    </Button>
                  }
                />
              ) : (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-[10px] text-slate-200"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                        {item.suggestedStart.toFixed(2)}s {"->"}{" "}
                        {item.suggestedEnd.toFixed(2)}s
                      </div>
                      <div className="font-semibold text-white">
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
                        onClick={() => props.onCancelImageItem(item.id)}
                        disabled={
                          isCancellingImage ||
                          (item.generationState !== "queued" &&
                            item.generationState !== "generating")
                        }
                      >
                        {t("Cancel")}
                      </Button>
                      {(item.generationState === "failed" ||
                        item.generationState === "cancelled") && (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => props.onRetryImageItem(item.id)}
                        >
                          {t("Retry")}
                        </Button>
                      )}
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
                onClick={props.onAcceptAllSuggestions}
                disabled={completedImageItems.length === 0}
              >
                {t("Accept all images")}
              </Button>
              <Button
                variant="primary"
                size="md"
                onClick={props.onImportSuggestions}
                disabled={
                  acceptedSuggestions.length === 0 ||
                  props.pendingCloseAfterCancel
                }
              >
                {t("Import selected images")}
              </Button>
            </div>
          </div>
        </div>
      );
    }
    if (feature === "image") {
      return renderImageBody();
    }
    if (feature === "extract") {
      return (
        <PromptSection
          accentClass="border-l-amber-500/50"
          title={t("Extract Script")}
          icon={<FileAudio size={14} className="text-amber-400" />}
          action={
            <Button
              variant={props.isExtractRunning ? "secondary" : "primary"}
              size="sm"
              onClick={() =>
                props.isExtractRunning
                  ? props.onCancelExtract()
                  : props.onAITask("extract")
              }
            >
              {props.isExtractRunning ? t("Cancel") : t("Run")}
            </Button>
          }
        >
          <div className="space-y-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={props.onSelectExtractSource}
            >
              <FolderOpen size={12} className="mr-1" />
              {props.extractSourcePath
                ? t("Change source")
                : t("Choose source file")}
            </Button>
            {props.extractSourceName ? (
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-300">
                {props.extractSourceName}
              </div>
            ) : null}
            <Select
              label={t("Script language")}
              value={props.captionParams.language}
              onChange={(e) =>
                props.setCaptionParams((prev) => ({
                  ...prev,
                  language: e.target.value,
                }))
              }
              options={[
                { label: t("Vietnamese (vi-VN)"), value: "vi-VN" },
                { label: "English (en-US)", value: "en-US" },
              ]}
            />
            {props.isExtractRunning ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-[10px] text-blue-100">
                {props.extractStatusMessage}
              </div>
            ) : null}
          </div>
        </PromptSection>
      );
    }
    if (feature === "caption") {
      return (
        <PromptSection
          accentClass="border-l-indigo-500/50"
          title={t("Generate Captions")}
          icon={<MessageSquare size={14} className="text-indigo-400" />}
          action={
            <Button
              variant="primary"
              size="sm"
              onClick={() => props.onAITask("caption")}
              disabled={!props.isAudioSelected || props.isCaptionGenerating}
            >
              {t("Run")}
            </Button>
          }
        >
          <div className="space-y-2">
            <Select
              label={t("Audio language")}
              value={props.captionParams.language}
              onChange={(e) =>
                props.setCaptionParams((prev) => ({
                  ...prev,
                  language: e.target.value,
                }))
              }
              options={[
                { label: t("Vietnamese (vi-VN)"), value: "vi-VN" },
                { label: "English (en-US)", value: "en-US" },
              ]}
            />
            <Select
              label={t("STT model")}
              value={props.captionParams.model}
              onChange={(e) =>
                props.setCaptionParams((prev) => ({
                  ...prev,
                  model: e.target.value,
                }))
              }
              options={sttModelOptions}
            />
            {props.isCaptionGenerating ? (
              <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-[10px] text-blue-100">
                {props.captionStatusMessage}
              </div>
            ) : null}
          </div>
        </PromptSection>
      );
    }
    if (feature === "voice") {
      return (
        <PromptSection
          accentClass="border-l-green-500/50"
          title={t("Generate Voice-over")}
          icon={<Mic2 size={14} className="text-green-400" />}
          action={
            <Button
              variant={props.isVoiceGenerating ? "secondary" : "primary"}
              size="sm"
              onClick={() =>
                props.isVoiceGenerating
                  ? props.onCancelVoice()
                  : props.onAITask("voice")
              }
            >
              {props.isVoiceGenerating ? t("Cancel") : t("Create")}
            </Button>
          }
        >
          <div className="space-y-2">
            <Select
              label={t("Voice")}
              value={props.audioGenParams.voice}
              onChange={(e) =>
                props.setAudioGenParams((prev) => ({
                  ...prev,
                  voice: e.target.value,
                }))
              }
              options={voiceOptions}
            />
            <Select
              label={t("Speech rate")}
              value={props.audioGenParams.speed}
              onChange={(e) =>
                props.setAudioGenParams((prev) => ({
                  ...prev,
                  speed: e.target.value,
                }))
              }
              options={[
                { label: "0.5x", value: "0.5" },
                { label: "1x", value: "1" },
                { label: "1.5x", value: "1.5" },
              ]}
            />
            {props.isVoiceGenerating ? (
              <div className="rounded-xl border border-green-500/20 bg-green-500/10 px-3 py-2 text-[10px] text-green-100">
                {props.voiceStatusMessage}
              </div>
            ) : null}
          </div>
        </PromptSection>
      );
    }
    return (
      <PromptSection
        accentClass="border-l-cyan-500/50"
        title={t("Rewrite Captions")}
        icon={<ClipboardPenLine size={14} className="text-cyan-400" />}
        action={
          <Button
            variant="ai"
            size="sm"
            onClick={() => props.onAITask("captionRewrite")}
            disabled={
              !props.canRewriteCaptions || props.isCaptionRewriteRunning
            }
          >
            {t("Run")}
          </Button>
        }
      >
        <div className="space-y-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={props.onRefillCaptionRewriteDrafts}
          >
            {t("Refill from selected captions")}
          </Button>
          <textarea
            value={props.captionRewriteScriptDraft}
            onChange={(e) => props.setCaptionRewriteScriptDraft(e.target.value)}
            className="scrollbar min-h-28 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-200 outline-none"
          />
          <textarea
            value={props.captionRewriteSrtDraft}
            onChange={(e) => props.setCaptionRewriteSrtDraft(e.target.value)}
            className="scrollbar min-h-40 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-200 outline-none"
          />
          {props.isCaptionRewriteRunning ? (
            <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/10 px-3 py-2 text-[10px] text-cyan-100">
              {props.captionRewriteStatusMessage}
            </div>
          ) : null}
        </div>
      </PromptSection>
    );
  };

  return (
    <>
      <ModalFrame
        isOpen
        onClose={props.onRequestClose}
        title={meta.title}
        icon={meta.icon}
        width={meta.width}
      >
        {props.aiTaskError ? (
          <div className="mb-3 rounded-xl border border-rose-500/20 bg-rose-500/10 px-3 py-2 text-[10px] text-rose-200">
            {props.aiTaskError}
          </div>
        ) : null}
        {renderContent()}
      </ModalFrame>
      <ModalFrame
        isOpen={Boolean(assetPickerRole)}
        onClose={() => setAssetPickerRole(null)}
        title={t("Choose from project assets")}
        icon={ImageIcon}
        width="w-[720px]"
      >
        <div className="space-y-3">
          <div className="scrollbar grid max-h-[420px] grid-cols-4 gap-2 overflow-y-auto pr-1 xl:grid-cols-5">
            {assetPickerAssets.map((asset) => {
              const src = toMediaSrc(asset.path, mediaServerInfo);
              const selected = assetPickerSelection.includes(asset.id);
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() =>
                    setAssetPickerSelection((prev) =>
                      prev.includes(asset.id)
                        ? prev.filter((id) => id !== asset.id)
                        : [...prev, asset.id],
                    )
                  }
                  className={`overflow-hidden rounded-xl border text-left ${
                    selected
                      ? "border-pink-500/70 bg-pink-500/10"
                      : "border-slate-800 bg-slate-950/70"
                  }`}
                >
                  {src ? (
                    <img
                      src={src}
                      alt={asset.name}
                      className="h-20 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-20 items-center justify-center bg-slate-900 text-slate-500">
                      <ImageIcon size={20} />
                    </div>
                  )}
                  <div className="truncate px-2 py-2 text-[9px] text-white">
                    {asset.name}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAssetPickerRole(null)}
            >
              {t("Cancel")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                if (assetPickerRole) {
                  props.onAddReferenceAssets(
                    assetPickerRole,
                    assetPickerSelection,
                  );
                }
                setAssetPickerRole(null);
              }}
            >
              {t("Add selected")}
            </Button>
          </div>
        </div>
      </ModalFrame>
      <ModalFrame
        isOpen={Boolean(referencePromptRole)}
        onClose={() => setReferencePromptRole(null)}
        title={
          referencePromptRole === "scene"
            ? t("Generate scene reference")
            : t("Generate character reference")
        }
        icon={ImageIcon}
        width="w-[560px]"
      >
        <div className="space-y-3">
          <textarea
            value={referencePromptDraft}
            onChange={(e) => setReferencePromptDraft(e.target.value)}
            className="scrollbar min-h-40 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-200 outline-none"
            placeholder={t(
              "Describe the reference image you want to generate...",
            )}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setReferencePromptRole(null)}
            >
              {t("Close")}
            </Button>
            <Button
              variant="ai"
              size="sm"
              onClick={() => void handleStartReferencePrompt()}
            >
              {t("Create")}
            </Button>
          </div>
        </div>
      </ModalFrame>
      <ModalFrame
        isOpen={Boolean(previewSuggestion && previewSuggestionSrc)}
        onClose={() => setPreviewSuggestion(null)}
        title={previewSuggestion ? previewSuggestion.title : t("Preview")}
        icon={ImageIcon}
        width="w-[720px]"
      >
        {previewSuggestionSrc ? (
          <img
            src={previewSuggestionSrc}
            alt={previewSuggestion?.title}
            className="max-h-[70vh] w-full rounded-xl bg-slate-950 object-contain"
          />
        ) : null}
      </ModalFrame>
      <ModalFrame
        isOpen={Boolean(previewReference)}
        onClose={() => setPreviewReference(null)}
        title={previewReference ? previewReference.name : t("Preview")}
        icon={ImageIcon}
        width="w-[720px]"
      >
        {previewReference ? (
          <img
            src={previewReference.src}
            alt={previewReference.name}
            className="max-h-[70vh] w-full rounded-xl bg-slate-950 object-contain"
          />
        ) : null}
      </ModalFrame>
      <ConfirmDialog
        isOpen={props.isCloseConfirmOpen}
        onClose={props.onCloseConfirmCancel}
        onConfirm={props.onCloseConfirmAccept}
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
