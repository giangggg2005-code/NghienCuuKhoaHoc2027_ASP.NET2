/**
 * Mock adapter — DỮ LIỆU DEMO TỔNG HỢP (PD-DEMO, TOP-DEMO, GRP-DEMO, student-demo-*).
 * Không chứa dữ liệu thật. Mọi màn dùng adapter này phải hiển thị <DemoBadge />.
 * `mockScenario` cho phép giả lập phản hồi máy chủ (409/422/403…) để kiểm thử trạng thái lỗi.
 */
import type {
  AdminDashboardData,
  Evidence,
  GroupResult,
  LecturerDashboardData,
  Member,
  ProjectPlan,
  ReportSummary,
  StudentDashboardData,
  Survey,
  Task,
  Topic,
  Viewer
} from "../domain/types";
import { ApiError, errorKindFromStatus, type DataAdapter, type GroupWorkspace, type MutationResult } from "./types";

export const DEMO_TODAY = "2026-11-02";

/**
 * Kịch bản demo, đọc từ query string để kiểm thử nhanh trên trình duyệt:
 *   ?fail=submitRegistration:409   → thao tác trả lỗi 409 (tương tự 403, 422, 500…)
 *   ?formula=1                     → giả lập công thức điểm đã được duyệt
 *   ?rubric=0                      → phiên đánh giá chưa gắn rubric
 */
const params = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
export const mockScenario: { status: Record<string, number>; delayMs: number; formulaApproved: boolean; rubricAttached: boolean } = {
  status: Object.fromEntries(
    params
      .getAll("fail")
      .map((f) => f.split(":"))
      .filter((x) => x.length === 2)
      .map(([op, code]) => [op, Number(code)])
  ),
  delayMs: 250,
  formulaApproved: params.get("formula") === "1",
  rubricAttached: params.get("rubric") !== "0"
};

const wait = <T,>(value: T): Promise<T> => new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), mockScenario.delayMs));

function mutate(op: string): Promise<MutationResult> {
  const status = mockScenario.status[op] ?? 200;
  return new Promise((resolve, reject) =>
    setTimeout(() => {
      if (status >= 400) reject(new ApiError(errorKindFromStatus(status), status, `Mock ${op} trả về ${status}`, `req-demo-${op}`));
      else resolve({ ok: true, mock: true });
    }, mockScenario.delayMs)
  );
}

const P = (id: string, name: string, initials: string) => ({ id, name, initials });
const SV01 = P("student-demo-01", "SV Demo 01", "01");
const SV04 = P("student-demo-04", "SV Demo 04", "04");
const SV06 = P("student-demo-06", "SV Demo 06", "06");
const SV07 = P("student-demo-07", "SV Demo 07", "07");

const TOPICS: Topic[] = [
  { id: "TOP-DEMO-07", title: "Hệ thống đặt lịch phòng thí nghiệm", lecturer: "GV Demo 01", taken: 1, capacity: 3 },
  { id: "TOP-DEMO-03", title: "Chatbot hỗ trợ tra cứu học vụ", lecturer: "GV Demo 02", taken: 1, capacity: 3 },
  { id: "TOP-DEMO-11", title: "Điểm danh bằng mã QR", lecturer: "GV Demo 01", taken: 1, capacity: 1 }
];

const T = (id: string, title: string, status: Task["status"], assignee: typeof SV01 | undefined, due: string | undefined, milestoneId: string, description?: string): Task => ({
  id,
  title,
  status,
  assignee,
  due,
  milestoneId,
  description
});

