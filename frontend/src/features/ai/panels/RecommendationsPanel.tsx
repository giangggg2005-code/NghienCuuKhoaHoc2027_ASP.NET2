// BT-AI-11 · Gợi ý chuyên gia & tài liệu: xếp hạng chuyên gia đang nhận yêu cầu theo đề tài/vướng mắc của nhóm,
// tài liệu trong kho học phần và tài liệu mốc. Chỉ dẫn sang màn yêu cầu góp ý hiện có, không tự tạo yêu cầu.
import { useEffect, useState } from "react";
import { fileUrl } from "../../../adapters/platform";
import { Banner, Button, Chip, Icon, LinkButton } from "../../../ui";
import { Empty } from "../../../workspace/shared";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import {
  latestRecommendations,
  runRecommendations,
  type RecommendationResult,
  type RecommendedDocument,
  type RecommendedExpert,
} from "../recommendations/api";
import "../../../styles/ai-recommendations.css";

function ExpertCard({ expert, rank, student }: { expert: RecommendedExpert; rank: number; student: boolean }) {
  return (
    <article className={"ai-reco__expert" + (expert.lowMatch ? " is-low" : "")}>
      <header>
        <span className="ai-reco__rank" aria-label={"Hạng " + rank}>
          {rank}
        </span>
        <div>
          <strong>{expert.name}</strong>
          <small>{[expert.title, expert.organization].filter(Boolean).join(" · ")}</small>
        </div>
        <span className="ai-reco__score" title="Điểm xếp hạng gợi ý (0–100)">
          {Math.round(expert.score * 100)}
        </span>
      </header>
      {expert.categories.length > 0 && (
        <p className="ai-reco__tags">
          {expert.categories.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </p>
      )}
      {expert.aiReason && <p className="ai-reco__why">{expert.aiReason}</p>}
      <ul>
        {expert.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      {expert.lowMatch && (
        <p className="section-note">
          <Icon name="warn" size={14} /> Hồ sơ ít liên quan tới đề tài; xếp hạng chủ yếu theo đánh giá và kinh nghiệm.
        </p>
      )}
      <div className="pd-row">
        <LinkButton size="sm" variant={student ? "primary" : "ghost"} to={"/lam-viec/chuyen-gia/" + expert.id}>
          {student ? "Gửi yêu cầu góp ý" : "Xem hồ sơ chuyên gia"}
        </LinkButton>
      </div>
    </article>
  );
}

function DocumentItem({ doc }: { doc: RecommendedDocument }) {
  const href = doc.url ?? (doc.attachmentId ? fileUrl(doc.attachmentId) : null);
  return (
    <li className="ai-reco__doc">
      <div className="ai-reco__doc-head">
        <Chip tone={doc.source === "milestone" ? "info" : "neutral"}>{doc.kindLabel}</Chip>
        {doc.level && <Chip tone="info">{doc.level}</Chip>}
        {href ? (
          <a href={href} target="_blank" rel="noreferrer">
            {doc.title}
          </a>
        ) : (
          <strong>{doc.title}</strong>
        )}
        <small>{Math.round(doc.score * 100)}% phù hợp</small>
      </div>
      {doc.description && <p>{doc.description}</p>}
      {doc.aiReason && <p className="ai-reco__why">{doc.aiReason}</p>}
      {doc.sharedTerms.length > 0 && (
        <p className="ai-reco__tags">
          {doc.sharedTerms.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </p>
      )}
    </li>
  );
}

export function RecommendationsPanel({ role, groupId, modelReady }: AiPanelProps) {
  const [text, setText] = useState("");
  const action = useAiAction<RecommendationResult>();
  const { setRun, setError } = action;
  const [loadingLatest, setLoadingLatest] = useState(false);

  useEffect(() => {
    let alive = true;
    setRun(null);
    setError("");
    if (!groupId) return;
    setLoadingLatest(true);
    latestRecommendations(groupId)
      .then((r) => {
        if (!alive) return;
        setRun(r.run);
        if (r.run?.result?.query) setText(r.run.result.query);
      })
      .catch(() => undefined)
      .finally(() => alive && setLoadingLatest(false));
    return () => {
      alive = false;
    };
  }, [groupId, setRun, setError]);

  if (!groupId) return <Empty>Chọn nhóm làm ngữ cảnh để nhận gợi ý.</Empty>;
  const analyse = (refresh = false) => void action.execute(() => runRecommendations(groupId, text.trim(), refresh));
  const result = action.run?.result;
  return (
    <div className="ai-reco">
      <header className="ai-reco__head">
        <h2>Gợi ý chuyên gia &amp; tài liệu</h2>
        <p className="section-note">
          Đối chiếu đề tài, kết quả thẩm định (BT-AI-02), rà soát báo cáo (BT-AI-01) và rủi ro tiến độ (BT-AI-08) gần
          nhất của nhóm với hồ sơ chuyên gia đang nhận yêu cầu và kho tài liệu của học phần.
        </p>
      </header>
      {!modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Xếp hạng vẫn chạy theo quy tắc (TF-IDF, lĩnh vực, đánh giá); câu giải thích của AI cần Ollama.
        </Banner>
      )}
      <form
        className="ai-reco__form"
        onSubmit={(e) => {
          e.preventDefault();
          analyse(false);
        }}
      >
        <label className="ai-reco__field">
          <span>Vướng mắc hiện tại (không bắt buộc)</span>
          <textarea
            rows={2}
            maxLength={500}
            value={text}
            placeholder="Ví dụ: chưa biết cách định giá dịch vụ, cần mẫu kế hoạch kinh doanh, kiểm thử bảo mật API…"
            onChange={(e) => setText(e.target.value)}
          />
        </label>
        <div className="pd-row">
          <Button type="submit" icon="bulb" disabled={action.busy}>
            Gợi ý
          </Button>
        </div>
      </form>
      {action.busy && <AiBusy>AI đang đối chiếu hồ sơ chuyên gia và kho tài liệu…</AiBusy>}
      {loadingLatest && !action.busy && <AiBusy>Đang tải kết quả đã lưu…</AiBusy>}
      <AiError message={action.error} />
      {action.run && result && (
        <AiResultFrame run={action.run} title="Gợi ý chuyên gia & tài liệu" onChange={action.setRun}>
          <div className="pd-row pd-row--between">
            <Chip tone={action.run.engine === "rules" ? "neutral" : "info"}>
              {action.run.engine === "rules" ? "Xếp hạng theo quy tắc" : "Có giải thích của mô hình"}
            </Chip>
            <Button size="sm" variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
              Phân tích lại
            </Button>
          </div>
          {result.notes.map((n) => (
            <p key={n} className="section-note">
              <Icon name="warn" size={14} /> {n}
            </p>
          ))}
          <div className="ai-reco__context">
            <p>
              <b>Đề tài:</b> {result.topic ? result.topic.name : "Chưa có"}
              {result.level ? " · " + result.level : ""}
            </p>
            {result.sources.length > 0 && (
              <p>
                <b>Dựa trên:</b> {result.sources.map((s) => s.label).join(", ")}
              </p>
            )}
            {result.focus && (
              <p>
                <b>Vướng mắc chính:</b> {result.focus}
              </p>
            )}
            {result.issues.length > 0 && (
              <details>
                <summary>Các vướng mắc được dùng để xếp hạng tài liệu</summary>
                <ul>
                  {result.issues.map((i) => (
                    <li key={i}>{i}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
          <section aria-label="Chuyên gia phù hợp">
            <h4 className="ai-reco__title">Chuyên gia phù hợp</h4>
            {result.experts.length === 0 ? (
              <p className="section-note">Chưa có chuyên gia đang nhận yêu cầu.</p>
            ) : (
              <div className="ai-reco__experts">
                {result.experts.map((e, i) => (
                  <ExpertCard key={e.id} expert={e} rank={i + 1} student={role === "student"} />
                ))}
              </div>
            )}
            {role === "student" && (
              <p className="section-note">
                “Gửi yêu cầu góp ý” mở hồ sơ chuyên gia để bạn tự soạn và gửi yêu cầu; AI không tạo yêu cầu thay bạn.
              </p>
            )}
          </section>
          <section aria-label="Tài liệu phù hợp">
            <h4 className="ai-reco__title">Tài liệu, biểu mẫu, bài mẫu</h4>
            {result.documents.length === 0 ? (
              <p className="section-note">Chưa tìm thấy tài liệu phù hợp trong kho học phần và tài liệu mốc.</p>
            ) : (
              <ol className="ai-reco__docs">
                {result.documents.map((d) => (
                  <DocumentItem key={(d.id ?? "") + (d.attachmentId ?? "") + d.title} doc={d} />
                ))}
              </ol>
            )}
          </section>
        </AiResultFrame>
      )}
    </div>
  );
}
