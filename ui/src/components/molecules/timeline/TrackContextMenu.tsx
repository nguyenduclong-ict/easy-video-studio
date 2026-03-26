import { useLayoutEffect, useRef } from "react";
import { Button, Panel } from "../../atoms";
import type { TrackKind } from "../../../types";

interface TrackContextMenuProps {
  x: number;
  y: number;
  kind: TrackKind;
  onAddCaption: () => void;
  onImportSrt: () => void;
  onDeleteTrack: () => void;
}

const TrackContextMenu: React.FC<TrackContextMenuProps> = ({
  x,
  y,
  kind,
  onAddCaption,
  onImportSrt,
  onDeleteTrack,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) {
      return;
    }

    const VIEWPORT_PADDING = 12;
    const rect = menu.getBoundingClientRect();
    const maxLeft = Math.max(
      VIEWPORT_PADDING,
      window.innerWidth - rect.width - VIEWPORT_PADDING,
    );
    const maxTop = Math.max(
      VIEWPORT_PADDING,
      window.innerHeight - rect.height - VIEWPORT_PADDING,
    );
    const nextLeft = Math.min(Math.max(x, VIEWPORT_PADDING), maxLeft);
    const prefersAbove =
      y + rect.height > window.innerHeight - VIEWPORT_PADDING;
    const targetTop = prefersAbove ? y - rect.height : y;
    const nextTop = Math.min(Math.max(targetTop, VIEWPORT_PADDING), maxTop);
    menu.style.left = `${nextLeft}px`;
    menu.style.top = `${nextTop}px`;
  }, [x, y, kind]);

  return (
    <Panel
      ref={menuRef}
      className="track-context-menu"
      style={{ left: x, top: y }}
    >
      {kind === null || kind === "caption" ? (
        <>
          <Button
            variant="ghost"
            size="md"
            className="track-context-menu__action"
            onClick={onAddCaption}
          >
            Add caption here
          </Button>
          <Button
            variant="ghost"
            size="md"
            className="track-context-menu__action"
            onClick={onImportSrt}
          >
            Import SRT...
          </Button>
        </>
      ) : null}
      <Button
        variant="ghost"
        size="md"
        className="track-context-menu__action track-context-menu__action--danger"
        onClick={onDeleteTrack}
      >
        Delete track
      </Button>
    </Panel>
  );
};

export default TrackContextMenu;
