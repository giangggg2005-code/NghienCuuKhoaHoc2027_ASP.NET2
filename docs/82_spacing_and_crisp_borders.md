# 82 — Khoảng thở, đường viền và phân cấp giao diện

Ngày: 30/12/2026. Phạm vi: frontend React + TypeScript + CSS.

## Yêu cầu và triển khai

Đồng bộ các phần tử dùng chung giữa bốn vai trò, giữ tông đỏ–xanh UEF, ảnh nền
hiện có, routing, API, logic nghiệp vụ và toàn bộ nhân vật cáo. Không thêm
dependency, không sửa `backend-dotnet/`, không seed hoặc sửa cơ sở dữ liệu.
Các thay đổi khác đã có trong worktree được giữ nguyên.

Thang `--pd-space-*` có các mức 4/8/12/16/20/24/32/40/48/64/96px. Các alias
`--pd-s-*` giữ kích thước cũ để không đổi hình học lịch, sprite hoặc chuyển động.
Các token ngữ nghĩa chọn khoảng cách phù hợp với từng vùng:

| Vùng | Desktop | Mobile ≤600px |
| --- | --- | --- |
| Lề trang | 24–32px | 16px |
| Khoảng giữa các khối | 32px | 24px |
| Khoảng giữa thẻ | 24px | 16px |
| Đệm thẻ và hộp thoại | 24px | 16px |
| Khoảng trường form | 20px | 16px |
| Nhãn–ô nhập | 8px | 8px |
| Nhóm nút | 12px | 12px |
| Đệm cuối nội dung | 96px | 96px |

Viền panel sáng dùng token `#B8C8DF`, nền kính 88%, bóng mảnh nhuốm xanh;
chế độ tối có viền sáng nhẹ và bóng nội. Card lớn bo 16px, khối con 12px,
input/nút 10px. Tiêu đề card dùng 18px và màu navy theo theme. Header card,
vùng bộ lọc/hành động, đầu/cuối hộp thoại và các hàng bảng có đường phân cách.
Ô bảng có đệm 12×16px, header có viền đáy 2px; bảng rộng cuộn trong khung riêng.

Viền ô nhập cần tương phản ≥3:1, nên dùng navy 60% ở chế độ sáng thay cho ví dụ
28% chưa đạt yêu cầu trên nền sáng; chế độ tối dùng màu sáng 58%. Hover đậm hơn,
focus bàn phím có viền xanh UEF và vòng sáng; focus giữ đúng màu cả khi đang hover.
Checkbox/radio/range, vị trí sprite và hình học của lịch/tin nhắn không bị áp
padding của input văn bản.

Theo yêu cầu mới, ảnh campus hiện nhẹ qua các khe thẻ (opacity 0,16 sáng;
0,12 tối), không thêm blur/filter lên ảnh và không thay tài nguyên gốc.
Phần này thay quy tắc bỏ hoàn toàn ảnh nền workspace ở tài liệu 80.

## An toàn với nhân vật và khung nổi

- Chỉ thay padding, khoảng cách và đường viền của chat; giữ store/API, sprite,
  portal, di chuyển, trạng thái AI và menu nhân vật.
- Desktop ≥1280px khi mở chat nhỏ có lề phải riêng để tách nội dung khỏi panel.
  Mobile cho phép cuộn các liên kết cuối footer lên trên chat đang mở.
- Nút “Về đầu trang” đứng ngoài góc nghỉ của cáo; khi mở chat, nút chuyển lên
  trên panel để không đè nút Gửi.
- Không đặt transform lên tổ tiên của phần tử fixed. Bỏ backdrop-filter ở
  card tổ tiên có lịch phóng to hoặc khung AI fixed, vì filter cũng có thể tạo
  containing block. Đã đo lịch phóng to đúng toàn viewport 1440×900.
- Trang AI chính có khoảng hở thực tế 32/24px giữa tiêu đề, cảnh báo và khu
  chức năng; không chỉ khai báo gap trên phần tử block. Hai nút đổi chế độ
  được chia đều và cho chữ xuống dòng trên mobile. History/chat/Canvas có
  khung và khoảng đệm riêng; không đổi luồng gửi hoặc nguồn hội thoại.

## File nguồn

