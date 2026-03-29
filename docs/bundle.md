# Bundle Notes

## Mục tiêu

Tài liệu này ghi lại các phân tích về đóng gói production cho desktop app, đặc biệt với các dependency nặng như:

- `torch`
- `openai-whisper`
- `ffmpeg`
- model STT

Mục tiêu là cân bằng giữa:

- kích thước bản build
- độ ổn định khi cài đặt
- trải nghiệm first-run của người dùng

## Kết luận ngắn

- Có thể làm app build nhẹ hơn bằng cách **không bundle sẵn** một số dependency/runtime asset nặng.
- `model` STT là ứng viên rất phù hợp để tải lúc runtime.
- `torch` cũng có thể lazy-install lúc runtime, nhưng cần một cơ chế bootstrap riêng đủ chắc chắn.
- `ffmpeg` không nên coi là đã có lazy-download manager chỉ vì đang dùng `static-ffmpeg`.

## Về `torch`

### Có thể lazy-install không?

Có thể, nhưng không nên làm theo kiểu đơn giản:

- `sys.executable -m pip install torch ...`
- cài thẳng vào chỗ app đang chạy
- kỳ vọng PyInstaller tự xử lý phần còn lại

### Vì sao cách đơn giản chưa đủ chắc?

1. Trong app frozen bởi PyInstaller, `sys.executable` thường là file `.exe` của app, không phải Python interpreter chuẩn để dùng như `python -m pip`.
2. Nếu cài vào thư mục app, có thể gặp lỗi quyền ghi, nhất là khi app nằm trong `Program Files`.
3. Nếu dùng `--no-deps`, rất dễ tạo ra môi trường thiếu dependency phụ.
4. Nếu chỉ dựa vào `_MEIPASS`, mọi thứ nằm trong thư mục tạm của `onefile` sẽ bị xóa sau mỗi lần chạy.

### Hướng production-safe hơn

Nên dùng một runtime bootstrapper:

1. App khởi động bằng bootstrap nhẹ.
2. Bootstrap kiểm tra thư mục runtime riêng, ví dụ:
   - `%LOCALAPPDATA%/EasyVideoEditor/runtime/site-packages`
3. Nếu thiếu `torch`, bootstrap dùng một Python runtime phù hợp để cài:
   - `pip install --target <runtime-site-packages> ...`
4. App thêm thư mục đó vào `sys.path`.
5. Chỉ sau đó mới import `torch` hoặc `openai-whisper`.

### Onefile hay Onedir?

Phân tích quan trọng:

- `--onedir` dễ làm hơn vì app có cấu trúc thư mục rõ ràng.
- Nhưng `--onefile` **không phải là bất khả thi**.
- Điều quan trọng là dependency runtime không được cài vào `_MEIPASS` hay thư mục tạm.
- Nếu cài vào `AppData` và thêm vào `sys.path`, cả `onefile` lẫn `onedir` đều có thể dùng.

Kết luận:

- `onedir` tiện hơn cho debug và bootstrap runtime.
- `onefile` vẫn khả thi nếu kiến trúc runtime dependency được thiết kế đúng.

## Về `openai-whisper`

Nếu giữ `openai-whisper`:

- chất lượng STT thường tốt hơn trong một số case thực tế
- nhưng dependency tree nặng hơn
- thường kéo theo `torch`

Điều này ảnh hưởng trực tiếp tới:

- kích thước build
- thời gian first-run nếu chọn lazy install
- độ phức tạp của flow bootstrap

## Về model STT

Model STT là phần rất phù hợp để **không bundle sẵn**.

Hướng khuyến nghị:

- app production không mang theo model weights
- khi user dùng STT lần đầu mới tải model
- model được cache trong app-data

Ưu điểm:

- giảm kích thước bản build
- linh hoạt đổi model sau này

Nhược điểm:

- first-run cần internet
- lần đầu sẽ chậm hơn
- cần UI progress + retry + error handling

## Về `ffmpeg`

Hiện app dùng `static-ffmpeg` để hỗ trợ `moviepy` và các tác vụ media.

Nhưng cần phân biệt:

- `moviepy` không tự tải `ffmpeg`
- `static-ffmpeg` không đồng nghĩa với việc app đã có một dependency manager chủ động, có progress UI và retry logic

Vì vậy, ở trạng thái hiện tại:

- không nên khẳng định chắc rằng production build sẽ “đến lúc chạy mới tải ffmpeg” theo một flow do app kiểm soát
- nếu muốn behavior này thật sự rõ ràng, cần thiết kế thêm một runtime dependency manager cho `ffmpeg`

## Gợi ý kiến trúc nếu muốn build nhẹ

Nếu tương lai muốn production build nhẹ hơn, kiến trúc khuyến nghị là:

1. Bundle shell + frontend + backend tối thiểu
2. Runtime bootstrap kiểm tra:
   - `ffmpeg`
   - `torch`
   - `openai-whisper`
   - model files
3. Nếu thiếu:
   - hiện màn hình `Preparing environment...`
   - tải/cài vào `AppData`
   - stream progress lên UI
4. Sau khi đủ môi trường mới unlock các tính năng AI/STT

## Những điều cần tránh

- Không import `torch` quá sớm nếu dependency đó còn là optional runtime dependency.
- Không cài dependency nặng vào thư mục tạm của app frozen.
- Không giả định `sys.executable -m pip` luôn hoạt động trong app PyInstaller.
- Không dùng `--no-deps` một cách mặc định cho `torch`.
- Không ghi vào thư mục app cài đặt nếu không chắc quyền ghi.

## Trạng thái khuyến nghị hiện tại

Nếu ưu tiên chất lượng STT:

- giữ `openai-whisper`
- chấp nhận `torch`
- chưa tối ưu build size quá mức

Nếu ưu tiên build nhẹ hơn trong tương lai:

- xây một runtime dependency bootstrapper riêng
- tách rõ:
  - dependency Python nặng
  - binary như `ffmpeg`
  - model weights

## Ghi chú thực dụng

Với codebase hiện tại, lazy-loading phù hợp nhất trước mắt là:

- model STT

Còn lazy-install cho:

- `torch`
- `ffmpeg`

thì hoàn toàn khả thi, nhưng chỉ nên làm khi có đủ:

- thư mục runtime riêng trong `AppData`
- UI progress
- retry/fallback
- xử lý lỗi mạng/quyền ghi/version mismatch
