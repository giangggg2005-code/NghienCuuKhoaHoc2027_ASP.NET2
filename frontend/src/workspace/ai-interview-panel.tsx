import { useContext, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../adapters/platform";
import { useAiCompanion } from "../features/ai-interview";
import { Button, Card } from "../ui";
import {
  SelectiveDiffViewer,
  InterviewAnalysis,
  PinnedAlertBar,
  PinnedAlertsModal,
  resolveInterviewAlert,
  reopenInterviewAlert,
  useInterviewAlerts,
  useAiWorkspaceActions,
} from "../features/ai-interview";
import { UserContext } from "./session";
import { Empty, Load, useData } from "./shared";
import "../styles/overview-reports.css";
import "../styles/ai-workspace-v4.css";

interface InterviewRecord { id: string; title: string; mode: string; expertName: string; }
interface TranscriptResponse {
  title: string; mode: string; transcript: string; questions: string[]; answers: string[];
  recording: { attachmentId: string; name: string; mime: string; size: number } | null;
}
interface FitResponse {
  fitScore: number; summary: string; notice: string; topicTitle: string; hasTopic: boolean;
  similar: { score: number; reference: { title: string } | null };
  directions: { key: string; title: string; detail: string }[];
}
type View = "transcript" | "video" | "sync";
const VIEWS: { key: View; label: string }[] = [{ key: "transcript", label: "Biên bản" }, { key: "video", label: "Video" }, { key: "sync", label: "Xem song song" }];
const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase();

/** Không gian bằng chứng: không suy đoán mốc thời gian hoặc lời nói chưa được ghi nhận. */
export function InterviewPanel({ requestId, onSelect }: { requestId: string | null; onSelect: (id: string) => void }) {
  const user = useContext(UserContext);
  const companion = useAiCompanion();
  const state = useData<{ items: InterviewRecord[] }>("/evaluation-requests?view=" + (user?.roles.includes("expert") && !user.roles.includes("student") ? "incoming" : "outgoing"));
  const transcript = useData<TranscriptResponse>(requestId ? "/ai/interviews/" + requestId + "/transcript" : null);
  const [view, setView] = useState<View>("sync");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("");
  const [document, setDocument] = useState<{ fileName: string; download: string; missing: string[] } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [fit, setFit] = useState<FitResponse | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const evidence = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const alerts = useInterviewAlerts(requestId, { sync: true, enabled: !!requestId });
  const storeActions = useAiWorkspaceActions();
  const [notice, setNotice] = useState("");
  useEffect(() => {
    generation.current++;
    setDocument(null); setFit(null); setSelection(""); setError(""); setBusy(""); setQuery("");
  }, [requestId]);

  async function run(kind: "document" | "fit") {
    if (!requestId) return;
    const current = generation.current;
    setBusy(kind); setError("");
    try {
      if (kind === "document") {
        const result = await api<{ fileName: string; download: string; missing: string[] }>("/ai/interviews/" + requestId + "/document", "POST", { title: transcript.data!.title + " — nội dung trao đổi", transcript: transcript.data!.transcript });
        if (current === generation.current) setDocument(result);
      } else {
        const result = await api<FitResponse>("/ai/interviews/" + requestId + "/fit");
        if (current === generation.current) setFit(result);
      }
    } catch (e) { if (current === generation.current) setError((e as Error).message); }
    finally { if (current === generation.current) setBusy(""); }
  }
  function seek(seconds: number) {
    setView("sync");
    requestAnimationFrame(() => {
      const player = video.current;
      if (!player) return;
      const apply = () => { player.currentTime = Math.min(seconds, Number.isFinite(player.duration) ? player.duration : seconds); player.focus(); };
      if (player.readyState >= 1) apply(); else player.addEventListener("loadedmetadata", apply, { once: true });
    });
  }
  function chooseText() {
    const selected = window.getSelection();
    if (!selected || !evidence.current?.contains(selected.anchorNode) || !evidence.current.contains(selected.focusNode)) { setSelection(""); return; }
    setSelection(selected.toString().trim().slice(0, 2000));
  }
  function ask(action: string) {
    companion?.setContext({ scope: "interview", requestId: requestId ?? undefined, content: selection });
    companion?.ask(action + ": “" + selection + "”");
  }

  return <div className="ai-interview-detail">
    {requestId && <PinnedAlertBar />}
    <Load state={state}>{d => <Card title="Buổi phỏng vấn" meta="Chọn bằng chứng cần xem">
      <label>Buổi phỏng vấn <select value={requestId ?? ""} onChange={e => onSelect(e.target.value)}>
        <option value="" disabled>Chọn một buổi phỏng vấn</option>
        {d.items.filter(r => r.mode === "Video" || r.mode === "VideoOffline").map(r => <option key={r.id} value={r.id}>{r.title} · {r.expertName}</option>)}
      </select></label>
      {!d.items.some(r => r.mode === "Video" || r.mode === "VideoOffline") && <Empty>Chưa có buổi phỏng vấn video trong danh sách này.</Empty>}
      {requestId && <Link to={"/lam-viec/yeu-cau/" + requestId}>Mở hồ sơ để tải video, ghi nội dung hoặc vào phòng họp</Link>}
    </Card>}</Load>
    {!requestId ? <Card title="Không gian bằng chứng"><Empty>Chọn buổi phỏng vấn để xem biên bản và video, đối chiếu đề tài hoặc hỏi trợ lý.</Empty></Card> : <Load state={transcript}>{d => <>
      <Card title={d.title} meta="Biên bản và video gốc được giữ nguyên khi phân tích">
        <div role="tablist" aria-label="Góc nhìn bằng chứng" className="ai-workspace-switch">
          {VIEWS.map((v, i) => <button key={v.key} id={"evidence-tab-" + v.key} type="button" role="tab" aria-selected={view === v.key} aria-controls="evidence-panel" tabIndex={view === v.key ? 0 : -1} className="pd-segmented__btn" onClick={() => setView(v.key)} onKeyDown={e => {
            if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
            e.preventDefault(); const next = e.key === "Home" ? 0 : e.key === "End" ? 2 : (i + (e.key === "ArrowRight" ? 1 : 2)) % 3;
            setView(VIEWS[next].key); window.document.getElementById("evidence-tab-" + VIEWS[next].key)?.focus();
          }}>{v.label}</button>)}
        </div>
        <div id="evidence-panel" role="tabpanel" aria-labelledby={"evidence-tab-" + view} className={"ai-evidence ai-evidence--" + view}>
          {view !== "transcript" && <div>{d.recording ? <>
            <video ref={video} aria-label="Video phỏng vấn gốc" className="ai-interview-video" controls preload="metadata" src={"/api/v1/ai/interviews/" + requestId + "/recordings/" + d.recording.attachmentId + "/download"} />
            <small>Mốc thời gian chỉ xuất hiện khi có trong nội dung đã lưu.</small>
          </> : <Empty>Chưa có video an toàn để phát. Mở hồ sơ buổi phỏng vấn để tải lên.</Empty>}</div>}
          {view !== "video" && <div ref={evidence} onMouseUp={chooseText} onKeyUp={chooseText}>
            <label>Tìm trong biên bản <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tìm có dấu hoặc không dấu…" /></label>
            {selection && <div className="ai-selection-tools" role="group" aria-label="Hỏi về đoạn bôi chọn">
              {["Giải thích sâu", "Triển khai giải pháp", "Tạo câu hỏi khảo sát"].map(a => <Button key={a} size="sm" variant="secondary" onClick={() => ask(a)}>{a}</Button>)}
              <Button size="sm" variant="ghost" onClick={() => setSelection("")}>Bỏ chọn</Button>
            </div>}
            <div className="ai-transcript-lines" tabIndex={0} aria-label="Nội dung trao đổi">
              {d.transcript ? d.transcript.split(/\r?\n/).filter(Boolean).filter(line => normalize(line).includes(normalize(query))).map((line, i) => {
                const stamp = line.match(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/);
                const seconds = stamp ? Number(stamp[1] ?? 0) * 3600 + Number(stamp[2]) * 60 + Number(stamp[3]) : null;
                return <p key={i}>{seconds !== null && d.recording && <Button size="sm" variant="ghost" onClick={() => seek(seconds)}>{stamp![0]}</Button>} {line}</p>;
              }) : <Empty>Chưa có nội dung trao đổi. Hãy bổ sung trong hồ sơ buổi phỏng vấn trước khi tạo Word.</Empty>}
              {query && !d.transcript.split(/\r?\n/).some(line => normalize(line).includes(normalize(query))) && <Empty>Không có đoạn phù hợp.</Empty>}
            </div>
          </div>}
        </div>
        <div className="ai-selection-tools">
          <Button variant="secondary" disabled={!!busy || !d.transcript} onClick={() => void run("document")}>{busy === "document" ? "Đang tạo Word…" : "Tạo biên bản Word"}</Button>
          <Button variant="secondary" disabled={!!busy || !d.transcript} onClick={() => void run("fit")}>{busy === "fit" ? "Đang đối chiếu…" : "Đối chiếu đề tài"}</Button>
        </div>
      </Card>
      {document && <Card title="Biên bản Word"><a href={document.download} download={document.fileName}>Tải {document.fileName}</a>{document.missing?.length > 0 && <p className="ai-assistant__review">Còn cần làm rõ: {document.missing.join(", ")}. Chỉ bổ sung từ nội dung thực tế đã ghi nhận.</p>}</Card>}
      {fit && <Card title="Đối chiếu nội dung với đề tài" meta={fit.hasTopic ? fit.topicTitle : "Chưa có đề tài được duyệt"}>
        {fit.hasTopic ? <p>Mức khớp từ khoá {fit.fitScore}/100 · {fit.summary}</p> : <Empty>Chưa cấu hình đề tài để đối chiếu.</Empty>}
        <ul className="ai-assistant__suggestions">{fit.directions.map(dir => <li key={dir.key}><strong>{dir.title}</strong><span>{dir.detail}</span><Button size="sm" variant="ghost" onClick={() => { companion?.ask("Gợi ý: " + dir.title); }}>Trao đổi với trợ lý</Button></li>)}</ul>
        <p className="ai-assistant__review">{fit.notice}</p>
      </Card>}
      <InterviewAnalysis requestId={requestId} />
      {user?.roles.includes("student") && <SelectiveDiffViewer requestId={requestId} sourceTranscript={d.transcript} refreshKey={document ? 1 : 0} />}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status" className="pd-tone-success">{notice}</p>}
    </>}</Load>}
    {requestId && (
      <PinnedAlertsModal
        onGoTo={(_alertId, seconds) => { if (seconds != null) seek(seconds); }}
        onResolve={async (alertId, status, note) => {
          await resolveInterviewAlert(requestId, alertId, status, note);
          setNotice(status === "EXPLAINED" ? "Đã gửi giải trình cho lưu ý." : "Đã đánh dấu khắc phục lưu ý.");
          await alerts.reload();
          storeActions.closeAlertsModal();
        }}
        onReopen={async (alertId) => {
          await reopenInterviewAlert(requestId, alertId);
          setNotice("Đã mở lại lưu ý.");
          await alerts.reload();
        }}
      />
    )}
  </div>;
}
