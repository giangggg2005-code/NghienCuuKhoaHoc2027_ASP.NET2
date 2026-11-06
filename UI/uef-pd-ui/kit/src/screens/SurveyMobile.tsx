/**
 * Khảo sát trên điện thoại: mỗi màn một câu, nút lớn (≥ 56px), thanh tiến độ.
 * Ẩn danh: không hiển thị/thu tên, email, mã SV; nói rõ giới hạn khi cơ chế ẩn danh chưa được chốt.
 */
import { useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { adapter, ApiError } from "../adapters";
import { formatDay } from "../domain/rules";
import type { Survey } from "../domain/types";
import { Resource } from "../hooks/useResource";
import { ROUTES } from "../layouts";
import { Button, Chip, DemoBadge, EmptyState, ErrorState, Icon, ProgressBar } from "../ui";

export function SurveyMobile() {
  return (
    <div className="pd-phone">
      {adapter.isDemo && <div className="pd-row" style={{ padding: "8px 16px" }}><DemoBadge /></div>}
      <Resource load={adapter.getSurvey}>{(s) => s.questions.length ? <Flow survey={s} /> : <EmptyState icon="survey" title="Khảo sát chưa có câu hỏi">Bạn có thể quay lại khi khảo sát đã được cấu hình.</EmptyState>}</Resource>
    </div>
  );
}

const SCALE = ["Hoàn toàn không đồng ý", "Không đồng ý", "Bình thường", "Đồng ý", "Rất đồng ý"];

function Flow({ survey }: { survey: Survey }) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | number>>({});
  const [err, setErr] = useState(false);
  const [sent, setSent] = useState<{ mock: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const sending = useRef(false);
  const total = survey.questions.length;
  const q = survey.questions[Math.min(Math.max(step - 1, 0), total - 1)];
  const set = (v: string | number) => {
    setAnswers((a) => ({ ...a, [q.id]: v }));
    setErr(false);
    setFailure(null);
  };
  const missing = (id: string) => answers[id] === undefined || (typeof answers[id] === "string" && !answers[id].trim());
  const next = async () => {
    if (sending.current || sent || !q) return;
    if (q.required && missing(q.id)) return setErr(true);
    if (step < total) {
      setErr(false);
      setStep((current) => current + 1);
      return;
    }
    const unanswered = survey.questions.findIndex((question) => question.required && missing(question.id));
    if (unanswered >= 0) {
      setStep(unanswered + 1);
      setErr(true);
      return;
    }
    sending.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const r = await adapter.submitSurvey({ surveyId: survey.id, answers });
      setSent({ mock: r.mock });
      setStep(total + 1);
    } catch (error) {
      setFailure(error instanceof ApiError ? error : new ApiError("server", 500, "Chưa gửi được câu trả lời."));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <header className="pd-row" style={{ flexWrap: "nowrap", padding: "10px 12px 10px 6px", background: "var(--pd-surface)", borderBottom: "1px solid var(--pd-border)" }}>
        <Link to={ROUTES.student} aria-label="Thoát khảo sát" className="pd-icon-btn" style={{ border: 0 }}>
          <Icon name="x" size={22} />
        </Link>
        <strong style={{ flex: "1 1 auto" }}>{survey.title}</strong>
        {survey.anonymous && <Chip tone="success" icon="shield">Ẩn danh</Chip>}
      </header>

      {step === 0 && (
        <main className="pd-stack" style={{ flex: "1 1 auto", padding: "36px 22px 22px", ["--pd-gap" as string]: "22px" }}>
          <span className="pd-tile" style={{ width: 84, height: 84, borderRadius: 26, background: "var(--pd-primary)", color: "var(--pd-on-primary)" }} aria-hidden="true">
            <Icon name="shieldCheck" size={42} strokeWidth={1.8} />
          </span>
          <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px" }}>
            <h1 className="pd-h1" style={{ fontSize: 26 }}>Nhóm bạn làm việc thế nào?</h1>
            <p className="pd-lead" style={{ fontSize: 16 }}>Ý kiến của bạn giúp giảng viên hỗ trợ nhóm tốt hơn.</p>
          </div>
          <ul className="pd-list" style={{ gap: 14 }}>
            <Fact icon="clock" tone="info">{total} câu, khoảng 3 phút</Fact>
            {survey.anonymous && <Fact icon="eyeOff" tone="success">Không hiện tên hay email của bạn</Fact>}
            <Fact icon="calendar" tone="warning">Hạn trả lời: {formatDay(survey.closesAt)}</Fact>
          </ul>
          <p className="pd-muted pd-small" style={{ margin: 0 }}>Đừng ghi tên người hay chi tiết giúp nhận ra bạn trong câu trả lời tự do.</p>
          <Button size="lg" style={{ marginTop: "auto" }} onClick={() => setStep(1)}>Bắt đầu</Button>
        </main>
      )}

      {step >= 1 && step <= total && (
        <main className="pd-stack" aria-busy={busy} style={{ flex: "1 1 auto", padding: 20, ["--pd-gap" as string]: "20px" }}>
          <div className="pd-stack" style={{ ["--pd-gap" as string]: "8px" }}>
            <span className="pd-muted pd-small" style={{ fontWeight: 600 }}>Câu {step} / {total}</span>
            <ProgressBar value={step} total={total} label="Tiến độ khảo sát" />
          </div>
          <fieldset disabled={busy} style={{ border: 0, margin: 0, padding: 0 }} aria-describedby={err ? "sv-err" : undefined}>
            <legend style={{ fontSize: 22, lineHeight: 1.35, fontWeight: 800, marginBottom: 18, padding: 0 }}>{q.text}</legend>
            {q.type === "scale" && (
              <>
                <div className="pd-scale">
                  {[1, 2, 3, 4, 5].map((v) => (
                    <label key={v} className="pd-option pd-option--big" data-selected={answers[q.id] === v}>
                      <input className="pd-sr-only" type="radio" name={q.id} checked={answers[q.id] === v} onChange={() => set(v)} />
                      <span aria-hidden="true">{v}</span>
                      <span className="pd-sr-only">{SCALE[v - 1]}</span>
                    </label>
                  ))}
                </div>
                <div className="pd-row pd-row--between pd-muted pd-small" aria-hidden="true" style={{ marginTop: 10 }}>
                  <span>Không đồng ý</span>
                  <span>Rất đồng ý</span>
                </div>
              </>
            )}
            {q.type === "choice" && (
              <div className="pd-stack" style={{ ["--pd-gap" as string]: "10px" }}>
                {q.options?.map((o) => (
                  <label key={o} className="pd-option pd-option--left" data-selected={answers[q.id] === o}>
                    <input type="radio" name={q.id} checked={answers[q.id] === o} onChange={() => set(o)} style={{ width: 20, height: 20, accentColor: "var(--pd-primary)" }} />
                    {o}
                  </label>
                ))}
              </div>
            )}
            {q.type === "text" && (
              <>
                <label className="pd-sr-only" htmlFor="sv-txt">Góp ý của bạn</label>
                <textarea id="sv-txt" className="pd-textarea" rows={6} placeholder={q.required ? "Nhập câu trả lời" : "Không bắt buộc"} value={(answers[q.id] as string) ?? ""} onChange={(e) => set(e.target.value)} style={{ fontSize: 16 }} />
              </>
            )}
            {err && <p id="sv-err" className="pd-field__error" style={{ fontSize: 14, fontWeight: 600 }}>Nhập hoặc chọn một câu trả lời để tiếp tục.</p>}
          </fieldset>
          {failure && <div role="alert"><ErrorState kind={failure.kind} requestId={failure.requestId} onAction={failure.kind === "network" || failure.kind === "server" ? () => void next() : undefined} /><p className="pd-muted pd-small">Câu trả lời vẫn được giữ để bạn kiểm tra lại.</p></div>}
          <div className="pd-row" style={{ marginTop: "auto", flexWrap: "nowrap" }}>
            <Button variant="secondary" size="lg" disabled={busy} onClick={() => { setStep((current) => current - 1); setErr(false); setFailure(null); }}>Quay lại</Button>
            <Button size="lg" block disabled={busy} onClick={() => void next()}>{busy ? "Đang gửi…" : step === total ? "Gửi câu trả lời" : "Tiếp"}</Button>
          </div>
        </main>
      )}

      {sent && step > total && (
        <main role="status" className="pd-empty" style={{ flex: "1 1 auto", justifyContent: "center" }}>
          <span className="pd-tile pd-tone-success" style={{ width: 96, height: 96, borderRadius: 48 }} aria-hidden="true">
            <Icon name="check" size={48} strokeWidth={2.4} />
          </span>
          <h1 className="pd-h1" style={{ fontSize: 24 }}>Cảm ơn bạn</h1>
          <p>Câu trả lời đã được ghi nhận.{sent?.mock ? " Đây là bản thử nên chưa gửi lên máy chủ." : ""}</p>
          <Link className="pd-btn pd-btn--secondary pd-btn--lg" to={ROUTES.student}>Về trang tổng quan</Link>
        </main>
      )}
    </>
  );
}

function Fact({ icon, tone, children }: { icon: "clock" | "eyeOff" | "calendar"; tone: "info" | "success" | "warning"; children: ReactNode }) {
  return (
    <li className="pd-row" style={{ flexWrap: "nowrap", gap: 12 }}>
      <span className={`pd-tile pd-tone-${tone}`} style={{ width: 40, height: 40 }} aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <span>{children}</span>
    </li>
  );
}
