// BT-AI-01 · Rà soát báo cáo
// Chọn phiên bản báo cáo (tham số ?report=<id> từ màn nộp bài, hoặc chọn mốc/phiên bản của nhóm), chạy rà soát
// (quy tắc chạy ngay, mô hình chạy nền và được thăm dò) rồi xem cảnh báo/tóm tắt/thay đổi.
import { useEffect, useMemo, useState } from "react";
import { Button, Chip } from "../../../ui";
import { Empty, Load, useData, when } from "../../../workspace/shared";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import {
  reportReviewLatest,
  runReportReview,
  useRunPolling,
  type MilestoneItem,
  type ReportReviewResult,
} from "../report-review/api";
import { ReportReviewResultView } from "../report-review/ReportReviewResultView";
import "../../../styles/ai-report-review.css";

export function ReportReviewPanel(props: AiPanelProps) {
  const fixed = props.params.get("report");
  const milestones = useData<{ milestones: MilestoneItem[] }>(
    props.groupId ? "/ai/report-review/groups/" + encodeURIComponent(props.groupId) + "/reports" : null,
  );
  const [chosen, setChosen] = useState<string | null>(fixed);
  return (
    <div className="rr-panel">
      <header className="rr-intro">
        <h2 className="pd-h2">Rà soát báo cáo theo đề bài</h2>
        <p>
          AI so báo cáo đã nộp với mô tả và kết quả mong đợi của mốc: báo thiếu/lệch/dư kèm vị trí, gợi ý sửa và
          đoạn nháp để nhóm tự hoàn thiện; giảng viên xem tóm tắt có số trang và điểm thay đổi so với lần nộp trước.
        </p>
      </header>
      {!props.groupId ? (
        <Empty>Chọn nhóm làm ngữ cảnh để xem báo cáo.</Empty>
      ) : (
        <Load state={milestones}>
          {(m) => (
            <ReportPicker
              milestones={m.milestones}
              value={chosen}
              onChange={setChosen}
            />
          )}
        </Load>
      )}
      {chosen && <ReportReviewRunner key={chosen} reportId={chosen} {...props} />}
    </div>
  );
}

function ReportPicker({
  milestones,
  value,
  onChange,
}: {
  milestones: MilestoneItem[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  const withVersions = useMemo(() => milestones.filter((m) => m.versions.length > 0), [milestones]);
  const current =
    withVersions.find((m) => m.versions.some((v) => v.id === value)) ??
    [...withVersions].sort((a, b) => b.versions[0].submittedAt.localeCompare(a.versions[0].submittedAt))[0];
  useEffect(() => {
    if (!value && current) onChange(current.versions[0].id);
  }, [value, current, onChange]);
  if (withVersions.length === 0)
    return <Empty>Nhóm chưa nộp báo cáo nào cho các mốc giảng viên giao.</Empty>;
  return (
    <div className="ai-context rr-picker">
      <label className="ai-context__field">
        <span>Mốc báo cáo</span>
        <select
          value={current?.id ?? ""}
          onChange={(e) => {
            const m = withVersions.find((x) => x.id === e.target.value);
            if (m) onChange(m.versions[0].id);
          }}
        >
          {withVersions.map((m) => (
            <option key={m.id} value={m.id}>
              {m.title} · {m.kind === "Final" ? "cuối kỳ" : "tiến độ"}
            </option>
          ))}
        </select>
      </label>
      {current && (
        <label className="ai-context__field">
          <span>Phiên bản</span>
          <select value={value ?? ""} onChange={(e) => onChange(e.target.value)}>
            {current.versions.map((v) => (
              <option key={v.id} value={v.id}>
                Phiên bản {v.version} · {when(v.submittedAt)}
                {v.decision === "RevisionRequested" ? " · cần sửa" : v.decision === "Approved" ? " · đã duyệt" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

function ReportReviewRunner({ reportId, role, modelReady }: AiPanelProps & { reportId: string }) {
  const latest = useData<Awaited<ReturnType<typeof reportReviewLatest>>>(
    "/ai/report-review/reports/" + encodeURIComponent(reportId),
  );
  const action = useAiAction<ReportReviewResult>();
  const { run, setRun } = action;
  const loaded = !latest.loading;
  useEffect(() => {
    if (latest.data?.run) setRun(latest.data.run);
  }, [latest.data, setRun]);
  useRunPolling(run, setRun);
  const running = action.busy || run?.status === "Running";
  return (
    <Load state={latest}>
      {(d) => (
        <section className="rr-runner" aria-label="Rà soát phiên bản báo cáo">
          <div className="rr-runner__meta">
            <div>
              <strong>{d.report.milestoneTitle}</strong>
              <span className="section-note">
                {" "}
                · phiên bản {d.report.version} · nộp {when(d.report.submittedAt)}
                {d.report.late ? " · nộp trễ" : ""}
              </span>
            </div>
            <div className="pd-row">
              {!modelReady && <Chip tone="warning">Chỉ quy tắc (mô hình chưa sẵn sàng)</Chip>}
              <Button
                icon={run ? "refresh" : "bulb"}
                disabled={running || !loaded}
                onClick={() => void action.execute(() => runReportReview(reportId, !!run))}
              >
                {run ? "Rà soát lại" : "Rà soát bằng AI"}
              </Button>
            </div>
          </div>
          <AiError message={action.error} />
          {running && (
            <AiBusy>
              AI đang đọc báo cáo, đối chiếu đề bài
              {modelReady ? " và viết gợi ý (báo cáo dài có thể mất vài phút)…" : "…"}
            </AiBusy>
          )}
          {run?.status === "Failed" && (
            <AiError message={"Lần rà soát trước không hoàn tất (" + (run.errorCode ?? "lỗi") + "). Hãy chạy lại."} />
          )}
          {run?.status === "Completed" && run.result && (
            <AiResultFrame run={run} title="Kết quả rà soát báo cáo" onChange={setRun}>
              <ReportReviewResultView result={run.result} role={role} />
            </AiResultFrame>
          )}
          {!run && loaded && !running && (
            <p className="section-note">
              Chưa có kết quả rà soát cho phiên bản này. Bấm “Rà soát bằng AI” để bắt đầu.
            </p>
          )}
        </section>
      )}
    </Load>
  );
}
