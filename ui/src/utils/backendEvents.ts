type BackendEventDetail = Record<string, unknown> | null | undefined;

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readParams(
  value: unknown,
): Record<string, string | number> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const params: Record<string, string | number> = {};
  for (const [key, paramValue] of Object.entries(value)) {
    if (typeof paramValue === "string" || typeof paramValue === "number") {
      params[key] = paramValue;
    }
  }
  return Object.keys(params).length > 0 ? params : undefined;
}

export function translateBackendEventMessage(
  detail: BackendEventDetail,
  t: TranslateFn,
  fallbackKey: string,
  stageMessages?: Record<string, string>,
) {
  const messageKey =
    typeof detail?.messageKey === "string" ? detail.messageKey : null;
  if (messageKey) {
    return t(messageKey, readParams(detail?.messageParams));
  }

  const stage = typeof detail?.stage === "string" ? detail.stage : null;
  if (stage && stageMessages?.[stage]) {
    return t(stageMessages[stage], readParams(detail?.messageParams));
  }

  return typeof detail?.message === "string" ? detail.message : t(fallbackKey);
}

export function translateBackendEventError(
  detail: BackendEventDetail,
  t: TranslateFn,
  fallbackKey: string,
) {
  const error = typeof detail?.error === "string" ? detail.error : null;
  const errorKey =
    typeof detail?.errorKey === "string" ? detail.errorKey : null;
  if (errorKey) {
    const translated = t(errorKey, readParams(detail?.errorParams));
    if (
      error &&
      error !== errorKey &&
      (translated === errorKey || errorKey === fallbackKey)
    ) {
      return error;
    }
    return translated;
  }

  return error ?? t(fallbackKey);
}
