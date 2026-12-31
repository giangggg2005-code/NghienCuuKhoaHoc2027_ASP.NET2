# 84 — Gom điều hướng phụ vào menu ba chấm theo ngữ cảnh

Ngày: 30/12/2026. Yêu cầu mới: các thanh mục con của nhóm, AI và các phân hệ
khác nằm trong nút ba chấm trên Header; mở màn hình khác phải tự mở menu phụ.
Quy tắc này thay phần bố trí tab cục bộ trong nội dung ở tài liệu 49 đối với
các nhóm điều hướng được chuyển dưới đây. Stack, token, URL, API và quyền giữ nguyên.

## Hành vi

- Một nút ⋮ ở cuối Header, không tăng chiều rộng theo tên mục đang chọn.
  Các nhóm điều hướng có tiêu đề riêng và đánh dấu mục hiện hành.
- Menu tự mở khi vào màn hình có điều hướng phụ hoặc chọn một mục khác,
  kể cả đã đóng menu ở màn hình trước. Không dùng tùy chọn đóng toàn phiên cũ.
  Chọn lại mục hiện tại có thể thu menu. Thay bộ lọc dữ liệu không tự bật menu.
- Escape, click ra ngoài hoặc nút ba chấm đóng menu. ArrowUp/Down, Home/End
  di chuyển qua các mục; Escape trả focus về nút mở. Tự mở do điều hướng
  không lấy focus khỏi trường nhập đang sử dụng.
- Menu cuộn bên trong, giới hạn theo chiều rộng và chiều cao còn lại dưới
  Header; nút ⋮ vẫn có icon trên mobile. Giữ chế độ giảm chuyển động.
- Trang không có mục con tự ẩn nút, không để lại các mục của trang trước.

## Các vùng đã chuyển

- Không gian nhóm: Thành viên, Trò chuyện, Bình chọn, Nhiệm vụ, Hồ sơ hoạt động.
  Giữ đúng điều kiện thành viên, hoạt động được bật và trạng thái nhóm của các
  liên kết cũ; không thêm quyền hoặc mở API mới.
- AI theo nhóm: hai chế độ AI, danh mục chức năng, Hỏi đáp/Kho tài liệu/Cấu hình
  lớp theo vai trò, mục điều phối, nguồn đề tài và các phần kết quả báo cáo/slide.
  Bỏ cột chức năng AI bên trái, phần nội dung sử dụng toàn chiều rộng còn lại.
- AI tổng hợp: Báo cáo/Phỏng vấn/Nhiệm vụ/Khối lượng, các góc nhìn bằng chứng.
  Chuyển chế độ vẫn mang theo nhóm làm ngữ cảnh; giữ callbacks và query hiện có.
- Quản trị học vụ, phương thức ghi danh, quản trị hệ thống, nhóm tài khoản,
  các mục giám sát và chuyển hộp yêu cầu chuyên gia. Bỏ cụm thẻ chọn phương thức
  ghi danh trùng với các mục đã đưa lên Header.
- Các trang dùng ModuleSections tiếp tục đi qua Header và giữ panel đã ghé
  để không mất bản nháp khi đổi mục.

## Cơ chế dùng chung

SecondaryMenuProvider nhận nhiều nhóm thay vì một đăng ký bị ghi đè. Mỗi
instance có ID riêng; callback ref cập nhật ngữ cảnh/bộ lọc mà không đăng ký lại
trên từng render. Đăng ký có pathname, chỉ nhóm của màn hình hiện tại được hiển thị.
Nhóm cùng mức được sắp ổn định để cập nhật số đếm không làm bật lại menu.

SecondaryNavigation là nguồn khai báo cho các liên kết/nút điều hướng cũ.
SegmentedTabs có tùy chọn navigation cho các mục chuyển lên Header. Ngoài
provider vẫn có điều hướng tại chỗ làm phương án dự phòng.

