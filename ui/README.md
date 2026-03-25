# Easy Video Studio UI

Frontend cho ứng dụng desktop Easy Video Studio (chạy trong `pywebview`).

## Scripts

Trong thư mục `ui/`:

```bash
npm run dev
npm run build
npm run lint
npm run preview
```

## Vai trò của UI trong app desktop

- UI React giao tiếp với backend Python qua bridge `window.pywebview.api` (xem `ui/src/api.ts`).
- Khi chạy chế độ dev toàn app, nên dùng script ở root:

```bash
poetry run poe dev
```

Script này sẽ:

- bật Vite dev server,
- truyền `DEV_SERVER_URL`,
- và mở desktop window bằng `pywebview`.

## Tài liệu tổng thể

Xem README ở root repository để biết:

- kiến trúc fullstack,
- trạng thái tính năng đã làm/chưa làm,
- hướng dẫn chạy/build toàn bộ ứng dụng.
