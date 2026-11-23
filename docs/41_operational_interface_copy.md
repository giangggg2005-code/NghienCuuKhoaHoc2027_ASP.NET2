# 41 — Giao diện vận hành và câu chữ tự nhiên

Cập nhật 23/11/2026 theo yêu cầu chủ dự án: giao diện sử dụng như đang thực hiện dự án, không mang banner hoặc lời nhắc “dữ liệu mẫu”, “demo”, “xem thử”. Yêu cầu mới thay hướng dẫn giao diện cũ bắt hiện nhãn đó trong workspace.

- Workspace và màn tài khoản bỏ banner/ghi chú phân loại tài khoản. Đăng nhập dẫn thẳng tới hệ thống; bỏ lối vào thư viện khỏi luồng đăng nhập.
- shared/presentation.js làm sạch tiền tố kỹ thuật trong các trường văn bản hiển thị: tên nhóm/nhiệm vụ/đề tài, lời nhắc, nội dung hồ sơ, câu hỏi/phản hồi. Bỏ các đoạn giới thiệu chỉ dùng để hướng dẫn xem giao diện. Các thuật ngữ nghiệp vụ như “biểu mẫu”, “lấy mẫu”, “nguyên mẫu” vẫn giữ nguyên.
- API adapter và sự kiện tin nhắn dùng cùng bộ trình bày, giữ cách hiển thị nhất quán sau tải lại, tìm kiếm và realtime. Không sửa database, bản báo cáo bất biến, audit, nội dung tệp đính kèm hay thông tin đăng nhập để thực hiện yêu cầu này. ID, mã, email, quyền, version, trạng thái, ngày và số liệu giữ nguyên; không bịa thông tin người dùng hoặc điểm.
- Các cờ is_sample/isDemo vẫn là dữ liệu kỹ thuật, tiếp tục bảo vệ email, giới hạn khôi phục và phân biệt nguồn dữ liệu; không chuyển thành quyền gửi thư thật. Kênh capture được gọi “Lưu thư nội bộ”, vẫn báo thư chưa chuyển đến hộp thư. Trạng thái rỗng, chưa cấu hình, lỗi, chưa lưu và xác nhận dữ liệu luôn phản ánh thực tế.
- AI dùng câu chữ hướng vào công việc: kiểm tra đề xuất, chỉnh các bước và xác nhận. Điểm phân loại/tên mô hình không đặt ở luồng tác nghiệp chính. Cơ chế AI cục bộ, giới hạn và yêu cầu người duyệt không đổi.
- Thư viện giao diện tách riêng, gọi là “Giao diện tham khảo”; thao tác chưa ghi vào SQL vẫn báo chưa lưu vào hồ sơ. Không đổi thao tác mô phỏng thành thông báo đã lưu thật.

Kiểm chứng ngày 23/11/2026:

- Build React/Node/MCP và typecheck đạt; frontend 26/26, backend unit 34/34. Ba test mới kiểm tra tiền tố/thuật ngữ, tên lĩnh vực/tên người, thông báo có tiền tố nhúng, bất biến identity/credential/role/phiên bản/kênh và nested answers.
- Integration SQL Server Test 113/113; kiểm tra lại riêng luồng khôi phục tài khoản 8/8 sau khi đổi câu thông báo. Sửa giả định phụ thuộc ngày trong test dữ liệu: đầu thứ Hai có thể không có nhiệm vụ quá hạn, vì vậy đối chiếu số đếm API với hạn chót đã lưu thay vì bắt buộc số quá hạn lớn hơn 0. Không đổi logic nghiệp vụ hoặc dữ liệu Dev.
- MCP smoke: 11 tool, 2 prompt, 107 resource; review 95 file, 0 lỗi, 0 cảnh báo.
- Playwright kiểm tra 18 màn chính của bốn vai trò, 8 màn hồ sơ/thông báo và 4 màn chi tiết sinh viên (nhiệm vụ, nhóm, khảo sát, yêu cầu góp ý); không còn các nhãn xem thử trong nội dung hiển thị được kiểm tra. Đã xem ảnh tổng quan/chat desktop và kiểm tra khung nhập tin nhắn nằm trong viewport mobile 390×844.
- Diff, UTF-8, mẫu dữ liệu nhạy cảm và 696 liên kết tài liệu đều đạt. Artifact kiểm thử, storage, dependency, build output và cấu hình cá nhân không đưa vào commit.

Giữ ReactJS + Node.js; không seed Dev hoặc gửi Gmail thật cho tác vụ này.
