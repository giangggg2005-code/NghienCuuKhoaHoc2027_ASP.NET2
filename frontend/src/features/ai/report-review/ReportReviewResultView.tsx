// Hiển thị kết quả BT-AI-01: góc nhìn sinh viên (cảnh báo + gợi ý + đoạn nháp), giảng viên (tóm tắt có số
// trang + thay đổi so với lần nộp trước) và bảng đối chiếu từng yêu cầu của đề bài.
import { useState } from "react";
import { Banner, Button, Chip, KpiCard, SegmentedTabs } from "../../../ui";
import type { Tone } from "../../../domain/status";
import { DraftEditor } from "./DraftEditor";
import {
  SEVERITY_LABEL,
  type ReportIssue,
  type ReportLocation,
  type ReportReviewResult,
  type Severity,
  type SummaryAspect,
} from "./api";

const SEVERITY_TONE: Record<Severity, Tone> = { high: "danger", medium: "warning", low: "neutral" };
const KIND_LABEL: Record<ReportIssue["kind"], string> = {
  missing: "Thiếu",
  partial: "Chưa đủ",
  extra: "Có thể dư",
  structure: "Khung báo cáo",
  quality: "Chất lượng",
  file: "Tệp",
};
const STATUS: Record<string, { label: string; tone: Tone }> = {
  covered: { label: "Đã đáp ứng", tone: "success" },
  partial: { label: "Một phần", tone: "warning" },
  missing: { label: "Chưa thấy", tone: "danger" },
};
const ASPECTS: { key: SummaryAspect; label: string }[] = [
  { key: "goals", label: "Mục tiêu" },
  { key: "methods", label: "Cách làm" },
  { key: "figures", label: "Số liệu" },
  { key: "conclusions", label: "Kết luận" },
];

type View = "student" | "lecturer" | "brief";

export function LocationChip({ location }: { location: ReportLocation | null | undefined }) {
  if (!location || !location.label) return null;
  return (
    <span className="rr-loc" title={location.label}>
      {location.page != null
        ? (location.approximate ? "Đoạn " : "Tr. ") + location.page
        : "Vị trí"}
      <span className="rr-loc__text"> · {location.label}</span>
    </span>
  );
}

