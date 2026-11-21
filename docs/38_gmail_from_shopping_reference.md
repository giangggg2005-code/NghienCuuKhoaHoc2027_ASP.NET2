# 38 — Gửi Gmail theo mẫu Online Shopping Web

Ngày 21/11/2026. [IMPLEMENTED] Theo yêu cầu tham khảo ZIP Online Shopping Web của chủ dự án. Giữ ReactJS/Vite + Node.js/Express + SQL Server, [URL theo role](36_role_based_web_routes.md), [chính sách và tài khoản](37_privacy_accounts_and_password_recovery.md).

## Những phần tham khảo và điều chỉnh

Đã đọc trực tiếp trong ZIP: helper/OrderMail.cs, phần Gmail của Controllers/AdminController.cs và views/home/layout/admin/Settings.cshtml, cấu trúc Web.config và App_Data/mail.settings. Helper khớp bản tham khảo đã dùng ở docs/32, SHA-256 nội dung UTF-8: a743b8f1ee9f1b828d90bf7685776eb004fabad240aa433c10ab7ba1b33859c1.

| Ý tưởng mẫu | Áp dụng vào Project Design |
|---|---|
| Gmail dùng để gửi, mật khẩu ứng dụng, lưu cấu hình | Form quản trị; mật khẩu chỉ nhập mới, để trống giữ giá trị đã có; đổi tài khoản gửi cần mật khẩu mới |
| Gmail SMTP 587, SSL/TLS | Nodemailer dùng smtp.gmail.com:587 với STARTTLS, kiểm chứng chỉ và TLS từ 1.2 |
| Nút gửi thử và phản hồi lỗi rõ | Kiểm tra kết nối riêng, gửi một thư thử tới địa chỉ được nhập; phân biệt capture/SMTP và chấp nhận thư/inbox |
| Gửi đến email của tài khoản liên quan | Thông báo và khôi phục theo user, không gửi tới email người gửi thay cho người nhận |
| Email HTML theo từng phần, UTF-8 | Header, lời chào, nội dung, nút mở ứng dụng, lưu ý và footer; kèm plain text; escape dữ liệu |
| Loại email mẫu không gửi được | Chặn tên miền reserved/test; roster Word vẫn là mẫu dù có hậu tố Gmail/UEF, chỉ được gửi thật khi có trong danh sách được phép |
| Cấu hình lưu cục bộ của mẫu | Lưu cấu hình đã mã hóa trong SQL; chỉ admin được đọc metadata/sửa, reauthenticate và version khi lưu |

Không chuyển backend sang C#/.NET, không đưa đơn hàng/thanh toán/sản phẩm vào email học vụ. Lịch sử quản trị chỉ có loại thư, người nhận, kênh, trạng thái và lỗi an toàn; không mở nội dung góp ý, điểm hoặc reset token cho admin.

