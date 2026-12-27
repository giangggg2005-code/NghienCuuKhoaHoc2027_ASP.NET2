/**
 * Mô hình hiển thị 12 họ biểu đồ mở rộng của bộ UI kit.
 * Chỉ mô tả mục đích và giới hạn dữ liệu thật; không sinh số liệu minh họa.
 */

export interface ChartFamily {
  key: string;
  name: string;
  component: string;
  purpose: string;
  /** Nguồn dữ liệu phải là số liệu tổng hợp thật đã được cấp quyền. */
  dataNote: string;
  emptyState: string;
}

export const CHART_FAMILIES: ChartFamily[] = [
  { key: "sparkline", name: "Xu hướng nhỏ", component: "Sparkline", purpose: "7 điểm gần nhất trong thẻ KPI.", dataNote: "Chuỗi số thật theo ngày; không nội suy ngày thiếu.", emptyState: "Chưa có dữ liệu để vẽ xu hướng." },
  { key: "bullet", name: "Mục tiêu", component: "BulletChart", purpose: "Giá trị hiện tại so với mốc mục tiêu.", dataNote: "Mục tiêu phải do học phần cấu hình, không tự đặt.", emptyState: "Chưa cấu hình mục tiêu." },
  { key: "burndown", name: "Burndown", component: "BurndownChart", purpose: "Khối lượng còn lại so với đường kế hoạch.", dataNote: "Chỉ vẽ khi có kế hoạch mốc; kỳ trước là tùy chọn.", emptyState: "Chưa có kế hoạch để đối chiếu." },
  { key: "flow", name: "Dòng trạng thái", component: "CumulativeFlowChart", purpose: "5 lớp trạng thái nhiệm vụ theo tuần.", dataNote: "Cộng dồn từ trạng thái thật đã khóa theo quyền.", emptyState: "Chưa có nhiệm vụ trong khoảng này." },
  { key: "gantt", name: "Tiến độ mốc", component: "AcademicGanttChart", purpose: "Các mốc/nhiệm vụ và đường hôm nay.", dataNote: "Ngày bắt đầu/kết thúc từ dữ liệu mốc, không đoán.", emptyState: "Chưa có mốc hoặc nhiệm vụ." },
  { key: "heatmap", name: "Cường độ hoạt động", component: "CalendarHeatmap", purpose: "Mật độ hoạt động theo ngày trong 12 tuần.", dataNote: "Đếm hoạt động thật; ô trống là không có hoạt động.", emptyState: "Chưa có hoạt động được ghi nhận." },
  { key: "radar", name: "Độ phủ", component: "RadarChart", purpose: "Độ phủ đề tài/Rubric theo trục.", dataNote: "Chưa cấu hình Rubric thì báo chưa cấu hình.", emptyState: "Chưa cấu hình tiêu chí để vẽ." },
  { key: "sankey", name: "Luồng học vụ", component: "SankeyDiagram", purpose: "Luồng ghi danh đến kết quả hoặc yêu cầu góp ý.", dataNote: "Mỗi nhánh là số bản ghi thật, tổng khớp nguồn.", emptyState: "Chưa có luồng dữ liệu." },
  { key: "funnel", name: "Phễu lộ trình", component: "FunnelChart", purpose: "8 bước Project Design và chặng kẹt nhất.", dataNote: "Số nhóm đang dừng ở từng bước, tổng khớp danh sách.", emptyState: "Chưa có nhóm trong lộ trình." },
  { key: "donut", name: "Phân bố tròn", component: "InteractiveDonut", purpose: "Tỷ trọng trạng thái có thể bật/tắt từ chú giải.", dataNote: "Tổng lát cắt bằng tổng dữ liệu gốc.", emptyState: "Chưa có dữ liệu phân bố." },
  { key: "gauge", name: "Sức khỏe nhóm", component: "SemiCircleGauge", purpose: "Chỉ số tổng hợp 0–100 của nhóm.", dataNote: "Chỉ số phải nêu rõ công thức; không tự chấm điểm.", emptyState: "Chưa đủ dữ liệu để tính." },
  { key: "likert", name: "Thang đồng ý ẩn danh", component: "DivergingLikertBar", purpose: "Phân bố khảo sát công khai ẩn danh.", dataNote: "Chỉ số đếm tổng hợp; không danh tính người trả lời.", emptyState: "Chưa có phản hồi ẩn danh." },
  { key: "risk", name: "Ma trận rủi ro", component: "ScatterRiskMatrix", purpose: "Tương quan tiến độ và tần suất cập nhật.", dataNote: "Mỗi điểm là một nhóm thật trong phạm vi quyền.", emptyState: "Chưa có nhóm để đối chiếu." },
  { key: "process", name: "Sơ đồ quy trình", component: "InteractiveProcessMap", purpose: "Các bước có nhánh và vòng quay lại.", dataNote: "Bước và nhánh do dữ liệu quy trình cung cấp.", emptyState: "Chưa có quy trình." },
];

export function chartFamily(key: string): ChartFamily | undefined {
  return CHART_FAMILIES.find((family) => family.key === key);
}

export function configuredFamilies(families: ChartFamily[] = CHART_FAMILIES): ChartFamily[] {
  return families.filter((family) => family.component.trim().length > 0);
}

/** Không hiển thị biểu đồ khi dữ liệu rỗng hoặc chưa đủ cấu hình. */
export function chartAvailability(
  family: ChartFamily,
  data: { points: number; configured: boolean },
): { available: boolean; message: string } {
  if (!data.configured) return { available: false, message: family.emptyState };
  if (data.points <= 0) return { available: false, message: family.emptyState };
  return { available: true, message: "" };
}
