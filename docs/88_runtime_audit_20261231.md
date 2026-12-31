# 88 — Chạy dự án và rà lỗi ngày 31/12/2026

## Trạng thái chạy

Web tại `http://127.0.0.1:5173/project-design`, API `http://127.0.0.1:5080/health`
và Ollama `http://127.0.0.1:11434` trả HTTP 200. Giữ các tiến trình đang phục vụ;
không mở thêm bản trùng cổng. SQL Server đang hoạt động. API trạng thái AI trả
enabled/available/modelReady/visionReady/whisperReady đều true tại lúc kiểm tra.

## Lỗi tìm thấy và cách sửa

1. **SDK mặc định sai phiên bản.** PATH chọn .NET SDK 9.0.302, trong khi ứng dụng
   target net10.0; `npm run check` dừng với NETSDK1045. Máy có SDK 10.0.405 trong
   thư mục người dùng. Thêm bộ chọn SDK cho npm/dev: ưu tiên cấu hình rõ ràng,
   PATH đang tương thích, sau đó `~/.dotnet`; truyền PATH/DOTNET_ROOT cho tiến
   trình con. Không đổi PATH hệ thống, không cài thêm SDK hoặc hạ target framework.
2. **Build bị khóa file khi server đang chạy trên Windows.** Debug DLL/apphost
   đang được API giữ; đổi build/kiểm tra backend sang Release. Bộ tích hợp được
   trỏ rõ sang Release DLL. Không dừng API để ghi đè file đang sử dụng.
3. **Fixture chép lời không tạo được tệp âm thanh.** API đã có `FFMPEG_PATH`
   nhưng fixture gọi lệnh `ffmpeg` từ PATH; kết quả ban đầu là HTTP 404 vì tệp
   thử chưa được tạo. Script tích hợp thêm thư mục ffmpeg đã cấu hình vào PATH
   riêng của tiến trình kiểm thử. Ca chép lời đã chạy qua với audio tạo cục bộ.
4. **Hồ sơ chuyên gia tràn ngang trên mobile.** Grid một cột ngầm nhận kích thước
   tối thiểu từ file input: cột 359px trong vùng chỉ còn 276px ở viewport 390px.
   Đặt `grid-template-columns: minmax(0, 1fr)` cho `.module-form-section` để
   file input và các trường co đúng chiều rộng. Giữ bản nháp, chức năng tải ảnh
   và nút lưu; không che phần tràn bằng overflow hidden.

## File cập nhật trong lượt này

| File từ Git root | Nội dung |
| --- | --- |
| `frontend/src/styles/workspace-modules.css` | Sửa track của form grid |
| `scripts/dotnet.mjs` (mới) | Chọn SDK phù hợp và chạy với môi trường con |
| `scripts/dev.mjs` | Dùng SDK đã chọn cho backend |
| `scripts/test-integration.mjs` (mới) | Build Release, nhận ffmpeg, chạy bộ test hiện có |
| `scripts/test/dotnet.test.mjs` (mới) | Bốn kiểm thử lựa chọn SDK và bảo toàn môi trường |
| `package.json` | Nối bộ chạy SDK vào các lệnh npm; thêm check:tooling |
| `README.md` | Ghi cách chọn SDK và cách chạy kiểm thử mới |

Đối chiếu hash đầu/cuối lượt: các sửa đổi sẵn có của chủ dự án được giữ nguyên.
Không sửa `backend-dotnet/`, sprite, API, payload, migration, route hoặc dependency.
Không seed/reset database Dev, đổi mật khẩu, gửi email thật, stage/commit/push.

## Kiểm chứng

| Kiểm tra | Kết quả |
| --- | --- |
| `npm run check` từ PATH ban đầu, không thêm SDK bằng tay | Thành công |
| `check:tooling` | 4/4 |
| `check:frontend` | TypeScript đạt, 106/106 |
| `check:backend` | Build Release 0 lỗi/0 cảnh báo; xUnit 221/221 |
| `check:architecture` | 229 file nguồn, không vòng import |
| `check:mcp` | Smoke đạt; 0 lỗi, 37 cảnh báo hiện có |
| `npm run build:frontend` | Thành công; cảnh báo chunk >500kB hiện có |
| `npm run test:integration` | 191 ca: 189 đạt, 0 lỗi, 2 bỏ qua theo `PD_AI_LIVE` |

Lượt tích hợp đầu có 191 ca: 188 đạt, 1 lỗi fixture âm thanh, 2 bỏ qua theo cờ
`PD_AI_LIVE`. Sau khi xác định môi trường ffmpeg, chạy lại riêng tệp chép lời
đạt 2/2; lượt toàn bộ sau sửa script được ghi ở dòng kết quả cuối phía trên.
Các ca tích hợp dùng `ProjectDesign2027_Test`, có guard kiểm tên database và
khởi tạo backend trên cổng riêng; không chạy chúng trên Dev.

Kiểm tra Chrome với API/SQL thật, phiên trình duyệt QA riêng:

- Đăng nhập đủ student/lecturer/expert/admin, giữ cổng quản trị riêng và quyền
  được cấp của tài khoản nhiều role. Overview, thông báo, dashboard và trạng thái
  AI trả 200; `/work-center` trả 403 với role không có quyền là hành vi đúng.
- 27 trang lấy từ menu thật của bốn vai trò ở 1440px và 390px: không uncaught
  JavaScript error, không HTTP 5xx; sau sửa không còn trang nào tràn ngang.
- Hồ sơ chuyên gia kiểm thêm 1366px/360px: input tải tệp nằm trong section,
  textarea giữ nội dung chưa lưu và nút lưu vẫn nhìn thấy/bấm được. Không gửi
  form hoặc tải tệp vào hồ sơ thật.
- Cảnh đăng nhập 3D ở chế độ chuyển động bình thường: render ready, tự kết thúc
  vào đúng trang sinh viên; trên 390px nút Bỏ qua vào workspace ngay. Canvas được
  dọn sau chuyển tiếp, không có lỗi JavaScript hoặc API 5xx.
- Mở/đóng chat từ cáo bằng API thật, giữ bản nháp qua đóng/mở, nhân vật vẫn nhìn
  thấy và nút đóng chat không bị cột phụ chặn ở 390px/360px.

Ảnh/log/script QA ở `output/playwright/runtime-audit-*`, được Git bỏ qua. Hai
ca Ollama live bị bỏ qua theo cấu hình không được tính là đã kiểm chứng nội dung
của mô hình qua bộ tích hợp; trạng thái sẵn sàng của dịch vụ đã được kiểm tra riêng.
