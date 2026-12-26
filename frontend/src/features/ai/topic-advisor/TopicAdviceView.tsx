// Hiển thị kết quả BT-AI-02: mức trùng lặp + đề tài gần nhất, kiểm đủ trường, đánh giá khả thi,
// điểm bỏ ngỏ, hướng khác biệt và nhóm nhiệm vụ trọng tâm.
import { Chip, Icon } from "../../../ui";
import type { TopicAdvice, TopicLevel, TopicRating } from "./api";

type Tone = "success" | "warning" | "danger" | "neutral" | "info";

const DUPLICATION_TONE: Record<string, Tone> = {
  Cao: "danger",
  "Trung bình": "warning",
  Thấp: "success",
};

/** Với độ khó "Cao" là thách thức; với các ý khác "Cao" là tốt. */
function ratingTone(key: string, level: TopicLevel): Tone {
  if (level === "Chưa đủ thông tin") return "neutral";
  if (key === "difficulty")
    return level === "Cao" ? "warning" : level === "Trung bình" ? "info" : "success";
  return level === "Cao" ? "success" : level === "Trung bình" ? "info" : "warning";
}

const RATINGS: { key: keyof NonNullable<TopicAdvice["assessment"]>; label: string; help: string }[] = [
  { key: "difficulty", label: "Độ khó", help: "Khối lượng và độ phức tạp kỹ thuật với nhóm" },
  { key: "realism", label: "Vấn đề thực tế", help: "Vấn đề có thật, cụ thể" },
  { key: "profitability", label: "Khả năng sinh lợi", help: "Giá trị kinh tế/xã hội có thể tạo ra" },
  { key: "solutionFit", label: "Giải pháp giải quyết vấn đề", help: "Mức phù hợp giữa giải pháp và vấn đề" },
];

function RatingCard({ id, label, help, rating }: { id: string; label: string; help: string; rating: TopicRating }) {
  return (
    <article className="ai-topic__rating">
      <header>
        <h4>{label}</h4>
        <Chip tone={ratingTone(id, rating.level)}>{rating.level}</Chip>
      </header>
      <p className="ai-topic__help">{help}</p>
      <p>{rating.reason || "Mô hình không nêu lý do."}</p>
    </article>
  );
}

export function TopicAdviceView({ advice }: { advice: TopicAdvice }) {
  const d = advice.duplication;
  const missing = advice.checklist.filter((c) => !c.ok);
  return (
    <div className="ai-topic__result">
      {advice.notes.map((n) => (
        <p key={n} className="section-note">
          <Icon name="warn" size={14} /> {n}
        </p>
      ))}

      <section aria-label="Mức trùng lặp">
        <div className="ai-topic__dup">
          <div>
            <h4>Mức trùng lặp với đề tài cũ</h4>
            <p className="section-note">
              So với {d.corpusSize} đề tài trong kho các học kỳ (TF-IDF, cosine 0–1). Điểm cao nhất{" "}
              {Math.round(d.topScore * 100)}%.
            </p>
          </div>
          <Chip tone={DUPLICATION_TONE[d.level] ?? "neutral"}>{d.level}</Chip>
        </div>
        {d.similar.length === 0 ? (
          <p className="section-note">Không tìm thấy đề tài cũ đủ tương tự.</p>
        ) : (
          <ol className="ai-topic__similar">
            {d.similar.map((s, i) => (
              <li key={i}>
                <div className="ai-topic__similar-head">
                  <strong>{s.name}</strong>
                  <span className="ai-topic__score" aria-label={"Tương đồng " + Math.round(s.score * 100) + "%"}>
                    <span style={{ inlineSize: Math.min(100, Math.round(s.score * 100)) + "%" }} />
                  </span>
                  <small>{Math.round(s.score * 100)}%</small>
                </div>
                <p className="ai-topic__meta">
                  {[s.subject, s.classCode, s.semester].filter(Boolean).join(" · ")}
                  {s.groups?.length ? " · nhóm đã duyệt: " + s.groups.join(", ") : ""}
                </p>
                {s.goal && (
                  <p>
                    <b>Mục tiêu:</b> {s.goal}
                  </p>
                )}
                {s.problem && (
                  <p>
                    <b>Vấn đề:</b> {s.problem}
                  </p>
                )}
                {s.solution && (
                  <p>
                    <b>Giải pháp:</b> {s.solution}
                  </p>
                )}
                {s.technology && (
                  <p>
                    <b>Công nghệ:</b> {s.technology}
                  </p>
                )}
                {s.sharedTerms.length > 0 && (
                  <p className="ai-topic__terms">
                    Từ khóa trùng:{" "}
                    {s.sharedTerms.map((t) => (
                      <span key={t} className="ai-topic__term">
                        {t}
                      </span>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-label="Độ đầy đủ của đề xuất">
        <h4>Độ đầy đủ của đề xuất {missing.length === 0 ? "· đạt" : "· cần bổ sung " + missing.length + " mục"}</h4>
        <ul className="ai-topic__checks">
          {advice.checklist.map((c) => (
            <li key={c.field} className={c.ok ? "is-ok" : "is-missing"}>
              <Icon name={c.ok ? "check" : "warn"} size={14} />
              <span>
                <b>{c.label}:</b> {c.message}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {advice.assessment && (
        <section aria-label="Đánh giá khả thi">
          <h4>Đánh giá khả thi{advice.level ? " (cấp độ " + advice.level + ")" : ""}</h4>
          <div className="ai-topic__ratings">
            {RATINGS.map((r) => (
              <RatingCard key={r.key} id={r.key} label={r.label} help={r.help} rating={advice.assessment![r.key]} />
            ))}
          </div>
          {advice.summary && <p className="ai-topic__summary-text">{advice.summary}</p>}
        </section>
      )}

      {(advice.openPoints.length > 0 || advice.differentiation.length > 0) && (
        <div className="ai-topic__columns">
          {advice.openPoints.length > 0 && (
            <section aria-label="Điểm còn bỏ ngỏ">
              <h4>Điểm còn bỏ ngỏ ở đề tài cũ</h4>
              <ul>
                {advice.openPoints.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          )}
          {advice.differentiation.length > 0 && (
            <section aria-label="Hướng khác biệt">
              <h4>Hướng triển khai khác biệt</h4>
              <ul>
                {advice.differentiation.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {advice.focusTasks.length > 0 && (
        <section aria-label="Nhóm nhiệm vụ trọng tâm">
          <h4>Nhóm nhiệm vụ trọng tâm</h4>
          <div className="ai-topic__tasks">
            {advice.focusTasks.map((g) => (
              <article key={g.area}>
                <h5>{g.area}</h5>
                <ul>
                  {g.tasks.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
          <p className="section-note">
            Đây là gợi ý để nhóm tự lập kế hoạch; AI không tạo nhiệm vụ trong hệ thống.
          </p>
        </section>
      )}
    </div>
  );
}
