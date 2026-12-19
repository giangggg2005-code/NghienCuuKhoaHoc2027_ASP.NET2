import { useCallback, useRef, useState } from "react";
import { notifyAssistantVideo } from "./assistant-signals";
import { api, type Evaluation } from "../adapters/platform";
import { Button, Card } from "../ui";
import { Area } from "./academic-fields";
import { ActionForm, Load, text, useData } from "./shared";

interface RecordingItem {
  kind: string;
  attachmentId: string;
  name: string;
  mime: string;
  size: number;
  status: string;
}

type RecordingMetrics = Partial<{
  durationSeconds: number;
  brightness: number;
  sharpness: number;
  motionRatio: number;
}>;

interface QualityResult {
  score: number | null;
  level: "high" | "warning" | null;
  reason: string;
  notice: string;
  realness?: { state: string; label: string; signs: Record<string, boolean | null> };
  issues: { key: string; level: string; message: string }[];
}

const MEDIA_TIMEOUT_MS = 12_000;

function waitForMedia<T>(
  video: HTMLVideoElement,
  event: "loadedmetadata" | "seeked",
  start: () => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => finish(new Error("Đọc video quá thời gian cho phép.")), MEDIA_TIMEOUT_MS);
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeEventListener(event, onDone);
      video.removeEventListener("error", onError);
      video.removeEventListener("abort", onAbort);
    };
    const finish = (error?: Error) => {
      cleanup();
      if (error) reject(error);
      else resolve(undefined as T);
    };
    const onDone = () => finish();
    const onError = () => finish(new Error("Không đọc được tệp video."));
    const onAbort = () => finish(new Error("Đã hủy thao tác đọc video."));
    video.addEventListener(event, onDone, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.addEventListener("abort", onAbort, { once: true });
    try {
      start();
    } catch (error) {
      finish(error instanceof Error ? error : new Error("Không thể đọc video."));
    }
  });
}

/** Đo các chỉ số hình ảnh có thể suy ra trực tiếp từ khung hình video cục bộ. */
export async function measureVideoFile(
  file: File,
  onProgress?: (message: string) => void,
): Promise<RecordingMetrics> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "metadata";
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  const metrics: RecordingMetrics = {};
  let canvas: HTMLCanvasElement | null = null;
  try {
    await waitForMedia<void>(video, "loadedmetadata", () => video.load());
    if (!Number.isFinite(video.duration) || video.duration <= 0)
      throw new Error("Không xác định được thời lượng video.");
    metrics.durationSeconds = round(video.duration);

    canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 90;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return metrics;

    const sampleCount = Math.min(24, Math.max(6, Math.round(video.duration)));
    let brightnessSum = 0;
    let sharpnessSum = 0;
    let motionSum = 0;
    let motionSamples = 0;
    let taken = 0;
    let previous: Uint8ClampedArray | null = null;

    for (let i = 0; i < sampleCount; i++) {
      if (video.readyState < HTMLMediaElement.HAVE_METADATA)
        throw new Error("Không thể tiếp tục đọc video.");
      const time = (video.duration * (i + 0.5)) / sampleCount;
      await waitForMedia<void>(video, "seeked", () => {
        video.currentTime = Math.min(time, Math.max(0, video.duration - 0.05));
      });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let luminance = 0;
      const pixels = frame.length / 4;
      for (let p = 0; p < frame.length; p += 4)
        luminance += frame[p] * 0.299 + frame[p + 1] * 0.587 + frame[p + 2] * 0.114;
      brightnessSum += luminance / pixels / 255;

      let gradient = 0;
      for (let y = 1; y < canvas.height; y++) {
        for (let x = 1; x < canvas.width; x++) {
          const p = (y * canvas.width + x) * 4;
          const left = p - 4;
          const above = p - canvas.width * 4;
          gradient += Math.abs(frame[p] - frame[left]) + Math.abs(frame[p] - frame[above]);
        }
      }
      sharpnessSum += gradient / (2 * (canvas.width - 1) * (canvas.height - 1) * 255);

      if (previous) {
        let difference = 0;
        for (let p = 0; p < frame.length; p += 4)
          difference += Math.abs(frame[p] - previous[p]);
        motionSum += difference / pixels / 255;
        motionSamples++;
      }
      previous = new Uint8ClampedArray(frame);
      taken++;
      onProgress?.("Đang đo khung hình " + taken + "/" + sampleCount);
    }

    if (taken) {
      metrics.brightness = round(brightnessSum / taken);
      metrics.sharpness = round(Math.min(1, (sharpnessSum / taken) * 6));
      metrics.durationSeconds = round(video.duration);
    }
    if (motionSamples) metrics.motionRatio = round(Math.min(1, (motionSum / motionSamples) * 12));
    return metrics;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    URL.revokeObjectURL(url);
  }
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Khớp giới hạn backend (50,000,000 bytes). */
export const MAX_VIDEO_BYTES = 50_000_000;

