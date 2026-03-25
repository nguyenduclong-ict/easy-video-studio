# EASY VIDEO STUDIO — Đặc tả Ứng dụng (Application Specification)

> **Phiên bản:** 1.0.0-draft  
> **Ngày:** 2026-03-24  
> **Mục đích:** Tài liệu tham chiếu kỹ thuật và chức năng cho toàn bộ quá trình phát triển.

---

## 1. Tổng quan

**Easy Video Studio** là ứng dụng desktop chạy trên Windows, dùng để **tạo và dựng video tự động** từ kịch bản văn bản hoặc video nguồn. Ứng dụng hướng đến người dùng sản xuất nội dung (content creator) muốn tự động hóa quy trình dựng video ngắn (TikTok, Reels, YouTube Shorts).

### Điểm nổi bật
- **Phi tuyến tính (Non-linear editing):** Timeline đa track với khả năng kéo thả trực quan.
- **AI-powered:** Tích hợp TTS (Edge-TTS), STT (Whisper), tìm kiếm ảnh/nhạc bằng LLM.
- **Desktop-first:** Chạy offline, đóng gói self-contained, không cần cài đặt thêm thư viện thủ công.
- **Multi-ratio:** Hỗ trợ 9:16, 16:9, 1:1, 4:5.

---

## 2. Ngăn xếp Công nghệ (Tech Stack)

### 2.1. Frontend (Giao diện)
| Thành phần | Công nghệ | Ghi chú |
|------------|-----------|---------|
| Runtime UI | **pywebview** | Nhúng chromium vào cửa sổ desktop |
| Framework | **React 18** + TypeScript | Chạy trong webview |
| Styling | **TailwindCSS** | Dark theme, slate palette |
| Icons | **lucide-react** | |
| Build | **Vite** (hoặc bundle thủ công) | |

### 2.2. Backend (Xử lý)
| Thành phần | Công nghệ | Chức năng |
|------------|-----------|-----------|
| Runtime | **Python 3.11+** (Embedded/Portable) | Core engine |
| Video engine | **MoviePy v2.0+** | Cắt ghép, layer, export |
| FFmpeg | **static-ffmpeg** | Mã hóa video (không cần cài hệ thống) |
| Text overlay | **ImageMagick** | Render TextClip / phụ đề |
| TTS | **Edge-TTS** | Tổng hợp giọng nói (vi-VN, en-US, ...) |
| STT | **OpenAI Whisper** (turbo/small) | Nhận dạng giọng nói → phụ đề |
| CUDA | **PyTorch +cu121/cu124** | Tăng tốc GPU (GTX 1650, 4GB VRAM) |
| IPC | **pywebview JS API** | Bridge giao tiếp Python ↔ React |

### 2.3. Đóng gói & Triển khai
- **Bootstrap model:** Ứng dụng chính ~20MB, tự tải phụ thuộc nặng lần đầu.
- **Đóng gói:** Nuitka hoặc PyInstaller + Inno Setup → `Setup.exe`.
- **On-demand install:** Python Portable, PyTorch CUDA, Whisper model (chọn `base`/`turbo`).

---

## 3. Cấu trúc Dữ liệu — Timeline Element

Toàn bộ nội dung video được biểu diễn bằng mảng `Element[]`:

```typescript
interface Element {
  id: string;               // Định danh duy nhất (el-timestamp-random)
  type: 'audio' | 'image' | 'video' | 'caption';
  subType?: 'voice' | 'bgm' | 'overlay' | null;

  // --- THÔNG SỐ CƠ BẢN ---
  start: number;            // Thời điểm bắt đầu trên timeline (giây)
  end: number;              // Thời điểm kết thúc trên timeline (giây)
  url?: string;             // Đường dẫn tài nguyên
  text?: string;            // Nội dung (cho caption)

  // --- HIỆU ỨNG CHUYỂN CẢNH (TRANSITION) ---
  transition?: {
    in?: 'fade' | 'crossfade' | 'slide_left' | 'slide_right' | 'zoom_in';
    out?: 'fade' | 'crossfade' | 'slide_left' | 'slide_right' | 'zoom_out';
    duration: number;       // Độ dài hiệu ứng (giây)
  };

  // --- HIỆU ỨNG TRONG KHI CHẠY (EFFECTS/VFX) ---
  effects?: {
    type: 'ken_burns' | 'blackwhite' | 'blur' | 'brightness' | 'mirror' | 'rotate' | 'scroll';
    value?: number;         // Cường độ hiệu ứng
    direction?: 'in' | 'out' | 'left' | 'right';
  }[];

  // --- CẤU HÌNH HIỂN THỊ (STYLE/LAYOUT) ---
  style?: {
    position?: 'center' | 'top' | 'bottom' | 'left' | 'right' | [number, number];
    size?: [number, number] | number;  // [width, height] hoặc scale
    opacity?: number;       // 0 - 1
    color?: string;         // Màu chữ (caption)
    fontSize?: number;
    fontFamily?: string;
  };

  // --- CẤU HÌNH ÂM THANH ---
  audioConfig?: {
    volume: number;         // 0 - 100
    fadeIn?: number;        // Giây âm thanh to dần
    fadeOut?: number;       // Giây âm thanh nhỏ dần
  };
}
```