const TASKS: Task[] = [
  T("T-01", "Phỏng vấn 5 người dùng phòng lab", "DONE", SV04, "2026-10-15", "M1"),
  T("T-02", "Tổng hợp yêu cầu chức năng", "DONE", SV01, "2026-10-18", "M1"),
  T("T-03", "Vẽ sơ đồ use case", "DONE", SV06, "2026-10-22", "M2"),
  T("T-04", "Đặc tả 8 use case chính", "DONE", SV01, "2026-10-26", "M2"),
  T("T-05", "Wireframe màn hình đặt lịch", "DONE", SV07, "2026-10-28", "M3"),
  T("T-06", "Chọn công nghệ", "DONE", SV04, "2026-10-24", "M3"),
  T("T-08", "Thiết kế kiến trúc tổng thể", "DONE", SV06, "2026-10-30", "M3"),
  T("T-09", "Tổng hợp khảo sát người dùng", "REVIEW", SV01, "2026-10-31", "M3", "Tổng hợp 32 phiếu khảo sát thành bảng nhu cầu ưu tiên."),
  T("T-12", "Thiết kế ERD module đặt lịch", "IN_PROGRESS", SV01, "2026-11-04", "M3", "Bảng Phòng, Khung giờ, Yêu cầu đặt lịch và quan hệ. Dùng cho đặc tả API."),
  T("T-13", "Prototype màn duyệt lịch", "IN_PROGRESS", SV07, "2026-11-06", "M4"),
  T("T-15", "Viết đặc tả API đặt phòng", "TODO", SV01, "2026-11-07", "M4"),
  T("T-16", "Dựng môi trường thử", "TODO", SV04, "2026-11-09", "M4"),
  T("T-18", "Thông báo trong ứng dụng", "BACKLOG", undefined, undefined, "M5"),
  T("T-17", "Chuẩn bị kịch bản demo", "BLOCKED", SV01, "2026-11-10", "M4", "Đang chờ ERD (T-12) chốt."),
  T("T-07", "Tích hợp lịch Google", "CANCELLED", SV06, "2026-10-25", "M3")
];

const PLAN: ProjectPlan = {
  current: { version: 2, status: "APPROVED", submittedAt: "2026-10-25", reviewedAt: "2026-10-28", feedback: "Đã rõ phạm vi. Mốc M3 nên có tiêu chí đo được." },
  history: [
    { version: 2, status: "APPROVED", submittedAt: "2026-10-25", reviewedAt: "2026-10-28", feedback: "Đã rõ phạm vi. Mốc M3 nên có tiêu chí đo được." },
    { version: 1, status: "REVISION_REQUESTED", submittedAt: "2026-10-20", reviewedAt: "2026-10-22", feedback: "Các mốc chưa có tiêu chí hoàn thành." }
  ],
  goals: ["Sinh viên đặt lịch phòng thí nghiệm trực tuyến", "Giảng viên duyệt hoặc từ chối kèm lý do", "Lưu lịch sử sử dụng phòng cho báo cáo"],
  inScope: ["Đặt và hủy lịch", "Duyệt yêu cầu", "Thông báo trong ứng dụng"],
  outOfScope: ["Quản lý thiết bị", "Thu phí", "App di động riêng"],
  phases: [
    { id: "P1", title: "Khảo sát & phân tích", start: "2026-10-06", end: "2026-10-20" },
    { id: "P2", title: "Thiết kế", start: "2026-10-21", end: "2026-11-07" },
    { id: "P3", title: "Xây dựng", start: "2026-11-08", end: "2026-12-05" },
    { id: "P4", title: "Kiểm thử & báo cáo", start: "2026-12-06", end: "2026-12-19" }
  ],
  milestones: [
    { id: "M1", title: "Chốt yêu cầu", due: "2026-10-20", status: "REACHED" },
    { id: "M2", title: "Đặc tả use case", due: "2026-10-27", status: "REACHED" },
    { id: "M3", title: "Hoàn thiện thiết kế", due: "2026-10-31", status: "LATE" },
    { id: "M4", title: "Bản demo chức năng lõi", due: "2026-11-14", status: "UPCOMING" },
    { id: "M5", title: "Bản hoàn chỉnh & báo cáo cuối", due: "2026-12-19", status: "UPCOMING" }
  ]
};

const REPORTS: ReportSummary[] = [
  {
    id: "BC1",
    title: "Báo cáo tiến độ 1",
    status: "REVISION_REQUESTED",
    latestVersion: 2,
    versions: [{ version: 1, status: "REVISION_REQUESTED" }, { version: 2, status: "REVISION_REQUESTED" }],
    content: {
      done: "Chốt yêu cầu, đặc tả 8 use case, kiến trúc tổng thể và wireframe.",
      blockers: "ERD cần thêm thời gian vì đổi luồng hủy lịch.",
      next: "Hoàn thiện ERD, đặc tả API, chuẩn bị bản demo M4."
    },
    feedback: [{ author: "GV Demo 01", target: "Báo cáo tiến độ 1 · v2", text: "Thêm minh chứng kiểm thử cho phần kiến trúc. Nêu lý do M3 trễ và cách bù lại.", date: "2026-10-31" }]
  },
  { id: "BC2", title: "Báo cáo tiến độ 2", status: "DRAFT", latestVersion: 1, versions: [{ version: 1, status: "DRAFT" }] },
  { id: "BCK", title: "Báo cáo cuối kỳ", status: "NOT_OPEN", versions: [], dueDate: null }
];

