// BT-AI-07 · Xử lý video phỏng vấn: chọn/tải bản ghi âm thanh/video của nhóm, chép lời bằng Whisper cục bộ
// (chạy nền, có tiến độ), tách lượt nói gợi ý, nhận xét chính và việc cần sửa/bổ sung để nhóm xác nhận.
import { useCallback, useEffect, useRef, useState } from "react";
import { upload } from "../../../adapters/platform";
import { Banner, Button, Chip, Icon, ProgressBar } from "../../../ui";
import { Load, useData } from "../../../workspace/shared";
import { aiErrorText, aiRun } from "../api";
import { AiBusy, AiError, AiResultFrame, type AiPanelProps } from "../components";
import {
  clock,
  interviewHistory,
  interviewSourcesPath,
  latestInterview,
  startInterview,
  type InterviewHistoryItem,
  type InterviewResult,
  type InterviewRun,
  type InterviewSources,
} from "../interview-transcript/api";
import { TranscriptWorkbench } from "../interview-transcript/TranscriptWorkbench";
import "../../../styles/ai-interview-transcript.css";

const MAX_BYTES = 50_000_000;
const ORIGIN_LABEL = { mine: "Tệp của tôi", chat: "Tin nhắn nhóm", expert: "Yêu cầu chuyên gia" } as const;
const ERROR_TEXT: Record<string, string> = {
  AI_WHISPER_MODEL_MISSING: "Máy chủ chưa có mô hình Whisper.",
  AI_FFMPEG_MISSING: "Máy chủ chưa có ffmpeg.",
  AI_MEDIA_UNREADABLE: "Không đọc được âm thanh trong tệp.",
  AI_MEDIA_TOO_LONG: "Bản ghi quá dài.",
  AI_INTERRUPTED: "Máy chủ khởi động lại khi đang chép lời. Hãy chạy lại.",
  AI_FAILED: "Chép lời không thành công.",
};

function sizeText(bytes: number) {
  return bytes >= 1_000_000 ? (bytes / 1_000_000).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1000)) + " KB";
}

export function InterviewTranscriptPanel(props: AiPanelProps) {
  if (!props.groupId)
    return (
      <Banner tone="info" title="Chưa chọn nhóm">
        Chọn một nhóm để chép lời bản ghi phỏng vấn chuyên gia của nhóm.
      </Banner>
    );
  return <InterviewBody {...props} groupId={props.groupId} />;
}

function InterviewBody({ groupId, params, whisperReady, modelReady }: AiPanelProps & { groupId: string }) {
  const sources = useData<InterviewSources>(interviewSourcesPath(groupId));
  return (
    <Load state={sources}>
      {(s) => (
        <InterviewWorkspace
          groupId={groupId}
          params={params}
          sources={s}
          reloadSources={sources.reload}
          whisperReady={whisperReady && s.whisperReady}
          modelReady={modelReady}
        />
      )}
    </Load>
  );
}

