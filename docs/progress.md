# EASY VIDEO STUDIO - Tiến Độ Triển Khai

> **Ngày cập nhật:** 2026-03-26  
> **Mục đích:** Theo dõi trạng thái triển khai thực tế so với đặc tả trong `docs/spec.md`.

---

## 1. Trạng thái triển khai (Spec vs Reality)

### 1.1 Đã triển khai

- Shell desktop với `pywebview` + IPC bridge frontend/backend.
- Luồng project cơ bản: tạo project, save/load project, recent projects.
- Cài đặt provider AI và mapping provider/model theo tính năng.
- TTS (Edge-TTS) và STT (Whisper) tích hợp được vào workflow tạo nội dung.
- AI search image/music + import asset vào project.
- Timeline editing cơ bản (thêm/xóa/move/resize/split phần tử).
- Export MP4 cơ bản từ timeline hiện tại.
- Preview media qua media server nội bộ (không phụ thuộc `file:///`).
- Bổ sung trim source cho audio/video:
  - Hỗ trợ `sourceStart`, `sourceEnd` trong model dữ liệu.
  - Split clip giữ đúng cửa sổ source.
  - Kéo mép clip cập nhật thông số trim theo hành vi kiểu CapCut.
- Property Inspector đã có field chỉnh `sourceStart/sourceEnd` cho audio/video.
- Sửa lỗi text/encoding ở Property Inspector (font tiếng Việt hiển thị đúng).

### 1.2 Triển khai một phần

- Render transitions/effects: mới ở mức nền tảng, chưa đầy đủ theo spec nâng cao.
- Preview/playback: đã usable nhưng chưa phải playback engine hoàn chỉnh cho mọi edge case.
- Bộ log debug playback/preview đã thêm, nhưng chưa chuẩn hóa thành hệ thống logging tập trung.

### 1.3 Chưa hoàn tất rõ ràng

- Bootstrap installer đầy đủ cho lần chạy đầu.
- Pipeline đóng gói phát hành end-to-end (installer/release pipeline).
- Nhiều hiệu ứng nâng cao và workflow nâng cao trong spec ban đầu.

---

## 2. Known limitations

- `render.py` chưa xử lý đầy đủ toàn bộ tổ hợp transition/effects/style như đặc tả lý tưởng.
- Chất lượng AI search vẫn phụ thuộc provider/model/API key và chất lượng nguồn URL bên ngoài.
- Trong codebase vẫn có khả năng còn rải rác chuỗi text bị lỗi encoding ở các màn khác ngoài Property Inspector.
- Build/packaging hiện còn phụ thuộc môi trường local, chưa có quy trình release chuẩn hóa.

---

## 3. Roadmap đề xuất (ngắn hạn)

1. Hoàn thiện renderer theo spec cho transitions/effects/style quan trọng.
2. Ổn định preview/playback để đồng nhất hơn với output render.
3. Chuẩn hóa logging + telemetry debug cho các luồng AI/preview/timeline.
4. Hoàn thiện đóng gói phát hành và tài liệu vận hành/deploy.
