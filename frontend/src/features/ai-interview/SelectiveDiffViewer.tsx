import { useEffect, useMemo, useState } from "react";
import { api, PlatformError } from "../../adapters/platform";
import { Button, Card, Chip } from "../../ui/Basics";
import { ConfirmDialog } from "../../ui/Dialogs";

type Section = "answers" | "questions" | "summary";
type Addition = { id: string; section: Section; text: string; sourceText: string; accepted: boolean };
type InterviewDocument = {
  id: string;
  parentDocumentId: string | null;
  version: number;
  title: string;
  fileName: string;
  download: string;
  createdAt?: string;
  content: {
    questions?: string[];
    answers?: string[];
    summary?: string[];
    transcript?: string;
    acceptedAdditions?: { section: Section; text: string; sourceText: string }[];
    requiresReview?: boolean;
  };
};
type DocumentList = { items: InterviewDocument[] };
const labels: Record<Section, string> = { answers: "Câu trả lời", questions: "Câu hỏi", summary: "Tổng kết" };
const sectionKeys: Section[] = ["answers", "questions", "summary"];

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Không thể hoàn tất thao tác.";
}

type ViewerProps = { requestId: string; sourceTranscript: string; refreshKey?: number };

export function SelectiveDiffViewer(props: ViewerProps) {
  return <DocumentViewer key={`${props.requestId}-${props.refreshKey ?? 0}`} {...props} />;
}