**Các loại Track trên Timeline:**
| Track | `type` | `subType` | Màu |
|-------|--------|-----------|-----|
| Video | `video` | — | Đỏ |
| Hình ảnh | `image` | — | Tím |
| Overlay | `image` | `overlay` | Cam |
| Giọng đọc | `audio` | `voice` | Xanh dương |
| Nhạc nền | `audio` | `bgm` | Indigo |
| Phụ đề | `caption` | — | Vàng |

---

## 4. Chức năng Chi tiết

### 4.1. Quản lý Project
- **Tên project** hiển thị trên header dưới dạng `<tên>.json`.
- **Lưu / Tải project:** Serialize toàn bộ `Element[]` và config ra file `.json`.
- **Xuất phim:** Trigger render pipeline → file `.mp4`.

### 4.2. Kịch bản (Script Panel)
- **Textarea nhập kịch bản:** Văn bản thuần, dùng làm input cho TTS hoặc tham chiếu khi tìm ảnh.
- **Upload video nguồn:** Tải file video lên để trích xuất script hoặc âm thanh bằng Whisper.

### 4.3. Thư viện Tài nguyên (Library Panel)
- Danh sách **ảnh, video, audio, hiệu ứng** có sẵn.
- Lọc theo tab: Ảnh / Video / Audio / Hiệu ứng.
- **Kéo thả (Drag & Drop)** vào Track tương ứng trên Timeline.

### 4.4. Canvas Preview
- Hiển thị frame video tại `currentTime` của playhead.
- Chọn **tỉ lệ khung hình**: 9:16 / 16:9 / 1:1 / 4:5.
- **Overlay phụ đề** tự động theo timeline.
- Nút Play/Pause (mockup; playback thực tế cần backend stream).

### 4.5. Timeline Editor
- **Đa track** được phân vùng rõ ràng (xem bảng §3).
- **Playhead:** Kéo để di chuyển thời gian hiện tại.
- **Thao tác Element:**
  - Kéo để di chuyển (move).
  - Kéo cạnh để co/dãn (resize-start / resize-end).
  - Click chọn đơn; Ctrl+Click chọn nhiều.
  - Kéo chuột để chọn khung (box selection).
- **Xóa:** Delete hoặc nút Trash trên toolbar.

### 4.6. Properties Panel (Bảng thuộc tính)
- Hiển thị khi chọn element; ẩn khi chưa chọn.
- **Chỉnh Start/End** bằng input số (chính xác đến 0.1s).
- **Chỉnh Volume / Fade In / Fade Out** (`audioConfig`) cho audio track.
- **Chỉnh Text, màu, font, fontSize** (`style`) cho caption track.
- **Chỉnh Opacity, Position, Size** (`style`) cho image/video track.
- Hỗ trợ **chỉnh đồng loạt** khi chọn nhiều element cùng loại.

### 4.7. Transition (Hiệu ứng Chuyển cảnh)

Mỗi clip (image/video) có thể gán hiệu ứng vào/ra độc lập:

| Hiệu ứng In | Hiệu ứng Out | Ghi chú |
|-------------|--------------|--------|
| `fade` | `fade` | Mờ dần / hiện dần |
| `crossfade` | `crossfade` | Hòa tan chồng lên clip tiếp theo |
| `slide_left` / `slide_right` | `slide_left` / `slide_right` | Trượt sang trái/phải |
| `zoom_in` | `zoom_out` | Phóng to / thu nhỏ |