export function ReportReviewResultView({
  result,
  role,
}: {
  result: ReportReviewResult;
  role: "student" | "lecturer";
}) {
  const [view, setView] = useState<View>(role === "lecturer" ? "lecturer" : "student"),
    [editor, setEditor] = useState<{ title: string; subtitle?: string; value: string; warnings: string[] } | null>(null);
  const drafts = result.issues.filter((i) => i.draft);
  function openAll() {
    setEditor({
      title: "Tất cả đoạn nháp bổ sung",
      subtitle: result.report.milestoneTitle + " · phiên bản " + result.report.version,
      value: drafts
        .map((i) => "<!-- " + i.title + " · " + i.location.label + " -->\n" + i.draft)
        .join("\n\n"),
      warnings: [...new Set(drafts.flatMap((i) => i.unverifiedNumbers))],
    });
  }
  return (
    <div className="rr-result">
      {result.modelNote && (
        <Banner tone="info" title="Kết quả dùng quy tắc cục bộ">
          {result.modelNote}
        </Banner>
      )}
      <div className="rr-kpis">
        <KpiCard label="Lỗi mức cao" value={result.counts.high} icon="warn" tone="danger" />
        <KpiCard label="Trung bình" value={result.counts.medium} icon="flag" tone="warning" />
        <KpiCard
          label="Yêu cầu đã đáp ứng"
          value={result.stats.covered + "/" + result.stats.requirements}
          icon="check"
          tone="success"
        />
        <KpiCard label="Số từ đọc được" value={result.stats.words} icon="file" tone="info" />
      </div>
      <SegmentedTabs<View>
        navigation
        label="Góc nhìn kết quả"
        value={view}
        onChange={setView}
        options={[
          { value: "student", label: "Sửa báo cáo", count: result.issues.length },
          { value: "lecturer", label: "Tóm tắt cho giảng viên" },
          { value: "brief", label: "Đối chiếu đề bài", count: result.requirements.length },
        ]}
      />
      {view === "student" && (
        <section aria-label="Cảnh báo và gợi ý sửa" className="rr-section">
          {drafts.length > 1 && (
            <div className="pd-row">
              <Button size="sm" variant="soft" icon="maximize" onClick={openAll}>
                Mở tất cả đoạn nháp trong khung biên tập
              </Button>
            </div>
          )}
          {result.issues.length === 0 ? (
            <Banner tone="success" title="Không thấy vấn đề theo quy tắc">
              Báo cáo có các ý chính của đề bài. Vẫn nên tự đọc lại trước khi nộp.
            </Banner>
          ) : (
            <ol className="rr-issues">
              {result.issues.map((issue) => (
                <li key={issue.id} className={"rr-issue rr-issue--" + issue.severity}>
                  <div className="rr-issue__head">
                    <Chip tone={SEVERITY_TONE[issue.severity]}>{SEVERITY_LABEL[issue.severity]}</Chip>
                    <Chip tone="outline">{KIND_LABEL[issue.kind]}</Chip>
                    <LocationChip location={issue.location} />
                  </div>
                  <h4 className="rr-issue__title">{issue.title}</h4>
                  {issue.detail && <p className="rr-issue__detail">{issue.detail}</p>}
                  {issue.suggestion && (
                    <p className="rr-issue__suggestion">
                      <strong>Gợi ý sửa:</strong> {issue.suggestion}
                    </p>
                  )}
                  {issue.draft && (
                    <div className="rr-issue__draft">
                      <pre>{issue.draft.length > 360 ? issue.draft.slice(0, 360) + "…" : issue.draft}</pre>
                      <div className="pd-row">
                        <Button
                          size="sm"
                          variant="secondary"
                          icon="maximize"
                          onClick={() =>
                            setEditor({
                              title: issue.title,
                              subtitle: issue.location.label,
                              value: issue.draft,
                              warnings: issue.unverifiedNumbers,
                            })
                          }
                        >
                          Mở khung biên tập mở rộng
                        </Button>
                        <span className="section-note">
                          {issue.draftSource === "ollama" ? "Đoạn nháp do mô hình viết" : "Khung nháp theo quy tắc"} · cần tự kiểm tra
                        </span>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
      {view === "lecturer" && (
        <section aria-label="Tóm tắt cho giảng viên" className="rr-section">
          <div className="rr-summary">
            {ASPECTS.map((a) => (
              <article key={a.key} className="rr-summary__card">
                <h4>{a.label}</h4>
                {result.summary[a.key].length ? (
                  <ul>
                    {result.summary[a.key].map((p, i) => (
                      <li key={i}>
                        <span>{p.text}</span>
                        <span className="rr-summary__pages">
                          {p.locations.length
                            ? p.locations.map((l) => <LocationChip key={l.label} location={l} />)
                            : <span className="section-note">Không rõ trang</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="section-note">Không tìm thấy nội dung này trong báo cáo.</p>
                )}
              </article>
            ))}
          </div>
          <p className="section-note">
            Nguồn tóm tắt: {result.summary.source === "ollama" ? "mô hình cục bộ (đã kiểm số trang/số liệu)" : "câu trích nguyên văn theo quy tắc"}.
          </p>
          <ChangesView result={result} />
        </section>
      )}
      {view === "brief" && (
        <section aria-label="Đối chiếu đề bài" className="rr-section">
          {!result.brief.hasBrief && (
            <Banner tone="info" title="Mốc chưa có đề bài chi tiết">
              Giảng viên chưa ghi mô tả/kết quả mong đợi đọc được, nên AI chỉ kiểm tra khung báo cáo chung.
            </Banner>
          )}
          {result.requirements.length > 0 && (
            <div className="rr-table-wrap">
              <table className="rr-table">
                <caption>Từng yêu cầu tách từ đề bài “{result.brief.title}”</caption>
                <thead>
                  <tr>
                    <th scope="col">Yêu cầu</th>
                    <th scope="col">Mức đáp ứng</th>
                    <th scope="col">Vị trí khớp nhất</th>
                    <th scope="col">Còn thiếu</th>
                  </tr>
                </thead>
                <tbody>
                  {result.requirements.map((r) => (
                    <tr key={r.index}>
                      <td>{r.text}</td>
                      <td>
                        <Chip tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Chip>
                      </td>
                      <td>{r.location ? <LocationChip location={r.location} /> : "—"}</td>
                      <td>{r.missing.length ? r.missing.join(", ") : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <h4 className="rr-subhead">Nguồn AI đã đọc</h4>
          <ul className="rr-sources">
            {result.sources.map((s, i) => (
              <li key={(s.id ?? s.name) + i}>
                <Chip tone={s.readable ? "success" : "danger"}>{s.readable ? "Đã đọc" : "Không đọc được"}</Chip>{" "}
                {s.name}
                {s.readable && s.pages ? " · " + s.pages + (s.approximate ? " đoạn" : " trang") : ""}
                {s.reason ? " · " + s.reason : ""}
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="section-note">{result.notice}</p>
      {editor && <DraftEditor {...editor} onClose={() => setEditor(null)} />}
    </div>
  );
}

function ChangesView({ result }: { result: ReportReviewResult }) {
  const c = result.changes;
  if (!c)
    return (
      <p className="section-note">
        Đây là lần nộp đầu tiên của mốc này nên chưa có điểm thay đổi để so sánh.
      </p>
    );
  return (
    <article className="rr-changes">
      <h4>So với phiên bản {c.previous.version}</h4>
      <p>{c.summary}</p>
      {c.points.length > 0 && (
        <ul>
          {c.points.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      )}
      <div className="pd-row">
        <Chip tone="success">+{c.addedCount} đoạn ({c.addedWords} từ)</Chip>
        <Chip tone="neutral">−{c.removedCount} đoạn ({c.removedWords} từ)</Chip>
      </div>
      {c.requirementChanges.length > 0 && (
        <ul className="rr-changes__reqs">
          {c.requirementChanges.map((r, i) => (
            <li key={i}>
              <Chip tone={r.improved ? "success" : "danger"}>{r.improved ? "Tốt hơn" : "Giảm"}</Chip>{" "}
              {r.requirement}: {STATUS[r.before]?.label ?? r.before} → {STATUS[r.after]?.label ?? r.after}
            </li>
          ))}
        </ul>
      )}
      {c.feedback && (
        <div className="rr-feedback">
          <strong>Nhận xét lần trước của giảng viên:</strong> {c.feedback.note}
          {c.feedback.ratio != null && (
            <p className="section-note">
              Khoảng {Math.round(c.feedback.ratio * 100)}% từ khóa của nhận xét xuất hiện trong phần mới thêm
              {c.feedback.missing.length ? " · chưa thấy: " + c.feedback.missing.join(", ") : ""}.
            </p>
          )}
        </div>
      )}
      {c.added.length > 0 && (
        <details>
          <summary>Xem đoạn thêm mới ({c.addedCount})</summary>
          <ul className="rr-diff rr-diff--added">
            {c.added.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </details>
      )}
      {c.removed.length > 0 && (
        <details>
          <summary>Xem đoạn bị bỏ ({c.removedCount})</summary>
          <ul className="rr-diff rr-diff--removed">
            {c.removed.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </details>
      )}
    </article>
  );
}
