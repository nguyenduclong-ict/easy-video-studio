import type { CSSProperties, RefObject } from "react";
import type { ElementStyle } from "../../../types";
import {
  normalizeCaptionFontFamily,
  resolveCaptionFontStack,
} from "../../../utils/captionFonts";

interface CaptionRendererProps {
  contentRef?: RefObject<HTMLDivElement | null>;
  layout?: ElementStyle["layout"];
  positionStyle: CSSProperties;
  text: string;
  style?: ElementStyle;
  visibleWordCount?: number | null;
}

type CaptionToken =
  | { type: "word"; value: string }
  | { type: "space"; value: string }
  | { type: "lineBreak"; value: string };

function tokenizeCaptionText(text: string): CaptionToken[] {
  const segments = text.match(/\r\n|\n|[^\S\r\n]+|\S+/g) ?? [text];
  return segments.map((segment) => {
    if (segment === "\r\n" || segment === "\n") {
      return { type: "lineBreak", value: segment } satisfies CaptionToken;
    }
    if (/^[^\S\r\n]+$/.test(segment)) {
      return { type: "space", value: segment } satisfies CaptionToken;
    }
    return { type: "word", value: segment } satisfies CaptionToken;
  });
}

function renderWordByWordTokens(text: string, visibleWordCount: number | null) {
  const tokens = tokenizeCaptionText(text);
  if (visibleWordCount == null) {
    return tokens.map((token, index) => {
      if (token.type === "lineBreak") {
        return <br key={`line-break-${index}`} />;
      }
      return <span key={`${token.type}-${index}`}>{token.value}</span>;
    });
  }

  let wordIndex = 0;
  return tokens.map((token, index) => {
    if (token.type === "lineBreak") {
      return <br key={`line-break-${index}`} />;
    }
    if (token.type === "space") {
      return <span key={`space-${index}`}>{token.value}</span>;
    }
    wordIndex += 1;
    return (
      <span
        key={`word-${index}`}
        style={{
          visibility: wordIndex > visibleWordCount ? "hidden" : "visible",
        }}
      >
        {token.value}
      </span>
    );
  });
}

function createOutlineTextShadow(color: string, width: number) {
  const steps = Math.max(Math.round(width), 1);
  const shadows: string[] = [];
  for (let x = -steps; x <= steps; x += 1) {
    for (let y = -steps; y <= steps; y += 1) {
      if (x === 0 && y === 0) {
        continue;
      }
      shadows.push(`${x}px ${y}px 0 ${color}`);
    }
  }
  return shadows;
}

function createGlowTextShadow(
  color: string,
  blur: number,
  offsetX: number,
  offsetY: number,
) {
  const normalizedBlur = Math.max(blur, 0);
  return [
    `${offsetX}px ${offsetY}px ${normalizedBlur}px ${color}`,
    `${offsetX}px ${offsetY}px ${Math.max(normalizedBlur * 0.6, 1)}px ${color}`,
  ];
}

function getCaptionTextShadow(style?: ElementStyle) {
  const shadows: string[] = [];
  if (style?.strokeEnabled) {
    shadows.push(
      ...createOutlineTextShadow(
        style.strokeColor ?? "#000000",
        style.strokeWidth ?? 2,
      ),
    );
  }
  if (style?.shadowEnabled) {
    shadows.push(
      ...createGlowTextShadow(
        style.shadowColor ?? style.strokeColor ?? "#000000",
        style.shadowBlur ?? 8,
        style.shadowOffsetX ?? 0,
        style.shadowOffsetY ?? 0,
      ),
    );
  }
  return shadows.length > 0 ? shadows.join(", ") : undefined;
}

