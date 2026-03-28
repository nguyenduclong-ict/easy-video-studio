import { useEffect } from "react";

interface TimelineKeyboardShortcutsOptions {
  canRedo: boolean;
  canUndo: boolean;
  hasProject: boolean;
  isModalOpen: boolean;
  onCopy: () => void;
  onDelete: () => void;
  onPaste: () => void;
  onRedo: () => void;
  onTrimLeft: () => void;
  onTrimRight: () => void;
  onUndo: () => void;
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tagName = target.tagName.toLowerCase();
  return (
    target.isContentEditable ||
    tagName === "input" ||
    tagName === "textarea" ||
    tagName === "select"
  );
}

export function useTimelineKeyboardShortcuts({
  canRedo,
  canUndo,
  hasProject,
  isModalOpen,
  onCopy,
  onDelete,
  onPaste,
  onRedo,
  onTrimLeft,
  onTrimRight,
  onUndo,
}: TimelineKeyboardShortcutsOptions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!hasProject || isModalOpen || isEditableTarget(event.target)) {
        return;
      }

      const hasModifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();

      if (hasModifier && key === "c") {
        event.preventDefault();
        onCopy();
        return;
      }

      if (hasModifier && key === "v") {
        event.preventDefault();
        onPaste();
        return;
      }

      if (hasModifier && key === "z" && !event.shiftKey) {
        if (!canUndo) {
          return;
        }
        event.preventDefault();
        onUndo();
        return;
      }

      if (hasModifier && ((key === "z" && event.shiftKey) || key === "y")) {
        if (!canRedo) {
          return;
        }
        event.preventDefault();
        onRedo();
        return;
      }

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        onDelete();
        return;
      }

      if (event.key === "[") {
        event.preventDefault();
        onTrimLeft();
        return;
      }

      if (event.key === "]") {
        event.preventDefault();
        onTrimRight();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    canRedo,
    canUndo,
    hasProject,
    isModalOpen,
    onCopy,
    onDelete,
    onPaste,
    onRedo,
    onTrimLeft,
    onTrimRight,
    onUndo,
  ]);
}
