import type { ElementStyle, ProjectElement } from "../types";
import { normalizeCaptionFontFamily } from "./captionFonts";

export interface CaptionSrtItem {
  start: number;
  end: number;
  text: string;
}

export function createDefaultCaptionStyle(): ElementStyle {
  return {
    position: "bottom",
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "Noto Sans",
    fontStyle: "normal",
    fontWeight: 400,
    backgroundEnabled: false,
    backgroundColor: "#000000",
    backgroundWrap: true,
    textEffect: "full",
    textAlign: "center",
  };
}

export function mergeCaptionStyle(
  base?: ElementStyle,
  fallback?: ElementStyle,
): ElementStyle {
  return {
    ...createDefaultCaptionStyle(),
    ...(fallback ?? {}),
    ...(base ?? {}),
    fontFamily: normalizeCaptionFontFamily(
      base?.fontFamily ?? fallback?.fontFamily,
    ),
  };
}

export function formatSrtTimestamp(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const totalMilliseconds = Math.round(safeSeconds * 1000);
  const hours = Math.floor(totalMilliseconds / 3_600_000);
  const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000);
  const wholeSeconds = Math.floor((totalMilliseconds % 60_000) / 1000);
  const milliseconds = totalMilliseconds % 1000;
  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}:${wholeSeconds
    .toString()
    .padStart(2, "0")},${milliseconds.toString().padStart(3, "0")}`;
}

export function captionsToSrt(items: CaptionSrtItem[]) {
  return items
    .filter((item) => item.text.trim())
    .sort((a, b) => a.start - b.start)
    .map(
      (item, index) =>
        `${index + 1}\n${formatSrtTimestamp(item.start)} --> ${formatSrtTimestamp(
          item.end,
        )}\n${item.text.trim()}`,
    )
    .join("\n\n");
}

export function projectCaptionsToSrt(elements: ProjectElement[]) {
  return captionsToSrt(
    elements
      .filter((element) => element.type === "caption")
      .map((element) => ({
        start: element.start,
        end: element.end,
        text: element.text ?? "",
      })),
  );
}

export async function copyTextToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "true");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}