- **`transition.duration`**: thời gian chạy hiệu ứng (giây), thường 0.3–1.0s.
- Render bằng MoviePy: dùng `CompositeVideoClip` với mask/opacity animate theo thời gian.

### 4.8. Effects / VFX (Hiệu ứng Trong cảnh)

Mảng `effects[]` áp dụng đồng thời nhiều hiệu ứng lên một clip:

| Effect | Mô tả | Tham số |
|--------|-------|---------|
| `ken_burns` | Pan & Zoom chậm tạo cảm giác chuyển động | `direction`: in/out, `value`: scale |
| `blackwhite` | Chuyển sang trắng đen | — |
| `blur` | Làm mờ (Gaussian) | `value`: radius |
| `brightness` | Tăng/giảm độ sáng | `value`: -1.0 → 1.0 |
| `mirror` | Lật ngang | — |
| `rotate` | Xoay hình | `value`: góc độ (°) |
| `scroll` | Cuộn ảnh theo chiều | `direction`: left/right/up/down |

- Render bằng MoviePy: dùng `clip.fl_image()`, `vfx.BlackAndWhite`, `vfx.Blur`, `vfx.Resize` + keyframe.

### 4.9. AI Studio (Modal)
Bảng điều khiển các tác vụ AI:

| Tác vụ | Mô tả | Công nghệ |
|--------|-------|-----------|
| **Tách nội dung** | Trích xuất script từ video nguồn | Whisper STT |
| **Tạo phụ đề** | STT từ audio đã chọn trên timeline | Whisper STT |
| **Tìm kiếm ảnh** | Tự động tìm & thêm ảnh phù hợp với kịch bản | LLM (Gemini/GPT) |
| **Tìm nhạc nền** | Tìm nhạc phù hợp mood kịch bản | LLM (Gemini/GPT) |
| **Tạo audio (TTS)** | Chuyển văn bản → giọng đọc AI | Edge-TTS |

**Cấu hình TTS:**
- Giọng: `vi-VN-HoaiMyNeural` (Nữ), `vi-VN-NamMinhNeural` (Nam).
- Tốc độ: 0.5x → 2x.
- Pitch: -10 → +10.

**Cấu hình Caption:**
- Ngôn ngữ: vi-VN, en-US, ja-JP, zh-CN.

### 4.10. Cài đặt Hệ thống (Settings Modal)

**Tab AI Providers:**
- Thêm/xóa/sửa provider (OpenAI hoặc Google AI).
- Mỗi provider có: Tên, Loại, danh sách Models, API Keys (nhiều key mỗi dòng), Custom Endpoint.

**Tab Tính năng:**
- Cấu hình tỉ lệ khung hình mặc định.
- Gán Provider + Model cho từng tính năng: Tìm ảnh, Tìm nhạc.

---

## 5. Luồng Hoạt động (Workflow)

### 5.1. Luồng Tạo Video từ Kịch bản (Script → Video)

```
[Người dùng nhập kịch bản]
        │
        ▼
[AI Studio: Tạo audio (TTS)]  ──→  Edge-TTS  ──→  file .mp3  ──→  Track Giọng đọc
        │
        ▼
[AI Studio: Tìm kiếm ảnh]  ──→  LLM phân tích script  ──→  Tải ảnh về /temp  ──→  Track Hình ảnh
        │
        ▼
[AI Studio: Tìm nhạc nền]  ──→  LLM chọn nhạc  ──→  Track Nhạc nền
        │
        ▼
[Người dùng chỉnh sửa Timeline]
        │
        ▼
[Xuất phim]  ──→  Backend render pipeline  ──→  output.mp4
```

### 5.2. Luồng Tạo Video từ Video nguồn (Video → Dub/Caption)

```
[Người dùng upload video nguồn]
        │
        ▼
[AI Studio: Tách nội dung]  ──→  Whisper STT  ──→  Kịch bản văn bản
        │
        ▼
[AI Studio: Tạo phụ đề]  ──→  Whisper STT trên audio track  ──→  Caption Elements
        │
        ▼
[Chỉnh sửa thủ công trên Timeline]
        │
        ▼
[Xuất phim]  ──→  output.mp4
```

### 5.3. Quy trình Render (Backend Pipeline)

