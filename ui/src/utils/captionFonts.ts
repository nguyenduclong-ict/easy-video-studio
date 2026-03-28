export const CAPTION_FONT_OPTIONS = [
  { label: "Noto Sans", value: "Noto Sans" },
  { label: "Noto Serif", value: "Noto Serif" },
  { label: "JetBrains Mono", value: "JetBrains Mono" },
];

const LEGACY_FONT_MAP: Record<string, string> = {
  Arial: "Noto Sans",
  Verdana: "Noto Sans",
  Tahoma: "Noto Sans",
  Roboto: "Noto Sans",
  "Times New Roman": "Noto Serif",
  Georgia: "Noto Serif",
  "Ubuntu Mono": "JetBrains Mono",
  "Courier New": "JetBrains Mono",
};

export function normalizeCaptionFontFamily(value?: string | null) {
  if (!value) {
    return "Noto Sans";
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return "Noto Sans";
  }

  return LEGACY_FONT_MAP[trimmed] ?? trimmed;
}

export function resolveCaptionFontStack(value?: string | null) {
  const normalized = normalizeCaptionFontFamily(value);
  switch (normalized) {
    case "JetBrains Mono":
      return '"JetBrains Mono", ui-monospace, SFMono-Regular, Consolas, monospace';
    case "Noto Serif":
      return '"Noto Serif", Georgia, serif';
    case "Noto Sans":
    default:
      return '"Noto Sans", Arial, sans-serif';
  }
}