const EVIDENCE: Evidence[] = [
  { id: "E1", name: "kien-truc-tong-the.pdf", linkedTo: "Báo cáo tiến độ 1", status: "READY" },
  { id: "E2", name: "bien-ban-review.pdf", linkedTo: "Báo cáo tiến độ 1", status: "READY" },
  { id: "E3", name: "erd-dat-lich-v3.pdf", linkedTo: "Việc: Thiết kế ERD", status: "READY" },
  { id: "E4", name: "erd-ghi-chu.png", linkedTo: "Việc: Thiết kế ERD", status: "SCANNING" },
  { id: "E5", name: "video-wireframe.mp4", linkedTo: "Việc: Wireframe", status: "UPLOADING", progress: 64 },
  { id: "E6", name: "anh-phong-lab.zip", linkedTo: "Việc: Khảo sát", status: "QUARANTINED" },
  { id: "E7", name: "so-lieu-khao-sat.csv", linkedTo: "Việc: Khảo sát", status: "FAILED" }
];

const MEMBERS_DRAFT: Member[] = [
  { ...SV01, membership: "CONFIRMED", isLeader: true },
  { ...SV04, membership: "CONFIRMED" },
  { ...SV06, membership: "INVITED" }
];

const SURVEY: Survey = {
  id: "SV-DEMO-01",
  title: "Khảo sát giữa kỳ",
  anonymous: true,
  closesAt: "2026-11-08",
  questions: [
    { id: "q1", text: "Việc trong nhóm được chia rõ ràng.", type: "scale", required: true },
    { id: "q2", text: "Các bạn trả lời tin nhắn nhóm đúng hẹn.", type: "scale", required: true },
    { id: "q3", text: "Nhóm thường họp bao lâu một lần?", type: "choice", required: true, options: ["Vài lần mỗi tuần", "Mỗi tuần một lần", "Hai tuần một lần", "Hiếm khi họp"] },
    { id: "q4", text: "Nhận xét của giảng viên giúp ích cho nhóm.", type: "scale", required: true },
    { id: "q5", text: "Bạn muốn nhóm cải thiện điều gì?", type: "text", required: false }
  ]
};

const RESULTS: GroupResult[] = [
  mockScenario.formulaApproved
    ? { groupId: "GRP-DEMO-01", status: "FINALIZED", sheetsSubmitted: 2, sheetsRequired: 2, value: null, log: [{ date: "29/10", text: "Đã rà soát" }, { date: "30/10", text: "Đã chốt kết quả" }] }
    : { groupId: "GRP-DEMO-01", status: "REVIEWED", sheetsSubmitted: 2, sheetsRequired: 2, value: null, log: [{ date: "29/10", text: "Đã rà soát" }] },
  { groupId: "GRP-DEMO-02", status: "REVIEWED", sheetsSubmitted: 2, sheetsRequired: 2, value: null, log: [{ date: "31/10", text: "Đã rà soát" }] },
  { groupId: "GRP-DEMO-03", status: "DRAFT", sheetsSubmitted: 1, sheetsRequired: 2, value: null, log: [{ date: "31/10", text: "Mở phiên đánh giá" }] },
  { groupId: "GRP-DEMO-04", status: "DRAFT", sheetsSubmitted: 2, sheetsRequired: 2, value: null, log: [{ date: "31/10", text: "Đủ phiếu" }] },
  { groupId: "GRP-DEMO-06", status: "REVIEWED", sheetsSubmitted: 2, sheetsRequired: 2, value: null, log: [{ date: "01/11", text: "Đã rà soát" }] },
  { groupId: "GRP-DEMO-05", status: "NO_SESSION", sheetsSubmitted: 0, sheetsRequired: 0, value: null, log: [{ date: "01/11", text: "Đăng ký đang chờ duyệt" }] }
];

