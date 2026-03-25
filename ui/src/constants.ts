// =============================================================================
// CONSTANTS
// =============================================================================

export const PIXELS_PER_SECOND = 12;
export const TRACK_HEADER_WIDTH = 128;

export const ratioStyles: Record<string, string> = {
  "9:16": "w-[260px] h-[462px]",
  "16:9": "w-[462px] h-[260px]",
  "1:1": "w-[350px] h-[350px]",
  "4:5": "w-[320px] h-[400px]",
};

export const recentProjects = [
  {
    id: "rp1",
    name: "Vlog Du Lịch 2024",
    path: "D:/Videos/TikTok/Travel",
    lastModified: "2 giờ trước",
  },
  {
    id: "rp2",
    name: "Giới thiệu sản phẩm",
    path: "C:/Projects/Ads/Product_A",
    lastModified: "Hôm qua",
  },
  {
    id: "rp3",
    name: "Phim ngắn #05",
    path: "E:/Workspace/Shorts/Story5",
    lastModified: "3 ngày trước",
  },
];

export const generateId = (prefix = "el") =>
  `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