SecondaryMenuScope chỉ cho panel đang hiển thị đưa mục lên Header; panel đã
ghé nhưng đang ẩn vẫn giữ nội dung và state. Không đặt transform/filter lên
tổ tiên của khung fixed, không đổi sprite, chuyển động hoặc luồng chat của cáo.

## File TSX/CSS cập nhật

| Nhóm | File trong frontend/src |
| --- | --- |
| Component dùng chung | `ui/SecondaryMenu.tsx`, `ui/Basics.tsx`, `ui/index.ts`, `workspace/module-sections.tsx` |
| Header/responsive | `styles/shell.css`, `styles/uef-brand.css` |
| Nhóm và chuyên gia | `workspace/groups.tsx`, `workspace/experts.tsx` |
| Quản trị | `workspace/academic-admin.tsx`, `workspace/admin.tsx`, `workspace/account-management.tsx`, `workspace/admin-monitoring.tsx` |
| AI tổng hợp | `workspace/ai-assistant-hub.tsx`, `workspace/ai-workspace.tsx`, `workspace/ai-interview-panel.tsx` |
| AI theo nhóm | `features/ai/AiWorkspace.tsx`, `features/ai/panels/ContextAssistantPanel.tsx`, `PollCoordinatorPanel.tsx`, `TopicAdvisorPanel.tsx` |
| Kết quả AI | `features/ai/report-review/ReportReviewResultView.tsx`, `features/ai/slide-review/SlideReviewResultView.tsx` |

Không sửa backend, dependency, URL mapping hoặc logic nghiệp vụ; không ghi dữ liệu Dev.

## Kiểm chứng

- TypeScript đạt, `npm run check:frontend`: **96/96 test**.
- `npm run build:frontend`: thành công; còn cảnh báo chunk Workspace >500kB.
- `npm run check:architecture`: **222 file**, không vòng import.
- MCP: smoke **11 tool / 2 prompt / 250 resource**, review **273 file,
  0 lỗi / 34 cảnh báo heuristic** hiện có.
- **66 kiểm tra Chrome** với React/router thật và phản hồi API QA trong trình
  duyệt, không thay HTML bằng màn dựng lại và không ghi database:
  - 20 tổ hợp trang/role/chiều rộng 1440/1366/390/360px: một menu đúng ngữ cảnh,
    icon hiện rõ, không tràn ngang hoặc cắt popup; các thanh điều hướng cũ đã bỏ.
  - Nhóm → AI → học vụ trong cùng phiên SPA: menu đóng ở trang trước không
    ngăn trang mới tự mở; các mục cũ được dọn. Cấu hình lớp chỉ có ở giảng viên,
    chuyên gia giữ workspace AI được phép.
  - Các nhóm cha/con quản trị cùng xuất hiện; chuyển khỏi quản lý tài khoản
    dọn menu con, quay lại khôi phục đúng nhóm. Bảy phân hệ học vụ, phương thức
    nhập tệp và nhật ký hoạt động đều chọn được từ menu.
  - ArrowDown/End, Escape, click ngoài; nhóm ngữ cảnh AI và bản nháp
    form học vụ vẫn giữ khi đổi mục hoặc đóng/mở menu.
  - 360×300, 390×480, 1366×768: popup nằm trong chiều cao còn lại; End đưa mục
    cuối vào vùng nhìn thấy. Giá trị đóng từ phiên bản cũ không chặn tự mở.
  - Nguồn đề tài/Bản nháp chọn được trong menu AI. Bộ lọc không bật menu lại;
    reduced motion vẫn thao tác được. Không có JavaScript page error trong
    các kịch bản cuối đã đạt.

Artifact nằm trong `output/playwright/submenus-*` và được Git bỏ qua. Phiên QA
dùng dữ liệu mô phỏng để kiểm tra bố cục, không phải số liệu vận hành hoặc bằng
chứng nghiệm thu backend/AI thật.
