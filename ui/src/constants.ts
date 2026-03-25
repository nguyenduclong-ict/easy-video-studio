export const PIXELS_PER_SECOND = 12;
export const TRACK_HEADER_WIDTH = 128;

export const ratioStyles: Record<string, string> = {
  "9:16": "w-[260px] h-[462px]",
  "16:9": "w-[462px] h-[260px]",
  "1:1": "w-[350px] h-[350px]",
  "4:5": "w-[320px] h-[400px]",
};

export const generateId = (prefix = "el") =>
  `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
