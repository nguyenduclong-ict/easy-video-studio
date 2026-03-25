import { Button } from "../../atoms";

interface ReviewToolbarProps {
  reviewTask: "image" | "audio";
  onAcceptAll: () => void;
  onRejectAll: () => void;
}

const ReviewToolbar: React.FC<ReviewToolbarProps> = ({
  reviewTask,
  onAcceptAll,
  onRejectAll,
}) => (
  <div className="flex items-center justify-between">
    <div>
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
        Duyệt gợi ý {reviewTask === "image" ? "hình ảnh" : "nhạc"}
      </p>
      <p className="text-[10px] text-slate-500">
        Chọn các mục muốn nhập vào dự án.
      </p>
    </div>
    <div className="flex gap-2">
      <Button variant="secondary" size="sm" onClick={onAcceptAll}>
        Chấp nhận tất cả
      </Button>
      <Button variant="secondary" size="sm" onClick={onRejectAll}>
        Từ chối tất cả
      </Button>
    </div>
  </div>
);

export default ReviewToolbar;
