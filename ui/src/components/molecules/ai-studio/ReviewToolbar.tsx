import { Button } from "../../atoms";
import { useI18n } from "../../../i18n";

interface ReviewToolbarProps {
  reviewTask: "image" | "audio";
  onAcceptAll: () => void;
  onRejectAll: () => void;
}

const ReviewToolbar: React.FC<ReviewToolbarProps> = ({
  reviewTask,
  onAcceptAll,
  onRejectAll,
}) => {
  const { t } = useI18n();
  const reviewType = reviewTask === "image" ? t("Image") : t("Audio");

  return (
    <div className="flex items-center justify-between">
      <div>
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
          {t("Review {{type}} suggestions", { type: reviewType })}
        </p>
        <p className="text-[10px] text-slate-500">
          {t("Select the items you want to import into the project.")}
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" onClick={onAcceptAll}>
          {t("Accept all")}
        </Button>
        <Button variant="secondary" size="sm" onClick={onRejectAll}>
          {t("Reject all")}
        </Button>
      </div>
    </div>
  );
};

export default ReviewToolbar;
