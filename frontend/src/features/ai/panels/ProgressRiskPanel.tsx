// BT-AI-08 · Rủi ro tiến độ & điểm nghẽn: điểm rủi ro cộng theo quy tắc minh bạch (không phải xác suất),
// điểm nghẽn từ chuỗi chờ trong bình luận/tin nhắn, tải công việc, dồn việc cuối kỳ; mô hình chỉ tóm tắt nguyên nhân.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Banner, Button, Card, Chip, HBarList, ProgressBar } from "../../../ui";
import { Empty } from "../../../workspace/shared";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import {
  latestProgressRisk,
  runProgressRisk,
  type ProgressRiskResult,
  type ProgressRiskRun,
  type RiskLevel,
} from "../progress-risk/api";
import "../../../styles/ai-progress-risk.css";

const TONE: Record<RiskLevel, "danger" | "warning" | "success"> = { high: "danger", medium: "warning", low: "success" };

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "—");

export function ProgressRiskPanel({ role, groupId, modelReady }: AiPanelProps) {
  const action = useAiAction<ProgressRiskResult>();
  const { setRun, setError } = action;
  const [loadingLatest, setLoadingLatest] = useState(false);

  useEffect(() => {
    let alive = true;
    setRun(null);
    setError("");
    if (!groupId) return;
    setLoadingLatest(true);
    latestProgressRisk(groupId)
      .then((r) => alive && setRun(r.run))
      .catch(() => undefined)
      .finally(() => alive && setLoadingLatest(false));
    return () => {
      alive = false;
    };
  }, [groupId, setRun, setError]);

  if (!groupId) return <Empty>Chọn nhóm để chẩn đoán rủi ro tiến độ.</Empty>;

  const run = action.run as ProgressRiskRun | null;
  const r = run?.result ?? null;
  const analyse = (refresh = false) =>
    void action.execute(() => runProgressRisk(groupId, { useModel: modelReady, refresh }));

  return (
    <div className="ai-risk">
      <header className="ai-risk__head">
        <h2>Rủi ro tiến độ &amp; điểm nghẽn</h2>
        <p className="section-note">
          Điểm rủi ro 0–100 cộng từ các yếu tố có thể kiểm tra (quá hạn, chậm so với thời gian, lâu không cập nhật, dồn
          việc cuối kỳ, quá tải, việc chờ nhau…). Đây không phải xác suất; trợ lý không tự sửa nhiệm vụ.
        </p>
      </header>
      {!modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Điểm rủi ro và điểm nghẽn vẫn tính đầy đủ bằng quy tắc; phần tóm tắt nguyên nhân dùng câu mẫu.
        </Banner>
      )}
      <div className="pd-row">
        <Button icon="chart" disabled={action.busy} onClick={() => analyse(false)}>
          {r ? "Chẩn đoán lại hôm nay" : "Chẩn đoán tiến độ nhóm"}
        </Button>
        {r && (
          <Button variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
            Tính lại từ đầu
          </Button>
        )}
      </div>
      {action.busy && <AiBusy>Đang tổng hợp nhiệm vụ, mốc, bình luận và tin nhắn của nhóm…</AiBusy>}
      {loadingLatest && !action.busy && <AiBusy>Đang tải lần chẩn đoán gần nhất…</AiBusy>}
      <AiError message={action.error} />
      {run && r && (
        <AiResultFrame run={run} title={"Chẩn đoán: " + r.groupName} onChange={action.setRun}>
          {(run.alertsSent ?? 0) > 0 && (
            <Banner tone="warning" title="Đã gửi cảnh báo rủi ro cao">
              {run.alertsSent} thành viên và giảng viên phụ trách nhận cảnh báo trong trợ lý (mỗi ngày tối đa một lần).
            </Banner>
          )}
          <section className={"ai-risk__score is-" + r.level} aria-label="Điểm rủi ro">
            <div className="ai-risk__number">
              <strong>{r.score}</strong>
              <span>/100</span>
            </div>
            <div className="ai-risk__scale">
              <Chip tone={TONE[r.level]} icon={r.level === "low" ? "check" : "warn"}>
                Rủi ro {r.levelLabel.toLowerCase()}
              </Chip>
              <div className="ai-risk__track" role="img" aria-label={"Điểm rủi ro " + r.score + " trên 100"}>
                <span className="ai-risk__fill" style={{ width: Math.min(100, r.score) + "%" }} />
                <span className="ai-risk__mark" style={{ left: r.policy.mediumScore + "%" }} title="Ngưỡng trung bình" />
                <span className="ai-risk__mark" style={{ left: r.policy.highScore + "%" }} title="Ngưỡng cao" />
              </div>
              <small>
                Ngưỡng: ≥ {r.policy.mediumScore} trung bình, ≥ {r.policy.highScore} cao · chính sách {r.policy.level} (lâu
                không cập nhật sau {r.policy.staleDays} ngày) · đánh giá lúc {new Date(r.assessedAt).toLocaleString("vi-VN")}
              </small>
            </div>
          </section>
          <p className="ai-risk__summary">{role === "lecturer" ? r.lecturerSummary : r.studentSummary}</p>

          <Card title="Các yếu tố cộng điểm" meta={r.method}>
            {r.factors.length === 0 ? (
              <p className="section-note">Không có yếu tố rủi ro nào được cộng điểm.</p>
            ) : (
              <ul className="ai-risk__factors">
                {r.factors.map((f) => (
                  <li key={f.code}>
                    <span className="ai-risk__points">+{f.points}</span>
                    <div>
                      <strong>{f.label}</strong>
                      <p>{f.detail}</p>
                      {f.evidence.length > 0 && (
                        <div className="ai-risk__evidence">
                          {f.evidence.map((e) => (
                            <Chip key={e.id} tone="neutral">
                              {e.title ?? "—"}
                            </Chip>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="ai-risk__grid">
            <Card title="Điểm nghẽn" meta="Việc đang chờ việc khác hoặc được nhắc là “chờ/đợi/chưa có”.">
              {r.bottlenecks.length === 0 ? (
                <p className="section-note">Chưa thấy việc nào bị chặn bởi việc khác.</p>
              ) : (
                <ul className="ai-risk__list">
                  {r.bottlenecks.map((b) => (
                    <li key={b.taskId}>
                      <Link to={"/lam-viec/nhiem-vu/" + b.taskId}>{b.title}</Link>
                      {b.waitingOnId && (
                        <span>
                          {" "}
                          chờ <Link to={"/lam-viec/nhiem-vu/" + b.waitingOnId}>{b.waitingOnTitle}</Link>
                        </span>
                      )}
                      <small>
                        Tín hiệu: {b.signals.join(", ")} · {b.mentions} lần nhắc
                      </small>
                      <p>{b.suggestion}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Tải công việc theo thành viên" meta={"Quá tải khi gấp " + r.policy.overloadRatio + " lần mức trung bình."}>
              {r.loads.length === 0 ? (
                <p className="section-note">Chưa có việc đang mở.</p>
              ) : (
                <>
                  <HBarList
                    items={r.loads.map((l) => ({
                      label: l.name + (l.overdue ? " (" + l.overdue + " quá hạn)" : ""),
                      value: l.openTasks,
                    }))}
                  />
                  <ul className="ai-risk__loads">
                    {r.loads
                      .filter((l) => l.ratio >= r.policy.overloadRatio && l.openTasks >= 2)
                      .map((l) => (
                        <li key={l.userId}>
                          <Chip tone="warning">Quá tải</Chip> {l.name}: khối lượng còn lại gấp {l.ratio.toFixed(1)} lần trung bình
                        </li>
                      ))}
                  </ul>
                </>
              )}
            </Card>
          </div>

          <Card
            title="Mốc và dồn việc cuối kỳ"
            meta={
              "Khối lượng còn lại đến hạn trong 25% cuối kỳ: " +
              r.crunch.share +
              "% (ngưỡng " +
              r.crunch.threshold +
              "%)" +
              (r.crunch.from ? " · " + day(r.crunch.from) + " → " + day(r.crunch.to) : "")
            }
          >
            {r.milestones.length === 0 ? (
              <p className="section-note">Nhóm chưa có mốc công việc.</p>
            ) : (
              <ul className="ai-risk__milestones">
                {r.milestones.map((m) => (
                  <li key={m.id}>
                    <div className="ai-risk__milestone-head">
                      <strong>{m.title}</strong>
                      <span>
                        Hạn {day(m.dueAt)} ·{" "}
                        {m.daysLeft < 0 ? "đã qua " + Math.abs(Math.round(m.daysLeft)) + " ngày" : "còn " + m.daysLeft + " ngày"}
                      </span>
                      <Chip tone={m.reported ? "success" : m.daysLeft < 0 ? "danger" : "neutral"}>
                        {m.reported ? "Đã có báo cáo" : "Chưa có báo cáo"}
                      </Chip>
                    </div>
                    <ProgressBar value={m.averageProgress} total={100} label={"Tiến độ trung bình mốc " + m.title} />
                    <small>
                      {m.completed}/{m.tasks} việc xong hoặc đã nộp · tiến độ trung bình {m.averageProgress}%
                    </small>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="ai-risk__grid">
            <Card title="Gợi ý chia lại hoặc tách nhỏ việc" meta="Trưởng nhóm tự quyết định; trợ lý không sửa nhiệm vụ.">
              {r.suggestions.length === 0 ? (
                <p className="section-note">Chưa có gợi ý.</p>
              ) : (
                <ul className="ai-risk__bullets">
                  {r.suggestions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title="Nguyên nhân (mô hình tóm tắt)" meta="Từ bình luận và tin nhắn liên quan, không trích nguyên văn.">
              {r.causes.length === 0 ? (
                <p className="section-note">
                  {run.engine === "rules" ? "Chưa có tóm tắt của mô hình (chạy bằng quy tắc)." : "Mô hình không nêu nguyên nhân cụ thể."}
                </p>
              ) : (
                <ul className="ai-risk__bullets">
                  {r.causes.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {r.peerResults.length > 0 && (
            <Card title="Kết quả trợ lý AI khác của nhóm">
              <ul className="ai-risk__list">
                {r.peerResults.map((p) => (
                  <li key={p.feature}>
                    <strong>{p.label}</strong> · {day(p.createdAt)} · {p.issues} vấn đề, {p.todos} việc cần làm
                    {p.examples.length > 0 && <small>{p.examples.join(" · ")}</small>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {role === "lecturer" && (
            <details className="ai-risk__other">
              <summary>Bản tóm tắt gửi nhóm sinh viên</summary>
              <p>{r.studentSummary}</p>
            </details>
          )}
          <p className="section-note">
            Dữ liệu: {r.sources.tasks} nhiệm vụ, {r.sources.milestones} mốc, {r.sources.reports} báo cáo, {r.sources.comments} bình
            luận, {r.sources.messages} tin nhắn 14 ngày gần nhất. {r.notice}
          </p>
        </AiResultFrame>
      )}
    </div>
  );
}
