import { useEffect, useRef, useState } from "react";
import { Download, MousePointer2, Settings, Stars, Wind } from "lucide-react";
import { Button, Input, SectionHeader, Select } from "../atoms";
import {
  ColorPickerField,
  ElementSummaryCard,
  PropertySection,
  TrimControl,
  VolumeControl,
} from "../molecules";
import type { ElementStyle, ProjectElement } from "../../types";
import { useI18n } from "../../i18n";

const MIN_TRIM_WINDOW = 0.2;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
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
  selectedIds: string[];
  selectedElements: ProjectElement[];
  selectedElementData: ProjectElement | undefined;
  draftElement: ProjectElement | null;
  areSelectedSameType: boolean;
  isVisualSelected: boolean;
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

const PropertyInspector: React.FC<PropertyInspectorProps> = ({
  selectedIds,
  selectedElements,
  selectedElementData,
  areSelectedSameType,
  isVisualSelected,
  onUpdateElement,
  onBulkUpdate,
  onCopySelectedCaptionsAsText,
  onExportSelectedCaptions,
}) => {
  const { t } = useI18n();
  const effectOptions = [
    { label: t("No effect"), value: "none" },
    { label: t("Black & White"), value: "blackwhite" },
    { label: t("Invert"), value: "invert" },
    { label: "Mirror X", value: "mirror_x" },
    { label: "Mirror Y", value: "mirror_y" },
    { label: "Gamma", value: "gamma" },
    { label: "Painting", value: "painting" },
    { label: "Noise", value: "noise" },
  ];
  const transitionOptions = [
    { label: t("No transition"), value: "none" },
    { label: "Fade", value: "fade" },
    { label: "Cross Fade", value: "crossfade" },
    { label: "Flash", value: "flash" },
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
  const fontFamilyOptions = [
    { label: "Arial", value: "Arial" },
    { label: "Verdana", value: "Verdana" },
    { label: "Tahoma", value: "Tahoma" },
    { label: "Times New Roman", value: "Times New Roman" },
    { label: "Georgia", value: "Georgia" },
    { label: "Courier New", value: "Courier New" },
  ];

  const trimWindow = getTrimWindow(selectedElementData);
  const [trimDraft, setTrimDraft] = useState<{
    elementId: string;
    trimStart: number;
    trimEnd: number;
  } | null>(null);
  const trimCommitTimerRef = useRef<number | null>(null);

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

  const sharedEffect = getSharedValue(
    selectedElements,
    (element) => element.fx ?? "none",
    "none",
  );
  const sharedTransitionStart = getSharedValue(
    selectedElements,
    (element) => element.transitionStart?.type ?? "none",
    "none",
  );
  const sharedTransitionEnd = getSharedValue(
    selectedElements,
    (element) => element.transitionEnd?.type ?? "none",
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
    (element) => element.style?.fontFamily ?? "Arial",
    "Arial",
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

  useEffect(() => {
    return () => {
      if (trimCommitTimerRef.current) {
        window.clearTimeout(trimCommitTimerRef.current);
      }
    };
  }, []);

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
                    <Stars size={10} className="text-purple-400" />
                  </div>
                  <Select
                    value={sharedEffect}
                    onChange={(e) =>
                      onBulkUpdate({
                        fx:
                          e.target.value === "none"
                            ? undefined
                            : e.target.value,
                      })
                    }
                    options={effectOptions}
                  />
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

            {areSelectedSameType ? (
              <div className="space-y-4">
                {selectedElements[0]?.type === "audio" ? (
                  <VolumeControl
                    value={selectedElements[0]?.volume ?? 0}
                    muted={isMuted}
                    onToggleMute={() =>
                      onBulkUpdate({ config: { mute: !isMuted } })
                    }
                    onChange={(value) => onBulkUpdate({ volume: value })}
                  />
                ) : null}

                {selectedElements[0]?.type === "caption" ? (
                  <div className="space-y-4">
                    <div className="space-y-1 w-full relative">
                      <label className="text-[8px] font-bold text-slate-500 ml-1 tracking-widest">
                        {t("Content")}
                      </label>
                      {selectedIds.length === 1 ? (
                        <textarea
                          className="scrollbar min-h-2 w-full resize-y rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-[10px] font-mono leading-relaxed text-slate-200 outline-none focus:border-purple-500/30"
                          value={selectedElementData?.text ?? ""}
                          onChange={(e) =>
                            onUpdateElement(selectedElementData!.id, {
                              text: e.target.value,
                            })
                          }
                        />
                      ) : null}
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
                        label={t("Wrap text")}
                        value={sharedCaptionBackgroundWrap ? "true" : "false"}
                        onChange={(e) =>
                          updateCaptionStyle({
                            backgroundWrap: e.target.value === "true",
                          })
                        }
                        options={booleanOptions}
                      />
                      <ColorPickerField
                        label={t("Text color")}
                        value={sharedCaptionColor}
                        onChange={(value) =>
                          updateCaptionStyle({ color: value })
                        }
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
                            fontFamily: e.target.value,
                          })
                        }
                        options={fontFamilyOptions}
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
                    </div>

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
        ) : (
          <div className="h-full flex flex-col items-center justify-center opacity-10 text-center text-white">
            <MousePointer2 size={32} className="mb-4 text-slate-600" />
            <p className="text-[9px] font-black uppercase tracking-[0.2em] text-center">
              {t("Select an element to edit")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default PropertyInspector;
