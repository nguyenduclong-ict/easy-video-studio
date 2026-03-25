export interface Element {
  id: string; // Định danh duy nhất (el-timestamp-random)
  type: "audio" | "image" | "video" | "caption";
  subType?: "voice" | "bgm" | "overlay" | null;
  name?: string;

  // --- THÔNG SỐ CƠ BẢN ---
  start: number; // Thời điểm bắt đầu trên timeline (giây)
  end: number; // Thời điểm kết thúc trên timeline (giây)
  url?: string; // Đường dẫn tài nguyên
  text?: string; // Nội dung (cho caption)

  // --- HIỆU ỨNG CHUYỂN CẢNH (TRANSITION) ---
  transitionType?: string;
  transitionDuration?: number; // Độ dài hiệu ứng (giây)

  // --- HIỆU ỨNG TRONG KHI CHẠY (EFFECTS/VFX) ---
  fx?: string; // Loại hiệu ứng hình ảnh

  // --- CẤU HÌNH HIỂN THỊ (STYLE/LAYOUT) ---
  style?: {
    position?:
      | "center"
      | "top"
      | "bottom"
      | "left"
      | "right"
      | [number, number];
    size?: [number, number] | number; // [width, height] hoặc scale
    opacity?: number; // 0 - 1
    color?: string; // Màu chữ (caption)
    fontSize?: number;
    fontFamily?: string;
  };

  // --- CẤU HÌNH ÂM THANH ---
  volume?: number; // 0 - 100
  audioConfig?: {
    fadeIn?: number; // Giây âm thanh to dần
    fadeOut?: number; // Giây âm thanh nhỏ dần
  };
}
