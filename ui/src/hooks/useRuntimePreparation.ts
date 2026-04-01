import { useCallback, useEffect, useRef, useState } from "react";
import { pyApi } from "../api";
import { useI18n } from "../i18n";
import type { RuntimeFeature, RuntimeStatusResponse } from "../types";
import {
  translateBackendEventError,
  translateBackendEventMessage,
} from "../utils/backendEvents";

interface RuntimePreparationState {
  downloadedBytes: number | null;
  feature: RuntimeFeature | null;
  isPreparing: boolean;
  jobId: string | null;
  message: string;
  percent: number;
  totalBytes: number | null;
}

interface PendingJob {
  reject: (error: Error) => void;
  resolve: () => void;
}

export function useRuntimePreparation() {
  const { t } = useI18n();
  const [runtimeStatus, setRuntimeStatus] =
    useState<RuntimeStatusResponse | null>(null);
  const [runtimePreparation, setRuntimePreparation] =
    useState<RuntimePreparationState>({
      downloadedBytes: null,
      feature: null,
      isPreparing: false,
      jobId: null,
      message: "",
      percent: 0,
      totalBytes: null,
    });

  const pendingJobsRef = useRef<Map<string, PendingJob>>(new Map());
  const activeJobIdRef = useRef<string | null>(null);

  const refreshRuntimeStatus = useCallback(async (modelName = "small") => {
    const response = await pyApi.getRuntimeStatus(modelName);
    setRuntimeStatus(response);
    return response;
  }, []);

  useEffect(() => {
    function handleStarted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      const jobId = typeof detail?.jobId === "string" ? detail.jobId : null;
      if (!jobId) {
        return;
      }
      activeJobIdRef.current = jobId;
      setRuntimePreparation({
        downloadedBytes: null,
        feature:
          detail?.feature === "startup" ||
          detail?.feature === "render" ||
          detail?.feature === "stt"
            ? detail.feature
            : null,
        isPreparing: true,
        jobId,
        message: translateBackendEventMessage(
          detail,
          t,
          "Preparing environment...",
        ),
        percent: typeof detail?.percent === "number" ? detail.percent : 0,
        totalBytes: null,
      });
    }

    function handleProgress(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      const jobId = typeof detail?.jobId === "string" ? detail.jobId : null;
      if (!jobId || jobId !== activeJobIdRef.current) {
        return;
      }
      setRuntimePreparation((prev) => ({
        downloadedBytes:
          typeof detail?.downloadedBytes === "number"
            ? detail.downloadedBytes
            : prev.downloadedBytes,
        feature:
          detail?.feature === "startup" ||
          detail?.feature === "render" ||
          detail?.feature === "stt"
            ? detail.feature
            : prev.feature,
        isPreparing: true,
        jobId,
        message: translateBackendEventMessage(
          detail,
          t,
          "Preparing environment...",
        ),
        percent:
          typeof detail?.percent === "number" ? detail.percent : prev.percent,
        totalBytes:
          typeof detail?.totalBytes === "number"
            ? detail.totalBytes
            : prev.totalBytes,
      }));
    }

    function handleCompleted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      const jobId = typeof detail?.jobId === "string" ? detail.jobId : null;
      if (!jobId) {
        return;
      }
      const pending = pendingJobsRef.current.get(jobId);
      pendingJobsRef.current.delete(jobId);
      if (jobId === activeJobIdRef.current) {
        activeJobIdRef.current = null;
        setRuntimePreparation({
          downloadedBytes: null,
          feature: null,
          isPreparing: false,
          jobId: null,
          message: "",
          percent: 100,
          totalBytes: null,
        });
      }
      void refreshRuntimeStatus();
      pending?.resolve();
    }

    function handleFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      const jobId = typeof detail?.jobId === "string" ? detail.jobId : null;
      const errorMessage = translateBackendEventError(
        detail,
        t,
        "Runtime preparation failed.",
      );
      if (jobId) {
        const pending = pendingJobsRef.current.get(jobId);
        pendingJobsRef.current.delete(jobId);
        pending?.reject(new Error(errorMessage));
      }
      if (!jobId || jobId === activeJobIdRef.current) {
        activeJobIdRef.current = null;
        setRuntimePreparation({
          downloadedBytes: null,
          feature: null,
          isPreparing: false,
          jobId: null,
          message: "",
          percent: 0,
          totalBytes: null,
        });
      }
      void refreshRuntimeStatus();
    }

    window.addEventListener(
      "easy-video-editor:runtime-prepare-started",
      handleStarted,
    );
    window.addEventListener(
      "easy-video-editor:runtime-prepare-progress",
      handleProgress,
    );
    window.addEventListener(
      "easy-video-editor:runtime-prepare-completed",
      handleCompleted,
    );
    window.addEventListener(
      "easy-video-editor:runtime-prepare-failed",
      handleFailed,
    );

    return () => {
      window.removeEventListener(
        "easy-video-editor:runtime-prepare-started",
        handleStarted,
      );
      window.removeEventListener(
        "easy-video-editor:runtime-prepare-progress",
        handleProgress,
      );
      window.removeEventListener(
        "easy-video-editor:runtime-prepare-completed",
        handleCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:runtime-prepare-failed",
        handleFailed,
      );
    };
  }, [refreshRuntimeStatus, t]);

  const prepareRuntime = useCallback(
    async (feature: RuntimeFeature, modelName = "small") => {
      const response = await pyApi.prepareRuntime(feature, modelName);
      if (!response.success || !response.jobId) {
        throw new Error(
          response.error ?? t("Could not prepare runtime dependencies."),
        );
      }
      return await new Promise<void>((resolve, reject) => {
        pendingJobsRef.current.set(response.jobId!, { reject, resolve });
      });
    },
    [t],
  );

  const cancelRuntimePreparation = useCallback(async () => {
    const jobId = activeJobIdRef.current;
    if (!jobId) {
      return;
    }
    const response = await pyApi.cancelRuntimePrepare(jobId);
    if (!response.success) {
      throw new Error(
        response.error ?? t("Could not cancel runtime preparation."),
      );
    }
  }, [t]);

  return {
    cancelRuntimePreparation,
    prepareRuntime,
    refreshRuntimeStatus,
    runtimePreparation,
    runtimeStatus,
  };
}