export const mockAdapter: DataAdapter = {
  isDemo: true,
  today: () => DEMO_TODAY,

  /** Bản demo chọn persona theo khu vực đang xem; máy chủ thật trả người dùng thật từ /me. */
  getViewer(): Promise<Viewer> {
    const path = typeof location !== "undefined" ? location.pathname : "/";
    if (path.startsWith("/quan-tri")) return wait({ ...P("admin-demo-01", "Admin Demo 01", "AD"), roles: ["admin"], courseCode: null, groupId: null, isGroupLeader: false });
    if (path.startsWith("/giang-vien") || path.startsWith("/cham"))
      return wait({ ...P("lecturer-demo-01", "GV Demo 01", "GV"), roles: ["lecturer", "evaluator"], courseCode: "PD-DEMO", groupId: null, isGroupLeader: false });
    return wait({ ...SV01, roles: ["student"], courseCode: "PD-DEMO", groupId: "GRP-DEMO-03", isGroupLeader: true });
  },

  getStudentDashboard(): Promise<StudentDashboardData> {
    return wait({
      student: SV01,
      group: { id: "GRP-DEMO-03", courseCode: "PD-DEMO", topicId: "TOP-DEMO-07", topicTitle: "Hệ thống đặt lịch phòng thí nghiệm", registration: "APPROVED", members: [] },
      stageIndex: 4,
      daysToNextMilestone: 12,
      nextMilestone: PLAN.milestones[3],
      tasks: TASKS,
      myOpenTasks: TASKS.filter((t) => t.assignee?.id === SV01.id && t.status !== "DONE" && t.status !== "CANCELLED"),
      weeklyDone: [
        { weekStart: "06/10", count: 0 },
        { weekStart: "13/10", count: 2 },
        { weekStart: "20/10", count: 3 },
        { weekStart: "27/10", count: 2 },
        { weekStart: "03/11", count: 0, partial: true }
      ],
      upcoming: [
        { date: "2026-11-04", title: "Thiết kế ERD", kind: "Task của bạn", highlight: true },
        { date: "2026-11-08", title: "Khảo sát giữa kỳ đóng", kind: "Khảo sát ẩn danh" },
        { date: "2026-11-10", title: "Kịch bản demo", kind: "Task của bạn" },
        { date: "2026-11-14", title: "M4 Bản demo chức năng lõi", kind: "Mốc của nhóm" }
      ],
      latestFeedback: { author: "GV Demo 01", target: "Báo cáo tiến độ 1", text: "Cần thêm minh chứng kiểm thử cho phần kiến trúc và nêu lý do mốc M3 bị trễ.", date: "2026-11-01" },
      report: REPORTS[0],
      openSurveys: 1,
      surveyCloseDate: "2026-11-08",
      resultPublished: false
    });
  },

  getLecturerDashboard(): Promise<LecturerDashboardData> {
    return wait({
      lecturer: P("lecturer-demo-01", "GV Demo 01", "GV"),
      courses: [
        { code: "PD-DEMO", name: "Project Design (demo)", students: 30, groups: 7, openTopics: 6, studentsWithoutGroup: 3 },
        { code: "PD-DEMO-B", name: "Project Design lớp B (demo)", students: 22, groups: 5, openTopics: 5, studentsWithoutGroup: 0 }
      ],
      queue: [
        { id: "q1", kind: "registration", title: "Đăng ký đề tài GRP-DEMO-05", courseCode: "PD-DEMO", waitingDays: 1, href: "/giang-vien/hang-duyet" },
        { id: "q2", kind: "topic-change", title: "GRP-DEMO-02 xin đổi đề tài", courseCode: "PD-DEMO", waitingDays: 2, href: "/giang-vien/hang-duyet" },
        { id: "q3", kind: "plan", title: "Kế hoạch v1 GRP-DEMO-06", courseCode: "PD-DEMO", waitingDays: 3, href: "/giang-vien" },
        { id: "q4", kind: "report", title: "Báo cáo tiến độ 1 GRP-DEMO-01", courseCode: "PD-DEMO", waitingDays: 4, href: "/giang-vien" },
        { id: "q5", kind: "report", title: "Báo cáo tiến độ 1 GRP-DEMO-B2", courseCode: "PD-DEMO-B", waitingDays: 1, href: "/giang-vien" }
      ],
      groupProgress: [
        { groupId: "GRP-DEMO-01", done: 10, total: 13, overdue: 0 },
        { groupId: "GRP-DEMO-02", done: 6, total: 12, overdue: 1 },
        { groupId: "GRP-DEMO-03", done: 7, total: 14, overdue: 1 },
        { groupId: "GRP-DEMO-04", done: 9, total: 11, overdue: 0 },
        { groupId: "GRP-DEMO-06", done: 4, total: 12, overdue: 2 }
      ],
      weeklyDone: [
        { weekStart: "06/10", count: 3 },
        { weekStart: "13/10", count: 8 },
        { weekStart: "20/10", count: 12 },
        { weekStart: "27/10", count: 10 },
        { weekStart: "03/11", count: 3, partial: true }
      ],
      registration: { APPROVED: 5, SUBMITTED: 1, FORMING: 1, REJECTED: 0 },
      watchlist: [
        { groupId: "GRP-DEMO-07", reason: "mới 2/5 thành viên, chưa chọn đề tài" },
        { groupId: "GRP-DEMO-06", reason: "có 2 task quá hạn" }
      ]
    });
  },

  getAdminDashboard(): Promise<AdminDashboardData> {
    const days = ["20/10", "21/10", "22/10", "23/10", "24/10", "25/10", "26/10", "27/10", "28/10", "29/10", "30/10", "31/10", "01/11", "02/11"];
    const counts = [18, 22, 25, 21, 9, 6, 24, 28, 31, 27, 30, 11, 8, 26];
    return wait({
      users: 56,
      activeUsers: 54,
      courses: 2,
      groups: 12,
      approvedGroups: 9,
      topics: 11,
      fullTopics: 3,
      dailyLogins: days.map((date, i) => ({ date, count: counts[i] })),
      usersByRole: [
        { role: "Sinh viên", count: 52 },
        { role: "Giảng viên", count: 3 },
        { role: "Người chấm", count: 2 },
        { role: "Quản trị", count: 1 }
      ],
      users_sample: [
        { name: "GV Demo 01", initials: "GV", scope: "PD-DEMO, PD-DEMO-B", roles: ["lecturer", "evaluator"], active: true },
        { name: "GV Demo 02", initials: "GV", scope: "PD-DEMO", roles: ["lecturer", "evaluator"], active: true },
        { name: "SV Demo 01", initials: "01", scope: "PD-DEMO", roles: ["student"], active: true },
        { name: "SV Demo 09", initials: "09", scope: "PD-DEMO", roles: ["student"], active: false }
      ],
      setup: [
        { id: "group-size", label: "Quy mô nhóm 3–5 sinh viên", state: "READY" },
        { id: "sso", label: "Đăng nhập SSO của trường", state: "PENDING_POLICY" },
        { id: "scoring-formula", label: "Rubric và công thức điểm", state: "NOT_CONFIGURED" },
        { id: "report-schedule", label: "Lịch nộp báo cáo", state: "PENDING_POLICY" },
        { id: "evidence-storage", label: "Lưu trữ và quét tệp minh chứng", state: "PENDING_POLICY" },
        { id: "publish-policy", label: "Chính sách công bố kết quả", state: "PENDING_POLICY" },
        { id: "survey-anonymity", label: "Quy tắc ẩn danh khảo sát", state: "PENDING_POLICY" }
      ]
    });
  },

  getGroupWorkspace(): Promise<GroupWorkspace> {
    return wait({
      group: { id: "GRP-DEMO-03", courseCode: "PD-DEMO", registration: "FORMING", members: MEMBERS_DRAFT },
      topics: TOPICS,
      joinRequests: [{ student: SV07, message: "Mình muốn làm phần giao diện đặt lịch." }]
    });
  },
  submitRegistration: () => mutate("submitRegistration"),
  requestTopicChange: () => mutate("requestTopicChange"),
  getPlan: () => wait(PLAN),
  getTasks: () => wait(TASKS),
  transitionTask: () => mutate("transitionTask"),
  getReports: () => wait(REPORTS),
  getEvidence: () => wait(EVIDENCE),
  submitReport: () => mutate("submitReport"),
  getSurvey: () => wait(SURVEY),
  submitSurvey: () => mutate("submitSurvey"),
  getReviewQueue() {
    return wait({
      registrations: [
        {
          groupId: "GRP-DEMO-05",
          topic: TOPICS[1],
          submittedBy: "SV Demo 11",
          submittedAt: "2026-11-01T09:40",
          members: [
            { ...P("student-demo-11", "SV Demo 11", "11"), membership: "CONFIRMED" as const, isLeader: true },
            { ...P("student-demo-12", "SV Demo 12", "12"), membership: "CONFIRMED" as const },
            { ...P("student-demo-13", "SV Demo 13", "13"), membership: "CONFIRMED" as const },
            { ...P("student-demo-14", "SV Demo 14", "14"), membership: "CONFIRMED" as const }
          ]
        }
      ],
      topicChanges: [
        {
          groupId: "GRP-DEMO-02",
          from: TOPICS[1],
          to: { id: "TOP-DEMO-09", title: "Quản lý thiết bị phòng lab", lecturer: "GV Demo 02", taken: 1, capacity: 2 },
          reason: "Dữ liệu học vụ cho chatbot không truy cập được trong học phần. Đề tài thiết bị dùng lại được phần khảo sát nhóm đã làm.",
          submittedBy: "SV Demo 21",
          submittedAt: "2026-10-31T16:05",
          status: "PENDING" as const
        }
      ]
    });
  },
  decideRegistration: () => mutate("decideRegistration"),
  decideTopicChange: () => mutate("decideTopicChange"),
  getEvaluation() {
    return wait({
      rubric: !mockScenario.rubricAttached ? null : {
        id: "RB-DEMO",
        version: "v0.1",
        approved: false,
        levels: [
          { key: "A", short: "Rất tốt", description: "Đầy đủ, nhất quán, có minh chứng" },
          { key: "B", short: "Tốt", description: "Đầy đủ, còn vài điểm chưa nhất quán" },
          { key: "C", short: "Đạt", description: "Thiếu một số phần quan trọng" },
          { key: "D", short: "Chưa đạt", description: "Chưa đáp ứng yêu cầu" }
        ],
        criteria: [
          { id: "c1", title: "Phân tích yêu cầu", description: "Yêu cầu rõ, có căn cứ từ người dùng.", evidence: ["tong-hop-khao-sat.xlsx"] },
          { id: "c2", title: "Thiết kế hệ thống", description: "Kiến trúc, dữ liệu, giao diện nhất quán với yêu cầu.", evidence: ["kien-truc-tong-the.pdf", "erd-dat-lich-v3.pdf"] },
          { id: "c3", title: "Tiến độ và phối hợp", description: "Bám kế hoạch, xử lý trễ mốc.", evidence: [] },
          { id: "c4", title: "Báo cáo và minh chứng", description: "Báo cáo rõ ràng, minh chứng đủ.", evidence: ["bien-ban-review.pdf"] }
        ]
      } as const,
      targets: [
        {
          groupId: "GRP-DEMO-03",
          state: "IN_PROGRESS" as const,
          completed: 1,
          draft: { levels: { c1: "B", c2: "A" }, comments: { c1: "Yêu cầu đầy đủ, có phỏng vấn người dùng; nên ưu tiên hóa rõ hơn." } }
        },
        { groupId: "GRP-DEMO-01", state: "NOT_STARTED" as const, completed: 0 },
        { groupId: "GRP-DEMO-04", state: "SUBMITTED" as const, completed: 4 }
      ]
    });
  },
  submitEvaluation: () => mutate("submitEvaluation"),
  getResults() {
    return wait({
      formulaApproved: mockScenario.formulaApproved,
      groups: RESULTS,
      individuals: [
        { student: SV01, groupId: "GRP-DEMO-03", sheetsSubmitted: 1, sheetsRequired: 1, value: null },
        { student: SV04, groupId: "GRP-DEMO-03", sheetsSubmitted: 1, sheetsRequired: 1, value: null },
        { student: SV06, groupId: "GRP-DEMO-03", sheetsSubmitted: 0, sheetsRequired: 1, value: null },
        { student: SV07, groupId: "GRP-DEMO-03", sheetsSubmitted: 1, sheetsRequired: 1, value: null }
      ]
    });
  },
  setResultStatus: () => mutate("setResultStatus")
};
