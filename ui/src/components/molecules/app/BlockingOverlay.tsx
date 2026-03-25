import type { LucideIcon } from "lucide-react";
import { Panel } from "../../atoms";

interface BlockingOverlayProps {
  icon: LucideIcon;
  iconClassName?: string;
  message: string;
  panelClassName?: string;
  spinnerClassName?: string;
}

const BlockingOverlay: React.FC<BlockingOverlayProps> = ({
  icon: Icon,
  iconClassName = "",
  message,
  panelClassName = "",
  spinnerClassName = "",
}) => (
  <div className="app-overlay">
    <Panel
      className={`app-overlay__panel border-none bg-transparent ${panelClassName}`}
    >
      <div className={`app-overlay__spinner ${spinnerClassName}`}>
        <div className="app-overlay__spinner-ring" />
        <div className="app-overlay__icon-wrap">
          <Icon size={24} className={iconClassName} />
        </div>
      </div>
      <p className="app-overlay__label">{message}</p>
    </Panel>
  </div>
);

export default BlockingOverlay;
