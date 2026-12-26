// Hiển thị kết quả BT-AI-05: đoạn tổng hợp cho báo cáo, đề xuất cải tiến, cụm ý kiến theo câu hỏi,
// thống kê lựa chọn, góp ý chuyên gia tách riêng và danh sách phản hồi cần rà soát (không tự loại).
import { useState } from "react";
import { Button, Chip, HBarList, Icon, KpiCard } from "../../../ui";
import type { InsightCluster, InsightQuestion, SurveyInsight, SurveyTone } from "./api";

const TONE: Record<SurveyTone, "success" | "danger" | "neutral" | "warning"> = {
  "Tích cực": "success",
  "Tiêu cực": "danger",
  "Trung tính": "neutral",
  "Trái chiều": "warning",
};

function pct(value: number) {
  return Math.round(value * 100) + "%";
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      icon={done ? "check" : "file"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          window.setTimeout(() => setDone(false), 2000);
        } catch {
          setDone(false);
        }
      }}
    >
      {done ? "Đã sao chép" : "Sao chép"}
    </Button>
  );
}

function ClusterCard({ cluster }: { cluster: InsightCluster }) {
  const s = cluster.sentiment;
  return (
    <article className={"ai-survey__cluster" + (cluster.other ? " is-other" : "")}>
      <header>
        <strong>{cluster.label}</strong>
        <span className="ai-survey__count">
          {cluster.count} ý kiến · {pct(cluster.share)}
        </span>
      </header>
      <div className="ai-survey__bar" aria-hidden="true">
        <span style={{ inlineSize: pct(Math.min(1, cluster.share)) }} />
      </div>
      <p className="ai-survey__sentiment">
        <Chip tone={TONE[cluster.tone]}>{cluster.tone}</Chip>
        <span>
          Từ điển: {s.positive} tích cực · {s.negative} tiêu cực · {s.neutral} trung tính
        </span>
        {cluster.modelTone && cluster.modelTone !== cluster.tone && (
          <span>· mô hình nhận định: {cluster.modelTone}</span>
        )}
      </p>
      {cluster.keywords.length > 0 && (
        <p className="ai-survey__keywords">
          {cluster.keywords.map((k) => (
            <span key={k}>{k}</span>
          ))}
        </p>
      )}
      {cluster.examples.map((e) => (
        <blockquote key={e}>{e}</blockquote>
      ))}
    </article>
  );
}

function QuestionBlock({ q, privacyMinimum }: { q: InsightQuestion; privacyMinimum: number }) {
  const isText = q.type === "short" || q.type === "long";
  return (
    <section className="ai-survey__question" aria-label={"Câu " + q.position}>
      <h5>
        Câu {q.position}. {q.prompt}
      </h5>
      {q.protected ? (
        <p className="section-note">
          <Icon name="lock" size={14} /> Dưới ngưỡng riêng tư của khảo sát ẩn danh (ít hơn {privacyMinimum} câu trả lời
          hoặc có lựa chọn ít người chọn): không phân tích.
        </p>
      ) : isText ? (
        q.clusters && q.clusters.length > 0 ? (
          <>
            <p className="section-note">
              {q.analysed} ý kiến được gom thành {q.clusters.length} nhóm
              {q.withoutContent ? " · " + q.withoutContent + " câu trả lời không có từ khóa để phân tích" : ""}
              {q.expertAnswers ? " · " + q.expertAnswers + " câu trả lời của chuyên gia được tách riêng" : ""}
            </p>
            <div className="ai-survey__clusters">
              {q.clusters.map((c) => (
                <ClusterCard key={c.key} cluster={c} />
              ))}
            </div>
          </>
        ) : (
          <p className="section-note">Chưa có câu trả lời để gom nhóm.</p>
        )
      ) : q.buckets && q.buckets.length > 0 ? (
        <>
          {q.average != null && (
            <p className="section-note">
              Điểm trung bình {q.average}/{q.max} trên {q.answered} câu trả lời.
            </p>
          )}
          <HBarList
            items={q.buckets.map((b) => ({ label: b.label, value: b.count, total: q.answered || undefined }))}
          />
        </>
      ) : (
        <p className="section-note">Loại câu hỏi này không có thống kê lựa chọn.</p>
      )}
    </section>
  );
}