```
Pre-processing:
  1. Kiểm tra & cài phụ thuộc (pip install ngầm nếu thiếu)
  2. Tải tài nguyên từ url → /temp
  3. Nếu caption chưa có audio: gọi Edge-TTS → tính lại end = start + duration

Assembly:
  4. ImageClip    ← type: "image"
  5. AudioFileClip ← type: "audio" (voice + bgm)
  6. TextClip     ← type: "caption" (cần ImageMagick)
  7. CompositeVideoClip ← xếp layer

Rendering:
  8. FFmpeg encode: codec=libx264, audio_codec=aac
  9. Output: output.mp4
```

### 5.4. Luồng IPC (Python ↔ React)

```
React UI  ──[JS call]──►  pywebview JS API  ──►  Python Handler
                                                        │
Python  ──[callback/event]──►  webview.evaluate_js()  ──►  React State Update
```

---

## 6. Cấu trúc Thư mục Dự kiến

```
easy-video-editor/
├── docs/
│   ├── backend_architech.md
│   └── spec.md                  ← file này
├── ui_template/
│   └── App.tsx                  ← mockup React UI
├── src/
│   ├── main.py                  ← Entry point (pywebview)
│   ├── api/
│   │   ├── render.py            ← Render pipeline
│   │   ├── tts.py               ← Edge-TTS wrapper
│   │   ├── stt.py               ← Whisper STT wrapper
│   │   └── ai_search.py         ← LLM image/music search
│   └── core/
│       ├── timeline.py          ← Element schema validation
│       └── project.py           ← Save/load project JSON
├── ui/                          ← Built React app (dist)
│   └── index.html
├── temp/                        ← Runtime temp files
└── output/                      ← Rendered videos
```

---

## 7. Tối ưu Phần cứng (GTX 1650, 4GB VRAM)

| Thành phần | Cấu hình khuyến nghị |
|------------|----------------------|
| Whisper Model | `turbo` hoặc `small` (tránh `large`) |
| PyTorch | Build `+cu121` hoặc `+cu124` |
| Video Export | Đóng ứng dụng đồ họa nặng khi render |
| Multiprocessing | Giới hạn luồng xử lý ảnh tránh CPU 100% |

---

## 8. Kế hoạch Phát triển (Roadmap)

### Phase 1 — MVP
- [x] Thiết kế UI mockup (React/TSX)
- [x] Thiết kế kiến trúc backend
- [ ] Implement pywebview shell + IPC bridge
- [ ] Render pipeline cơ bản (image + audio + caption)
- [ ] TTS (Edge-TTS) integration
- [ ] Save/Load project JSON

### Phase 2 — AI Features
- [ ] Whisper STT integration
- [ ] LLM image search
- [ ] LLM music search
- [ ] AI Studio Modal hoạt động end-to-end

### Phase 3 — Polish & Packaging
- [ ] Bootstrap launcher (kiểm tra & cài phụ thuộc)
- [ ] Đóng gói Nuitka/PyInstaller + Inno Setup
- [ ] Error handling & progress feedback UI
- [ ] Performance optimization

---

## 9. Giao diện — Mô tả Layout

```
┌─────────────────────────────────────────────────────────┐
│  HEADER: Logo | Project name | Cài đặt | Xuất phim     │
├──────────────┬───────────────────────────┬──────────────┤
│ LEFT SIDEBAR │      CANVAS PREVIEW       │ RIGHT PANEL  │
│ [Kịch bản]  │   [Video Frame Preview]   │ [Properties] │
│ [Thư viện]  │   [Playback Controls]     │              │
│              │   [Aspect Ratio Select]   │              │
├──────────────┴───────────────────────────┴──────────────┤
│              TIMELINE EDITOR (bottom, 256px)             │
│  [Ruler]                                                 │
│  [Track: Hình ảnh  ────────────────── ]                 │
│  [Track: Hiệu ứng  ────────────────── ]                 │
│  [Track: Giọng đọc ────────────────── ]                 │
│  [Track: Nhạc nền  ────────────────── ]                 │
│  [Track: Phụ đề    ────────────────── ]                 │
└─────────────────────────────────────────────────────────┘
```

**Modals:**
- **AI Studio** (340px): Panel tác vụ AI có thể chạy từng bước.
- **Cài đặt** (640px): Tab "AI Providers" và "Cài đặt tính năng".
- **AI Processing Overlay:** Spinner fullscreen khi đang xử lý.
