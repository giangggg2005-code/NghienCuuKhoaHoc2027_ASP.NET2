# Texture và giấy phép của màn chuyển tiếp

Bốn texture dưới đây được lấy từ các URL `SATELLITE_SOURCES` trong file
`uef_web_solar_orbit_transition.tsx` do chủ dự án cung cấp. Chúng được lưu
cục bộ để trình duyệt không gọi dịch vụ ngoài khi đăng nhập:

- `earth-blue-marble.jpg`: https://unpkg.com/three-globe/example/img/earth-blue-marble.jpg
- `earth-topology.png`: https://unpkg.com/three-globe/example/img/earth-topology.png
- `earth-water.png`: https://unpkg.com/three-globe/example/img/earth-water.png
- `earth-night.jpg`: https://unpkg.com/three-globe/example/img/earth-night.jpg

Nguồn kho và giấy phép: [three-globe](https://github.com/vasturiano/three-globe),
[MIT](https://github.com/vasturiano/three-globe/blob/master/LICENSE), bản chép
nguyên văn trong `three-globe-LICENSE.txt`. Các ảnh là tài nguyên tĩnh, không
phải dữ liệu NASA trực tiếp hoặc thông tin trạng thái hệ thống.

`three-LICENSE.txt` là giấy phép đi kèm Three.js 0.188.0 đã cài theo xác nhận
của chủ dự án. Cả hai giấy phép được tham chiếu bằng URL tài nguyên trong
renderer để Vite giữ cùng bản build. Chúng không thay thông tin tác giả Git
của dự án.

Lớp mây và các texture hành tinh/vệ tinh còn lại được tạo bởi thuật toán trong
file thiết kế gốc. Không tải bản đồ mây từ dịch vụ ngoài khi ứng dụng chạy.
