# EASY VIDEO STUDIO - Tiến Độ Triển Khai

> **Ngày cập nhật:** 2026-03-29  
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
- Snap timeline kiểu CapCut cho move/resize/drop asset.
- Export MP4 cơ bản từ timeline hiện tại.
- Preview media qua media server nội bộ (không phụ thuộc `file:///`).
- Export caption đã chọn ra `.srt`.
- Mô hình `project.assets[]` + `assetId` cho media trong project.
- Tab `Assets` riêng cho project, hỗ trợ preview và drag/drop vào timeline.
- Tab `Library` đã có thêm `Effects` và `Transitions`.
- Transition đã chuyển sang model theo phần tử với `transitionStart` + `transitionEnd`.
- 1 asset có thể được tái sử dụng bởi nhiều element để tránh copy file dư thừa.
- Drag từ explorer/webview vào library/assets/timeline đã hỗ trợ upload bytes thay vì phụ thuộc path local.
- Preview asset cho gallery + assets đã có modal riêng.
- Gallery xóa asset có confirm popup custom.
- Caption đã có bulk styling cho multi-select:
  - background on/off
  - background wrap
  - color / font size / font family / text align
  - text effect `full` / `word-by-word`
- Preview `word-by-word` của caption đã được ổn định bằng token renderer để giữ wrap/layout không bị nhảy giữa các frame.
- UI tạo phụ đề cho phép chọn model STT giống luồng transcript.
- AI Studio đã được refactor thành menu `AI` trên title bar, mỗi feature có modal riêng.
- Context menu timeline, marquee select, script panel layout và điều kiện hiện nút split đã được sửa để ổn định hơn.
- Tối ưu render sidebar cho `Library` / `Assets` khi danh sách dài.
- Bổ sung trim source cho audio/video:
  - Hỗ trợ `sourceStart`, `sourceEnd` trong model dữ liệu.
  - Split clip giữ đúng cửa sổ source.
  - Kéo mép clip cập nhật thông số trim theo hành vi kiểu CapCut.
- Property Inspector đã có field chỉnh `sourceStart/sourceEnd` cho audio/video.
- Sửa lỗi text/encoding ở Property Inspector (font tiếng Việt hiển thị đúng).

### 1.2 Triển khai một phần

- Render transitions/effects: đã có nền tảng dùng được nhưng chưa đầy đủ mọi preset/case nâng cao.
- Preview/playback: đã usable nhưng chưa phải playback engine hoàn chỉnh cho mọi edge case.
- Bộ log debug playback/preview đã thêm, nhưng chưa chuẩn hóa thành hệ thống logging tập trung.
- Confirm/preview modal đã được tinh chỉnh UI nhưng vẫn còn dư địa chuẩn hóa thành hệ thống popup thống nhất hơn.

### 1.3 Chưa hoàn tất rõ ràng

- Bootstrap installer đầy đủ cho lần chạy đầu.
- Pipeline đóng gói phát hành end-to-end (installer/release pipeline).
- Nhiều hiệu ứng nâng cao và workflow nâng cao trong spec ban đầu.

---

## 2. Known limitations

- `render.py` chưa xử lý đầy đủ toàn bộ tổ hợp transition/effects/style như đặc tả lý tưởng.
- Caption hiện chưa có text transition nâng cao theo token như fade/slide/pop từng từ.
- Timeline snap hiện không có toggle magnet và chưa hỗ trợ group move phức tạp.
- Transition theo phần tử đã thay transition track cũ, nên các preset nâng cao vẫn cần được hoàn thiện thêm ở renderer.
- Chất lượng AI search vẫn phụ thuộc provider/model/API key và chất lượng nguồn URL bên ngoài.
- Trong codebase vẫn có khả năng còn rải rác chuỗi text bị lỗi encoding ở các màn khác ngoài Property Inspector.
- Build/packaging hiện còn phụ thuộc môi trường local, chưa có quy trình release chuẩn hóa.

---

## 3. Roadmap đề xuất (ngắn hạn)

1. Hoàn thiện renderer cho transition/effect/caption style còn thiếu, bao gồm text transition cho caption.
2. Ổn định preview/playback để đồng nhất hơn với output render.
3. Chuẩn hóa popup/modal và hệ interaction dùng chung trong UI.
4. Chuẩn hóa logging + telemetry debug cho các luồng AI/preview/timeline.
5. Hoàn thiện đóng gói phát hành và tài liệu vận hành/deploy.
