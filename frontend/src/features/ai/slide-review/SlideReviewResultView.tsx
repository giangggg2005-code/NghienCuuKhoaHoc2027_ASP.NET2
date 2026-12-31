// Kết quả BT-AI-06: tổng quan mạch trình bày, đối chiếu với báo cáo và nhận xét từng trang.
import { useState } from "react";
import { Banner, Chip, KpiCard, SegmentedTabs } from "../../../ui";
import type { Tone } from "../../../domain/status";
import { SEVERITY_LABEL, type Severity } from "../report-review/api";
import { LocationChip } from "../report-review/ReportReviewResultView";
import type { SlideReviewResult } from "./api";

const TONE: Record<Severity, Tone> = { high: "danger", medium: "warning", low: "neutral" };
const LAYOUT: Record<string, string> = { "can-doi": "Cân đối", "hoi-lech": "Hơi lệch", "roi-mat": "Rối mắt" };
const DENSITY: Record<string, string> = { thoang: "Thoáng", vua: "Vừa phải", "day-chu": "Dày chữ" };

type View = "overview" | "pages" | "report";

export function SlideReviewResultView({ result }: { result: SlideReviewResult }) {
  const [view, setView] = useState<View>("overview"),
    [onlyIssues, setOnlyIssues] = useState(true);
  const pages = onlyIssues ? result.slides.filter((s) => s.flags.length > 0 || s.vision) : result.slides;
  const a = result.alignment;
  return (
    <div className="sr-result">
      {result.modelNote && (
        <Banner tone="info" title="Một phần kết quả dùng quy tắc cục bộ">
          {result.modelNote}
        </Banner>
      )}
      <div className="sr-kpis">
        <KpiCard label="Số trang" value={result.file.pages} icon="file" tone="info" />
        <KpiCard label="Cảnh báo mức cao" value={result.counts.high} icon="warn" tone="danger" />
        <KpiCard label="Trang cần sửa" value={result.counts.pagesWithIssues} icon="flag" tone="warning" />
        <KpiCard
          label="Khớp với báo cáo"
          value={a?.coverageRatio != null ? Math.round(a.coverageRatio * 100) + "%" : "—"}
          icon="book"
          tone="success"
        />
      </div>
      <SegmentedTabs<View>
        navigation
        label="Phần kết quả"
        value={view}
        onChange={setView}
        options={[
          { value: "overview", label: "Tổng quan mạch trình bày", count: result.flow.issues.length },
          { value: "pages", label: "Từng trang", count: result.counts.pagesWithIssues },
          { value: "report", label: "Đối chiếu báo cáo", count: a?.issues.length ?? 0 },
        ]}
      />
      {view === "overview" && (
        <section className="sr-section" aria-label="Tổng quan mạch trình bày">
          {result.overview?.flow && (
            <article className="sr-note">
              <h4>Nhận xét của AI</h4>
              <p>{result.overview.flow}</p>
              {result.overview.suggestions.length > 0 && (
                <ul>
                  {result.overview.suggestions.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              )}
            </article>
          )}
          <ol className="sr-flow" aria-label="Các phần của bài trình bày">
            {result.flow.sections.map((s) => (
              <li key={s.key} className={s.found ? "is-found" : "is-missing"}>
                <span className="sr-flow__label">{s.label}</span>
                <span className="sr-flow__slide">{s.found ? "Trang " + s.slide : "Chưa thấy"}</span>
              </li>
            ))}
          </ol>
          {result.flow.agendaSlides.length > 0 && (
            <p className="section-note">Trang mục lục/nội dung: {result.flow.agendaSlides.join(", ")} (không tính vào thứ tự).</p>
          )}
          <IssueList items={result.flow.issues} empty="Mạch trình bày có đủ các phần chính theo thứ tự hợp lý." />
          {result.limits.length > 0 && (
            <ul className="sr-limits">
              {result.limits.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          )}
        </section>
      )}
      {view === "pages" && (
        <section className="sr-section" aria-label="Nhận xét từng trang">
          <label className="sr-toggle">
            <input type="checkbox" checked={onlyIssues} onChange={(e) => setOnlyIssues(e.target.checked)} /> Chỉ hiện trang có
            cảnh báo hoặc nhận xét thị giác
          </label>
          {result.visionPages.length > 0 && (
            <p className="section-note">Mô hình thị giác đã xem các trang: {result.visionPages.join(", ")}.</p>
          )}
          {pages.length === 0 ? (
            <Banner tone="success" title="Không có trang nào bị cảnh báo">
              Mật độ chữ, minh họa và bố cục trong ngưỡng gợi ý.
            </Banner>
          ) : (
            <div className="sr-pages">
              {pages.map((s) => (
                <article key={s.number} className="sr-page">
                  <header className="sr-page__head">
                    <span className="sr-page__no">Trang {s.number}</span>
                    <strong className="sr-page__title">{s.title || "(không có tiêu đề)"}</strong>
                  </header>
                  <p className="sr-page__metrics">
                    {s.words} từ · {s.hasVisual ? "có hình/biểu đồ" : "chưa thấy hình"}
                    {s.pictures + s.charts + s.tables > 0 &&
                      " (" + [s.pictures && s.pictures + " ảnh", s.charts && s.charts + " biểu đồ", s.tables && s.tables + " bảng"].filter(Boolean).join(", ") + ")"}
                    {s.visual ? " · phủ nội dung " + Math.round(s.visual.ink * 100) + "%" : ""}
                    {s.hasNotes ? " · có ghi chú người nói" : ""}
                  </p>
                  {s.flags.length > 0 && (
                    <ul className="sr-flags">
                      {s.flags.map((f) => (
                        <li key={f.code}>
                          <Chip tone={TONE[f.severity]}>{SEVERITY_LABEL[f.severity]}</Chip> {f.text}
                          {f.source === "vision" && <span className="section-note"> (mô hình thị giác)</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {s.vision && (
                    <p className="sr-vision">
                      <strong>Thị giác:</strong>{" "}
                      {[s.vision.layout && LAYOUT[s.vision.layout], s.vision.density && DENSITY[s.vision.density]]
                        .filter(Boolean)
                        .join(" · ")}
                      {s.vision.comment ? " — " + s.vision.comment : ""}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
      {view === "report" && (
        <section className="sr-section" aria-label="Đối chiếu với báo cáo">
          {!a || !result.report ? (
            <Banner tone="info" title="Chưa đối chiếu với báo cáo">
              Nhóm chưa có báo cáo đã nộp hoặc bạn đã tắt đối chiếu.
            </Banner>
          ) : (
            <>
              <p className="section-note">
                Báo cáo: {result.report.milestoneTitle} · phiên bản {result.report.version}
              </p>
              {result.overview?.alignment && (
                <article className="sr-note">
                  <h4>Nhận xét của AI</h4>
                  <p>{result.overview.alignment}</p>
                </article>
              )}
              <IssueList items={a.issues} empty="Các luận điểm chính của báo cáo đều có trên slide." />
              <h4 className="sr-subhead">Mục của báo cáo</h4>
              <AlignmentList items={a.sections} />
              <h4 className="sr-subhead">Luận điểm chính (câu trung tâm theo TF-IDF)</h4>
              <AlignmentList items={a.points} />
              {a.numbers.length > 0 && (
                <>
                  <h4 className="sr-subhead">Số liệu trên slide không thấy trong báo cáo</h4>
                  <p>{a.numbers.map((n) => n.value + " (trang " + n.slide + ")").join(", ")}</p>
                </>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function IssueList({ items, empty }: { items: { severity: Severity; text: string }[]; empty: string }) {
  if (items.length === 0) return <p className="section-note">{empty}</p>;
  return (
    <ul className="sr-issues">
      {items.map((i, k) => (
        <li key={k}>
          <Chip tone={TONE[i.severity]}>{SEVERITY_LABEL[i.severity]}</Chip> {i.text}
        </li>
      ))}
    </ul>
  );
}

function AlignmentList({ items }: { items: NonNullable<SlideReviewResult["alignment"]>["points"] }) {
  if (items.length === 0) return <p className="section-note">Không có mục để đối chiếu.</p>;
  return (
    <ul className="sr-align">
      {items.map((p, i) => (
        <li key={i}>
          <Chip tone={p.covered ? "success" : "danger"}>{p.covered ? "Trang " + p.slide : "Chưa có"}</Chip>
          <span>{p.text}</span>
          <LocationChip location={p.location} />
        </li>
      ))}
    </ul>
  );
}
