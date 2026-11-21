# 37 — Chính sách bảo mật, tài khoản chuẩn và khôi phục mật khẩu

**Gmail theo dự án mẫu 21/11/2026:** Đã có form cấu hình, verify/gửi thử, HTML, lịch sử và chính sách email mẫu được phép; schema đến 014. Hiện kiểm chứng bằng SMTP cục bộ. [Hướng dẫn hiện hành](38_gmail_from_shopping_reference.md).

Ngày 21/11/2026. [IMPLEMENTED] Theo hai file Word và yêu cầu mới của chủ dự án. Giữ ReactJS/Vite + Node.js/Express + SQL Server; bốn role và quyền học thuật theo [30](30_role_workflows_implementation.md), URL theo [36](36_role_based_web_routes.md).

## Nguồn và cách điều chỉnh

- Chính sách bảo mật mẫu 1 .docx, bản MISA 15/06/2026; SHA-256: 9e86a70e2afa196103ede11c6e7fe20b91bd89113ab433f467711a4a0f69ab16.
- Danh_sach_Email_Tieu_chuan_Theo_Vai_tro.docx; SHA-256: 42e44e17e1fb87390a37dbaf1dad6607fdc77fe76b25988d65241d2c25d2f8df. Chính tài liệu xác định danh sách là dữ liệu mẫu, không xác nhận quyền sở hữu các hộp thư.
- Chủ dự án chọn SMTP thử nghiệm trước, chỉ định hunght23@uef.edu.vn và sanlb24@uef.edu.vn làm địa chỉ nhận kiểm thử. Không có bằng chứng giao thư vào hộp thư UEF/Gmail thật.

Bản chính sách mới ở [shared/privacy-policy.js](../shared/privacy-policy.js) và màn công khai /project-design/cong-khai/chinh-sach-bao-mat. Giữ ý tưởng thông báo về dữ liệu/mục đích/quyền/bảo vệ/lưu trữ; viết lại theo tài khoản, học vụ, nhóm, khảo sát, chuyên gia, video và minh chứng của đề tài. Bỏ điều khoản sản phẩm thương mại, tiếp thị, giỏ hàng, CCTV, thanh toán, công ty liên kết và các miễn trừ trách nhiệm do lỗi hạ tầng. Không dùng tên/địa chỉ DPO của MISA làm đầu mối dự án hoặc nhận là chính sách UEF ban hành.

