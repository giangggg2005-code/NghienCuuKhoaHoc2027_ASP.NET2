// BT-AI-10 · Dự báo khoảng điểm theo rubric: mỗi tiêu chí một khoảng [thấp, cao] kèm dẫn chứng và mức tin cậy,
// tiêu chí đang kéo điểm xuống và việc nên làm trước hạn. Nhận xét nháp chỉ hiển thị cho giảng viên. Không ghi điểm.
import { useEffect, useState } from "react";
import { Banner, Button, Card, Chip } from "../../../ui";
import { Empty } from "../../../workspace/shared";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import {
  latestGradeForecast,
  runGradeForecast,
  type Confidence,
  type GradeForecastResult,
} from "../grade-forecast/api";
import "../../../styles/ai-grade-forecast.css";

const TONE: Record<Confidence, "success" | "warning" | "neutral"> = { high: "success", medium: "warning", low: "neutral" };
const n = (v: number) => v.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
const SOURCE: Record<string, string> = {
  selected: "bảng tiêu chí bạn chọn",
  grade: "bảng tiêu chí của bảng điểm nhóm",
  latest: "bảng tiêu chí mới nhất của nhà trường",
};

function RangeBar({ low, high, max, label }: { low: number; high: number; max: number; label: string }) {
  const l = max > 0 ? (low / max) * 100 : 0;
  const h = max > 0 ? (high / max) * 100 : 0;
  return (
    <div className="ai-grade__range" role="img" aria-label={label + ": từ " + n(low) + " đến " + n(high) + " trên " + n(max)}>
      <span className="ai-grade__band" style={{ left: l + "%", width: Math.max(1, h - l) + "%" }} />
    </div>
  );
}

