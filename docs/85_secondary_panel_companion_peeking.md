# 85 — Cột menu phụ, vùng thông báo AI và cáo thập thò

Ngày: 30/12/2026. Yêu cầu mới thay bố trí popup ở tài liệu 84: nút ba chấm
trên Header điều khiển một cột phụ bên phải, cùng các nhóm điều hướng theo
ngữ cảnh hiện có. Giữ React/TypeScript/CSS, token `--pd-*`, sprite, API và quyền.

## Bố cục và điều hướng

- Desktop dùng Grid hai cột: nội dung `minmax(0,1fr)` và cột phụ 252–304px.
  Khoảng hở 44px dành cho nhân vật. Khi đóng cột, nội dung lấy lại chiều rộng.
  Không dùng transform/filter trên tổ tiên của chat/lịch fixed.
- Cột phụ sticky dưới Header, cao bằng phần viewport còn lại. Danh mục và
  thông báo cuộn riêng bên trong. Header, nút đóng và vùng thông báo tách rõ.
- Tới màn hình/mục mới tự mở cột theo các đăng ký hiện hành. Bộ lọc và thao tác
  trong nội dung không đóng cột. Escape thu cột, trả focus về nút ba chấm;
  ArrowUp/Down, Home/End và Tab truy cập được các mục.
- Dưới 761px, cột phụ chuyển thành khối trong luồng phía trên nội dung;
  không ép body thành cột quá hẹp hoặc dùng một lớp phủ. Mép trái chừa 44px
  để cáo và nút điều khiển vẫn truy cập được. Cuộn xuống hoặc thu cột để đọc
  nội dung. Bố cục desktop không thay đổi chiều rộng bằng animation.
- Giữ panel nội dung/bản nháp đã mở. Không remount nội dung khi đóng/mở cột.

## Thông báo thật

`SecondaryAiNotices` đưa JSX vào slot dưới cùng bằng React portal; không gọi
API mới hoặc sao chép store hội thoại. Dữ liệu đến từ lời chào/lời nhắc của
`useContextCompanion`, tín hiệu trợ lý, `/ai/notices`, cảnh báo học phần và lỗi
gửi/tải hội thoại hiện hành. Chỉ nội dung có thật mới tạo khung thông báo.

- Không có mục nào: slot ẩn hoàn toàn, không padding/border/chiều cao thừa.
- Trang không có danh mục con vẫn có thể hiện cột khi có thông báo; khi cả
  hai nguồn trống thì không để cột hay nút ba chấm rỗng.
- Thông báo đã đọc vẫn có thể xem lại như phần ghim cũ. Giữ nút mở hồ sơ và
  mở danh sách cảnh báo; ẩn cảnh báo vẫn dùng API đánh dấu đã đọc hiện có.
- Mục mới có thể mở cột; xóa/bớt mục không bị hiểu nhầm là thông báo mới.
  Không lặp bong bóng nổi bên ngoài. Lỗi ngay trong hội thoại vẫn giữ để
  người dùng biết thao tác gửi/tải nào thất bại.
- Chat nổi đặt bên trái cột phụ trên desktop để danh mục còn truy cập được.
  Luồng chat, mở rộng/Canvas và dữ liệu dùng chung với trang AI giữ nguyên.

## Nhân vật và trạng thái

Chỉ `useGameCompanion` ghi tọa độ/world transform, frame sprite và hiệu ứng qua
ref/CSS variables. Offset/góc thập thò áp dụng lên artwork bên trong, không
ghi đè transform vị trí, portal hoặc squash/stretch của nút nhân vật.

| Trạng thái | Nguồn và biểu hiện |
| --- | --- |
| idle | Đứng/chớp mắt bằng frame hiện có, lâu lâu ló ra thêm rồi trở lại |
| curious | Hover/focus bàn phím: ló ra hơn, nghiêng đầu, nhìn theo chuột |
| wave | Thông báo mới: frame vẫy tay có sẵn và nhịp nghiêng ngắn |
| thinking | Request thật đang chờ: sprite processing, ngước/nhìn tập trung |
| alert | Lỗi/cảnh báo thật có độ ưu tiên cao hơn tương tác trang trí |
| happy | Phản hồi vừa hoàn tất hoặc phản ứng chào/xoa đầu/thành công |
| sleepy | Sau ba phút không hoạt động: thụt vào, ngồi nghỉ và zZz; thao tác lại thì tỉnh |

`companion-peek.ts` tính điểm neo trong viewport và pose có giới hạn. Theo dõi
resize, thay đổi kích thước trang, cuộn và visual viewport. Khi cột hiện,
actor nằm dưới lớp cột và hướng ra ngoài; phần ló ra nằm trong khoảng hở.
Root dùng chung stacking context để `z-index` thực sự che được actor; ảnh nền
vẫn giữ phía sau. Badge thông báo đặt phía trên, không che khuôn mặt.

