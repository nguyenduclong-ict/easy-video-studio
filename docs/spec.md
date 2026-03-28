# EASY VIDEO STUDIO - Đặc Tả Ứng Dụng (Application Specification)

> **Phiên bản:** 1.2.1  
> **Ngày cập nhật:** 2026-03-29  
> **Mục đích:** Tài liệu đặc tả chức năng của ứng dụng.

---

## 1. Tổng quan

**Easy Video Studio** là ứng dụng desktop dựng video ngắn theo hướng AI-assisted, chạy với kiến trúc:

- Desktop shell: `pywebview`
- Frontend: React + TypeScript (Vite)
- Backend: Python (MoviePy, Edge-TTS, Whisper, provider LLM)

Mục tiêu chính:

- Tạo video từ script/text/audio/video nguồn
- Biên tập timeline cơ bản
- Tự động hóa một phần tác vụ bằng AI (TTS, STT, gợi ý media)
- Xuất video MP4

---

## 2. Tech Stack thực tế

### 2.1 Frontend

- React 19 + TypeScript
- Vite
- TailwindCSS
- lucide-react

### 2.2 Backend

- Python `>=3.10,<3.13`
- pywebview
- moviepy
- static-ffmpeg
- edge-tts
- openai-whisper
- torch (CUDA build theo môi trường)
- pydantic

### 2.3 Provider AI hiện có

- OpenAI (chat completions)
- Google AI (generateContent)

---

## 3. Mô hình dữ liệu chính

### 3.1 Element timeline

Mỗi phần tử timeline có các nhóm thuộc tính chính:

- Định danh: `id`, `type`, `subType`, `name`
- Time range: `start`, `end`
- Nguồn dữ liệu: `assetId`, `url`, `text`
- Hiển thị (một phần): `style` (position/color/fontSize/fontFamily/background/textAlign/textEffect/...)
- Audio (một phần): `volume`, `audioConfig`
- Effects: `fx`
- Transition theo phần tử: `transitionStart`, `transitionEnd`

> Lưu ý: Spec cho phép transition/effects phong phú, nhưng renderer hiện tại mới hỗ trợ mức cơ bản.

### 3.2 Project assets

- Project có `assets[]` riêng để quản lý media đã import vào project hiện tại.
- Một `asset` có thể được tham chiếu bởi nhiều element qua `assetId`.
- Assets được phân loại theo `image`, `video`, `audio`.
- Library là nguồn dùng chung; Assets là nguồn cục bộ theo project.

### 3.3 Settings hệ thống

- `providers[]`: danh sách provider (name/type/models/apiKeys/endpoint)
- `featureConfig`: mapping feature -> provider/model (`imageSearch`, `musicSearch`)
- `defaults`: tts/caption/whisper mặc định

### 3.4 Project data

- Metadata project: `id`, `name`, `path`, `aspectRatio`
- `script`
- `assets[]`
- `elements[]`
- Lưu dưới `project.json`

---

## 4. Chức năng nghiệp vụ

### 4.1 Quản lý project

- Tạo project mới (folder + `project.json`)
- Save/Load project
- Load project từ path
- Quản lý recent projects

### 4.2 Timeline editor (mức hiện tại)

- Thêm phần tử vào timeline
- Move/resize clip
- Multi-select cơ bản
- Split clip tại playhead
- Xóa phần tử đã chọn
- Snap timeline kiểu CapCut khi move/resize/drop
- Drag asset từ library/assets/explorer vào timeline
- Preview guideline khi snap
- Transition gắn trực tiếp lên từng visual element

### 4.3 Preview

- Preview theo `currentTime`
- Play/pause
- Mute/unmute
- Fullscreen
- Chọn aspect ratio cơ bản

### 4.4 AI

- Entry point AI nằm ở menu `AI` trên title bar
- Mỗi tính năng AI có modal riêng theo feature
- `Tìm hình ảnh` và `Tìm nhạc nền` review kết quả ngay trong modal của feature

- **TTS**:
  - Tạo giọng đọc từ script
- **STT**:
  - Tách nội dung từ media input
  - Tạo caption từ track audio
- **AI Search**:
  - Gợi ý image/audio từ script
  - Validate URL/content-type/size
  - Import asset vào thư mục project

### 4.5 Settings

- Quản lý provider AI
- Cấu hình provider/model cho từng feature AI
- Lưu/đọc settings từ file hệ thống

### 4.6 Export

- Export MP4 bằng MoviePy + FFmpeg
- Composite image/video/audio/caption ở mức cơ bản
- Export caption đã chọn ra file `.srt`

### 4.7 Library / Assets / Caption tooling

- Tab `Library`:
  - Media dùng chung
  - Effects presets
  - Transition presets
- Tab `Assets`:
  - Media đã import vào project
  - Preview image/video/audio
  - Kéo thả trực tiếp vào timeline
- Caption:
  - Bulk edit nhiều caption cùng lúc
  - Background on/off
  - Background wrap text
  - Chỉnh màu chữ, font size, font family, text align
  - Chọn text effect: toàn bộ hoặc từng chữ
  - Preview `word-by-word` dùng token reveal để giữ wrap ổn định
  - Export caption đã chọn sang `.srt`

> Lưu ý: text transition nâng cao cho caption như fade/slide/pop theo từ hiện chưa được triển khai.

---

## 5. Luồng hoạt động chính

### 5.1 Script -> Voice/Media -> Timeline -> Export

1. Người dùng nhập script
2. Tạo voice bằng TTS (optional)
3. Tìm image/music bằng AI (optional)
4. Import vào timeline, chỉnh sửa thủ công
5. Export MP4

### 5.2 Video/Audio nguồn -> STT -> Caption -> Export

1. Chọn media nguồn
2. Chạy STT lấy text/segments
3. Tạo caption element theo segments
4. Chỉnh timeline
5. Export MP4

---

## 6. API bridge (Python <-> UI)

Các nhóm API chính đã có trong bridge:

- Window controls
- Project lifecycle
- Asset/file dialogs
- Project assets / library assets / uploads
- Render export
- TTS / STT
- Settings
- AI search + import assets

> Bridge endpoint: `src/api/bridge.py`

---

## 7. Cấu trúc thư mục (hiện tại)

```text
easy-video-editor/
├── docs/
│   ├── spec.md
│   └── progress.md
├── scripts/
│   ├── dev.py
│   └── build.py
├── src/
│   ├── main.py
│   ├── api/
│   │   ├── bridge.py
│   │   ├── render.py
│   │   ├── tts.py
│   │   ├── stt.py
│   │   ├── ai_search.py
│   │   └── providers/
│   └── core/
│       ├── env.py
│       ├── project.py
│       └── settings.py
└── ui/
    └── src/
```

---

## 8. Theo dõi tiến độ

Phần trạng thái triển khai, known limitations và roadmap đã được tách sang:

- `docs/progress.md`
- `docs/features.md`
