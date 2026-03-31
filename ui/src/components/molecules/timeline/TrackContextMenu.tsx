import { Button, Panel, Popover } from "../../atoms";
import type { TrackKind } from "../../../types";
import { useI18n } from "../../../i18n";

interface TrackContextMenuProps {
  x: number;
  y: number;
  kind: TrackKind;
  onAddCaption: () => void;
  onPasteSrt: () => void;
  onImportSrt: () => void;
  onDeleteTrack: () => void;
}

const TrackContextMenu: React.FC<TrackContextMenuProps> = ({
  x,
  y,
  kind,
  onAddCaption,
  onPasteSrt,
  onImportSrt,
  onDeleteTrack,
}) => {
  const { t } = useI18n();

  return (
    <Popover open anchorPoint={{ x, y }} className="track-context-menu">
      <Panel className="track-context-menu__panel">
        {kind === null || kind === "caption" ? (
          <>
            <Button
              variant="ghost"
              size="md"
              className="track-context-menu__action"
              onClick={onAddCaption}
            >
              {t("Add caption here")}
            </Button>
            <Button
              variant="ghost"
              size="md"
              className="track-context-menu__action"
              onClick={onPasteSrt}
            >
              {t("Paste SRT")}
            </Button>
            <Button
              variant="ghost"
              size="md"
              className="track-context-menu__action"
              onClick={onImportSrt}
            >
              {t("Import SRT...")}
            </Button>
          </>
        ) : null}
        <Button
          variant="ghost"
          size="md"
          className="track-context-menu__action track-context-menu__action--danger"
          onClick={onDeleteTrack}
        >
          {t("Delete track")}
        </Button>
      </Panel>
    </Popover>
  );
};

export default TrackContextMenu;