export function GradeForecastPanel({ role, groupId, modelReady }: AiPanelProps) {
  const action = useAiAction<GradeForecastResult>();
  const { setRun, setError } = action;
  const [rubrics, setRubrics] = useState<{ id: string; name: string }[]>([]);
  const [rubricId, setRubricId] = useState("");
  const [loadingLatest, setLoadingLatest] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    setRun(null);
    setError("");
    if (!groupId) return;
    setLoadingLatest(true);
    latestGradeForecast(groupId)
      .then((r) => {
        if (!alive) return;
        setRun(r.run);
        setRubrics(r.rubrics);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoadingLatest(false));
    return () => {
      alive = false;
    };
  }, [groupId, setRun, setError]);

  if (!groupId) return <Empty>Chọn nhóm để xem khoảng điểm tham khảo.</Empty>;

  const r = action.run?.result ?? null;
  const analyse = (refresh = false) =>
    void action.execute(() =>
      runGradeForecast(groupId, { ...(rubricId ? { rubricId } : {}), useModel: modelReady, refresh }),
    );

  async function copyComment(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="ai-grade">
      <header className="ai-grade__head">
        <h2>Dự báo khoảng điểm theo tiêu chí</h2>
        <p className="section-note">
          Quy đổi tiến độ, mức đúng hạn, báo cáo theo mốc, kết quả các trợ lý AI khác và độ gần bài mẫu thành khoảng điểm
          tham khảo cho từng tiêu chí của rubric. Không phải điểm chính thức và không ghi vào bảng điểm.
        </p>
      </header>
      {role === "lecturer" && !modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Khoảng điểm vẫn tính bằng quy tắc; nhận xét nháp dùng câu mẫu từ tiêu chí mạnh/yếu nhất.
        </Banner>
      )}
      <div className="ai-grade__controls">
        <label className="ai-grade__field">
          <span>Bảng tiêu chí</span>
          <select value={rubricId} onChange={(e) => setRubricId(e.target.value)}>
            <option value="">Tự chọn (theo bảng điểm nhóm hoặc bảng mới nhất)</option>
            {rubrics.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <Button icon="award" disabled={action.busy} onClick={() => analyse(false)}>
          Dự báo khoảng điểm
        </Button>
      </div>
      {action.busy && <AiBusy>Đang đối chiếu dẫn chứng với từng tiêu chí…</AiBusy>}
      {loadingLatest && !action.busy && <AiBusy>Đang tải dự báo gần nhất…</AiBusy>}
      <AiError message={action.error} />
      {action.run && r && (
        <AiResultFrame run={action.run} title={"Khoảng điểm tham khảo: " + r.groupName} onChange={action.setRun}>
          <section className="ai-grade__overall" aria-label="Khoảng điểm tổng">
            <div>
              <span className="ai-grade__label">Tổng (thang {r.overall.scale})</span>
              <strong>
                {n(r.overall.low)} – {n(r.overall.high)}
              </strong>
              <small>Trung tâm ước lượng {n(r.overall.center)}</small>
            </div>
            <RangeBar low={r.overall.low} high={r.overall.high} max={r.overall.scale} label="Khoảng điểm tổng" />
            <small>
              Theo {SOURCE[r.rubric.source] ?? "bảng tiêu chí"} “{r.rubric.name}”
              {r.level ? " · cấp độ " + r.level : ""} · {r.samples} bài mẫu trong kho học phần
            </small>
          </section>

          <ul className="ai-grade__criteria">
            {r.criteria.map((c) => (
              <li key={c.id}>
                <div className="ai-grade__criterion-head">
                  <strong>{c.name}</strong>
                  <span>
                    {n(c.low)} – {n(c.high)} / {n(c.max)}
                    {c.weight ? " · trọng số " + n(c.weight <= 1 ? c.weight * 100 : c.weight) + "%" : ""}
                  </span>
                  <Chip tone={TONE[c.confidence]}>Tin cậy {c.confidenceLabel.toLowerCase()}</Chip>
                </div>
                <RangeBar low={c.low} high={c.high} max={c.max} label={c.name} />
                {c.evidence.length > 0 ? (
                  <ul className="ai-grade__evidence">
                    {c.evidence.map((e) => (
                      <li key={e.source + e.text}>
                        <span>{e.source}:</span> {e.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <small>Chưa có dẫn chứng liên quan: khoảng rộng, tin cậy thấp.</small>
                )}
              </li>
            ))}
          </ul>

          <Card title="Tiêu chí đang kéo điểm xuống" meta="Việc nên làm trước hạn gần nhất.">
            {r.pulling.length === 0 ? (
              <p className="section-note">Chưa có tiêu chí nào dưới 75% thang điểm theo dẫn chứng hiện có.</p>
            ) : (
              <ol className="ai-grade__pulling">
                {r.pulling.map((p) => (
                  <li key={p.criterionId}>
                    <strong>{p.name}</strong>
                    {p.deadline && (
                      <small>
                        {p.deadlineLabel} · {new Date(p.deadline).toLocaleString("vi-VN")}
                      </small>
                    )}
                    <ul>
                      {p.actions.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          {r.viewer === "lecturer" && r.lecturerComment && (
            <Card
              title="Nhận xét nháp (chỉ giảng viên)"
              meta="Không gửi cho sinh viên; chỉnh sửa trước khi dùng trong luồng chấm điểm."
              action={
                <Button size="sm" variant="ghost" icon="file" onClick={() => void copyComment(r.lecturerComment!)}>
                  {copied ? "Đã sao chép" : "Sao chép"}
                </Button>
              }
            >
              <p className="ai-grade__comment">{r.lecturerComment}</p>
            </Card>
          )}

          <details className="ai-grade__method">
            <summary>Nguồn dữ liệu và cách tính</summary>
            <p>{r.method}</p>
            <ul>
              {r.sources.map((s) => (
                <li key={s.feature}>
                  {s.label}:{" "}
                  {s.available && s.createdAt
                    ? "có kết quả ngày " + new Date(s.createdAt).toLocaleDateString("vi-VN")
                    : "chưa có kết quả"}
                </li>
              ))}
            </ul>
          </details>
          <div className="pd-row">
            <Button variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
              Tính lại
            </Button>
          </div>
          <p className="section-note">{r.disclaimer}</p>
        </AiResultFrame>
      )}
    </div>
  );
}
