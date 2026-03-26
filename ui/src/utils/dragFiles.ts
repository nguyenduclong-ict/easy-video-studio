export function extractFilePathsFromText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      if (!entry.startsWith("file:///")) {
        return "";
      }
      try {
        return decodeURIComponent(entry.replace("file:///", "")).replace(
          /\//g,
          "\\",
        );
      } catch {
        return "";
      }
    })
    .filter(Boolean);
}

export function extractFilePaths(e: React.DragEvent): string[] {
  const directPaths = Array.from(e.dataTransfer.files)
    .map((file) => {
      const maybePath = (file as File & { path?: string }).path;
      return typeof maybePath === "string" ? maybePath : "";
    })
    .filter(Boolean);
  if (directPaths.length > 0) {
    return directPaths;
  }

  const uriList = e.dataTransfer.getData("text/uri-list");
  const plainText = e.dataTransfer.getData("text/plain");
  return [
    ...extractFilePathsFromText(uriList),
    ...extractFilePathsFromText(plainText),
  ];
}