Chạy/nhảy, bay bằng giày ma thuật, trèo, bám mép, kéo thả/rơi/tiếp đất, portal,
phụ kiện, menu điều khiển và trạng thái AI hiện có được giữ. Cột mở thì hành vi
mặc định là thập thò; kéo thả/bay/tương tác vẫn có thể rời mép tạm thời. Đóng
chat đưa cáo lại mép cột. Đóng cột trả về hệ di chuyển/góc nghỉ hiện có.

Không gọi setState theo frame/pointermove. Tab ẩn dừng bộ ghi animation;
reduced motion và tắt chuyển động giữ pose tĩnh, bỏ chuỗi dịch chuyển. Cleanup
observer, listener, rAF giữ trong bộ điều khiển cũ. Lớp actor không bắt pointer;
hitbox, nút điều khiển và các nút nội dung là vùng tương tác.

## File triển khai của lần cập nhật này

| Vai trò | File trong frontend/ |
| --- | --- |
| Cột, nút mở, đăng ký và slot thông báo | `src/ui/SecondaryMenu.tsx`, `src/ui/AppShell.tsx` |
| Bố cục/hiệu ứng cột | `src/styles/secondary-panel.css` (mới) |
| Nối dữ liệu thông báo, chat và điểm neo | `src/workspace/ai-assistant.tsx` |
| Điều khiển pose và world position | `src/features/ai-interview/useGameCompanion.ts`, `companion-peek.ts` (mới) |
| Lớp che, offset, shadow, badge | `src/features/ai-interview/portal-warp.css` |
| Hitbox/menu tránh cột, nhận diện popup Header | `src/features/ai-interview/useCompanionQuickMenu.ts`, `companion-obstacles.ts` |
| Giữ CSS zZz/tim/sao dùng chung | `src/features/ai-interview/GameCompanion.tsx` |
| Bỏ ghim trùng trong chat nhỏ, giữ ở các nơi khác | `src/features/ai/assistant/AssistantDock.tsx` |
| Kiểm thử hình học/ưu tiên/static | `test/companion-peek.test.js` (mới, 4 test) |

Các thay đổi điều hướng của tài liệu 84 đang có trong working tree được giữ;
không reset/stage/commit/push. Không sửa `backend-dotnet/`, dependency, sprite,
URL mapping, API hay database Dev.

## Kiểm chứng

- `npm run check:frontend`: TypeScript đạt, **100/100 test**, không lỗi.
- `npm run build:frontend`: thành công, không lỗi TypeScript/build. Còn cảnh
  báo chunk Workspace >500kB đã có trước.
- `npm run check:architecture`: **223 file**, không vòng import.
- **79 kiểm tra Chrome** với app React/router thật, API QA trong phiên trình
  duyệt riêng, không ghi Dev hoặc gửi dữ liệu dự án ra ngoài:
  - 25 kiểm tra bố cục/chiều rộng, occlusion bằng hit testing, bàn phím, bản
    nháp, success event, hover/headpat, sticky, 360/390 và reduced motion.
  - 31 kiểm tra nhóm/AI/quản trị ở 1440/1366/390/360px và bốn vai trò, tự mở
    sau đổi trang và chuyển mục AI; giữ phân quyền menu.
  - 10 kiểm tra trạng thái qua luồng gửi chat: pending, complete, HTTP lỗi,
    phục hồi; mở chat, tránh cột, trở về mép, spam click và kéo thả/rơi.
  - 7 kiểm tra ngủ ba phút bằng đồng hồ trình duyệt cài trước khởi tạo,
    thức dậy, tab ẩn/hiện và bật/tắt chuyển động.
  - 6 kiểm tra thông báo API: cả mục mới/đã đọc, liên kết/hành động cũ,
    trang chỉ có thông báo, dọn khung rỗng và viewport 360×300.
  Các kịch bản cuối không có uncaught JavaScript page error. API QA có cố ý
  trả lỗi để kiểm tra phản ứng; kết quả này không chứng minh AI/model thật
  hoặc backend đã được nghiệm thu lại.
- MCP chưa chạy xong: `tsx` lỗi `uv_os_get_passwd ENOMEM` trong sandbox. Lượt
  xin chạy ngoài sandbox không được thực thi vì dịch vụ xét duyệt tự động
  báo hết hạn mức, không phải kết luận rằng thao tác không an toàn. Không ghi
  nhận MCP đạt và không thay cách chạy để vượt bước xét duyệt.

Ảnh, script và log QA ở `output/playwright/secondary-panel-*`, được Git bỏ qua.
