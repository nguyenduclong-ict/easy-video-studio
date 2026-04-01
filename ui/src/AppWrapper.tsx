import { Cpu } from "lucide-react";
import { useEffect, useState } from "react";
import App from "./App";
import { pyApi } from "./api";
import { BlockingOverlay } from "./components";
import { useI18n } from "./i18n";
import {
  translateBackendEventError,
  translateBackendEventMessage,
} from "./utils/backendEvents";

export default function AppWrapper() {
  const { t } = useI18n();
  const [ready, setReady] = useState(() => pyApi.isReady());
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [bootstrapMessage, setBootstrapMessage] = useState(
    "Preparing application environment...",
  );
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [bootstrapPercent, setBootstrapPercent] = useState<number | null>(0);

  useEffect(() => {
    if (ready) return;

    const markReady = () => {
      if (pyApi.isReady()) {
        setReady(true);
      }
    };

    window.addEventListener("pywebviewready", markReady);
    const interval = window.setInterval(markReady, 100);
    markReady();

    return () => {
      window.removeEventListener("pywebviewready", markReady);
      window.clearInterval(interval);
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    let cancelled = false;

    const syncState = async () => {
      const response = await pyApi.getAppBootstrapState();
      if (cancelled || !response.success || !response.data) {
        return;
      }
      const state = response.data;
      const detail = state as unknown as Record<string, unknown>;
      setRuntimeReady(state.isReady === true && state.isPreparing !== true);
      setBootstrapError(
        state.error
          ? translateBackendEventError(detail, t, "Runtime preparation failed.")
          : null,
      );
      setBootstrapMessage(
        translateBackendEventMessage(
          detail,
          t,
          "Preparing application environment...",
        ),
      );
      setBootstrapPercent(
        typeof state.percent === "number" ? state.percent : null,
      );
    };

    void syncState();

    function handleStarted(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      setRuntimeReady(false);
      setBootstrapError(null);
      setBootstrapMessage(
        translateBackendEventMessage(
          detail,
          t,
          "Preparing application environment...",
        ),
      );
      setBootstrapPercent(
        typeof detail?.percent === "number" ? detail.percent : 0,
      );
    }

    function handleProgress(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      setRuntimeReady(false);
      setBootstrapError(null);
      setBootstrapMessage(
        translateBackendEventMessage(
          detail,
          t,
          "Preparing application environment...",
        ),
      );
      setBootstrapPercent(
        typeof detail?.percent === "number" ? detail.percent : null,
      );
    }

    function handleCompleted() {
      setBootstrapError(null);
      setBootstrapMessage(t("Environment ready."));
      setBootstrapPercent(100);
      setRuntimeReady(true);
    }

    function handleFailed(event: Event) {
      const detail = (event as CustomEvent<Record<string, unknown>>).detail;
      setRuntimeReady(false);
      setBootstrapError(
        translateBackendEventError(detail, t, "Runtime preparation failed."),
      );
      setBootstrapMessage(
        translateBackendEventMessage(
          detail,
          t,
          "Preparing application environment...",
        ),
      );
      setBootstrapPercent(0);
    }

    window.addEventListener(
      "easy-video-editor:app-runtime-bootstrap-started",
      handleStarted,
    );
    window.addEventListener(
      "easy-video-editor:app-runtime-bootstrap-progress",
      handleProgress,
    );
    window.addEventListener(
      "easy-video-editor:app-runtime-bootstrap-completed",
      handleCompleted,
    );
    window.addEventListener(
      "easy-video-editor:app-runtime-bootstrap-failed",
      handleFailed,
    );

    return () => {
      cancelled = true;
      window.removeEventListener(
        "easy-video-editor:app-runtime-bootstrap-started",
        handleStarted,
      );
      window.removeEventListener(
        "easy-video-editor:app-runtime-bootstrap-progress",
        handleProgress,
      );
      window.removeEventListener(
        "easy-video-editor:app-runtime-bootstrap-completed",
        handleCompleted,
      );
      window.removeEventListener(
        "easy-video-editor:app-runtime-bootstrap-failed",
        handleFailed,
      );
    };
  }, [ready, t]);

  if (!ready) return null;
  if (!runtimeReady) {
    return (
      <BlockingOverlay
        icon={Cpu}
        message={t("Initializing application...")}
        secondaryMessage={bootstrapError ?? bootstrapMessage}
        progressPercent={bootstrapPercent}
        showWindowChrome
      />
    );
  }
  return <App />;
}
