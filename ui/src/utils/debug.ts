const DEBUG_KEY = "easy_debug_ui";

function isDebugEnabled(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  return window.localStorage.getItem(DEBUG_KEY) !== "0";
}

export function debugLog(scope: string, message: string, data?: unknown): void {
  if (!isDebugEnabled()) {
    return;
  }
  if (typeof data === "undefined") {
    console.log(`[UI:${scope}] ${message}`);
    return;
  }
  console.log(`[UI:${scope}] ${message}`, data);
}

export function debugWarn(
  scope: string,
  message: string,
  data?: unknown,
): void {
  if (!isDebugEnabled()) {
    return;
  }
  if (typeof data === "undefined") {
    console.warn(`[UI:${scope}] ${message}`);
    return;
  }
  console.warn(`[UI:${scope}] ${message}`, data);
}
