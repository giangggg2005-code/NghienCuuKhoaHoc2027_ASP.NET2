// Màn "Trợ lý AI" (/lam-viec/tro-ly-ai): chọn nhóm làm ngữ cảnh rồi mở từng chức năng BT-AI-01..11.
// Deep link: ?chuc-nang=<key>&nhom=<groupId>&... (các màn khác dẫn sang với tham số của đối tượng).
import { useEffect, useMemo, type ComponentType, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { currentPlatformRole, type Group } from "../../adapters/platform";
import { Banner, Chip, Icon, PageHeader } from "../../ui";
import { Empty, Load, useData } from "../../workspace/shared";
import type { AiFeatureKey, AiStatus } from "./api";
import type { AiPanelProps } from "./components";
import { ContextAssistantPanel } from "./panels/ContextAssistantPanel";
import { ContributionDraftPanel } from "./panels/ContributionDraftPanel";
import { GradeForecastPanel } from "./panels/GradeForecastPanel";
import { InterviewTranscriptPanel } from "./panels/InterviewTranscriptPanel";
import { PollCoordinatorPanel } from "./panels/PollCoordinatorPanel";
import { ProgressRiskPanel } from "./panels/ProgressRiskPanel";
import { RecommendationsPanel } from "./panels/RecommendationsPanel";
import { ReportReviewPanel } from "./panels/ReportReviewPanel";
import { SlideReviewPanel } from "./panels/SlideReviewPanel";
import { SurveyInsightsPanel } from "./panels/SurveyInsightsPanel";
import { TopicAdvisorPanel } from "./panels/TopicAdvisorPanel";
import "../../styles/ai.css";

const PANELS: Record<AiFeatureKey, ComponentType<AiPanelProps>> = {
  "report-review": ReportReviewPanel,
  "topic-advisor": TopicAdvisorPanel,
  "context-assistant": ContextAssistantPanel,
  "poll-coordinator": PollCoordinatorPanel,
  "survey-insights": SurveyInsightsPanel,
  "slide-review": SlideReviewPanel,
  "interview-transcript": InterviewTranscriptPanel,
  "progress-risk": ProgressRiskPanel,
  "contribution-draft": ContributionDraftPanel,
  "grade-forecast": GradeForecastPanel,
  recommendations: RecommendationsPanel,
};

/** Đường dẫn tới một chức năng AI (dùng ở các màn khác và trợ lý hỏi đáp). */
export function aiFeaturePath(
  feature: AiFeatureKey,
  params: Record<string, string | null | undefined> = {},
) {
  const search = new URLSearchParams({ "chuc-nang": feature });
  for (const [key, value] of Object.entries(params))
    if (value) search.set(key, value);
  return "/lam-viec/tro-ly-ai?" + search.toString();
}

/** `headerActions`: nút/công tắc do trang Trợ lý AI hợp nhất đặt lên đầu trang (đổi sang Trợ lý tổng hợp). */
export function AiWorkspace({ headerActions }: { headerActions?: ReactNode } = {}) {
  const status = useData<AiStatus>("/ai/status");
  const groups = useData<{ items: Group[] }>("/groups?pageSize=100");
  return (
    <div className="ai-workspace">
      <PageHeader
        title="Trợ lý AI"
        subtitle="AI chạy trên máy chủ của trường, chỉ đọc dữ liệu bạn được phép xem và chỉ đưa ra gợi ý để bạn tự kiểm tra."
        actions={headerActions}
      />
      <Load state={status}>
        {(s) => (
          <Load state={groups}>
            {(g) => <AiWorkspaceBody status={s} groups={g.items} />}
          </Load>
        )}
      </Load>
    </div>
  );
}

function AiWorkspaceBody({ status, groups }: { status: AiStatus; groups: Group[] }) {
  const [params, setParams] = useSearchParams();
  const role = (currentPlatformRole() === "lecturer" ? "lecturer" : "student") as
    | "student"
    | "lecturer";
  const usable = useMemo(
    () =>
      groups.filter((g) => (role === "lecturer" ? g.isTeacher : g.isMember)),
    [groups, role],
  );
  const feature = (params.get("chuc-nang") as AiFeatureKey | null) ??
    status.features[0]?.key ??
    "report-review";
  const groupId = params.get("nhom") ?? usable[0]?.id ?? null;
  const group = usable.find((g) => g.id === groupId) ?? null;

  useEffect(() => {
    if (!params.get("nhom") && usable[0]) {
      const next = new URLSearchParams(params);
      next.set("nhom", usable[0].id);
      setParams(next, { replace: true });
    }
  }, [params, setParams, usable]);

  function select(key: string, value: string) {
    const next = new URLSearchParams(params);
    next.set(key, value);
    if (key === "chuc-nang") for (const k of [...next.keys()]) if (!["chuc-nang", "nhom"].includes(k)) next.delete(k);
    setParams(next);
  }

  const Panel = PANELS[feature];
  const current = status.features.find((f) => f.key === feature);
  return (
    <>
      <AiStatusBanner status={status} />
      <div className="ai-layout">
        <nav className="ai-nav" aria-label="Chức năng trợ lý AI">
          {status.features.map((f) => (
            <button
              key={f.key}
              type="button"
              className={"ai-nav__item" + (f.key === feature ? " is-active" : "")}
              aria-current={f.key === feature ? "page" : undefined}
              onClick={() => select("chuc-nang", f.key)}
            >
              <span className="ai-nav__code">{f.code}</span>
              <span>{f.label}</span>
            </button>
          ))}
        </nav>
        <div className="ai-main">
          <div className="ai-context">
            <label className="ai-context__field">
              <span>Nhóm làm ngữ cảnh</span>
              <select
                value={group?.id ?? ""}
                onChange={(e) => select("nhom", e.target.value)}
                disabled={usable.length === 0}
              >
                {usable.length === 0 && <option value="">Chưa có nhóm</option>}
                {usable.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {g.courseCode ? " · " + g.courseCode : ""}
                  </option>
                ))}
              </select>
            </label>
            {current && <Chip tone="info">{current.code}</Chip>}
          </div>
          {usable.length === 0 && feature !== "context-assistant" ? (
            <Empty>
              {role === "lecturer"
                ? "Bạn chưa phụ trách nhóm nào trong các lớp đang ghi danh."
                : "Bạn chưa thuộc nhóm nào. Hãy tham gia hoặc tạo nhóm trong học phần trước."}
            </Empty>
          ) : Panel ? (
            <Panel
              key={feature + ":" + (group?.id ?? "")}
              role={role}
              groupId={group?.id ?? null}
              courseId={group?.courseId ?? null}
              params={params}
              modelReady={status.available && status.modelReady}
              visionReady={status.available && status.visionReady}
              whisperReady={status.whisperReady}
            />
          ) : (
            <Empty>Chức năng không có trong vai trò hiện tại.</Empty>
          )}
        </div>
      </div>
    </>
  );
}

export function AiStatusBanner({ status }: { status: AiStatus }) {
  if (!status.enabled)
    return (
      <Banner tone="warning" title="Trợ lý AI đang tắt">
        Quản trị viên đã tắt AI trên máy chủ (AI_ENABLED=false).
      </Banner>
    );
  if (!status.available)
    return (
      <Banner tone="warning" title="Chưa kết nối mô hình AI cục bộ">
        Máy chủ chưa chạy Ollama. Các phần dùng quy tắc cục bộ vẫn hoạt động; phần cần mô hình ngôn ngữ sẽ báo lỗi cho tới khi Ollama được bật.
      </Banner>
    );
  if (!status.modelReady)
    return (
      <Banner tone="warning" title="Chưa có mô hình ngôn ngữ">
        Hãy tải mô hình <code>{status.model}</code> vào Ollama trên máy chủ.
      </Banner>
    );
  return (
    <p className="ai-status-line">
      <Icon name="check" size={14} /> Mô hình {status.model}
      {status.visionReady ? " · thị giác " + status.visionModel : ""}
      {status.whisperReady ? " · nhận dạng giọng nói" : ""} · chạy cục bộ, không gửi dữ liệu ra ngoài
    </p>
  );
}
