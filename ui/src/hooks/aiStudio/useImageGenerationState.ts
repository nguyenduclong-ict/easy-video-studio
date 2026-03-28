import { useEffect, useRef, useState } from "react";
import type { Dispatch, SetStateAction } from "react";
import { pyApi } from "../../api";
import { useI18n } from "../../i18n";
import type { AIImageGenerationItem, AISuggestion } from "../../types";
import type { ImageGenerationPhase, ImageSummaryFailure } from "./shared";
import { normalizeImageGenerationItem } from "./shared";

interface UseImageGenerationStateOptions {
  setActiveAiFeature: (feature: "image" | null) => void;
  setAiSuggestions: Dispatch<SetStateAction<AISuggestion[]>>;
  setAiTaskError: (error: string | null) => void;
  setReviewTask: (task: "image" | null) => void;
}

export function useImageGenerationState({
  setActiveAiFeature,
  setAiSuggestions,
  setAiTaskError,
  setReviewTask,
}: UseImageGenerationStateOptions) {
  const { t } = useI18n();
  const [imageGenerationJobId, setImageGenerationJobId] = useState<
    string | null
  >(null);
  const [imageGenerationItems, setImageGenerationItems] = useState<
    AIImageGenerationItem[]
  >([]);
  const [imageGenerationPhase, setImageGenerationPhase] =
    useState<ImageGenerationPhase>("idle");
  const [pendingCloseAfterCancel, setPendingCloseAfterCancel] = useState(false);
  const [showCloseImageConfirm, setShowCloseImageConfirm] = useState(false);
  const [imageSummaryFailedItems, setImageSummaryFailedItems] = useState<
    ImageSummaryFailure[]
  >([]);
  const [isImageGenerating, setIsImageGenerating] = useState(false);

  const imageJobIdRef = useRef<string | null>(null);

  useEffect(() => {
    imageJobIdRef.current = imageGenerationJobId;
  }, [imageGenerationJobId]);

  function resetImageGenerationState() {
    setImageGenerationJobId(null);
    setImageGenerationItems([]);
    setImageGenerationPhase("idle");
    setPendingCloseAfterCancel(false);
    setShowCloseImageConfirm(false);
    setImageSummaryFailedItems([]);
    setIsImageGenerating(false);
  }

  useEffect(() => {
    function normalizeSummaryFailures(raw: unknown): ImageSummaryFailure[] {
      if (!Array.isArray(raw)) {
        return [];
      }
      return raw
        .filter(
          (item): item is Record<string, unknown> =>
            item !== null && typeof item === "object",
        )
        .map((item, index) => ({
          index:
            typeof item.index === "number" && Number.isFinite(item.index)
              ? item.index
              : index,
          error: String(item.error ?? t("Summary item failed")),
        }));
    }

    function onSummaryReady(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      const items = Array.isArray(detail.items) ? detail.items : [];
      setImageGenerationItems(
        items
          .filter(
            (item): item is Record<string, unknown> =>
              item !== null && typeof item === "object",
          )
          .map((item) => normalizeImageGenerationItem(item)),
      );
      setImageSummaryFailedItems(normalizeSummaryFailures(detail.failedItems));
      setIsImageGenerating(true);
      setImageGenerationPhase("generating");
      setActiveAiFeature("image");
      setReviewTask("image");
      setAiTaskError(null);
    }

    function onItemGenerating(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      const itemId = String(detail.itemId ?? "");
      setIsImageGenerating(true);
      setImageGenerationPhase("generating");
      setImageGenerationItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { ...item, generationState: "generating", error: null }
            : item,
        ),
      );
    }

    function onItemDone(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      const itemId = String(detail.itemId ?? "");
      const suggestion = detail.suggestion as AISuggestion | undefined;
      if (!suggestion) {
        return;
      }
      setImageGenerationItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? {
                ...item,
                generationState: "done",
                suggestion,
                error: null,
              }
            : item,
        ),
      );
      setAiSuggestions((prev) => {
        const next = prev.filter((item) => item.id !== suggestion.id);
        return [...next, suggestion];
      });
    }

    function onItemFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      const itemId = String(detail.itemId ?? "");
      const error = String(detail.error ?? t("Image generation failed"));
      setImageGenerationItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { ...item, generationState: "failed", error }
            : item,
        ),
      );
    }

    function onItemCancelled(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      const itemId = String(detail.itemId ?? "");
      setImageGenerationItems((prev) =>
        prev.map((item) =>
          item.id === itemId
            ? { ...item, generationState: "cancelled", error: null }
            : item,
        ),
      );
    }

    function onJobCompleted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      setIsImageGenerating(false);
      setImageGenerationPhase("idle");
    }

    function onJobCancelled(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      setIsImageGenerating(false);
      setImageGenerationPhase("idle");
    }

    function onJobFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      if (!detail || detail.jobId !== imageJobIdRef.current) {
        return;
      }
      setIsImageGenerating(false);
      setImageGenerationPhase("idle");
      const rawError = String(
        detail.error ?? t("Image generation failed"),
      ).trim();
      setActiveAiFeature("image");
      setReviewTask("image");
      setAiTaskError(
        rawError
          ? t(
              "Could not analyze the script to build the image list. {{error}}",
              {
                error: rawError,
              },
            )
          : t("Could not analyze the script to build the image list."),
      );
    }

    window.addEventListener(
      "easy-video-editor:image-summary-ready",
      onSummaryReady,
    );
    window.addEventListener(
      "easy-video-editor:image-item-generating",
      onItemGenerating,
    );
    window.addEventListener("easy-video-editor:image-item-done", onItemDone);
    window.addEventListener(
      "easy-video-editor:image-item-failed",
      onItemFailed,
    );
    window.addEventListener(
      "easy-video-editor:image-item-cancelled",
      onItemCancelled,
    );
    window.addEventListener(
      "easy-video-editor:image-job-completed",
      onJobCompleted,
    );
    window.addEventListener(
      "easy-video-editor:image-job-cancelled",
      onJobCancelled,
    );
    window.addEventListener("easy-video-editor:image-job-failed", onJobFailed);

    return () => {
      window.removeEventListener(
        "easy-video-editor:image-summary-ready",
        onSummaryReady,
      );
      window.removeEventListener(
        "easy-video-editor:image-item-generating",
        onItemGenerating,
      );
      window.removeEventListener(
        "easy-video-editor:image-item-done",
        onItemDone,
      );
      window.removeEventListener(
        "easy-video-editor:image-item-failed",
        onItemFailed,
      );
      window.removeEventListener(
        "easy-video-editor:image-item-cancelled",
        onItemCancelled,
      );
      window.removeEventListener(
        "easy-video-editor:image-job-completed",
        onJobCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:image-job-cancelled",
        onJobCancelled,
      );
      window.removeEventListener(
        "easy-video-editor:image-job-failed",
        onJobFailed,
      );
    };
  }, [setActiveAiFeature, setAiSuggestions, setAiTaskError, setReviewTask, t]);

  async function handleCancelImageGeneration() {
    const jobId = imageJobIdRef.current;
    if (!jobId) {
      return;
    }
    const res = await pyApi.cancelImageGeneration(jobId);
    if (!res.success) {
      setAiTaskError(res.error ?? t("Could not cancel image generation."));
    }
  }

  async function handleCancelImageItem(itemId: string) {
    const jobId = imageJobIdRef.current;
    if (!jobId) {
      return;
    }
    await pyApi.cancelImageItem(jobId, itemId);
  }

  async function handleRetryImageItem(itemId: string) {
    const jobId = imageJobIdRef.current;
    if (!jobId) {
      return;
    }
    const res = await pyApi.retryImageItem(jobId, itemId);
    if (!res.success) {
      setAiTaskError(res.error ?? t("Could not regenerate this image."));
      return;
    }
    setAiTaskError(null);
    setIsImageGenerating(true);
    setImageGenerationPhase("generating");
    setImageGenerationItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? {
              ...item,
              generationState: "queued",
              suggestion: null,
              error: null,
            }
          : item,
      ),
    );
  }

  async function cancelAndCloseImageFeature(closeAiFeature: () => void) {
    const jobId = imageJobIdRef.current;
    if (!jobId) {
      closeAiFeature();
      return;
    }

    const previousPhase = imageGenerationPhase;
    setPendingCloseAfterCancel(true);
    setShowCloseImageConfirm(false);
    setImageGenerationPhase("cancelling");
    setAiTaskError(null);

    try {
      const cancelRes = await pyApi.cancelImageGeneration(jobId);
      if (!cancelRes.success) {
        throw new Error(
          cancelRes.error ?? t("Could not cancel image generation."),
        );
      }

      const cleanupRes = await pyApi.cleanupImageGeneration(jobId);
      if (!cleanupRes.success) {
        throw new Error(
          cleanupRes.error ?? t("Could not clean up the image generation job."),
        );
      }

      closeAiFeature();
    } catch (err) {
      setPendingCloseAfterCancel(false);
      setImageGenerationPhase(previousPhase);
      setAiTaskError(
        err instanceof Error
          ? err.message
          : t("Could not cancel image generation."),
      );
    }
  }

  return {
    cancelAndCloseImageFeature,
    handleCancelImageGeneration,
    handleCancelImageItem,
    handleRetryImageItem,
    imageGenerationItems,
    imageGenerationJobId,
    imageGenerationPhase,
    imageSummaryFailedItems,
    isImageGenerating,
    pendingCloseAfterCancel,
    resetImageGenerationState,
    setImageGenerationItems,
    setImageGenerationJobId,
    setImageGenerationPhase,
    setPendingCloseAfterCancel,
    setShowCloseImageConfirm,
    showCloseImageConfirm,
  };
}