export default function CaptionRenderer({
  contentRef,
  layout,
  positionStyle,
  text,
  style,
  visibleWordCount,
}: CaptionRendererProps) {
  const resolvedLayout =
    layout != null &&
    typeof layout.xPct === "number" &&
    typeof layout.yPct === "number" &&
    typeof layout.widthPct === "number" &&
    typeof layout.heightPct === "number";
  const hasLayout = Boolean(resolvedLayout);
  const backgroundEnabled = style?.backgroundEnabled !== false;
  const backgroundMode = style?.backgroundMode ?? "box";
  const backgroundColor = backgroundEnabled
    ? (style?.backgroundColor ?? "#000000")
    : "transparent";
  const paddingX = style?.backgroundPaddingX ?? 12;
  const paddingY = style?.backgroundPaddingY ?? 6;
  const borderRadius = style?.backgroundRadius ?? 10;
  const textShadow = getCaptionTextShadow(style);
  const wrapText = style?.backgroundWrap ?? true;
  const justifyContent =
    style?.textAlign === "left"
      ? "flex-start"
      : style?.textAlign === "right"
        ? "flex-end"
        : "center";

  const outerStyle: CSSProperties = hasLayout
    ? {
        left: `${layout!.xPct * 100}%`,
        top: `${layout!.yPct * 100}%`,
        width: `${layout!.widthPct! * 100}%`,
        height: `${layout!.heightPct! * 100}%`,
      }
    : positionStyle;

  const contentStyle: CSSProperties = {
    color: style?.color ?? "#FFFFFF",
    fontFamily: resolveCaptionFontStack(style?.fontFamily),
    fontSize: `${style?.fontSize ?? 11}px`,
    fontStyle: style?.fontStyle ?? "normal",
    fontWeight: style?.fontWeight ?? 400,
    textAlign: style?.textAlign ?? "center",
    textShadow,
    whiteSpace: wrapText ? "normal" : "nowrap",
  };

  const boxStyle: CSSProperties = {
    ...contentStyle,
    background: backgroundMode === "box" ? backgroundColor : "transparent",
    borderRadius,
    maxWidth: hasLayout ? "100%" : wrapText ? "90%" : "none",
    minHeight: hasLayout ? "100%" : `calc(2 * 1.625em + ${paddingY * 2}px)`,
    overflow: hasLayout ? "hidden" : "visible",
    padding: `${paddingY}px ${paddingX}px`,
  };

  const lineCloneStyle: CSSProperties = {
    ...contentStyle,
    background: backgroundColor,
    borderRadius,
    boxDecorationBreak: "clone",
    WebkitBoxDecorationBreak: "clone",
    display: "inline",
    lineHeight: 1.625,
    padding: `${paddingY}px ${paddingX}px`,
  };
  const renderedText = renderWordByWordTokens(text, visibleWordCount ?? null);

  if (hasLayout) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20">
        <div ref={contentRef} className="absolute" style={outerStyle}>
          <div
            className="flex h-full w-full"
            style={{ justifyContent, alignItems: "flex-start" }}
          >
            {backgroundMode === "per-line" ? (
              <div
                style={{
                  ...contentStyle,
                  fontFamily: resolveCaptionFontStack(
                    normalizeCaptionFontFamily(style?.fontFamily),
                  ),
                  maxWidth: "100%",
                  overflowWrap: "anywhere",
                }}
              >
                <span style={lineCloneStyle}>{renderedText}</span>
              </div>
            ) : (
              <span className="block h-full w-full" style={boxStyle}>
                {renderedText}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="pointer-events-none absolute inset-0 z-20 flex px-4 py-6"
      style={outerStyle}
    >
      <div ref={contentRef} className="flex w-full justify-center">
        {backgroundMode === "per-line" ? (
          <div
            style={{
              ...contentStyle,
              maxWidth: wrapText ? "90%" : "none",
              overflowWrap: "anywhere",
              lineHeight: 1.625,
            }}
          >
            <span style={lineCloneStyle}>{renderedText}</span>
          </div>
        ) : (
          <span className="inline-block" style={boxStyle}>
            {renderedText}
          </span>
        )}
      </div>
    </div>
  );
}
