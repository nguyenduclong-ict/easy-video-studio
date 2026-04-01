import type { LucideIcon } from "lucide-react";
import { Button, Panel, WindowControls } from "../../atoms";

interface BlockingOverlayProps {
  actionLabel?: string;
  icon: LucideIcon;
  iconClassName?: string;
  message: string;
  onAction?: () => void;
  panelClassName?: string;
  progressPercent?: number | null;
  secondaryMessage?: string | null;
  showWindowChrome?: boolean;
  spinnerClassName?: string;
}

const BlockingOverlay: React.FC<BlockingOverlayProps> = ({
  actionLabel,
  icon: Icon,
  iconClassName = "",
  message,
  onAction,
  panelClassName = "",
  progressPercent = null,
  secondaryMessage = null,
  showWindowChrome = false,
  spinnerClassName = "",
}) => (
  <div className="app-overlay">
    {showWindowChrome ? (
      <div className="app-overlay__title pywebview-drag-region">
        <div className="app-overlay__title-brand no-drag">
          Easy Video Studio
        </div>
        <WindowControls transparent />
      </div>
    ) : null}
    <div className="app-overlay__backdrop" aria-hidden="true">
      <div className="app-overlay__glow app-overlay__glow--pink" />
      <div className="app-overlay__glow app-overlay__glow--blue" />
      <div className="app-overlay__grid" />
    </div>
    <Panel
      className={`app-overlay__panel border-none bg-transparent ${panelClassName}`}
    >
      <div className="app-overlay__badge">Easy Video Studio</div>
      <div className={`app-overlay__spinner ${spinnerClassName}`}>
        <div className="app-overlay__spinner-ring" />
        <div className="app-overlay__icon-wrap">
          <Icon size={24} className={iconClassName} />
        </div>
      </div>
      <p className="app-overlay__label">{message}</p>
      {secondaryMessage ? (
        <p className="app-overlay__secondary">{secondaryMessage}</p>
      ) : null}
      {typeof progressPercent === "number" ? (
        <div className="app-overlay__progress">
          <div
            className="app-overlay__progress-fill"
            style={{ width: `${Math.max(0, Math.min(progressPercent, 100))}%` }}
          />
        </div>
      ) : null}
      {actionLabel && onAction ? (
        <div className="app-overlay__actions">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      ) : null}
    </Panel>
  </div>
);

export default BlockingOverlay;
