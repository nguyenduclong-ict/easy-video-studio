# EASY VIDEO STUDIO - Trạng Thái Tính Năng

> **Ngày cập nhật:** 2026-03-29  
> **Mục đích:** Ghi nhanh trạng thái hỗ trợ thực tế của các tính năng người dùng nhìn thấy.

---

## 1. Caption

- Caption preview hỗ trợ:
  - màu chữ
  - font family
  - font size
  - text align
  - background `box`
  - background `per-line`
  - stroke / glow cơ bản
  - kéo thả và resize caption box trên preview
- `textEffect = full`: hiển thị toàn bộ caption như bình thường.
- `textEffect = word-by-word`:
  - preview dùng token reveal theo từng từ
  - toàn bộ layout được render sẵn để giữ wrap ổn định
  - các từ chưa tới lượt được giữ chỗ và ẩn bằng `opacity: 0`

## 2. Chưa hỗ trợ cho caption

- Text transition nâng cao theo token như:
  - fade từng từ
  - slide từ trái / phải / trên / dưới
  - pop / scale-in
  - blur-in / glow-in
- Background theo từng từ (`per-word background`)
- Timeline riêng cho text transition

## 3. Ghi chú triển khai

- Hiện tại preview caption và export caption chưa dùng chung một animation model hoàn chỉnh cho text transition.
- Các hiệu ứng text nâng cao cần được làm ở phase sau trên nền token renderer hiện tại.
