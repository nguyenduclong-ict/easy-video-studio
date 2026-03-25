import { Panel } from "../../atoms";

interface SettingsSectionProps {
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const SettingsSection: React.FC<SettingsSectionProps> = ({
  title,
  children,
  className = "",
}) => (
  <Panel className={`space-y-4 p-4 shadow-xl text-white ${className}`}>
    {title}
    {children}
  </Panel>
);

export default SettingsSection;