Nguồn kỹ thuật chính thức: [Google Gmail SMTP/STARTTLS](https://developers.google.com/workspace/gmail/imap/imap-smtp), [Google App Passwords](https://support.google.com/accounts/answer/185833), [Nodemailer SMTP verify](https://nodemailer.com/smtp). Verify chỉ kiểm DNS/kết nối/xác thực, không xác nhận thư đã được chấp nhận hoặc vào inbox. Một lần sendMail còn phải có người nhận trong accepted; lỗi không dùng raw SMTP response chứa dữ liệu riêng.

## Cách dùng giao diện

Mở /project-design/quan-tri-vien/quan-tri-hoc-vu/email sau khi đăng nhập admin. Các phần gồm tóm tắt trạng thái, tài khoản Gmail gửi thư, công cụ kiểm tra/gửi thử, hàng đợi và lịch sử có bộ lọc đóng mặc định. Trường tùy chọn ở Cấu hình thêm; đóng phần này vẫn giữ giá trị và nội dung đã chỉnh.

1. Nhập Gmail dùng để gửi, tên hiển thị và mật khẩu ứng dụng 16 ký tự; chấp nhận dấu cách khi dán từng nhóm. Tài khoản gửi có thể khác các tài khoản người nhận trong hệ thống.
2. Chọn có bật xử lý hàng đợi tự động hay không. Khi tạm dừng, vẫn kiểm tra kết nối và gửi thử được; thư tự động chờ tới khi bật lại.
3. Nhập mật khẩu quản trị hiện tại để lưu. Không hiển thị hoặc trả lại mật khẩu SMTP đã lưu. Để trống giữ mật khẩu cũ nếu không đổi Gmail gửi.
4. Kiểm tra kết nối. Với Gmail, thao tác này xác thực SMTP nhưng chưa gửi thư. Kết quả lỗi giải thích đăng nhập Google, mạng/TLS hoặc địa chỉ bị từ chối; không hiển thị credential/raw SMTP response.
5. Nhập email nhận và bấm Gửi thư thử, xác nhận một lần. Gmail SMTP chấp nhận vẫn cần kiểm tra hộp thư đến/thư rác riêng. Capture chỉ là bản MIME cục bộ.
6. Khi sẵn sàng, bật xử lý hàng đợi để gửi thông báo/khôi phục theo cấu hình đã lưu. Worker đọc thay đổi lúc chạy; không cần khởi động lại backend sau mỗi lần lưu.

Cấu hình thêm có địa chỉ web dùng trong thư (HTTPS hoặc localhost), kênh SMTP/capture và danh sách email mẫu đã được phép gửi thật. Danh sách này không chứng minh kỹ thuật rằng mailbox tồn tại; đơn vị quản trị phải có sự cho phép của chủ tài khoản. Không tự gửi tới toàn bộ roster Word. Trước đây chủ dự án chỉ định hunght23@uef.edu.vn và sanlb24@uef.edu.vn cho thử nghiệm; phiên này vẫn chỉ thực thi SMTP cục bộ.

## API, dữ liệu và mã nguồn

| API quản trị | Hợp đồng |
|---|---|
| GET /api/v1/academic/admin/mail/settings | Metadata an toàn: mode, enabled, user, senderName, hasPassword, version, publicOrigin, sampleRecipients và kết quả verify; không trả password/ciphertext |
| PATCH /api/v1/academic/admin/mail/settings | mode/enabled/user/senderName/appPassword/publicOrigin/sampleRecipients/version/administratorPassword; cookie/CSRF, rate limit, admin và version |
| POST /api/v1/academic/admin/mail/verify | Kết quả verified, mode, checkedAt, thông điệp an toàn; không gửi thư |
| POST /api/v1/academic/admin/mail/test | to; trả sent/mode/to và actualInboxVerified=false; nhận thư vào inbox phải xác minh riêng |
| GET /api/v1/academic/admin/mail/history | mode/status/page/pageSize; lọc trước paging; không trả body, subject học vụ riêng hoặc reset payload |
| GET /api/v1/academic/admin/mail-status | Giữ counts hiện hành, bổ sung metadata cấu hình thật đang dùng |

Migration [014](../backend/migrations/014_gmail_settings.sql) thêm mail_settings (singleton version), mail_test_logs và metadata gửi vào email_outbox. Không sửa 001–013. Password được mã hóa AES-256-GCM, khóa HKDF tách mục đích từ SESSION_SECRET; audit không ghi password. Cấu hình SQL ưu tiên hơn .env; .env giữ làm cấu hình ban đầu. Nguồn chính: [settings](../backend/src/notifications/settings.js), [worker](../backend/src/notifications/mail.js), [transport](../backend/src/notifications/transport.js), [template](../backend/src/notifications/template.js), [React](../frontend/src/workspace/mail-settings.tsx).

Thông báo/khôi phục mẫu chỉ được đưa vào hàng đợi gửi thật khi email có trong danh sách được phép; worker kiểm lại trạng thái account, domain và danh sách trước khi gửi. Không dựa vào client để cấp quyền nhận thư. Token khôi phục vẫn mã hóa, dùng một lần và hết hạn; không đưa password ứng dụng người dùng vào email.

Thư capture và SMTP có metadata kênh riêng. Bản ghi cũ chưa có kênh được hiện Chưa ghi nhận, không suy là Gmail đã gửi. Lỗi xác thực/địa chỉ không hợp lệ là thất bại cần xử lý; lỗi mạng tạm thời còn retry với backoff/lease. SMTP receipt chỉ là bằng chứng máy chủ chấp nhận, không phải bằng chứng inbox.

## CLI và vận hành

~~~powershell
# Dùng giá trị SMTP_USER/SMTP_PASS đã được cấu hình riêng; mặc định dừng hàng đợi
npm.cmd run mail:configure
# Chỉ kiểm tra kết nối/xác thực, không gửi thư
npm.cmd run mail:verify
# Giữ thử nghiệm cục bộ kể cả khi đã lưu cấu hình Gmail
npm.cmd run mail:test -- --capture --to hunght23@uef.edu.vn --to sanlb24@uef.edu.vn
~~~

mail:configure --stdin hỗ trợ đầu vào JSON qua stdin cho cấu hình cục bộ đã được cho phép, không đưa password vào command line hoặc log. Ngoài Dev/Test hoặc production dùng giao diện admin. Gửi Internet bằng CLI còn cần --allow-real và đích được ủy quyền. Không lưu/copy ZIP, mail.settings, credential, capture hoặc thư thật lên GitHub.

## Kiểm chứng và giới hạn hiện tại

Build/typecheck, 23 test frontend, 29 test backend, 92 test tích hợp SQL/HTTP/SMTP/Socket đạt. Tám test Gmail mới kiểm admin/reauth/CSRF, ciphertext/DTO/audit, giữ mật khẩu và version, verify không gửi, hai người nhận/MIME UTF-8, lỗi recipient, lịch sử không lộ học vụ, allowlist mẫu và concurrent edit. SMTP test dùng listener loopback riêng, không kết nối Gmail thật.

MCP smoke đạt 11 tool, 2 prompt, 99 resource; review 89 file, 0 lỗi/0 cảnh báo.

Playwright desktop/mobile kiểm form lưu không cần mở phần tùy chọn, giữ URL/mật khẩu cũ, mật khẩu sai định dạng, trạng thái sau verify, gửi thử hai địa chỉ đã chỉ định qua capture, lịch sử/bộ lọc và tràn ngang. Không ghi nhận page error/API 500 trong các luồng đó.

Hiện môi trường Dev vẫn dùng SMTP capture; chưa nhập hoặc sử dụng credential trong ZIP, chưa xác thực Google hoặc gửi email Internet ở đợt này. Năng lực cấu hình/Gmail/HTML/diagnostic đã triển khai; SMTP Google và inbox thật cần được thực thi/xác minh riêng với phạm vi ủy quyền rõ ràng. Credential của mẫu không phải bằng chứng tự được phép dùng cho dịch vụ thật.