Tham khảo [Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15](https://vanban.chinhphu.vn/?pageid=27160&docid=214590), có hiệu lực 01/01/2026 theo cổng văn bản Chính phủ. Chính sách mô tả bản dự án nghiên cứu và các điều kiện vận hành cần xác định; không nhận là đã nghiệm thu tuân thủ production. Không đặt thời hạn lưu học vụ thay nhà trường, không nhận có chức năng xóa tự động toàn bộ điểm/hồ sơ.

## Chính sách trong giao diện

Trang có mục lục, 12 phần và phiên bản 2026-11-21; đọc được khi chưa đăng nhập, trên desktop/mobile. Có liên kết ở đăng nhập, đăng ký, hồ sơ và màn bắt buộc đổi mật khẩu. Đăng ký yêu cầu checkbox chủ động cùng privacyVersion/ privacyAccepted tại API; ghi privacy_acceptances trong cùng transaction tạo tài khoản. Không tự ghi sự đồng ý cho tài khoản đã có. Khảo sát và ghi hình vẫn có ngữ cảnh/đồng ý riêng; checkbox đăng ký không thay thế đồng ý cho mọi mục đích.

Privacy giữ anonymous aggregate-only, không nối danh tính với response/receipt; không tự mở quyền admin với chat/góp ý riêng. Email thông báo dùng tiêu đề và link cần đăng nhập, không nhúng toàn bộ dữ liệu học vụ. Mật khẩu ứng dụng không phải mật khẩu hộp thư Gmail/UEF.

## Danh sách tài khoản mẫu

[Danh sách source](../backend/demo/standard-accounts.js) có đúng 6 admin, 10 lecturer và 12 student theo Word. Giữ ba hồ sơ chuyên gia minh họa bằng cách cấp thêm expert cho ba tài khoản giảng viên đã ánh xạ; expert vẫn là quyền admin cấp, không phát sinh role mới.

[CLI nhập](../backend/scripts/import-standard-accounts.js) chỉ Dev/Test được chỉ rõ; Dev cần --allow-dev, từ chối production. Chuẩn hóa tài khoản mẫu đã biết, giữ ID/tham chiếu nhóm, chat, nhiệm vụ, báo cáo, phản hồi và điểm; thêm tài khoản còn thiếu. Huỳnh Trung Hưng kế thừa tài khoản trưởng nhóm, Lý Bội San kế thừa sinh viên. Trưởng nhóm là membership, không phải role SQL. Giữ tài khoản tạm khóa để thử ngoại lệ; không tự mở khóa hoặc ghi đè tài khoản ngoài bộ mẫu.

~~~powershell
npm.cmd run demo:accounts -- --database ProjectDesign2027_Dev --allow-dev
~~~

Cần bộ demo có trước theo README. CLI không chạy khi server khởi động. Mật khẩu mẫu ban đầu riêng theo từng tài khoản, dễ nhớ và đạt tối thiểu 6 ký tự/chữ hoa/ký tự đặc biệt; chỉ dùng cho bộ mẫu. Đặt lại trên web luôn dùng ngẫu nhiên, không trở về công thức mẫu.

Thông tin xem thử nằm trong **backend/storage/standard-accounts.json** và **backend/storage/Tai_khoan_mau_ProjectDesign.md**, đều bị Git ignore. File demo-accounts.json cục bộ cũng được cập nhật danh tính và giữ resource IDs. Có bản sao riêng các tài khoản trước nhập ở storage/account-import-before-standard.json. Không đưa password mẫu, token, .env, capture email hoặc hash tài khoản vào tài liệu/source công khai.

Chạy lại không đổi mật khẩu đã được thay qua web. Credential version giúp file xuất không nhận mật khẩu cũ là mật khẩu hiện tại. Dữ liệu vẫn có nhãn mẫu qua is_sample, ngay cả khi email dùng gmail.com hoặc uef.edu.vn; không suy dữ liệu thật từ hậu tố email. Không áp mẫu định danh này thành điều kiện cứng cho mọi tài khoản mới.

## Luồng mật khẩu

| Nơi bắt đầu | Xử lý |
|---|---|
| Đăng nhập / hồ sơ: Quên mật khẩu | Nhập email, trả thông báo chung; không tiết lộ có tài khoản, không đổi mật khẩu chỉ vì biết email |
| Email xác minh | Link canonical có token 256 bit trong fragment, hết hạn 30 phút và chỉ dùng một lần; chặn brute force/CSRF, giới hạn gửi lại theo tài khoản |
| Xác nhận đặt lại | Transaction tạo mật khẩu tạm ngẫu nhiên riêng, băm trước lưu; thu hồi các phiên và link cũ; hiển thị mật khẩu tạm một lần, mặc định che và có nút sao chép |
| Đăng nhập bằng mật khẩu tạm | Chỉ vào màn đổi mật khẩu; API nghiệp vụ và Socket bị chặn tới khi đổi thành công |
| Hồ sơ: Đổi mật khẩu | Xác thực mật khẩu hiện tại, kiểm ràng buộc/khác mật khẩu cũ, thu hồi phiên cũ rồi tạo phiên hiện tại mới |
| Admin: chi tiết tài khoản mọi nhóm | Xác nhận mật khẩu admin, lý do, credentialVersion; sinh mật khẩu tạm, thu hồi phiên. Giữ trạng thái khóa và role; không xem mật khẩu cũ |

Tham khảo [OWASP Forgot Password](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). Quyết định mật khẩu tạm ngẫu nhiên/bắt buộc đổi là triển khai theo yêu cầu chủ dự án. Không có mật khẩu mặc định dùng chung. Reset hết hạn/dùng lại hoặc tranh chấp cùng token không đổi mật khẩu lần hai. Audit không ghi password hoặc token.

## API và schema

| Endpoint | Hợp đồng chính |
|---|---|
| POST /api/v1/auth/register | Thêm privacyVersion đúng bản và privacyAccepted=true; thiếu/từ chối/bản cũ trả 422 |
| POST /api/v1/auth/password/forgot | email; 202 chung cho mọi tình trạng hợp lệ về định dạng |
| POST /api/v1/auth/password/reset | token; 200 temporaryPassword + mustChangePassword=true, Cache-Control no-store; token sai/hết hạn/dùng lại trả 422 |
| POST /api/v1/auth/password/change | currentPassword, newPassword; cookie/CSRF, ràng buộc cũ; trả user và CSRF phiên mới |
| POST /api/v1/admin/users/:id/password/reset | admin + cookie/CSRF; version, administratorPassword, reason; trả mật khẩu tạm một lần |
| GET /api/v1/auth/me; chi tiết admin | Thêm mustChangePassword, credentialVersion; tài khoản quản trị có isSample |
| GET /api/v1/academic/admin/mail-status | Thêm mode=capture hoặc smtp; configured không đồng nghĩa thư đã vào inbox |

Migration [013](../backend/migrations/013_account_security.sql) thêm is_sample, must_change_password, credential_version vào users; password_resets lưu hash token/hạn/dấu sử dụng; privacy_acceptances; kind/reset_id/payload_encrypted ở email_outbox. 001–012 không sửa. Phiên cũ generation 0 tương thích tới khi đổi/reset; generation tăng chặn cả trường hợp phiên cũ bị ghi lại sau thu hồi. Realtime kiểm generation và trạng thái phải đổi mật khẩu.

Token DB dùng SHA-256; payload cần gửi thư được mã hóa AES-256-GCM bằng khóa HKDF tách mục đích từ SESSION_SECRET, xóa payload sau gửi. Không lưu token rõ trong outbox hoặc log. Mật khẩu dùng scrypt như nền hiện hành. Referrer no-referrer trên HTML, token link ở fragment không vào đường dẫn request server; xóa khỏi URL khi dùng xong.

## Thông báo thật và SMTP thử nghiệm

Thông báo trong web là bản ghi SQL theo đúng người nhận; quản trị/reset/đổi mật khẩu tạo thông báo an ninh. SMTP thật đã có TLS, hàng đợi, lease, retry và trạng thái; cần cấu hình SMTP_USER/SMTP_PASS cục bộ. Không nhận đã gửi Gmail thật khi thiếu cấu hình hoặc chỉ test SMTP.

Chế độ được chọn cho máy hiện tại là **SMTP_MODE=capture**, listener 127.0.0.1:1025. Không dùng thông tin Gmail thật, không gửi ra Internet. Thư MIME lưu ở backend/storage/mail-capture/*.eml, không public qua Vite hoặc API. Production từ chối chế độ capture.

~~~powershell
# Terminal riêng để nhận SMTP local
npm.cmd run mail:capture
# Gửi thử chỉ tới các đích đã được chủ dự án cho phép
npm.cmd run mail:test -- --to hunght23@uef.edu.vn --to sanlb24@uef.edu.vn
~~~

Đã kiểm tra hai MIME có đúng To và link đăng nhập canonical. SMTP local chấp nhận không chứng minh giao tới hộp thư UEF/Gmail. Test khôi phục giao diện còn kiểm thư xác minh qua cùng SMTP local. Tài khoản mẫu không được gửi SMTP thật; trong capture có thể tạo link khôi phục để xem thử. Thông báo học vụ mẫu trong web vẫn hoạt động, không tự gửi hàng loạt ra email mẫu.

Khi muốn SMTP thật: chuyển SMTP_MODE=smtp, cấu hình .env bằng tài khoản gửi/mật khẩu ứng dụng, khởi động lại backend; chỉ thử với đích được cho phép và xác minh inbox riêng. Lệnh mail:test cần --allow-real cho việc thử gửi Internet đã được ủy quyền. Không gửi credential trong chat hoặc source.

## Kiểm chứng

Build/typecheck, 23 test frontend, 24 test backend và bộ 84 test SQL/HTTP/Socket đạt. Tám test tích hợp mới bao gồm consent, recovery, token/ciphertext, chống replay/concurrent reset, thu hồi phiên, bắt đổi, admin/version/khóa và import idempotent. Có kiểm bổ sung recovery mẫu chỉ qua capture.

Playwright local desktop/mobile kiểm policy đọc không cần login; checkbox đăng ký; bộ đổi mật khẩu ẩn/hiện; quên → email xác minh → reset → copy một lần → login mật khẩu tạm → bắt đổi → vào đúng role; lỗi xác nhận không khớp; admin đặt lại và trạng thái sau đóng. Không phát hiện page error/API 500 trong các luồng đã kiểm.

MCP smoke đạt 11 tool, 2 prompt, 98 resource; review 88 file: 0 lỗi/0 cảnh báo. Đã kiểm chứng đăng nhập mật khẩu mới của 28 tài khoản trong SQL Dev, giữ đủ 14 ID mẫu cũ và mở lại bốn role/nhóm/chat trên trình duyệt. Artifact/credential/capture ở thư mục ignored; diff/link/JSON/secrets được kiểm trước commit. Đây là bằng chứng local, chưa phải production/SSO/Gmail thật.