function InterviewWorkspace({
  groupId,
  params,
  sources,
  reloadSources,
  whisperReady,
  modelReady,
}: {
  groupId: string;
  params: URLSearchParams;
  sources: InterviewSources;
  reloadSources: () => void;
  whisperReady: boolean;
  modelReady: boolean;
}) {
  const [fileId, setFileId] = useState(params.get("tep") ?? sources.files[0]?.id ?? "");
  const [appointmentId, setAppointmentId] = useState(params.get("appointment") ?? "");
  const [language, setLanguage] = useState<"vi" | "en" | "auto">(
    sources.language === "en" ? "en" : sources.language === "auto" ? "auto" : "vi",
  );
  const [refresh, setRefresh] = useState(false);
  const [run, setRun] = useState<InterviewRun | null>(null);
  const [loadingRun, setLoadingRun] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [policyBlocked, setPolicyBlocked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [history, setHistory] = useState<InterviewHistoryItem[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(() => {
    interviewHistory(groupId)
      .then((h) => setHistory(h.items))
      .catch(() => setHistory([]));
  }, [groupId]);

  // Kết quả ban đầu: lần chạy trong URL (?run=) hoặc lần gần nhất của nhóm.
  useEffect(() => {
    let alive = true;
    setLoadingRun(true);
    const runId = params.get("run");
    (runId ? aiRun<InterviewResult>(runId) : latestInterview(groupId))
      .then((r) => {
        if (alive) setRun(r ?? null);
      })
      .catch((e) => {
        if (alive) setError(aiErrorText(e));
      })
      .finally(() => {
        if (alive) setLoadingRun(false);
      });
    loadHistory();
    return () => {
      alive = false;
    };
  }, [groupId]);

  // Thăm dò tiến độ khi đang chạy nền.
  const runId = run?.id,
    running = run?.status === "Running";
  useEffect(() => {
    if (!runId || !running) return;
    let alive = true;
    const timer = window.setInterval(() => {
      aiRun<InterviewResult>(runId)
        .then((r) => {
          if (!alive) return;
          setRun(r);
          if (r.status !== "Running") loadHistory();
        })
        .catch(() => undefined);
    }, 2000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [runId, running, loadHistory]);

  async function start() {
    if (!fileId) return;
    setStarting(true);
    setError("");
    try {
      const r = await startInterview({
        groupId,
        attachmentId: fileId,
        appointmentId: appointmentId || null,
        language,
        refresh,
      });
      setRun(r);
      setRefresh(false);
      loadHistory();
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setStarting(false);
    }
  }

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    setPolicyBlocked(false);
    if (file.size > MAX_BYTES) {
      setUploadError("Tệp lớn hơn 50 MB. Hãy cắt bản ghi hoặc giảm chất lượng (ví dụ MP3 64 kbps) rồi tải lại.");
      return;
    }
    setUploading(true);
    try {
      const saved = await upload(file);
      setFileId(saved.id);
      reloadSources();
    } catch (e) {
      const message = aiErrorText(e);
      // Chính sách tải tệp hiện hành chỉ nhận PNG/JPEG/PDF: báo rõ, không tự lách chính sách.
      if (/PNG|JPEG|PDF/.test(message)) setPolicyBlocked(true);
      else setUploadError(message);
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  async function openHistory(id: string) {
    if (!id) return;
    setError("");
    try {
      setRun(await aiRun<InterviewResult>(id));
    } catch (e) {
      setError(aiErrorText(e));
    }
  }

  const selected = sources.files.find((f) => f.id === fileId);
  const ready = whisperReady && sources.ffmpegReady;

  return (
    <div className="ait-panel">
      <section className="pd-card ait-setup" aria-labelledby="ait-setup-title">
        <div className="pd-row pd-row--between">
          <h3 id="ait-setup-title" className="pd-h3">
            <Icon name="file" size={18} /> Bản ghi phỏng vấn
          </h3>
          {sources.busy > 0 && <Chip tone="warning">Máy chủ đang chép lời {sources.busy} bản ghi</Chip>}
        </div>
        {!ready && (
          <Banner tone="warning" title="Chưa chép lời được trên máy chủ">
            {!whisperReady
              ? "Chưa có mô hình Whisper (ggml) trên máy chủ. Quản trị viên tải ggml-base.bin hoặc ggml-small.bin vào backend-dotnet/models (hoặc đặt WHISPER_MODEL_PATH). "
              : ""}
            {!sources.ffmpegReady ? "Chưa có ffmpeg để đọc âm thanh/video (đặt FFMPEG_PATH)." : ""}
          </Banner>
        )}
        <div className="ait-setup__grid">
          <div className="pd-field">
            <label className="pd-label" htmlFor="ait-file">
              Tệp âm thanh/video của nhóm
            </label>
            <select id="ait-file" className="pd-select" value={fileId} onChange={(e) => setFileId(e.target.value)}>
              <option value="">— Chọn bản ghi —</option>
              {sources.files.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} · {sizeText(f.size)} · {ORIGIN_LABEL[f.origin] ?? f.origin}
                </option>
              ))}
            </select>
            {sources.files.length === 0 && (
              <span className="pd-field__hint">Chưa có bản ghi âm thanh/video nào bạn được phép dùng trong nhóm này.</span>
            )}
          </div>
          <div className="pd-field">
            <span className="pd-label">Hoặc tải bản ghi mới</span>
            <input
              ref={input}
              id="ait-upload"
              type="file"
              className="ait-sr"
              accept={"audio/*,video/*," + sources.extensions.join(",")}
              onChange={(e) => void pick(e.target.files?.[0])}
            />
            <Button variant="secondary" icon="upload" disabled={uploading} onClick={() => input.current?.click()}>
              {uploading ? "Đang tải và quét an toàn…" : "Chọn tệp (tối đa 50 MB)"}
            </Button>
            <span className="pd-field__hint">
              {sources.extensions.map((x) => x.replace(".", "").toUpperCase()).join(", ")} · tối đa {sources.maxMinutes} phút.
            </span>
          </div>
          <div className="pd-field">
            <label className="pd-label" htmlFor="ait-appointment">
              Lịch hẹn chuyên gia (ghi nguồn, không bắt buộc)
            </label>
            <select
              id="ait-appointment"
              className="pd-select"
              value={appointmentId}
              onChange={(e) => setAppointmentId(e.target.value)}
            >
              <option value="">— Không gắn lịch hẹn —</option>
              {sources.appointments.map((a) => (
                <option key={a.id} value={a.id}>
                  {new Date(a.startsAt).toLocaleString("vi-VN")} · {a.expertName} · {a.requestTitle}
                </option>
              ))}
              {appointmentId && !sources.appointments.some((a) => a.id === appointmentId) && (
                <option value={appointmentId}>Lịch hẹn từ liên kết (sẽ kiểm tra quyền khi chạy)</option>
              )}
            </select>
          </div>
          <div className="pd-field">
            <label className="pd-label" htmlFor="ait-lang">
              Ngôn ngữ buổi phỏng vấn
            </label>
            <select
              id="ait-lang"
              className="pd-select"
              value={language}
              onChange={(e) => setLanguage(e.target.value as "vi" | "en" | "auto")}
            >
              <option value="vi">Tiếng Việt</option>
              <option value="en">Tiếng Anh</option>
              <option value="auto">Tự nhận diện</option>
            </select>
          </div>
        </div>
        {policyBlocked && (
          <Banner tone="warning" title="Định dạng tệp chưa được nhận">
            Kho tệp nhận âm thanh/video MP3, WAV, M4A, MP4, WEBM, OGG tối đa 50 MB và kiểm tra nội dung thật của tệp. Tệp
            này không khớp định dạng khai báo; hãy xuất lại sang MP3/M4A (bản ghi dài nên tách hoặc giảm bitrate để dưới
            50 MB). Tệp âm thanh/video đã có trong nhóm vẫn chọn được ở danh sách trên.
          </Banner>
        )}
        {uploadError && (
          <Banner tone="danger" title="Chưa tải được tệp">
            {uploadError}
          </Banner>
        )}
        <div className="pd-row pd-row--between">
          <label className="pd-check pd-small">
            <input type="checkbox" checked={refresh} onChange={(e) => setRefresh(e.target.checked)} />
            Chép lại từ đầu (bỏ qua kết quả đã lưu của tệp này)
          </label>
          <Button icon="bulb" disabled={!fileId || !ready || starting || running} onClick={start}>
            {starting ? "Đang gửi…" : "Chép lời bằng AI"}
          </Button>
        </div>
        {selected && (
          <p className="pd-small pd-muted">
            Âm thanh được xử lý trên máy chủ của trường bằng ffmpeg và Whisper; không gửi ra dịch vụ ngoài.
            {!modelReady && " Mô hình ngôn ngữ chưa sẵn sàng nên phần tổng hợp sẽ dùng quy tắc từ khóa."}
          </p>
        )}
      </section>

      {history.length > 0 && (
        <div className="pd-field ait-history">
          <label className="pd-label" htmlFor="ait-history">
            Các lần chép lời của nhóm
          </label>
          <select id="ait-history" className="pd-select" value={run?.id ?? ""} onChange={(e) => void openHistory(e.target.value)}>
            {!history.some((h) => h.id === run?.id) && <option value="">— Chọn —</option>}
            {history.map((h) => (
              <option key={h.id} value={h.id}>
                {new Date(h.createdAt).toLocaleString("vi-VN")} · {h.name ?? "Bản ghi"} ·{" "}
                {h.status === "Running"
                  ? "đang chạy " + (h.progress ?? 0) + "%"
                  : h.status === "Failed"
                    ? "lỗi"
                    : h.revisionOf
                      ? "bản hiệu chỉnh"
                      : "bản AI"}{" "}
                · {h.requestedByName}
              </option>
            ))}
          </select>
        </div>
      )}

      <AiError message={error} />
      {loadingRun ? (
        <AiBusy>Đang tải kết quả đã lưu…</AiBusy>
      ) : !run ? (
        <p className="live-empty">Nhóm chưa có bản chép lời nào. Chọn bản ghi rồi bấm “Chép lời bằng AI”.</p>
      ) : run.status === "Running" ? (
        <RunProgress run={run} />
      ) : run.status === "Failed" ? (
        <Banner tone="danger" title={ERROR_TEXT[run.errorCode ?? ""] ?? "Chép lời không thành công"}>
          {run.result?.error ?? run.result?.message ?? "Hãy kiểm tra tệp rồi thử lại."}
          {run.errorCode ? " (mã " + run.errorCode + ")" : ""}
        </Banner>
      ) : run.result?.segments ? (
        <AiResultFrame
          run={run}
          title={"Bản chép lời: " + (run.result.source?.name ?? "phỏng vấn") + (run.result.revisionOf ? " (bản hiệu chỉnh)" : "")}
          onChange={(r) => setRun(r as InterviewRun)}
        >
          <TranscriptWorkbench
            run={run}
            groupId={groupId}
            onSaved={(r) => {
              setRun(r);
              loadHistory();
            }}
          />
        </AiResultFrame>
      ) : (
        <p className="live-empty">Kết quả chưa có nội dung chép lời.</p>
      )}
    </div>
  );
}

function RunProgress({ run }: { run: InterviewRun }) {
  const r = run.result;
  const progress = Math.max(0, Math.min(100, r?.progress ?? 0));
  return (
    <section className="pd-card ait-progress" aria-live="polite" aria-labelledby="ait-progress-title">
      <h3 id="ait-progress-title" className="pd-h3">
        Đang xử lý {r?.source?.name ?? "bản ghi"}
      </h3>
      <ProgressBar value={progress} total={100} label="Tiến độ chép lời" />
      <p className="pd-row pd-row--between pd-small">
        <span>{r?.message ?? "Đang chuẩn bị…"}</span>
        <strong>{progress}%</strong>
      </p>
      <p className="pd-small pd-muted">
        {r?.durationMs ? "Thời lượng " + clock(r.durationMs) + ". " : ""}
        Chép lời chạy nền trên máy chủ (thường mất vài phút cho mỗi 10 phút ghi âm). Bạn có thể rời trang; khi xong trợ lý
        sẽ báo trong mục cảnh báo AI.
      </p>
    </section>
  );
}
