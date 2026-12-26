// BT-AI-05 · Phân tích khảo sát mở: gom cụm ý kiến, cảm xúc, góp ý chuyên gia tách riêng, đoạn tổng hợp và
// danh sách phản hồi cần rà soát. Chỉ phân tích tổng hợp phản hồi "Đã nhận"; không lộ danh tính.
import { useEffect, useState } from "react";
import { Banner, Button, Chip, LinkButton } from "../../../ui";
import { Empty, useData } from "../../../workspace/shared";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import {
  latestSurveyInsights,
  runSurveyInsights,
  type InsightSurvey,
  type SurveyInsight,
} from "../survey-insights/api";
import { SurveyInsightView } from "../survey-insights/SurveyInsightView";
import "../../../styles/ai-survey-insights.css";

const STATUS: Record<string, string> = {
  Draft: "Nháp",
  Open: "Đang mở",
  Paused: "Tạm dừng",
  Closed: "Đã đóng",
};

export function SurveyInsightsPanel({ role, groupId, params, modelReady }: AiPanelProps) {
  const [surveyId, setSurveyId] = useState(params.get("survey") ?? "");
  const surveys = useData<{ items: InsightSurvey[] }>(
    "/ai/survey-insights/surveys" + (groupId ? "?groupId=" + encodeURIComponent(groupId) : ""),
  );
  const action = useAiAction<SurveyInsight>();
  const { setRun, setError } = action;
  const [loadingLatest, setLoadingLatest] = useState(false);
  const items = surveys.data?.items ?? [];
  const current = items.find((s) => s.id === surveyId);

  useEffect(() => {
    if (!surveyId && items.length > 0) {
      const first = items.find((s) => s.responseCount > 0) ?? items[0];
      setSurveyId(first.id);
    }
  }, [items, surveyId]);

  useEffect(() => {
    let alive = true;
    setRun(null);
    setError("");
    if (!surveyId) return;
    setLoadingLatest(true);
    latestSurveyInsights(surveyId)
      .then((r) => alive && setRun(r.run))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoadingLatest(false));
    return () => {
      alive = false;
    };
  }, [surveyId, setRun, setError]);

  const analyse = (refresh = false) =>
    surveyId && void action.execute(() => runSurveyInsights(surveyId, refresh));

  return (
    <div className="ai-survey">
      <header className="ai-survey__head">
        <h2>Phân tích khảo sát</h2>
        <p className="section-note">
          Gom nhóm câu trả lời tự luận, đo cảm xúc, tách góp ý chuyên gia và soạn đoạn tổng hợp cho báo cáo. Chỉ
          dùng phản hồi đã nhận, phân tích tổng hợp; khảo sát ẩn danh giữ ngưỡng riêng tư như màn thống kê.
        </p>
      </header>
      {!modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Vẫn gom cụm, đếm cảm xúc theo từ điển và lọc phản hồi kém chất lượng; nhãn cụm và nhận định cần Ollama.
        </Banner>
      )}
      <div className="ai-survey__pick">
        <label className="ai-survey__field">
          <span>Khảo sát của nhóm{role === "student" ? " hoặc của bạn" : ""}</span>
          <select value={surveyId} onChange={(e) => setSurveyId(e.target.value)} disabled={surveys.loading}>
            <option value="">— Chọn khảo sát —</option>
            {params.get("survey") && !items.some((s) => s.id === params.get("survey")) && (
              <option value={params.get("survey")!}>Khảo sát được mở từ màn trước</option>
            )}
            {items.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} · {s.responseCount} phản hồi · {STATUS[s.status] ?? s.status}
              </option>
            ))}
          </select>
        </label>
        {current && (
          <div className="pd-row">
            <Chip tone={current.anonymous ? "info" : "neutral"}>
              {current.anonymous ? "Ẩn danh · chỉ tổng hợp" : "Có định danh"}
            </Chip>
            {(current.isOwner || role === "lecturer") && (
              <LinkButton size="sm" variant="ghost" to={"/lam-viec/khao-sat/" + current.id}>
                Mở màn kết quả khảo sát
              </LinkButton>
            )}
          </div>
        )}
      </div>
      {surveys.data && items.length === 0 && !params.get("survey") && (
        <Empty>Nhóm chưa có khảo sát nào. Hãy tạo khảo sát và thu thập phản hồi trước.</Empty>
      )}
      <AiError message={surveys.error} />
      <div className="pd-row">
        <Button icon="bulb" disabled={!surveyId || action.busy} onClick={() => analyse(false)}>
          Phân tích bằng AI
        </Button>
      </div>
      {action.busy && <AiBusy>AI đang gom nhóm ý kiến và tổng hợp kết quả…</AiBusy>}
      {loadingLatest && !action.busy && <AiBusy>Đang tải kết quả đã lưu…</AiBusy>}
      <AiError message={action.error} />
      {action.run?.result && (
        <AiResultFrame run={action.run} title={"Phân tích: " + action.run.result.survey.title} onChange={action.setRun}>
          <div className="pd-row pd-row--between">
            <Chip tone={action.run.engine === "rules" ? "neutral" : "info"}>
              {action.run.engine === "rules" ? "Chỉ quy tắc (chưa có diễn giải của mô hình)" : "Có diễn giải của mô hình"}
            </Chip>
            <Button size="sm" variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
              Phân tích lại
            </Button>
          </div>
          <SurveyInsightView insight={action.run.result} />
        </AiResultFrame>
      )}
    </div>
  );
}