function DocumentViewer({ requestId, sourceTranscript, refreshKey = 0 }: ViewerProps) {
  const [items, setItems] = useState<InterviewDocument[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedSource, setSelectedSource] = useState("");
  const [section, setSection] = useState<Section>("answers");
  const [draftText, setDraftText] = useState("");
  const [additions, setAdditions] = useState<Addition[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const sourcePassages = useMemo(() => sourceTranscript.split(/\r?\n/).map((line) => line.trim()).filter(Boolean), [sourceTranscript]);

  const load = async (preserveId?: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await api<DocumentList>(`/ai/interviews/${encodeURIComponent(requestId)}/documents`);
      setItems(result.items);
      const nextId = result.items.some((item) => item.id === preserveId) ? preserveId! : result.items[0]?.id ?? "";
      setSelectedId(nextId);
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setItems([]);
    setSelectedId("");
    setAdditions([]);
    setSelectedSource("");
    setDraftText("");
    void load();
    // requestId/refreshKey intentionally trigger a fresh owner-scoped read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId, refreshKey]);

  const propose = () => {
    setError("");
    const text = draftText.trim();
    const sourceText = selectedSource.trim();
    if (!sourceText || !sourceTranscript.includes(sourceText)) {
      setError("Chọn một đoạn nguyên văn có trong nội dung trao đổi nguồn.");
      return;
    }
    if (!text || !sourceText.includes(text)) {
      setError("Nội dung chấp nhận phải là trích đoạn liên tục từ đoạn nguồn đã chọn.");
      return;
    }
    if ((selected?.content[section] ?? []).includes(text) || additions.some((addition) => addition.section === section && addition.text === text)) {
      setError("Nội dung này đã có trong phiên bản hoặc danh sách chờ.");
      return;
    }
    setAdditions((current) => [...current, { id: crypto.randomUUID(), section, text, sourceText, accepted: true }]);
    setDraftText("");
    setNotice("Đã thêm mục chờ xác nhận. Chưa có phiên bản mới được lưu.");
  };

  const saveRevision = async () => {
    if (!selected || additions.length === 0 || saving) return;
    setConfirmSave(false);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const created = await api<InterviewDocument>(`/ai/interviews/${encodeURIComponent(requestId)}/documents/${encodeURIComponent(selected.id)}/revise`, "POST", {
        version: selected.version,
        acceptedAdditions: additions.filter((addition) => addition.accepted).map(({ section: itemSection, text, sourceText }) => ({ section: itemSection, text, sourceText })),
      });
      setAdditions([]);
      setNotice(`Đã lưu phiên bản ${created.version}.`);
      await load(created.id);
    } catch (reason) {
      if (reason instanceof PlatformError && reason.status === 409) {
        setError("Tài liệu đã có phiên bản mới. Danh sách đã được tải lại; hãy kiểm tra phiên bản mới nhất rồi quyết định lại, chưa có thao tác tự gửi lại.");
        await load();
      } else setError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return <div className="pd-stack">
    <Card title="Phiên bản tài liệu phỏng vấn" meta="Các phiên bản đã lưu không thể sửa đè">
      {loading ? <p role="status">Đang tải phiên bản…</p> : items.length === 0 ? <p className="pd-muted">Chưa có tài liệu. Phiên bản đầu tiên được tạo ở bước lập tài liệu.</p> : <div className="pd-stack">
        <div className="pd-row" style={{ alignItems: "end" }}>
          <label className="pd-field" style={{ flex: "1 1 240px" }}><span>Chọn phiên bản</span>
            <select value={selected?.id ?? ""} onChange={(event) => setSelectedId(event.target.value)}>
              {items.map((item) => <option key={item.id} value={item.id}>Phiên bản {item.version} · {item.title}</option>)}
            </select>
          </label>
          {selected && <a className="pd-btn pd-btn--soft" href={selected.download} download={selected.fileName}>Tải {selected.fileName}</a>}
        </div>
        {selected && <>
          <p className="pd-small pd-muted">{selected.parentDocumentId ? `Tạo từ phiên bản trước · ${selected.createdAt ? new Date(selected.createdAt).toLocaleString("vi-VN") : ""}` : "Phiên bản gốc"} · Nội dung cần người dùng tự rà soát.</p>
          {sectionKeys.map((key) => <section key={key} aria-label={labels[key]}>
            <h3 className="pd-h3">{labels[key]}</h3>
            {(selected.content[key] ?? []).length ? <ol>{selected.content[key]!.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ol> : <p className="pd-muted">Chưa ghi nhận.</p>}
          </section>)}
          <details><summary>Xem nguyên văn nội dung phiên bản</summary><pre style={{ whiteSpace: "pre-wrap" }}>{selected.content.transcript ?? "Chưa có bản chép lời."}</pre></details>
        </>}
      </div>}
    </Card>

    <Card title="Bổ sung có chọn lọc từ nội dung nguồn" meta="Chỉ nhận trích đoạn nguyên văn do bạn chọn">
      {!selected ? <p className="pd-muted">Cần có tài liệu gốc trước khi tạo phiên bản mới.</p> : <div className="pd-stack">
        <p className="pd-muted">Không tạo câu hỏi, câu trả lời hoặc đề xuất tự động. Chọn dòng nguồn, chọn mục đích, rồi nhập nguyên văn phần muốn đưa vào tài liệu.</p>
        <label className="pd-field"><span>Đoạn nguồn</span>
          <select value={selectedSource} onChange={(event) => { setSelectedSource(event.target.value); setDraftText(""); }}>
            <option value="">Chọn một đoạn trong nội dung trao đổi</option>
            {sourcePassages.map((passage, index) => <option key={`${index}-${passage}`} value={passage}>{passage.length > 180 ? `${passage.slice(0, 177)}…` : passage}</option>)}
          </select>
        </label>
        {selectedSource && <blockquote>{selectedSource}</blockquote>}
        <div className="pd-row" style={{ alignItems: "end" }}>
          <label className="pd-field"><span>Đưa vào mục</span><select value={section} onChange={(event) => setSection(event.target.value as Section)}>{sectionKeys.map((key) => <option key={key} value={key}>{labels[key]}</option>)}</select></label>
          <Button variant="secondary" onClick={() => setDraftText(selectedSource)}>Dùng nguyên đoạn</Button>
        </div>
        <label className="pd-field"><span>Trích đoạn muốn bổ sung</span><textarea value={draftText} onChange={(event) => setDraftText(event.target.value)} maxLength={4000} rows={3} placeholder="Nhập một phần liên tục, nguyên văn từ đoạn nguồn đã chọn" /></label>
        <div><Button variant="secondary" onClick={propose} disabled={!selectedSource || !draftText.trim()}>Thêm vào danh sách chờ</Button></div>
        {additions.length > 0 && <div className="pd-stack" aria-label="Danh sách bổ sung chờ xác nhận">
          <h3 className="pd-h3">Các mục chờ lưu</h3>
          {additions.map((addition) => <article key={addition.id} className="pd-card pd-card--flush">
            <div className="pd-row"><Chip tone={addition.accepted ? "success" : "neutral"}>{labels[addition.section]} · {addition.accepted ? "Chấp nhận" : "Chưa chấp nhận"}</Chip><span className="pd-muted">Đối chiếu nguồn: khớp nguyên văn</span><Button variant={addition.accepted ? "secondary" : "ghost"} size="sm" aria-pressed={addition.accepted} onClick={() => setAdditions((current) => current.map((entry) => entry.id === addition.id ? { ...entry, accepted: true } : entry))}>Chấp nhận</Button><Button variant={!addition.accepted ? "secondary" : "ghost"} size="sm" aria-pressed={!addition.accepted} onClick={() => setAdditions((current) => current.map((entry) => entry.id === addition.id ? { ...entry, accepted: false } : entry))}>Bỏ chọn</Button></div>
            <p>{addition.text}</p><details><summary>Đoạn nguồn đã chọn</summary><p>{addition.sourceText}</p></details>
          </article>)}
          <div className="pd-row"><Button variant="success" onClick={() => setConfirmSave(true)} disabled={saving || !additions.some((addition) => addition.accepted)}>{saving ? "Đang lưu…" : `Lưu thành phiên bản ${selected.version + 1}`}</Button><Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={saving}>Bỏ tất cả mục chờ</Button></div>
          <p className="pd-small pd-muted">Mỗi mục có thể được chấp nhận riêng bằng cách bỏ các mục không muốn lưu. Lưu sẽ tạo một phiên bản mới bất biến.</p>
        </div>}
      </div>}
    </Card>
    {error && <p role="alert" className="pd-error">{error}</p>}
    {notice && <p role="status" className="pd-tone-success">{notice}</p>}
    <ConfirmDialog open={confirmSave} title="Lưu phiên bản tài liệu mới?" confirmLabel={`Lưu phiên bản ${(selected?.version ?? 0) + 1}`} confirmVariant="success" busy={saving} onCancel={() => setConfirmSave(false)} onConfirm={() => void saveRevision()}>
      <p>Phiên bản đã lưu là bất biến và không thể sửa đè. Nội dung thêm vào lấy nguyên văn từ đoạn nguồn bạn đã chọn; bạn cần tự rà soát lại trước khi dùng.</p>
    </ConfirmDialog>
    <ConfirmDialog open={confirmDiscard} title="Bỏ tất cả mục chờ?" confirmLabel="Bỏ các mục chờ" confirmVariant="danger" onCancel={() => setConfirmDiscard(false)} onConfirm={() => { setAdditions([]); setConfirmDiscard(false); setNotice("Đã bỏ danh sách chờ. Chưa có phiên bản nào được lưu."); }}>
      <p>Các mục chờ chưa lưu sẽ bị xoá khỏi danh sách. Tài liệu đã lưu không thay đổi.</p>
    </ConfirmDialog>
  </div>;
}

type Analysis = {
  requestId: string;
  model: string;
  provider: string;
  requiresReview: boolean;
  questions: { text: string; evidenceTimestamp: string | null; flags: { key: string; label: string; evidence: string }[] }[];
  metrics: {
    questionCount: number;
    flaggedQuestionCount: number;
    timestampCoverage: number | null;
    unsupported: Record<string, "unknown">;
  };
  notice: string;
};
const unknownLabels: Record<string, string> = { audioQuality: "Chất lượng âm thanh", speakerIdentity: "Danh tính người nói", interviewAuthenticity: "Tính xác thực buổi phỏng vấn", videoEvidence: "Bằng chứng video" };

export function InterviewAnalysis({ requestId, refreshKey = 0 }: { requestId: string; refreshKey?: number }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    api<Analysis>(`/ai/interviews/${encodeURIComponent(requestId)}/analysis`).then((result) => { if (active) setAnalysis(result); }).catch((reason: unknown) => { if (active) setError(getErrorMessage(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestId, refreshKey]);
  return <Card title="Phân tích văn bản phỏng vấn" meta="Quy tắc cục bộ · cần người dùng rà soát">
    {loading ? <p role="status">Đang phân tích…</p> : error ? <p role="alert" className="pd-error">{error}</p> : analysis && <div className="pd-stack">
      <p>{analysis.notice}</p>
      <div className="pd-row"><Chip>{`Câu hỏi nhận diện: ${analysis.metrics.questionCount}`}</Chip><Chip tone={analysis.metrics.flaggedQuestionCount ? "warning" : "neutral"}>{`Có dấu hiệu cần rà: ${analysis.metrics.flaggedQuestionCount}/${analysis.metrics.questionCount}`}</Chip><Chip>{`Có mốc thời gian: ${analysis.questions.filter((question) => question.evidenceTimestamp).length}/${analysis.metrics.questionCount} câu hỏi`}</Chip></div>
      <h3 className="pd-h3">Câu hỏi nhận diện được</h3>
      {analysis.questions.length ? <ol>{analysis.questions.map((question, index) => <li key={`${index}-${question.text}`}><p>{question.text}</p><p className="pd-small pd-muted">Mốc: {question.evidenceTimestamp ?? "chưa có"}</p>{question.flags.map((flag) => <p key={flag.key}><Chip tone="warning">{flag.label}</Chip> <span>{flag.evidence}</span></p>)}</li>)}</ol> : <p className="pd-muted">Không nhận diện được câu hỏi. Hãy kiểm tra lại văn bản.</p>}
      <h3 className="pd-h3">Chưa được đánh giá</h3><ul>{Object.entries(analysis.metrics.unsupported).map(([key, value]) => <li key={key}>{unknownLabels[key] ?? key}: {value === "unknown" ? "chưa xác định" : value}</li>)}</ul>
      <p className="pd-small pd-muted">Nguồn: {analysis.provider} · {analysis.model}{analysis.requiresReview ? " · Cần rà soát" : ""}</p>
    </div>}
  </Card>;
}
