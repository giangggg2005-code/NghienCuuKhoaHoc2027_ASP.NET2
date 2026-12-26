# 64 — Chuyển backend sang ASP.NET Core / EF Core

Cập nhật **25/12/2026**, Asia/Saigon. Thay ADR-014 về phần backend theo [ADR-032](16_architecture_decision_records.md#adr-032--backend-aspnet-core-thay-nodejs).

## 1. Quyết định của chủ dự án

| Câu hỏi | Lựa chọn đã xác nhận |
|---|---|
| Stack backend | ASP.NET Core (.NET 10) + EF Core 10, SQL Server giữ nguyên |
| Frontend | Giữ ReactJS/Vite/TypeScript, không đổi hợp đồng API |
| Backend Node cũ | Xoá thư mục `backend/` sau khi bản .NET đạt bộ kiểm thử cũ |
| Thứ tự | Hoàn tất .NET trước, sau đó mới làm các chức năng AI |
| Nguồn AI | Mô hình chạy cục bộ qua Ollama; không gửi dữ liệu ra dịch vụ ngoài |

## 2. Cấu trúc

```text
backend-dotnet/
├─ ProjectDesign.slnx
├─ .env.example                 # chép thành .env (không commit)
├─ migrations/                  # 001–024, chuyển nguyên văn từ backend/migrations
├─ src/ProjectDesign.Api/       # một project, thư mục giữ đúng module cũ
│  ├─ Academics/ Auth/ Collaboration/ Experts/ Files/ Groups/
│  ├─ Jobs/ Notifications/ Platform/ Surveys/ Shared/ Lib/ Db/ Middleware/
│  ├─ Demo/ Scripts/            # CLI: db:*, admin:create, demo:*, mail:*
│  └─ Program.cs
└─ tests/
   ├─ ProjectDesign.Api.Tests/  # xUnit: parity thuật toán (trợ lý, cộng tác…)
   ├─ integration/              # 17 tệp kiểm thử hộp đen HTTP/Socket.IO
   └─ support/                  # khởi động ProjectDesign.Api.dll, cầu kiểm thử, client SQL
```

Quy ước port (kiểu dữ liệu giống JSON của Node, SQL chép nguyên văn, mini-zod, ProblemDetails) nằm trong [backend-dotnet/PORTING.md](../backend-dotnet/PORTING.md).

## 3. Tương thích được giữ

- Cùng schema SQL Server và bảng `schema_migrations` (checksum theo nội dung tệp, không đổi khi chuyển thư mục). Không sửa migration đã áp dụng.
- Cùng URL `/api/v1/...`, mã trạng thái, thân lỗi ProblemDetails, cookie phiên `pd.sid` lưu ở `dbo.sessions`, CSRF, hash scrypt, cổng 5080.
- Socket.IO v4 (polling + websocket) do C# phục vụ tại `/socket.io`, cùng phòng `user:`, `session:`, `group:`, `video:` và kiểm lại quyền khi phát sự kiện nhóm.
- Scheduler và mailer chỉ chạy khi DB bật và **không** phải `ProjectDesign2027_Test`; outbox, capture SMTP, giới hạn người nhận mẫu giữ như cũ.
- Header không phải ASCII được đọc theo Latin-1 như Node (lỗi CSRF trả 403, không 400).

## 4. Cải tiến có chủ đích so với bản Node

- Giao dịch SERIALIZABLE bị SQL Server chọn làm nạn nhân deadlock (lỗi 1205) được chạy lại tối đa 2 lần. Bản Node trả 500 ở hai yêu cầu đặt lại mật khẩu đồng thời; bản .NET trả đúng 200/422.
- Bảng Unicode (Diacritic, chữ hoa đặc biệt, dingbat Word) cho nhập danh sách ghi danh được sinh từ Node 24 / Unicode 16 và nhúng vào `Academics/EnrollmentImport.cs`.
- EF Core được ghim phiên bản `10.0.16`.

## 5. Lệnh

```powershell
npm.cmd run setup:backend        # dotnet restore + cài client kiểm thử
npm.cmd run db:setup             # db:configure, migrate Dev và Test
npm.cmd run admin:create         # hỏi email/mật khẩu, không có mặc định
npm.cmd run dev                  # dotnet watch (5080) + Vite (5173)
npm.cmd run build:backend
npm.cmd run check:backend        # build + xUnit
npm.cmd run test:integration     # build + 17 tệp hộp đen trên ProjectDesign2027_Test
```

CLI trực tiếp: `dotnet run --project backend-dotnet/src/ProjectDesign.Api --no-launch-profile -- <verb> [cờ]`, với verb `db:configure`, `db:migrate [--database TÊN]`, `admin:create`, `demo:seed`, `demo:accounts`, `demo:refresh-labels`, `mail:capture`, `mail:test`, `mail:configure`, `mail:verify`. Dữ liệu mẫu chỉ tạo khi được yêu cầu rõ; Dev cần `--allow-dev`; server không tự seed.

## 6. Kiểm thử hộp đen

`backend-dotnet/tests/support/app.js` thay `createApp().listen()` bằng tiến trình `ProjectDesign.Api.dll` trên cổng ngẫu nhiên. Các hàm nội bộ mà kiểm thử gọi trực tiếp (job hết hạn, nhắc việc, cảnh báo tiến độ, gửi thư, hash mật khẩu, seed mẫu…) chạy bằng bản .NET qua `POST /__test/invoke`. Endpoint này chỉ được đăng ký khi có `PD_TEST_BRIDGE_TOKEN` **và** database là `ProjectDesign2027_Test`; production không có.

Thay đổi so với bộ test Node gốc, không đổi điều kiện khẳng định:
- lời gọi hàm vốn đồng bộ được thêm `await` (đi qua HTTP);
- test lease hàng đợi thư dùng bảng tạm toàn cục `##…` vì driver tedious chạy mỗi lệnh trong `sp_executesql` nên bảng `#…` bị huỷ ngay (bản Node cũng lỗi ở môi trường SQL auth).

## 7. Kết quả kiểm chứng 25/12/2026

| Kiểm tra | Kết quả |
|---|---|
| Bộ 17 tệp/156 test của Node chạy với backend Node trên máy này | 152/156 (3 test đặt lại đồng thời trả 500, 1 test bảng tạm) |
| Cùng bộ test chạy với backend .NET (lần đầu) | 152/156 |
| **Lần chạy cuối**: 17 tệp đã chuyển + 6 tệp AI (`npm run test:integration`, tuần tự, DB Test) | **181/183 qua, 0 lỗi**, 2 bỏ qua (thử Ollama thật, chỉ chạy khi `PD_AI_LIVE=true`) |
| xUnit `ProjectDesign.Api.Tests` (gồm parity Node, AI, định dạng tệp) | 149/149 |
| Build solution | 0 lỗi, 0 cảnh báo |
| Frontend: `tsc --noEmit`, `npm test`, `vite build`, `check:architecture` | sạch, 48/48, thành công, 158 tệp không vòng import |

Các sửa lỗi để đạt kết quả cuối: bảng Unicode/dingbat của bộ đọc danh sách ghi danh; thử lại giao dịch khi SQL Server chọn làm nạn nhân deadlock (1205, tối đa 2 lần); cầu kiểm thử dùng chung một lần `listen`; origin Socket.IO gộp vào CORS; cầu tự bật tiến trình .NET phụ khi test gọi `seedDemo` trước khi khởi động app.

**Đã xoá backend Node (25/12/2026)** sau khi đạt kết quả trên: thư mục `backend/` và `backend-dotnet/tests/blackbox/` (cầu chạy bộ test ngay trong `backend/`). Migration và CLI đã chuyển vào `backend-dotnet`. Mã Node vẫn còn trong lịch sử Git nếu cần đối chiếu.

Chưa nghiệm thu: gửi Gmail thật, TURN/video qua Internet, tải/restore production, UAT người dùng.