export function SurveyInsightView({ insight }: { insight: SurveyInsight }) {
  const textQuestions = insight.questions.filter((q) => q.type === "short" || q.type === "long");
  const choiceQuestions = insight.questions.filter((q) => !(q.type === "short" || q.type === "long"));
  const flagged = insight.quality.items.reduce((sum, i) => sum + i.count, 0);
  const report = [insight.reportParagraph, insight.summary].filter(Boolean).join("\n\n");
  return (
    <div className="ai-survey__result">
      {insight.notes.map((n) => (
        <p key={n} className="section-note">
          <Icon name="warn" size={14} /> {n}
        </p>
      ))}
      <div className="ai-survey__kpis">
        <KpiCard label="Phản hồi hợp lệ" value={insight.responseCount} icon="inbox" />
        <KpiCard label="Câu hỏi tự luận" value={textQuestions.length} icon="message" />
        <KpiCard label="Góp ý chuyên gia" value={insight.expert.items.length} icon="award" />
        <KpiCard
          label="Cần rà soát"
          value={flagged}
          icon="flag"
          tone={flagged > 0 ? "warning" : "success"}
        />
      </div>

      <section className="ai-survey__report" aria-label="Đoạn tổng hợp cho báo cáo">
        <header>
          <h4>Đoạn tổng hợp cho báo cáo</h4>
          <CopyButton text={report} />
        </header>
        <p>{insight.reportParagraph}</p>
        {insight.summary && (
          <p>
            <b>Nhận định của AI:</b> {insight.summary}
          </p>
        )}
        <p className="section-note">
          Câu đầu dựng từ số liệu đã đếm; phần nhận định là của mô hình, cần đối chiếu trước khi đưa vào báo cáo.
        </p>
      </section>

      {insight.improvements.length > 0 && (
        <section aria-label="Đề xuất cải tiến">
          <h4>Đề xuất cải tiến tính năng/giải pháp</h4>
          <ul className="ai-survey__list">
            {insight.improvements.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </section>
      )}

      {textQuestions.length > 0 && (
        <section aria-label="Cụm ý kiến tự luận">
          <h4>Cụm chủ đề trong câu trả lời tự luận</h4>
          {textQuestions.map((q) => (
            <QuestionBlock key={q.position} q={q} privacyMinimum={insight.privacyMinimum} />
          ))}
        </section>
      )}

      <section className="ai-survey__expert" aria-label="Góp ý chuyên gia">
        <h4>Góp ý của chuyên gia (tách riêng)</h4>
        <ul className="ai-survey__methods">
          {insight.expert.methods.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        {insight.expert.items.length === 0 ? (
          <p className="section-note">Không có góp ý chuyên gia trong phạm vi bạn được xem.</p>
        ) : (
          <>
            {insight.expert.summary && <p className="ai-survey__expert-summary">{insight.expert.summary}</p>}
            {insight.expert.points.length > 0 && (
              <ul className="ai-survey__list">
                {insight.expert.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
            <details>
              <summary>Xem {insight.expert.items.length} góp ý gốc</summary>
              <ul className="ai-survey__expert-items">
                {insight.expert.items.map((e, i) => (
                  <li key={i}>
                    {e.source === "request" ? (
                      <>
                        <strong>{e.title || e.requestTitle}</strong>
                        <small>
                          {[e.expertName, e.category, e.submittedAt && new Date(e.submittedAt).toLocaleDateString("vi-VN")]
                            .filter(Boolean)
                            .join(" · ")}
                        </small>
                        {e.text && <p>{e.text}</p>}
                        {e.recommendations && (
                          <p>
                            <b>Khuyến nghị:</b> {e.recommendations}
                          </p>
                        )}
                      </>
                    ) : (
                      <p>{e.text}</p>
                    )}
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
      </section>

      {choiceQuestions.length > 0 && (
        <section aria-label="Thống kê câu hỏi lựa chọn">
          <h4>Thống kê câu hỏi lựa chọn</h4>
          {choiceQuestions.map((q) => (
            <QuestionBlock key={q.position} q={q} privacyMinimum={insight.privacyMinimum} />
          ))}
        </section>
      )}

      <section aria-label="Phản hồi cần rà soát">
        <h4>Phản hồi cần rà soát ({flagged})</h4>
        <p className="section-note">{insight.quality.note}</p>
        {insight.quality.items.length === 0 ? (
          <p className="section-note">Không phát hiện phản hồi quá ngắn, lặp ký tự, lạc đề hay trùng lặp.</p>
        ) : (
          <div className="ai-survey__table-wrap">
            <table className="ai-survey__table">
              <thead>
                <tr>
                  <th scope="col">Câu</th>
                  <th scope="col">Trích đoạn</th>
                  <th scope="col">Lý do</th>
                  <th scope="col">Số lần</th>
                </tr>
              </thead>
              <tbody>
                {insight.quality.items.map((item, i) => (
                  <tr key={i}>
                    <td title={item.prompt}>{item.question}</td>
                    <td>“{item.snippet}”</td>
                    <td>{item.reasons.join("; ")}</td>
                    <td>{item.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