export function OfflineInterview({ request: r }: { request: Evaluation }) {
  const base = "/evaluation-requests/" + r.id + "/offline-recording",
    files = useData<{ items: RecordingItem[]; hasVideo: boolean }>(base),
    [quality, setQuality] = useState<QualityResult | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [consented, setConsented] = useState(false);
  const videoInput = useRef<HTMLInputElement>(null);

  const selectVideo = (file?: File) => {
    setError("");
    setNotice("");
    setQuality(null);
    setVideoFile(null);
    setConsented(false);
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setError("Tệp vượt quá giới hạn 50.000.000 byte.");
      if (videoInput.current) videoInput.current.value = "";
      return;
    }
    if (!file.type || !["video/mp4", "video/webm"].includes(file.type)) {
      setError("Chỉ chấp nhận video MP4 hoặc WebM.");
      if (videoInput.current) videoInput.current.value = "";
      return;
    }
    setVideoFile(file);
  };

  const uploadVideo = useCallback(async () => {
    if (!videoFile || !consented) return;
    if (videoFile.size > MAX_VIDEO_BYTES) {
      setError("Tệp vượt quá giới hạn 50.000.000 byte.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const form = new FormData();
      form.append("file", videoFile);
      form.append("kind", "offline-video");
      await api(base, "POST", form);
      setNotice("Đã tải video lên và lưu làm minh chứng phỏng vấn.");
      files.reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [base, consented, files.reload, videoFile]);

  const analyze = useCallback(async () => {
    if (!videoFile) {
      setError("Hãy chọn tệp video phỏng vấn trước khi đánh giá.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const metrics = await measureVideoFile(videoFile, setNotice);
      const result = await api<QualityResult>("/ai/interviews/" + r.id + "/quality", "POST", { metrics });
      setQuality(result);
      setNotice("Đã đo xong các chỉ số hình ảnh khả dụng. Âm thanh và danh tính người nói chưa được đo.");
      if (result.level) notifyAssistantVideo({ id: "video-quality-" + r.id, title: "Video phỏng vấn cần kiểm tra lại", body: result.notice || "Có chỉ số chất lượng cần kiểm tra; kết quả không xác định tính xác thực của buổi phỏng vấn." });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [r.id, videoFile]);

  return (
    <Card title="Phỏng vấn trực tiếp (quay video ngoại tuyến)">
      <p>Hãy chọn video trước. Video chỉ được tải lên sau khi bạn đồng ý rõ ràng và bấm nút tải lên. File nội dung trao đổi nếu có ghi lại là tuỳ chọn.</p>
      <Load state={files}>
        {(d) => (
          <>
            {d.hasVideo ? (
              <ul className="live-files">{d.items.filter((i) => i.kind === "offline-video").map((i) => <li key={i.attachmentId}><strong>{i.name}</strong><small>{Math.round(i.size / 1024)} KB · {i.mime}</small></li>)}</ul>
            ) : (
              <p className="live-empty">Chưa có video phỏng vấn. Video là bắt buộc với hình thức phỏng vấn trực tiếp.</p>
            )}
            <p>
              <label className="live-check">
                Chọn tệp video phỏng vấn (MP4/WebM, tối đa 50.000.000 byte){" "}
                <input type="file" accept="video/mp4,video/webm" ref={videoInput} onChange={(e) => selectVideo(e.currentTarget.files?.[0])} disabled={busy} />
              </label>
            </p>
            {videoFile && <p role="status">Đã chọn: {videoFile.name} ({videoFile.size.toLocaleString()} byte)</p>}
            <label className="live-check">
              <input type="checkbox" checked={consented} onChange={(e) => setConsented(e.currentTarget.checked)} disabled={!videoFile || busy} />{" "}
              Tôi đồng ý tải video đã chọn lên hệ thống để lưu làm minh chứng phỏng vấn.
            </label>
            <p><Button variant="secondary" disabled={busy || !videoFile || !consented} onClick={() => void uploadVideo()}>{busy ? "Đang xử lý…" : "Tải video lên"}</Button></p>
            <Button variant="secondary" disabled={busy || !videoFile} onClick={() => void analyze()}>{busy ? "Đang đo…" : "Đo chất lượng hình ảnh"}</Button>
          </>
        )}
      </Load>
      {notice && <p role="status" aria-live="polite">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {quality && (
        <div className="offline-quality" aria-live="polite">
          <p><strong>Chỉ số hình ảnh{quality.score == null ? "" : `: ${quality.score}/100`}</strong></p>
          <p>Âm thanh: chưa đo được. Số người nói và tính xác thực: chưa xác định.</p>
          {quality.issues.length > 0 ? <ul className="live-list">{quality.issues.map((i) => <li key={i.key}><strong>{i.level === "high" ? "Cảnh báo nghiêm trọng" : "Lưu ý"}</strong><span>{i.message}</span></li>)}</ul> : <p>Không có cảnh báo ảnh.</p>}
          <p className="live-pre">{quality.notice}</p>
        </div>
      )}
      <ActionForm submit="Lưu nội dung trao đổi" onSubmit={(f) => api("/evaluation-requests/" + r.id + "/video/notes", "PUT", { questions: text(f, "questions"), answers: text(f, "answers"), summary: text(f, "summary") })}>
        <Area name="questions" label="Câu hỏi trong phỏng vấn" hint="Mỗi câu hỏi trên một dòng, bắt đầu bằng “Câu hỏi:” hoặc kết thúc bằng dấu hỏi." />
        <Area name="answers" label="Câu trả lời trong phỏng vấn" hint="Mỗi câu trả lời trên một dòng, bắt đầu bằng “Trả lời:” để trợ lý AI tách đúng." />
        <Area name="summary" label="Tổng kết buổi phỏng vấn" hint="Tóm tắt kết quả buổi phỏng vấn, bắt đầu bằng “Tổng kết:”." />
      </ActionForm>
    </Card>
  );
}
