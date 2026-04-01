import { useEffect, useRef, useState } from "react";
import {
  Download,
  MousePointer2,
  Settings,
  Sparkles,
  Wind,
} from "lucide-react";
import { Button, Input, SectionHeader, Select } from "../atoms";
import {
  ColorPickerField,
  ElementSummaryCard,
  PropertySection,
  TrimControl,
  VolumeControl,
} from "../molecules";
import { pyApi } from "../../api";
import type {
  ElementStyle,
  LibraryAsset,
  ProjectAsset,
  ProjectElement,
} from "../../types";
import { useI18n } from "../../i18n";
import { useAssetInspectorStore } from "../../stores/assetInspectorStore";
import { useLibraryStore } from "../../stores/libraryStore";
import { useProjectSessionStore } from "../../stores/projectSessionStore";
import { useTimelineEditorStore } from "../../stores/timelineEditorStore";
import {
  CAPTION_FONT_OPTIONS,
  normalizeCaptionFontFamily,
} from "../../utils/captionFonts";
import {
  createDefaultEffectParams,
  getEffectElementsForVisual,
  getVisualEffectParamDefinitions,
  isVisualEffectElement,
  VISUAL_EFFECT_OPTIONS,
  type VisualEffectType,
} from "../../utils/effects";

const MIN_TRIM_WINDOW = 0.2;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function getNumericEffectParam(
  params: Record<string, unknown> | undefined,
  key: string,
  fallback: number,
) {
  const value = params?.[key];
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function getTrimWindow(element: ProjectElement | undefined) {
  const timelineDuration =
    element && Number.isFinite(element.end - element.start)
      ? Math.max(MIN_TRIM_WINDOW, element.end - element.start)
      : MIN_TRIM_WINDOW;
  const originalDuration =
    typeof element?.originalDuration === "number" &&
    Number.isFinite(element.originalDuration)
      ? element.originalDuration
      : null;
  const trimStart =
    typeof element?.trimStart === "number" && Number.isFinite(element.trimStart)
      ? element.trimStart
      : 0;
  const trimEnd =
    typeof element?.trimEnd === "number" && Number.isFinite(element.trimEnd)
      ? element.trimEnd
      : trimStart + timelineDuration;
  const sliderMax =
    originalDuration && originalDuration > 0
      ? Math.max(originalDuration, MIN_TRIM_WINDOW)
      : Math.max(trimEnd, timelineDuration, MIN_TRIM_WINDOW);
  return { trimStart, trimEnd, sliderMax };
}

interface PropertyInspectorProps {
  onUpdateElement: (id: string, updates: Partial<ProjectElement>) => void;
  onBulkUpdate: (updates: Partial<ProjectElement>) => void;
  onCopySelectedCaptionsAsText: () => void;
  onExportSelectedCaptions: () => void;
}

function getSharedValue<T>(
  items: ProjectElement[],
  getter: (element: ProjectElement) => T,
  fallback: T,
) {
  if (items.length === 0) {
    return fallback;
  }
  const first = getter(items[0]!);
  return items.every((item) => getter(item) === first) ? first : fallback;
}

function formatAssetDate(value: string | undefined) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function formatAssetDuration(value: number | undefined) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }
  return `${value.toFixed(2)}s`;
}

function normalizeTransitionTypeForUi(
  type: string | null | undefined,
  edge: "start" | "end",
) {
  const normalized = String(type ?? "none").toLowerCase();
  if (normalized === "crossfade" || normalized === "cross-fade") {
    return edge === "start" ? "fadein" : "fadeout";
  }
  if (normalized === "slide") {
    return edge === "start" ? "fadein" : "fadeout";
  }
  return normalized;
}

