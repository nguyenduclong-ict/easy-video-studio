export function toMediaSrc(
  rawUrl: string | undefined,
  mediaServerInfo: { serverUrl: string; token: string } | null,
): string | undefined {
  if (!rawUrl) {
    return undefined;
  }
  if (/^(https?:|blob:|data:)/i.test(rawUrl)) {
    return encodeURI(rawUrl);
  }
  if (!mediaServerInfo?.serverUrl || !mediaServerInfo.token) {
    return undefined;
  }
  return `${mediaServerInfo.serverUrl}/media?path=${encodeURIComponent(rawUrl)}&token=${encodeURIComponent(mediaServerInfo.token)}`;
}
