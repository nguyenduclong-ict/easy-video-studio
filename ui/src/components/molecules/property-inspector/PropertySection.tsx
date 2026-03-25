import { Panel } from "../../atoms";

interface PropertySectionProps {
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const PropertySection: React.FC<PropertySectionProps> = ({
  title,
  children,
  className = "",
}) => (
  <Panel className={`space-y-2 p-2 shadow-inner ${className}`}>
    {title ? (
      <div className="text-[8px] font-black text-slate-400 uppercase tracking-widest">
        {title}
      </div>
    ) : null}
    {children}
  </Panel>
);

export default PropertySection;
