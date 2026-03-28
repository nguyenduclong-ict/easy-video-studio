import { Button } from "../../atoms";
import { useI18n } from "../../../i18n";

interface ReviewToolbarProps {
  reviewTask: "image" | "audio" | "caption";
  onAcceptAll: () => void;
  onRejectAll: () => void;
}

const ReviewToolbar: React.FC<ReviewToolbarProps> = ({
  reviewTask,
  onAcceptAll,
  onRejectAll,
}) => {
  const { t } = useI18n();
  const reviewType =
    reviewTask === "image"
      ? t("Image")
      : reviewTask === "audio"
        ? t("Audio")
        : t("Caption");

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
          {t("Review {{type}} suggestions", { type: reviewType })}
        </p>
        <p className="text-[10px] text-slate-500">
          {t("Select the items you want to import into the project.")}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={onAcceptAll}
          className="min-w-[140px] whitespace-nowrap"
        >
          {t("Accept all")}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onRejectAll}
          className="min-w-[140px] whitespace-nowrap"
        >
          {t("Reject all")}
        </Button>
      </div>
    </div>
  );
};

export default ReviewToolbar;