| File | Thay đổi |
| --- | --- |
| `frontend/src/styles/tokens.css` | Thang spacing, token ngữ nghĩa, viền/panel/control sáng–tối |
| `frontend/src/styles/layout-system.css` | Lớp bố cục dùng chung, card/form/filter/table/dialog/AI/footer và responsive |
| `frontend/src/styles/ui.css` | Import lớp bố cục, line-height nội dung 1,6 |
| `frontend/src/styles/uef-brand.css` | Ảnh nền nhẹ, dùng token panel, bỏ lề chat cứng được thay bằng lớp dùng chung |
| `frontend/src/features/auth/login-portal.css` | Dùng cùng spacing, viền và phân tách phần đăng nhập |
| `frontend/src/ui/Dialogs.tsx` | Chia header/body/actions; giữ modal native, callbacks và quản lý focus |

## Kiểm chứng

- `npm run check:frontend`: TypeScript không lỗi, **96/96 test đạt**.
- `npm run build:frontend`: thành công; Vite còn cảnh báo chunk Workspace
  lớn hơn 500kB, không phải lỗi build.
- `npm run check:architecture`: **222 file**, không vòng import.
- `npm run check:mcp`: smoke **11 tool, 2 prompt, 250 resource**; review
  **273 file, 0 lỗi, 34 cảnh báo heuristic** trên frontend hiện có.
- Chrome trên component React và router thật, với phản hồi API mô phỏng chỉ
  trong phiên QA, không thay HTML bằng màn dựng lại và không ghi SQL:
  - Tổng quan bốn vai trò tại 1440/1366/390/360px: 16 tổ hợp không tràn ngang;
    khoảng cách, đệm card và vùng an toàn cuối trang đúng token.
  - Danh mục học kỳ: bộ lọc tách hành động, bảng cuộn nội bộ trên mobile;
    padding ô 12×16px, header 2px và card 24/16px.
  - Form và modal ở 1440/390/360px: nhãn cách 8px, trạng thái disabled có viền
    nét đứt; header/body/footer rõ, Tab được giữ trong modal, Escape và trả
    focus hoạt động, nội dung đang soạn không mất khi hủy rời trang.
  - Mẫu input đo viền thực tế: **3,96:1 sáng**, **4,91:1 tối**; chữ tương ứng
    **15,05:1**, **15,60:1**. Đây là các mẫu đã đo, không phải audit toàn bộ
    mọi dữ liệu và trạng thái giao diện.
  - Chat nhỏ vừa dưới header ở 1440×900, 1366×768, 390×844, 360×780; gửi/nhận
    qua client hiện hành với API fixture, giữ bản nháp khi phóng to/thu gọn,
    chỉ một cáo. Menu cáo nằm trong viewport, reduced motion dừng chuyển động.
  - Footer cuối trang và nút lên đầu trang không bị chat che; lịch phóng to
    vẫn fixed đủ viewport và Escape trả bố cục cũ.
  - Đăng nhập/đăng ký ở bốn kích thước: không tràn ngang, dùng spacing chung;
    ảnh nền vẫn cuộn từ offset 0 tới −180px và tĩnh khi giảm chuyển động.
  - Trang AI chính: khoảng hở đo thực tế **32px desktop / 24px mobile**, nhãn
    8px, hai nút chuyển chế độ đều hiển thị đầy đủ, không tràn ngang. Ô nhập và
    nút Gửi bấm được ở 1440/390/360px; phản hồi fixture hiện đúng trong chat.
  - Không có JavaScript page error trong các kịch bản trên. Console của phiên
    QA có các lỗi kết nối Socket.IO bị chủ động chặn và xác thực được mô phỏng;
    không dùng kết quả này để nhận backend, Ollama hay kết nối mạng đã nghiệm thu.

Kịch bản và ảnh nằm trong `output/playwright/spacing-*` (được Git bỏ qua),
bao gồm `spacing-ai-hub-1440.png`, `spacing-ai-hub-360.png`,
`spacing-ai-composer-360.png`, `spacing-dialog-360.png`,
`spacing-footer-chat-360.png`, các log check/build/MCP. Số liệu và trạng thái
trong các ảnh QA là fixture kiểm tra bố cục, không phải dữ liệu vận hành.
