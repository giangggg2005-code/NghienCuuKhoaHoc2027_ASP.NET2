/** Danh mục component trong kit. Mã nguồn thật đọc từ kit/ khi gọi uefui_get_component. */

export interface ComponentDoc {
  name: string;
  file: string;
  category:
    "layout" | "action" | "display" | "chart" | "feedback" | "form" | "data";
  purpose: string;
  props: string;
  useWhen: string;
  avoid?: string;
  example: string;
}

export const COMPONENTS: ComponentDoc[] = [
  {
    name: "AppShell",
    file: "src/ui/AppShell.tsx",
    category: "layout",
    purpose:
      "Khung trang: thanh bên (thương hiệu PD, học phần, menu theo vai trò, người dùng) + thanh trên (tìm kiếm/breadcrumb, nhãn demo, thông báo).",
    props:
      "nav: NavItem[]; activeHref; user: ShellUser {name, initials, subtitle, canSwitchRole?}; course?; crumbs?; searchPlaceholder?; notifications?; demo?; wide?; children",
    useWhen:
      "Mọi trang sau đăng nhập. Thường dùng gián tiếp qua StudentShell / LecturerShell / AdminShell trong src/layouts.tsx.",
    avoid:
      "Không tự dựng sidebar/topbar khác. Không bật canSwitchRole khi tài khoản chỉ có 1 vai trò.",
    example: `<StudentShell active={ROUTES.tasks} crumbs={[{ label: "Nhiệm vụ" }]}>\n  {/* nội dung */}\n</StudentShell>`,
  },
  {
    name: "Button",
    file: "src/ui/Basics.tsx",
    category: "action",
    purpose:
      "Nút hành động thật (<button>), có icon, kích cỡ, trạng thái chờ chính sách.",
    props:
      "variant?: primary|secondary|danger|danger-solid|success|dark|soft|ghost|on-dark|outline-light; size?: sm|md|lg; icon?: IconName; block?; pendingPolicy?; + mọi prop của <button>",
    useWhen:
      "Mọi hành động. Một nút primary mỗi khu vực. Nút chỉ có icon phải có aria-label.",
    avoid:
      "Không dùng div/span có onClick. Không nhãn chung chung (Submit, OK).",
    example: `<Button icon="arrowRight" onClick={submit} disabled={!ready}>Gửi đăng ký</Button>`,
  },
  {
    name: "LinkButton",
    file: "src/ui/Basics.tsx",
    category: "action",
    purpose: "Điều hướng trông như nút (react-router Link).",
    props: "to: string; variant?; size?; icon?; block?",
    useWhen: 'Chuyển trang ("Mở bảng nhiệm vụ").',
    avoid: "Không dùng cho thao tác ghi dữ liệu.",
    example: `<LinkButton to={ROUTES.tasks} variant="secondary" icon="kanban">Mở bảng nhiệm vụ</LinkButton>`,
  },
  {
    name: "Chip / StatusChip",
    file: "src/ui/Basics.tsx",
    category: "display",
    purpose:
      "Nhãn trạng thái có chữ; StatusChip nhận StatusMeta từ src/domain/status.ts.",
    props:
      "Chip: tone?: Tone; icon?; children. StatusChip: meta: StatusMeta; icon?",
    useWhen:
      "Hiển thị trạng thái (task, đăng ký, báo cáo, minh chứng, kết quả). Luôn lấy nhãn từ status.ts.",
    avoid:
      "Không đổi trạng thái bằng dropdown/chip bấm; đổi trạng thái chỉ qua nút hành động có tên.",
    example: `<StatusChip meta={TASK_STATUS[task.status]} />\n<Chip tone="notcfg">Chưa cấu hình</Chip>`,
  },
  {
    name: "Card",
    file: "src/ui/Basics.tsx",
    category: "layout",
    purpose: "Khối nội dung có tiêu đề h2, meta, action.",
    props:
      "title?; titleId?; action?; meta?; className?; variant?: flush|raised|selected|dashed; as?: section|div|aside|article",
    useWhen:
      "Nhóm nội dung cùng chủ đề. variant=flush cho bảng/danh sách sát mép.",
    avoid:
      "Không lồng card trong card. Không chẻ mọi thứ thành card giống nhau.",
    example: `<Card title="Hạn sắp tới" titleId="deadlines" action={<LinkButton to={ROUTES.plan} variant="ghost" size="sm">Xem lịch</LinkButton>}>…</Card>`,
  },
  {
    name: "PageHeader",
    file: "src/ui/Basics.tsx",
    category: "layout",
    purpose: "Tiêu đề trang h1 + 1 dòng phụ + trạng thái + hành động chính.",
    props: "title; subtitle?; status?; actions?",
    useWhen: "Đầu mọi màn thao tác (dashboard có thể dùng hero thay thế).",
    example: `<PageHeader title="Nhiệm vụ" subtitle="Nhóm 3 · Tuần 9" actions={<Button icon="plus">Thêm nhiệm vụ</Button>} />`,
  },
  {
    name: "KpiCard",
    file: "src/ui/Basics.tsx",
    category: "display",
    purpose: "Một con số quan trọng + nhãn + dòng phụ; có thể là liên kết.",
    props: "label; value; sub?; subTone?: danger|warning; icon?; tone?; to?",
    useWhen:
      "Hàng 3–4 chỉ số đầu dashboard. Giá trị là số đếm thật từ adapter.",
    avoid:
      "Không đặt điểm/xếp loại chưa có công thức. Không % gộp khái niệm khác nhau.",
    example: `<KpiCard icon="kanban" label="Task hoàn thành" value={\`\${done}/\${active}\`} sub="2 task trễ hạn" subTone="danger" to={ROUTES.tasks} />`,
  },
  {
    name: "SegmentedTabs / FilterChips",
    file: "src/ui/Basics.tsx",
    category: "form",
    purpose:
      "SegmentedTabs: chuyển 2–4 chế độ xem (role=tablist). FilterChips: lọc nhanh (aria-pressed).",
    props: "label; value; options: {value,label,count?}[]; onChange",
    useWhen: "Chuyển Bảng/Danh sách; lọc Tất cả/Của tôi/Trễ hạn.",
    avoid: "Không dùng để đổi trạng thái nghiệp vụ.",
    example: `<FilterChips label="Lọc nhiệm vụ" value={filter} onChange={setFilter} options={[{ value: "all", label: "Tất cả", count: 15 }, { value: "mine", label: "Của tôi" }]} />`,
  },
  {
    name: "Icon",
    file: "src/ui/Icon.tsx",
    category: "display",
    purpose:
      "Bộ icon nét (~40) tự vẽ, trang trí thì aria-hidden; có label thì role=img.",
    props: "name: IconName; size?; strokeWidth?; label?",
    useWhen:
      "Mọi icon. Tên có sẵn: home users map kanban file survey award inbox check checkSquare x flag clock warn lock shield shieldCheck eyeOff calendar bell search plus chevronDown updown arrowRight upload refresh swap cap ruler sliders book log box bulb question minus key chart message paperclip.",
    avoid: "Không emoji, không thư viện icon khác, không logo UEF.",
    example: `<Icon name="warn" size={18} />`,
  },
  {
    name: "Avatar / AvatarStack",
    file: "src/ui/Avatar.tsx",
    category: "display",
    purpose:
      "Ảnh đại diện được cấp quyền hoặc chữ viết tắt dự phòng trong ô tròn; AvatarStack cho thành viên nhóm.",
    props:
      "Avatar: initials; src?; tone?; size?; label?. AvatarStack: people: {initials,name,tone?,src?}[]; size?",
    useWhen: "Người được giao, thành viên nhóm.",
    avoid:
      "Chỉ dùng ảnh tải qua API private đúng phạm vi; không dùng URL công khai và không hiện người trả lời khảo sát ẩn danh.",
    example: `<AvatarStack people={group.members.map((m) => ({ initials: m.initials, name: m.name }))} />`,
  },
  {
    name: "StackedBar",
    file: "src/ui/Charts.tsx",
    category: "chart",
    purpose: "Thanh 100% thể hiện phần của tổng, có chú giải.",
    props:
      "segments: {label,value,color}[]; ariaLabel; legend?: grid|inline|none; unit?",
    useWhen: "Phân bổ task theo trạng thái, đăng ký theo trạng thái.",
    avoid: 'Quá 5 phần → gộp "Khác".',
    example: `<StackedBar ariaLabel="Task theo trạng thái" unit="task" segments={TASK_CHART_GROUPS.map((g) => ({ label: g.label, color: g.color, value: tasks.filter((t) => g.statuses.includes(t.status)).length }))} />`,
  },
  {
    name: "ColumnChart",
    file: "src/ui/Charts.tsx",
    category: "chart",
    purpose: "Cột theo kỳ (tuần), kỳ đang diễn ra tô nhạt (partial).",
    props: "data: {label,value,partial?}[]; ariaLabel; unit?; max?",
    useWhen: "Số task xong theo tuần, số báo cáo nộp theo tuần.",
    example: `<ColumnChart ariaLabel="Task xong theo tuần" unit="task" data={weekly.map((w) => ({ label: w.week, value: w.done, partial: w.current }))} />`,
  },
  {
    name: "HBarList",
    file: "src/ui/Charts.tsx",
    category: "chart",
    purpose:
      "Thanh ngang theo đối tượng (nhóm, vai trò), hiện số đếm value/total, có thể là liên kết.",
    props: "items: {label,value,total?,href?}[]; color?; max?",
    useWhen: "So sánh tiến độ giữa các nhóm; người dùng theo vai trò.",
    avoid: "Không quy ra điểm hay xếp hạng.",
    example: `<HBarList items={groups.map((g) => ({ label: g.name, value: g.done, total: g.active, href: \`#\${g.id}\` }))} />`,
  },
  {
    name: "LineChart",
    file: "src/ui/Charts.tsx",
    category: "chart",
    purpose: "Xu hướng nhiều điểm (SVG + nhãn HTML), một trục.",
    props:
      "points: {label,value}[]; ariaLabel; yTicks?; max?; xLabelIndexes?; lastLabel?",
    useWhen: "Lượt hoạt động theo ngày, số đăng nhập theo tuần.",
    avoid: "Không hai trục y.",
    example: `<LineChart ariaLabel="Lượt hoạt động 14 ngày" points={activity} yTicks={[0, 20, 40]} />`,
  },
  {
    name: "ProgressRing / Meter / ProgressBar",
    file: "src/ui/Charts.tsx",
    category: "chart",
    purpose:
      "ProgressRing: value/total dạng vòng. Meter: thanh có vạch ngưỡng (vd đủ 3 thành viên). ProgressBar: thanh mảnh có nhãn.",
    props:
      "ProgressRing: value; total; caption; size?; onDark?. Meter: value; max; markAt; markLabel; maxLabel; ok; ariaLabel. ProgressBar: value; total; label",
    useWhen:
      "Ring: mốc đạt/mốc đến hạn trong hero. Meter: sĩ số nhóm 3–5. Bar: tiến độ một nhóm trong danh sách.",
    avoid: "Không hiện % nếu tổng không có nghĩa; ưu tiên x/y.",
    example: `<Meter value={confirmed} max={GROUP_SIZE.max} markAt={GROUP_SIZE.min} markLabel="Tối thiểu 3" maxLabel="Tối đa 5" ok={size.ok} ariaLabel="Thành viên đã xác nhận" />`,
  },
  {
    name: "RouteStepper",
    file: "src/ui/RouteStepper.tsx",
    category: "display",
    purpose:
      "Lộ trình 8 bước dự án (PROJECT_STAGES), bước hiện tại tô hổ phách.",
    props: "current: number (0-based); steps?",
    useWhen: "Trong hero dashboard sinh viên/giảng viên. Một lần mỗi trang.",
    example: `<RouteStepper current={4} />`,
  },
  {
    name: "Banner / Toast",
    file: "src/ui/Feedback.tsx",
    category: "feedback",
    purpose:
      "Banner: thông điệp trong trang (alert cho danger/conflict, status cho còn lại). Toast: báo kết quả thao tác.",
    props:
      "Banner: tone: info|success|warning|danger|conflict; title; children?; action?. Toast: children",
    useWhen: "Kết quả gửi, xung đột 409, cảnh báo thiếu điều kiện.",
    example: `<Banner tone="conflict" title="Dữ liệu vừa thay đổi" action={<Button variant="secondary" onClick={reload}>Tải lại</Button>}>Nhóm khác vừa nhận đề tài này.</Banner>`,
  },
  {
    name: "EmptyState / ErrorState / Skeleton",
    file: "src/ui/Feedback.tsx",
    category: "feedback",
    purpose:
      "Trống có hành động; lỗi theo ApiError.kind (401/403/404/409/422/500/network) có câu tiếng Việt sẵn; khung tải.",
    props:
      "EmptyState: icon?; tone?; title; children?; action?. ErrorState: kind; requestId?; onAction?. Skeleton: lines?; height?",
    useWhen: "Mọi màn chính. <Resource> tự dùng Skeleton + ErrorState.",
    avoid: "Không hiện stack trace, không hiện tài nguyên khi 403.",
    example: `<EmptyState icon="file" title="Chưa có báo cáo nào" action={<Button icon="plus">Tạo bản nháp</Button>} />`,
  },
  {
    name: "NotConfigured / PolicyNote / DemoBadge",
    file: "src/ui/Feedback.tsx",
    category: "feedback",
    purpose:
      'NotConfigured: chỗ của giá trị chưa có cấu hình (điểm, công thức). PolicyNote: 1 câu về điểm chưa chốt. DemoBadge: nhãn "Dữ liệu demo".',
    props:
      "NotConfigured: label; children?. PolicyNote: children. DemoBadge: —",
    useWhen:
      "Điểm/công thức/rubric chưa duyệt; quyền chưa chốt; dữ liệu đang là mock.",
    example: `{formulaApproved ? <ResultValue … /> : <NotConfigured label="Công thức điểm chưa cấu hình" />}`,
  },
  {
    name: "ConfirmDialog / ReasonField",
    file: "src/ui/Dialogs.tsx",
    category: "form",
    purpose:
      "ConfirmDialog: xác nhận hành động quan trọng (focus nút an toàn, Esc đóng). ReasonField: ô lý do bắt buộc, lỗi gắn aria-describedby.",
    props:
      "ConfirmDialog: open; title; children?; confirmLabel; cancelLabel?; confirmVariant?; onConfirm; onCancel. ReasonField: label; value; onChange; error?; placeholder?; hint?; rows?",
    useWhen:
      "Chốt kết quả, từ chối đăng ký, hủy/chặn/mở lại task, yêu cầu đổi đề tài.",
    avoid: "Không window.confirm/alert.",
    example: `<ConfirmDialog open={open} title="Từ chối đăng ký?" confirmLabel="Từ chối đăng ký" confirmVariant="danger-solid" onConfirm={reject} onCancel={() => setOpen(false)}>\n  <ReasonField label="Lý do" value={reason} onChange={setReason} error={reasonError} />\n</ConfirmDialog>`,
  },
  {
    name: "Resource / useResource",
    file: "src/hooks/useResource.tsx",
    category: "data",
    purpose:
      "Tải dữ liệu từ adapter, tự hiện Skeleton khi tải và ErrorState khi lỗi, có reload.",
    props:
      "<Resource load={() => adapter.getX()} skeletonLines?>{(data, reload) => …}</Resource>",
    useWhen: "Mọi màn đọc dữ liệu.",
    avoid: "Không fetch trực tiếp trong component, không import mock.",
    example: `<Resource load={() => adapter.getTasks()}>{(tasks, reload) => <Board tasks={tasks} onChanged={reload} />}</Resource>`,
  },
  {
    name: "useViewer",
    file: "src/hooks/useViewer.ts",
    category: "data",
    purpose:
      "Người đang đăng nhập (id, tên, vai trò, học phần, nhóm, trưởng nhóm?) qua adapter.getViewer(), tải một lần mỗi phiên.",
    props: "useViewer(): Viewer | null (null khi đang tải)",
    useWhen:
      'Lọc "Của tôi", hiện thẻ người dùng, kiểm tra trưởng nhóm để bật nút gửi (máy chủ vẫn kiểm tra quyền).',
    avoid:
      "Không hardcode id/tên người dùng; không dùng để thay kiểm tra quyền phía máy chủ.",
    example: `const me = useViewer()?.id ?? null;\nconst mine = tasks.filter((t) => me && t.assignee?.id === me);`,
  },
  {
    name: "DataAdapter",
    file: "src/adapters/types.ts",
    category: "data",
    purpose:
      "Hợp đồng dữ liệu UI ↔ backend (mock hoặc http). Mutation trả {ok, mock}.",
    props:
      "isDemo; today(); getViewer(); get*(); submitRegistration; submitReport; requestTopicChange; transitionTask; submitSurvey; decideRegistration; decideTopicChange; submitEvaluation; setResultStatus",
    useWhen:
      "Thêm màn mới cần dữ liệu mới: thêm method vào interface, cài trong mock.ts và http.ts.",
    avoid:
      'Không báo thành công trước khi promise resolve; khi result.mock = true phải nói "bản thử, chưa lưu lên máy chủ".',
    example: `const r = await adapter.transitionTask({ taskId, to: "REVIEW" });\nsetToast(r.mock ? "Đã chuyển sang Chờ duyệt (bản thử, chưa lưu lên máy chủ)" : "Đã chuyển sang Chờ duyệt");`,
  },
  {
    name: "ModuleSections",
    file: "src/workspace/module-sections.tsx",
    category: "layout",
    purpose:
      "Chia màn nhiều chức năng thành từng mục, lưu mục trên URL và giữ form sau lần mở đầu.",
    props:
      "label; sections: {id,label,count?,description?,content}[]; initial?; parameter?",
    useWhen:
      "Học vụ sinh viên/giảng viên, chi tiết nhiệm vụ và yêu cầu chuyên gia.",
    avoid:
      "Dùng parameter riêng cho từng màn. Giữ guard quyền ở nội dung; không dùng mục giao diện thay authorization. Không đặt phiên gọi video trong phần bị unmount.",
    example:
      '<ModuleSections label="Các phần" parameter="courseSection" sections={[{id:"overview",label:"Tổng quan",content:<Overview/>}]} />',
  },
  {
    name: "LocalCollection",
    file: "src/workspace/local-collection.tsx",
    category: "form",
    purpose:
      "Bộ lọc/đếm/phân trang cục bộ cho mảng đầy đủ đã được API giới hạn quyền.",
    props:
      "items; fields: FilterField[]; select(items,filter); children(rows); label?; empty?; pageSize?",
    useWhen:
      "Toàn bộ học phần đã ghi danh, nhóm/sinh viên trong một học phần, đề tài, lĩnh vực, bảng tiêu chí, khiếu nại và yêu cầu ghi danh không có phân trang server.",
    avoid:
      "Không dùng trên một trang kết quả API; những API đã phân trang phải gửi điều kiện lên server trước paging. Chỉ thống kê tập dữ liệu thực trả về.",
    example:
      "<LocalCollection items={allRows} fields={fields} select={selectRows}>{rows=><List rows={rows}/>}</LocalCollection>",
  },
  {
    name: "FilterPanel",
    file: "src/workspace/filters.tsx",
    category: "form",
    purpose:
      "Bộ lọc workspace thu gọn; giữ bản nháp, áp dụng rõ ràng và hiện chip điều kiện đang dùng.",
    props:
      "fields: FilterField[]; value: Record<string,string>; onApply; label?; resultCount?; dates?; validate?; FilterField: advanced?, number/min/max/step?",
    useWhen:
      "Danh sách tài khoản, học kỳ/học phần, khảo sát, chuyên gia, yêu cầu, nhóm và tổng quan dự án.",
    avoid:
      "Lọc trên server trước phân trang; chỉ lọc local khi API trả đủ danh sách. Ngày sai/đảo phải báo lỗi; xóa lọc về trang đầu.",
    example:
      "<FilterPanel fields={fields} value={filter} onApply={next=>{setFilter(next);setPage(1)}} />",
  },
  {
    name: "ChartPanel / DonutChart",
    file: "src/workspace/analytics.tsx",
    category: "chart",
    purpose:
      "Biểu đồ dữ liệu thật trong Card; đổi dạng và bảng số liệu chỉ mở khi cần.",
    props:
      "title; subtitle?; data: ChartDatum[]; unit?; kinds?: ChartKind[]; protectedMessage?; footer?",
    useWhen:
      "Tổng quan theo role và thống kê khảo sát; chọn dạng theo ý nghĩa của dữ liệu.",
    avoid:
      "Donut/pie chỉ dùng tập không giao nhau. Câu hỏi nhiều lựa chọn và tài khoản đa vai trò dùng thanh/cột. Không vẽ hoặc mở bảng số liệu khi protected; không tạo phần trăm từ tập rỗng.",
    example:
      '<ChartPanel title="Phản hồi theo ngày" data={trend} kinds={["area","line","column"]} unit="phản hồi" />',
  },
];

export function findComponent(name: string): ComponentDoc | undefined {
  const n = name.trim().toLowerCase();
  return COMPONENTS.find(
    (c) =>
      c.name.toLowerCase() === n ||
      c.name
        .toLowerCase()
        .split(/\s*\/\s*/)
        .includes(n),
  );
}