function AssetInfoRow({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2">
      <div className="mb-1 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-500">
        {label}
      </div>
      <div
        className={`break-all text-[10px] text-slate-200 ${
          mono ? "font-mono" : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
}

const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  onUpdateElement,
  onBulkUpdate,
  onCopySelectedCaptionsAsText,
  onExportSelectedCaptions,
}) => {
  const { t } = useI18n();
  const project = useProjectSessionStore((state) => state.project);
  const applyProjectUpdate = useProjectSessionStore(
    (state) => state.applyProjectUpdate,
  );
  const selectedAsset = useAssetInspectorStore((state) => state.selectedAsset);
  const clearSelectedAsset = useAssetInspectorStore(
    (state) => state.clearSelectedAsset,
  );
  const libraryAssets = useLibraryStore((state) => state.libraryAssets);
  const refreshLibraryAssets = useLibraryStore(
    (state) => state.refreshLibraryAssets,
  );
  const selectedIds = useTimelineEditorStore((state) => state.selectedIds);
  const draftElement = useTimelineEditorStore((state) => state.draftElement);
  const selectedElements = (project?.elements ?? []).filter((el) =>
    selectedIds.includes(el.id),
  );
  const selectedElementData =
    draftElement && selectedIds.includes(draftElement.id)
      ? draftElement
      : selectedElements[0];
  const areSelectedSameType =
    selectedIds.length <= 1
      ? true
      : selectedElements.every((el) => el.type === selectedElements[0]?.type);
  const isVisualSelected =
    selectedIds.length > 0 &&
    selectedElements.every((el) => el.type === "image" || el.type === "video");
  const transitionOptions = [
    { label: t("No transition"), value: "none" },
    { label: t("Fade In"), value: "fadein" },
    { label: t("Fade Out"), value: "fadeout" },
  ];
  const booleanOptions = [
    { label: t("On"), value: "true" },
    { label: t("Off"), value: "false" },
  ];
  const textEffectOptions = [
    { label: t("Show full text"), value: "full" },
    { label: t("Word by word"), value: "word-by-word" },
  ];
  const textAlignOptions = [
    { label: t("Left"), value: "left" },
    { label: t("Center"), value: "center" },
    { label: t("Right"), value: "right" },
  ];
  const captionPositionOptions = [
    { label: t("Top"), value: "top" },
    { label: t("Center"), value: "center" },
    { label: t("Bottom"), value: "bottom" },
  ];
  const fontStyleOptions = [
    { label: t("Normal"), value: "normal" },
    { label: t("Italic"), value: "italic" },
  ];
  const fontWeightOptions = [
    { label: t("Regular"), value: "400" },
    { label: t("Bold"), value: "700" },
  ];
  const fontFamilyOptions = CAPTION_FONT_OPTIONS;
  const backgroundModeOptions = [
    { label: t("Box"), value: "box" },
    { label: t("Per-line"), value: "per-line" },
  ];

  const trimWindow = getTrimWindow(selectedElementData);
  const [trimDraft, setTrimDraft] = useState<{
    elementId: string;
    trimStart: number;
    trimEnd: number;
  } | null>(null);
  const trimCommitTimerRef = useRef<number | null>(null);
  const captionTextCommitTimerRef = useRef<number | null>(null);
  const [assetNameDraft, setAssetNameDraft] = useState("");
  const [isSavingAssetName, setIsSavingAssetName] = useState(false);
  const [captionTextDraft, setCaptionTextDraft] = useState("");

  const activeTrimWindow =
    trimDraft && trimDraft.elementId === selectedElementData?.id
      ? {
          ...trimWindow,
          trimStart: trimDraft.trimStart,
          trimEnd: trimDraft.trimEnd,
        }
      : trimWindow;

  const isMuted =
    selectedElements.length > 0 &&
    selectedElements.every((element) => Boolean(element.config?.mute)) &&
    Boolean(selectedElements[0]?.config?.mute);

  const sharedTransitionStart = getSharedValue(
    selectedElements,
    (element) =>
      normalizeTransitionTypeForUi(element.transitionStart?.type, "start"),
    "none",
  );
  const sharedTransitionEnd = getSharedValue(
    selectedElements,
    (element) =>
      normalizeTransitionTypeForUi(element.transitionEnd?.type, "end"),
    "none",
  );
  const sharedCaptionColor = getSharedValue(
    selectedElements,
    (element) => element.style?.color ?? "#FFFFFF",
    "#FFFFFF",
  );
  const sharedCaptionFontSize = getSharedValue(
    selectedElements,
    (element) => element.style?.fontSize ?? 16,
    16,
  );
  const sharedCaptionFontFamily = getSharedValue(
    selectedElements,
    (element) => normalizeCaptionFontFamily(element.style?.fontFamily),
    "Noto Sans",
  );
  const sharedCaptionBackgroundEnabled = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundEnabled ?? false,
    false,
  );
  const sharedCaptionBackgroundWrap = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundWrap ?? true,
    true,
  );
  const sharedCaptionBackgroundColor = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundColor ?? "#000000",
    "#000000",
  );
  const sharedCaptionTextEffect = getSharedValue(
    selectedElements,
    (element) => element.style?.textEffect ?? "full",
    "full",
  );
  const sharedCaptionTextAlign = getSharedValue(
    selectedElements,
    (element) => element.style?.textAlign ?? "center",
    "center",
  );
  const sharedCaptionPosition = getSharedValue(
    selectedElements,
    (element) =>
      element.style?.position === "top" ||
      element.style?.position === "center" ||
      element.style?.position === "bottom"
        ? element.style.position
        : "bottom",
    "bottom",
  );
  const sharedCaptionBackgroundMode = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundMode ?? "box",
    "box",
  );
  const sharedCaptionBackgroundPaddingX = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundPaddingX ?? 12,
    12,
  );
  const sharedCaptionBackgroundPaddingY = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundPaddingY ?? 6,
    6,
  );
  const sharedCaptionBackgroundRadius = getSharedValue(
    selectedElements,
    (element) => element.style?.backgroundRadius ?? 10,
    10,
  );
  const sharedCaptionStrokeEnabled = getSharedValue(
    selectedElements,
    (element) => element.style?.strokeEnabled ?? false,
    false,
  );
  const sharedCaptionStrokeColor = getSharedValue(
    selectedElements,
    (element) => element.style?.strokeColor ?? "#000000",
    "#000000",
  );
  const sharedCaptionStrokeWidth = getSharedValue(
    selectedElements,
    (element) => element.style?.strokeWidth ?? 2,
    2,
  );
  const sharedCaptionShadowEnabled = getSharedValue(
    selectedElements,
    (element) => element.style?.shadowEnabled ?? false,
    false,
  );
  const sharedCaptionShadowColor = getSharedValue(
    selectedElements,
    (element) => element.style?.shadowColor ?? "#000000",
    "#000000",
  );
  const sharedCaptionShadowBlur = getSharedValue(
    selectedElements,
    (element) => element.style?.shadowBlur ?? 8,
    8,
  );
  const sharedCaptionShadowOffsetX = getSharedValue(
    selectedElements,
    (element) => element.style?.shadowOffsetX ?? 0,
    0,
  );
  const sharedCaptionShadowOffsetY = getSharedValue(
    selectedElements,
    (element) => element.style?.shadowOffsetY ?? 0,
    0,
  );
  const sharedCaptionFontStyle = getSharedValue(
    selectedElements,
    (element) => element.style?.fontStyle ?? "normal",
    "normal",
  );
  const sharedCaptionFontWeight = getSharedValue(
    selectedElements,
    (element) => element.style?.fontWeight ?? 400,
    400,
  );

  const selectedLibraryAsset =
    selectedAsset?.source === "library"
      ? (libraryAssets.find((asset) => asset.id === selectedAsset.assetId) ??
        null)
      : null;
  const selectedProjectAsset =
    selectedAsset?.source === "project"
      ? ((project?.assets ?? []).find(
          (asset) => asset.id === selectedAsset.assetId,
        ) ?? null)
      : null;
  const selectedAssetData: (LibraryAsset | ProjectAsset) | null =
    selectedLibraryAsset ?? selectedProjectAsset;
  const selectedProjectAssetUsageCount =
    selectedProjectAsset && project
      ? project.elements.filter(
          (element) =>
            element.assetId === selectedProjectAsset.id ||
            element.url === selectedProjectAsset.path,
        ).length
      : 0;
  const activeCaptionElement =
    selectedIds.length === 1 && selectedElementData?.type === "caption"
      ? selectedElementData
      : null;
  const activeVisualElement =
    selectedIds.length === 1 &&
    (selectedElementData?.type === "image" ||
      selectedElementData?.type === "video")
      ? selectedElementData
      : null;
  const activeEffectElement =
    selectedIds.length === 1 && isVisualEffectElement(selectedElementData)
      ? selectedElementData
      : null;
  const activeEffectType = activeEffectElement?.effectType ?? "float";
  const activeEffectParamDefinitions =
    getVisualEffectParamDefinitions(activeEffectType);
  const linkedEffectClips = activeVisualElement
    ? getEffectElementsForVisual(project?.elements ?? [], activeVisualElement)
    : [];

  useEffect(() => {
    return () => {
      if (trimCommitTimerRef.current) {
        window.clearTimeout(trimCommitTimerRef.current);
      }
      if (captionTextCommitTimerRef.current) {
        window.clearTimeout(captionTextCommitTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setAssetNameDraft(selectedAssetData?.name ?? "");
  }, [selectedAssetData?.id, selectedAssetData?.name]);

  useEffect(() => {
    setCaptionTextDraft(activeCaptionElement?.text ?? "");
  }, [activeCaptionElement?.id, activeCaptionElement?.text]);

  async function handleAssetRename() {
    if (!selectedAsset || !selectedAssetData) {
      return;
    }
    const nextName = assetNameDraft.trim();
    if (!nextName || nextName === selectedAssetData.name) {
      setAssetNameDraft(selectedAssetData.name);
      return;
    }

    setIsSavingAssetName(true);
    try {
      if (selectedAsset.source === "library") {
        const response = await pyApi.renameLibraryAsset(
          selectedAsset.assetId,
          nextName,
        );
        if (!response.success) {
          alert(response.error ?? t("Could not rename asset"));
          setAssetNameDraft(selectedAssetData.name);
          return;
        }
        await refreshLibraryAssets?.();
        return;
      }

      applyProjectUpdate?.((prev) => ({
        ...prev,
        assets: (prev.assets ?? []).map((asset) =>
          asset.id === selectedAsset.assetId
            ? { ...asset, name: nextName }
            : asset,
        ),
      }));
    } finally {
      setIsSavingAssetName(false);
    }
  }

  function getClampedTrimWindow(nextTrimStart: number, nextTrimEnd: number) {
    const sliderMax = Math.max(
      activeTrimWindow.sliderMax,
      nextTrimEnd,
      nextTrimStart + MIN_TRIM_WINDOW,
    );
    const clampedStart = clamp(
      nextTrimStart,
      0,
      Math.max(0, sliderMax - MIN_TRIM_WINDOW),
    );
    const clampedEnd = clamp(
      nextTrimEnd,
      clampedStart + MIN_TRIM_WINDOW,
      sliderMax,
    );
    return { trimStart: clampedStart, trimEnd: clampedEnd };
  }

  function commitTrimWindow(nextTrimStart: number, nextTrimEnd: number) {
    if (!selectedElementData) return;
    onUpdateElement(
      selectedElementData.id,
      getClampedTrimWindow(nextTrimStart, nextTrimEnd),
    );
  }

  function scheduleTrimCommit(nextTrimStart: number, nextTrimEnd: number) {
    if (trimCommitTimerRef.current) {
      window.clearTimeout(trimCommitTimerRef.current);
    }
    trimCommitTimerRef.current = window.setTimeout(() => {
      commitTrimWindow(nextTrimStart, nextTrimEnd);
      trimCommitTimerRef.current = null;
    }, 180);
  }

  function updateTrimWindow(
    nextTrimStart: number,
    nextTrimEnd: number,
    options?: { immediate?: boolean; deferCommit?: boolean },
  ) {
    if (!selectedElementData) return;
    const nextWindow = getClampedTrimWindow(nextTrimStart, nextTrimEnd);
    setTrimDraft({ elementId: selectedElementData.id, ...nextWindow });
    if (options?.deferCommit) return;
    if (options?.immediate) {
      if (trimCommitTimerRef.current) {
        window.clearTimeout(trimCommitTimerRef.current);
        trimCommitTimerRef.current = null;
      }
      commitTrimWindow(nextWindow.trimStart, nextWindow.trimEnd);
      return;
    }
    scheduleTrimCommit(nextWindow.trimStart, nextWindow.trimEnd);
  }

  function updateCaptionStyle(style: Partial<ElementStyle>) {
    onBulkUpdate({ style } as Partial<ProjectElement>);
  }

  function updateCaptionPosition(position: "top" | "center" | "bottom") {
    updateCaptionStyle({
      position,
      layout: undefined,
    });
  }

  function updateActiveEffectParam(key: string, nextValue: string) {
    if (!activeEffectElement) {
      return;
    }

    const definition = activeEffectParamDefinitions.find(
      (item) => item.key === key,
    );
    if (!definition) {
      return;
    }

    const parsedValue = parseFloat(nextValue);
    const normalizedValue = Number.isFinite(parsedValue)
      ? clamp(parsedValue, definition.min, definition.max)
      : definition.defaultValue;

    onUpdateElement(activeEffectElement.id, {
      params: {
        ...(activeEffectElement.params ?? {}),
        [key]: normalizedValue,
      },
    });
  }

  function commitCaptionText(nextText: string) {
    if (!activeCaptionElement) {
      return;
    }
    onUpdateElement(activeCaptionElement.id, { text: nextText });
  }

  function scheduleCaptionTextCommit(nextText: string) {
    if (captionTextCommitTimerRef.current) {
      window.clearTimeout(captionTextCommitTimerRef.current);
    }
    captionTextCommitTimerRef.current = window.setTimeout(() => {
      commitCaptionText(nextText);
      captionTextCommitTimerRef.current = null;
    }, 120);
  }

  function handleCaptionTextChange(nextText: string) {
    setCaptionTextDraft(nextText);
    scheduleCaptionTextCommit(nextText);
  }

  function flushCaptionTextCommit() {
    if (captionTextCommitTimerRef.current) {
      window.clearTimeout(captionTextCommitTimerRef.current);
      captionTextCommitTimerRef.current = null;
    }
    commitCaptionText(captionTextDraft);
  }

  function renderTransitionEditor(
    label: "Start" | "End",
    sharedType: string,
    currentDuration: number,
    onChange: (value: Partial<ProjectElement>) => void,
  ) {
    return (
      <div className="space-y-2">
        <Select
          label={t(label)}
          value={sharedType}
          onChange={(e) =>
            onChange({
              [label === "Start" ? "transitionStart" : "transitionEnd"]:
                e.target.value === "none"
                  ? null
                  : {
                      type: e.target.value,
                      duration: currentDuration,
                    },
            } as Partial<ProjectElement>)
          }
          options={transitionOptions}
        />
        {sharedType !== "none" ? (
          <Input
            label={t("{{label}} Duration", { label: t(label) })}
            type="number"
            step="0.1"
            min="0.1"
            value={currentDuration}
            onChange={(e) =>
              onChange({
                [label === "Start" ? "transitionStart" : "transitionEnd"]: {
                  type: sharedType,
                  duration: parseFloat(e.target.value),
                },
              } as Partial<ProjectElement>)
            }
          />
        ) : null}
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-slate-900/40 flex flex-col shadow-2xl shrink-0">
      <SectionHeader
        icon={Settings}
        title={
          selectedIds.length > 1
            ? `${t("Properties")} (${selectedIds.length})`
            : t("Properties")
        }
      />
      <div className="scrollbar flex-1 overflow-y-auto p-2 text-white">
        {selectedIds.length > 0 ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2">
            <ElementSummaryCard
              selectedCount={selectedIds.length}
              selectedElement={selectedElementData}
            />

            {selectedIds.length === 1 ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    label={t("Start (s)")}
                    type="number"
                    step="0.1"
                    value={selectedElementData?.start.toFixed(1)}
                    onChange={(e) =>
                      onUpdateElement(selectedElementData!.id, {
                        start: parseFloat(e.target.value),
                      })
                    }
                  />
                  <Input
                    label={t("End (s)")}
                    type="number"
                    step="0.1"
                    value={selectedElementData?.end.toFixed(1)}
                    onChange={(e) =>
                      onUpdateElement(selectedElementData!.id, {
                        end: parseFloat(e.target.value),
                      })
                    }
                  />
                </div>
                {selectedElementData?.type === "audio" ||
                selectedElementData?.type === "video" ? (
                  <TrimControl
                    trimStart={activeTrimWindow.trimStart}
                    trimEnd={activeTrimWindow.trimEnd}
                    sliderMax={trimWindow.sliderMax}
                    onChange={updateTrimWindow}
                  />
                ) : null}
              </div>
            ) : null}

            {isVisualSelected ? (
              <div className="space-y-4 animate-in fade-in">
                <PropertySection title={t("Effects")}>
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <Sparkles size={10} className="text-purple-400" />
                  </div>
                  {activeVisualElement ? (
                    <div className="space-y-2">
                      {linkedEffectClips.length > 0 ? (
                        linkedEffectClips.map((effect) => (
                          <div
                            key={effect.id}
                            className="rounded-xl border border-slate-800 bg-slate-950/60 p-2"
                          >
                            <div className="mb-1 text-[10px] font-semibold text-slate-100">
                              {t(
                                VISUAL_EFFECT_OPTIONS.find(
                                  (option) =>
                                    option.value === effect.effectType,
                                )?.label ??
                                  effect.effectType ??
                                  "Effect",
                              )}
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-[9px] text-slate-400">
                              <div>{`${t("Start")}: ${effect.start.toFixed(1)}s`}</div>
                              <div>{`${t("End")}: ${effect.end.toFixed(1)}s`}</div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[10px] text-slate-400">
                          {t(
                            "Drag effect presets onto the timeline or directly onto this visual to create effect clips.",
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[10px] text-slate-400">
                      {t(
                        "Select one image or video to inspect linked effect clips.",
                      )}
                    </div>
                  )}
                </PropertySection>

                <PropertySection title={t("Transition")}>
                  <div className="flex items-center gap-2 mb-1 px-1">
                    <Wind size={10} className="text-blue-400" />
                  </div>
                  <div className="space-y-3">
                    {renderTransitionEditor(
                      "Start",
                      sharedTransitionStart,
                      selectedElements[0]?.transitionStart?.duration || 1,
                      onBulkUpdate,
                    )}
                    {renderTransitionEditor(
                      "End",
                      sharedTransitionEnd,
                      selectedElements[0]?.transitionEnd?.duration || 1,
                      onBulkUpdate,
                    )}
                  </div>
                </PropertySection>
              </div>
            ) : null}

            {activeEffectElement ? (
              <PropertySection title={t("Effect clip")}>
                <div className="grid grid-cols-2 gap-2">
                  <Select
                    label={t("Effect")}
                    value={activeEffectType}
                    onChange={(e) =>
                      onUpdateElement(activeEffectElement.id, {
                        effectType: e.target.value as VisualEffectType,
                        params: createDefaultEffectParams(
                          e.target.value as VisualEffectType,
                        ),
                      })
                    }
                    options={VISUAL_EFFECT_OPTIONS.map((option) => ({
                      label: t(option.label),
                      value: option.value,
                    }))}
                  />
                  <Input
                    label={t("Start (s)")}
                    type="number"
                    min="0"
                    step="0.1"
                    value={activeEffectElement.start.toFixed(1)}
                    onChange={(e) =>
                      onUpdateElement(activeEffectElement.id, {
                        start: parseFloat(e.target.value || "0"),
                      })
                    }
                  />
                  <Input
                    label={t("End (s)")}
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={activeEffectElement.end.toFixed(1)}
                    onChange={(e) =>
                      onUpdateElement(activeEffectElement.id, {
                        end: parseFloat(e.target.value || "0.1"),
                      })
                    }
                  />
                </div>
                {activeEffectParamDefinitions.length > 0 ? (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {activeEffectParamDefinitions.map((definition) => (
                      <Input
                        key={definition.key}
                        label={t(definition.label)}
                        type="number"
                        min={String(definition.min)}
                        max={String(definition.max)}
                        step={String(definition.step)}
                        value={String(
                          getNumericEffectParam(
                            activeEffectElement.params,
                            definition.key,
                            definition.defaultValue,
                          ),
                        )}
                        onChange={(e) =>
                          updateActiveEffectParam(
                            definition.key,
                            e.target.value,
                          )
                        }
                      />
                    ))}
                  </div>
                ) : (
                  <div className="mt-2 rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-3 py-2 text-[9px] text-slate-400">
                    {t("This effect has no configurable properties yet.")}
                  </div>
                )}
              </PropertySection>
            ) : null}

            {areSelectedSameType ? (
              <div className="space-y-4">
                {selectedElements[0]?.type === "audio" ||
                selectedElements[0]?.type === "video" ? (
                  <VolumeControl
                    value={selectedElements[0]?.volume ?? 100}
                    muted={isMuted}
                    onToggleMute={() =>
                      onBulkUpdate({ config: { mute: !isMuted } })
                    }
                    onChange={(value) => onBulkUpdate({ volume: value })}
                  />
                ) : null}

                {selectedElements[0]?.type === "caption" ? (
                  <div className="space-y-4">
                    {selectedIds.length === 1 ? (
                      <div className="space-y-1 w-full relative">
                        <label className="text-[8px] font-bold text-slate-500 ml-1 tracking-widest">
                          {t("Content")}
                        </label>
                        <textarea
                          className="scrollbar min-h-2 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-purple-500/30"
                          value={captionTextDraft}
                          onBlur={flushCaptionTextCommit}
                          onChange={(e) =>
                            handleCaptionTextChange(e.target.value)
                          }
                        />
                      </div>
                    ) : null}

                    <PropertySection>
                      <div className="mb-2 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-500">
                        {t("Layout")}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          label={t("Caption position")}
                          value={sharedCaptionPosition}
                          onChange={(e) =>
                            updateCaptionPosition(
                              e.target.value as "top" | "center" | "bottom",
                            )
                          }
                          options={captionPositionOptions}
                        />
                      </div>
                    </PropertySection>

                    <PropertySection>
                      <div className="mb-2 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-500">
                        {t("Typography")}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          label={t("Font size")}
                          type="number"
                          min="8"
                          max="200"
                          value={sharedCaptionFontSize}
                          onChange={(e) =>
                            updateCaptionStyle({
                              fontSize: parseInt(e.target.value || "16", 10),
                            })
                          }
                        />
                        <Select
                          label={t("Font family")}
                          value={sharedCaptionFontFamily}
                          onChange={(e) =>
                            updateCaptionStyle({
                              fontFamily: normalizeCaptionFontFamily(
                                e.target.value,
                              ),
                            })
                          }
                          options={fontFamilyOptions}
                        />
                        <Select
                          label={t("Weight")}
                          value={String(sharedCaptionFontWeight)}
                          onChange={(e) =>
                            updateCaptionStyle({
                              fontWeight: parseInt(e.target.value || "400", 10),
                            })
                          }
                          options={fontWeightOptions}
                        />
                        <Select
                          label={t("Style")}
                          value={sharedCaptionFontStyle}
                          onChange={(e) =>
                            updateCaptionStyle({
                              fontStyle: e.target.value as "normal" | "italic",
                            })
                          }
                          options={fontStyleOptions}
                        />
                        <ColorPickerField
                          label={t("Text color")}
                          value={sharedCaptionColor}
                          onChange={(value) =>
                            updateCaptionStyle({ color: value })
                          }
                        />
                        <Select
                          label={t("Text align")}
                          value={sharedCaptionTextAlign}
                          onChange={(e) =>
                            updateCaptionStyle({
                              textAlign: e.target.value as
                                | "left"
                                | "center"
                                | "right",
                            })
                          }
                          options={textAlignOptions}
                        />
                        <Select
                          label={t("Text Effect")}
                          value={sharedCaptionTextEffect}
                          onChange={(e) =>
                            updateCaptionStyle({
                              textEffect: e.target.value as
                                | "full"
                                | "word-by-word",
                            })
                          }
                          options={textEffectOptions}
                        />
                        <Select
                          label={t("Wrap text")}
                          value={sharedCaptionBackgroundWrap ? "true" : "false"}
                          onChange={(e) =>
                            updateCaptionStyle({
                              backgroundWrap: e.target.value === "true",
                            })
                          }
                          options={booleanOptions}
                        />
                      </div>
                    </PropertySection>

                    <PropertySection>
                      <div className="mb-2 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-500">
                        {t("Background")}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          label={t("Background")}
                          value={
                            sharedCaptionBackgroundEnabled ? "true" : "false"
                          }
                          onChange={(e) =>
                            updateCaptionStyle({
                              backgroundEnabled: e.target.value === "true",
                            })
                          }
                          options={booleanOptions}
                        />
                        <Select
                          label={t("Background mode")}
                          value={sharedCaptionBackgroundMode}
                          onChange={(e) =>
                            updateCaptionStyle({
                              backgroundMode: e.target.value as
                                | "box"
                                | "per-line",
                            })
                          }
                          options={backgroundModeOptions}
                        />
                        <ColorPickerField
                          label={t("Background color")}
                          value={sharedCaptionBackgroundColor}
                          onChange={(value) =>
                            updateCaptionStyle({
                              backgroundColor: value,
                            })
                          }
                        />
                        <Input
                          label={t("Radius")}
                          type="number"
                          min="0"
                          max="80"
                          value={sharedCaptionBackgroundRadius}
                          onChange={(e) =>
                            updateCaptionStyle({
                              backgroundRadius: parseInt(
                                e.target.value || "10",
                                10,
                              ),
                            })
                          }
                        />
                        <Input
                          label={t("Padding X")}
                          type="number"
                          min="0"
                          max="80"
                          value={sharedCaptionBackgroundPaddingX}
                          onChange={(e) =>
                            updateCaptionStyle({
                              backgroundPaddingX: parseInt(
                                e.target.value || "12",
                                10,
                              ),
                            })
                          }
                        />
                        <Input
                          label={t("Padding Y")}
                          type="number"
                          min="0"
                          max="80"
                          value={sharedCaptionBackgroundPaddingY}
                          onChange={(e) =>
                            updateCaptionStyle({
                              backgroundPaddingY: parseInt(
                                e.target.value || "6",
                                10,
                              ),
                            })
                          }
                        />
                      </div>
                    </PropertySection>

                    <PropertySection>
                      <div className="mb-2 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-500">
                        {t("Stroke")}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          label={t("Stroke")}
                          value={sharedCaptionStrokeEnabled ? "true" : "false"}
                          onChange={(e) =>
                            updateCaptionStyle({
                              strokeEnabled: e.target.value === "true",
                            })
                          }
                          options={booleanOptions}
                        />
                        {sharedCaptionStrokeEnabled ? (
                          <>
                            <ColorPickerField
                              label={t("Stroke color")}
                              value={sharedCaptionStrokeColor}
                              onChange={(value) =>
                                updateCaptionStyle({ strokeColor: value })
                              }
                            />
                            <Input
                              label={t("Stroke width")}
                              type="number"
                              min="0"
                              max="20"
                              value={sharedCaptionStrokeWidth}
                              onChange={(e) =>
                                updateCaptionStyle({
                                  strokeWidth: parseInt(
                                    e.target.value || "2",
                                    10,
                                  ),
                                })
                              }
                            />
                          </>
                        ) : null}
                      </div>
                    </PropertySection>

                    <PropertySection>
                      <div className="mb-2 text-[8px] font-bold uppercase tracking-[0.18em] text-slate-500">
                        {t("Shadow")}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Select
                          label={t("Glow/Shadow")}
                          value={sharedCaptionShadowEnabled ? "true" : "false"}
                          onChange={(e) =>
                            updateCaptionStyle({
                              shadowEnabled: e.target.value === "true",
                            })
                          }
                          options={booleanOptions}
                        />
                        {sharedCaptionShadowEnabled ? (
                          <>
                            <ColorPickerField
                              label={t("Shadow color")}
                              value={sharedCaptionShadowColor}
                              onChange={(value) =>
                                updateCaptionStyle({ shadowColor: value })
                              }
                            />
                            <Input
                              label={t("Shadow blur")}
                              type="number"
                              min="0"
                              max="40"
                              value={sharedCaptionShadowBlur}
                              onChange={(e) =>
                                updateCaptionStyle({
                                  shadowBlur: parseInt(
                                    e.target.value || "8",
                                    10,
                                  ),
                                })
                              }
                            />
                            <Input
                              label={t("Shadow offset X")}
                              type="number"
                              min="-40"
                              max="40"
                              value={sharedCaptionShadowOffsetX}
                              onChange={(e) =>
                                updateCaptionStyle({
                                  shadowOffsetX: parseInt(
                                    e.target.value || "0",
                                    10,
                                  ),
                                })
                              }
                            />
                            <Input
                              label={t("Shadow offset Y")}
                              type="number"
                              min="-40"
                              max="40"
                              value={sharedCaptionShadowOffsetY}
                              onChange={(e) =>
                                updateCaptionStyle({
                                  shadowOffsetY: parseInt(
                                    e.target.value || "0",
                                    10,
                                  ),
                                })
                              }
                            />
                          </>
                        ) : null}
                      </div>
                    </PropertySection>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="secondary"
                        size="md"
                        className="w-full"
                        onClick={onCopySelectedCaptionsAsText}
                      >
                        {t("Copy SRT as text")}
                      </Button>
                      <Button
                        variant="secondary"
                        size="md"
                        className="w-full"
                        onClick={onExportSelectedCaptions}
                      >
                        <Download size={12} /> {t("Export SRT")}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : selectedAsset && selectedAssetData ? (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <div className="text-[8px] font-black uppercase tracking-[0.2em] text-slate-500">
                    {selectedAsset.source === "library"
                      ? t("Library asset")
                      : t("Project asset")}
                  </div>
                  <div className="mt-1 text-sm font-semibold text-slate-100">
                    {selectedAssetData.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={clearSelectedAsset}
                  className="rounded-lg border border-slate-800 px-2 py-1 text-[8px] font-bold uppercase tracking-[0.16em] text-slate-400 transition hover:border-slate-700 hover:text-white"
                >
                  {t("Close")}
                </button>
              </div>
              <div className="grid gap-2">
                <Input
                  label={t("Name")}
                  value={assetNameDraft}
                  onChange={(e) => setAssetNameDraft(e.target.value)}
                  onBlur={() => void handleAssetRename()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAssetRename();
                    }
                    if (e.key === "Escape") {
                      setAssetNameDraft(selectedAssetData.name);
                    }
                  }}
                />
                <Button
                  variant="secondary"
                  size="md"
                  className="w-full"
                  disabled={
                    isSavingAssetName ||
                    !assetNameDraft.trim() ||
                    assetNameDraft.trim() === selectedAssetData.name
                  }
                  onClick={() => void handleAssetRename()}
                >
                  {isSavingAssetName ? t("Saving...") : t("Rename")}
                </Button>
              </div>
            </div>

            <div className="grid gap-2">
              <AssetInfoRow label={t("Kind")} value={selectedAssetData.kind} />
              <AssetInfoRow label={t("ID")} value={selectedAssetData.id} mono />
              <AssetInfoRow
                label={t("Created at")}
                value={formatAssetDate(selectedAssetData.createdAt)}
              />
              <AssetInfoRow
                label={t("Duration")}
                value={formatAssetDuration(selectedAssetData.duration)}
              />
              <AssetInfoRow
                label={t("Path")}
                value={selectedAssetData.path}
                mono
              />
              {"sourceKey" in selectedAssetData ? (
                <AssetInfoRow
                  label={t("Source key")}
                  value={selectedAssetData.sourceKey ?? "-"}
                  mono
                />
              ) : null}
              {selectedAsset.source === "project" ? (
                <AssetInfoRow
                  label={t("Used in timeline")}
                  value={String(selectedProjectAssetUsageCount)}
                />
              ) : null}
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center opacity-10 text-center text-white">
            <MousePointer2 size={32} className="mb-4 text-slate-600" />
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-center">
              {t("Select an element or asset to edit")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PropertyInspector;
