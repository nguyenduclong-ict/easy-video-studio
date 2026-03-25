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
}) => (
  <Panel className="track-context-menu" style={{ left: x, top: y }}>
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

export default TrackContextMenu;
