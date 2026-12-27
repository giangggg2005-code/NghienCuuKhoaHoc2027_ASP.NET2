import { currentPlatformRole } from "../adapters/platform";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { api, csrfToken, type Evaluation } from "../adapters/platform";
import { Button, Card } from "../ui";
import { Area } from "./academic-fields";
import { ActionForm, Field, Load, text, useData, when } from "./shared";
interface VideoSession {
  ends_at: string;
  ended_at: string | null;
  questions: string;
  answers: string;
  summary: string;
}
const downloads = new Map<string, string>();
export function VideoInterview({ request: r }: { request: Evaluation }) {
  const base = "/evaluation-requests/" + r.id + "/video",
    state = useData<{
      session: VideoSession | null;
      isExpert: boolean;
      iceServers: RTCIceServer[];
    }>(base),
    [consent, setConsent] = useState(false),
    [joined, setJoined] = useState(false),
    [recording, setRecording] = useState(false),
    [error, setError] = useState(""),
    [download, setDownload] = useState(() => downloads.get(r.id) || ""),
    [remaining, setRemaining] = useState(0),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [preflight, setPreflight] = useState<"idle" | "running" | "ready">("idle"),
    [preflightSeconds, setPreflightSeconds] = useState(0),
    [audioLevel, setAudioLevel] = useState<number | null>(null),
    [brightness, setBrightness] = useState<number | null>(null),
    [mediaError, setMediaError] = useState("");
  const local = useRef<HTMLVideoElement>(null),
    remote = useRef<HTMLVideoElement>(null),
    peer = useRef<RTCPeerConnection | null>(null),
    socket = useRef<Socket | null>(null),
    stream = useRef<MediaStream | null>(null),
    recorder = useRef<MediaRecorder | null>(null),
    audio = useRef<AudioContext | null>(null),
    frame = useRef(0),
    ends = useRef(0),
    closed = useRef(false),
    timer = useRef<ReturnType<typeof setInterval> | null>(null),
    callStreams = useRef<MediaStream[]>([]),
    preflightTimer = useRef<ReturnType<typeof setInterval> | null>(null),
    preflightFrame = useRef(0),
    preflightAudio = useRef<AudioContext | null>(null),
    preflightStream = useRef<MediaStream | null>(null),
    preflightStarted = useRef(0),
    preflightGeneration = useRef(0);
  const remoteMedia = useRef<MediaStream | null>(null);
  const attachLocal = useCallback((node: HTMLVideoElement | null) => {
    local.current = node;
    if (node && stream.current && node.srcObject !== stream.current) {
      node.srcObject = stream.current;
      void node.play().catch(() => {});
    }
  }, []);
  const attachRemote = useCallback((node: HTMLVideoElement | null) => {
    remote.current = node;
    if (node && remoteMedia.current && node.srcObject !== remoteMedia.current) {
      node.srcObject = remoteMedia.current;
      void node
        .play()
        .then(() => setStatus("Hai người đã kết nối."))
        .catch(() => setStatus("Bấm phát video để nghe người đối diện."));
    }
  }, []);
  function cancelPreflight() {
    preflightGeneration.current += 1;
    if (preflightTimer.current) clearInterval(preflightTimer.current);
    preflightTimer.current = null;
    cancelAnimationFrame(preflightFrame.current);
    preflightFrame.current = 0;
    preflightStream.current?.getTracks().forEach((track) => track.stop());
    preflightStream.current = null;
    void preflightAudio.current?.close();
    preflightAudio.current = null;
    setPreflight("idle");
    setPreflightSeconds(0);
    setAudioLevel(null);
    setBrightness(null);
  }
  function stop(report = true) {
    const hadCall = Boolean(peer.current || stream.current);
    if (closed.current) return;
    closed.current = true;
    if (timer.current) clearInterval(timer.current);
    cancelPreflight();
    if (recorder.current?.state === "recording") recorder.current.stop();
    cancelAnimationFrame(frame.current);
    peer.current?.close();
    socket.current?.emit("video:leave", { requestId: r.id });
    socket.current?.disconnect();
    stream.current?.getTracks().forEach((t) => t.stop());
    callStreams.current.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    void audio.current?.close();
    setJoined(false);
    setRecording(false);
    if (report && hadCall)
      setStatus(
        "Buổi phỏng vấn đã kết thúc. Bạn có thể tải video và đưa lên Google Drive.",
      );
  }
  useEffect(
    () => () => {
      stop(false);
    },
    [r.id],
  );
  function beginRecording(remoteStream: MediaStream) {
    if (recorder.current || !stream.current) return;
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error("Trình duyệt không hỗ trợ ghi hình.");
    const draw = () => {
      if (
        local.current &&
        remote.current &&
        local.current.readyState >= 2 &&
        remote.current.readyState >= 2
      ) {
        ctx.clearRect(0, 0, 960, 360);
        ctx.drawImage(local.current, 0, 0, 480, 360);
        ctx.drawImage(remote.current, 480, 0, 480, 360);
      }
      frame.current = requestAnimationFrame(draw);
    };
    draw();
    const combined = canvas.captureStream(20),
      mix = new AudioContext(),
      dest = mix.createMediaStreamDestination();
    audio.current = mix;
    for (const source of [stream.current, remoteStream])
      if (source.getAudioTracks().length)
        mix.createMediaStreamSource(source).connect(dest);
    for (const track of dest.stream.getAudioTracks()) combined.addTrack(track);
    callStreams.current.push(combined);
    const mime = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find(
      (t) => MediaRecorder.isTypeSupported(t),
    );
    if (!mime) throw Error("Trình duyệt không hỗ trợ định dạng ghi video.");
    const chunks: BlobPart[] = [],
      rec = new MediaRecorder(combined, {
        mimeType: mime,
        videoBitsPerSecond: 200000,
        audioBitsPerSecond: 64000,
      });
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onstop = () => {
      if (recorder.current === rec) recorder.current = null;
      const blob = new Blob(chunks, { type: rec.mimeType });
      if (blob.size) {
        const previous = downloads.get(r.id);
        if (previous) URL.revokeObjectURL(previous);
        const url = URL.createObjectURL(blob);
        downloads.set(r.id, url);
        setDownload(url);
      }
    };
    rec.onerror = () =>
      setError("Ghi hình gặp lỗi. Kiểm tra tệp tải về trước khi đóng trang.");
    recorder.current = rec;
    rec.start(1000);
    setRecording(true);
  }
  function startPreflight() {
    cancelPreflight();
    const generation = preflightGeneration.current;
    setError("");
    setMediaError("");
    setPreflight("running");
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext)
          throw Error("Trình duyệt không hỗ trợ kiểm tra camera và micro.");
        const media = await navigator.mediaDevices.getUserMedia({
          video: { width: 640, height: 480 },
          audio: true,
        });
        if (generation !== preflightGeneration.current) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        preflightStream.current = media;
        const context = new AudioContext();
        preflightAudio.current = context;
        await context.resume();
        if (generation !== preflightGeneration.current) {
          media.getTracks().forEach((track) => track.stop());
          preflightStream.current = null;
          void context.close();
          if (preflightAudio.current === context) preflightAudio.current = null;
          return;
        }
        const analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(media).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 48;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const video = document.createElement("video");
        video.muted = true;
        video.playsInline = true;
        video.srcObject = media;
        await video.play();
        if (generation !== preflightGeneration.current) {
          video.srcObject = null;
          media.getTracks().forEach((track) => track.stop());
          preflightStream.current = null;
          void context.close();
          if (preflightAudio.current === context) preflightAudio.current = null;
          return;
        }
        preflightStarted.current = Date.now();
        const sample = () => {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const value of samples) sum += (value - 128) ** 2;
          setAudioLevel(Math.sqrt(sum / samples.length) / 128);
          if (ctx && video.readyState >= 2) {
            try {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
              let light = 0;
              for (let i = 0; i < pixels.length; i += 4)
                light += (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
              setBrightness(light / (pixels.length / 4));
            } catch {
              setBrightness(null);
            }
          } else setBrightness(null);
          const elapsed = Math.floor((Date.now() - preflightStarted.current) / 1000);
          setPreflightSeconds(elapsed);
          preflightFrame.current = requestAnimationFrame(sample);
        };
        sample();
        preflightTimer.current = setInterval(() => {
          const elapsed = Math.min(10, Math.floor((Date.now() - preflightStarted.current) / 1000));
          setPreflightSeconds(elapsed);
          if (elapsed >= 10) {
            if (preflightTimer.current) clearInterval(preflightTimer.current);
            preflightTimer.current = null;
            cancelAnimationFrame(preflightFrame.current);
            preflightFrame.current = 0;
            void context.close();
            if (preflightAudio.current === context) preflightAudio.current = null;
            setPreflight("ready");
          }
        }, 100);
      } catch (e) {
        if (generation !== preflightGeneration.current) return;
        cancelPreflight();
        setMediaError(e instanceof DOMException && e.name === "NotAllowedError"
          ? "Bạn chưa cấp quyền camera/micro. Hãy cho phép quyền trong trình duyệt rồi thử lại."
          : e instanceof Error ? e.message : "Không mở được camera/micro.");
      }
    })();
  }
  async function join() {
    if (preflight !== "ready" || !preflightStream.current) return;
    setBusy(true);
    setError("");
    closed.current = false;
    try {
      if (
        !window.RTCPeerConnection ||
        !window.MediaRecorder ||
        !navigator.mediaDevices
      )
        throw Error(
          "Cần trình duyệt hỗ trợ camera/micro và HTTPS hoặc localhost.",
        );
      const appointment = r.appointments.find(
        (a) =>
          a.status === "Confirmed" &&
          new Date(a.startsAt) <= new Date() &&
          new Date(a.endsAt) > new Date(),
      );
      if (!appointment) throw Error("Chưa đến giờ của lịch hẹn đã xác nhận.");
      const media = preflightStream.current;
      if (!media) throw Error("Hãy hoàn tất kiểm tra camera/micro trước.");
      preflightStream.current = null;
      stream.current = media;
      await api(base + "/join", "POST", {
        appointmentId: appointment.id,
        recordingConsent: true,
      });
      const details = await api<{
        session: VideoSession;
        iceServers: RTCIceServer[];
      }>(base);
      ends.current = new Date(details.session.ends_at).getTime();
      const pc = new RTCPeerConnection({ iceServers: details.iceServers });
      peer.current = pc;
      media.getTracks().forEach((t) => pc.addTrack(t, media));
      setJoined(true);
      const channel = io({
        withCredentials: true,
        auth: { csrfToken: await csrfToken(), role: currentPlatformRole() },
        autoConnect: false,
      });
      socket.current = channel;
      const candidates: RTCIceCandidateInit[] = [];
      pc.onicecandidate = (e) => {
        if (e.candidate)
          channel.emit("video:signal", {
            requestId: r.id,
            signal: { candidate: e.candidate.toJSON() },
          });
      };
      pc.ontrack = (e) => {
        const remoteStream = e.streams[0];
        remoteMedia.current = remoteStream;
        attachRemote(remote.current);
        beginRecording(remoteStream);
        setStatus("Hai người đã kết nối.");
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed")
          setError(
            "Không kết nối được camera/micro. Kiểm tra mạng hoặc cấu hình TURN của hệ thống.",
          );
      };
      const offer = async () => {
        if (pc.signalingState !== "stable") return;
        await pc.setLocalDescription(await pc.createOffer());
        channel.emit("video:signal", {
          requestId: r.id,
          signal: { description: pc.localDescription?.toJSON() },
        });
      };
      channel.on("video:peer-ready", () => {
        if (r.isExpert) void offer().catch((e) => setError(e.message));
      });
      channel.on(
        "video:signal",
        async (signal: {
          description?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        }) => {
          try {
            if (signal.description) {
              await pc.setRemoteDescription(signal.description);
              for (const c of candidates.splice(0)) await pc.addIceCandidate(c);
              if (signal.description.type === "offer") {
                await pc.setLocalDescription(await pc.createAnswer());
                channel.emit("video:signal", {
                  requestId: r.id,
                  signal: { description: pc.localDescription?.toJSON() },
                });
              }
            }
            if (signal.candidate) {
              if (pc.remoteDescription)
                await pc.addIceCandidate(signal.candidate);
              else candidates.push(signal.candidate);
            }
          } catch (e) {
            setError(e instanceof Error ? e.message : "Lỗi kết nối video.");
          }
        },
      );
      channel.on("video:ended", () => {
        stop();
        state.reload();
      });
      channel.on("video:peer-left", () =>
        setStatus("Người đối diện đã rời cuộc gọi."),
      );
      channel.on("disconnect", () => {
        if (!closed.current) {
          stop();
          setError(
            "Kết nối cuộc gọi đã ngắt. Kiểm tra mạng hoặc đăng nhập lại.",
          );
        }
      });
      channel.on("connect_error", () => {
        setError("Không mở được kết nối video. Kiểm tra phiên đăng nhập.");
        stop();
      });
      channel.on("connect", () =>
        channel.emit(
          "video:join",
          { requestId: r.id },
          (reply: { ok: boolean; message?: string; peerPresent?: boolean }) => {
            if (!reply.ok) {
              setError(reply.message || "Không thể tham gia.");
              stop();
            } else if (r.isExpert && reply.peerPresent)
              void offer().catch((e) => setError(e.message));
            else setStatus("Đang chờ người đối diện tham gia.");
          },
        ),
      );
      channel.connect();
      timer.current = setInterval(() => {
        const left = Math.max(0, Math.ceil((ends.current - Date.now()) / 1000));
        setRemaining(left);
        if (!left) {
          void api(base + "/end", "POST").catch(() => {});
          stop();
          state.reload();
        }
      }, 500);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không mở được camera/micro.");
      stop();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Phỏng vấn video trên web">
      <Load state={state}>
        {(d) => (
          <>
            {d.session?.ended_at ? (
              <>
                <p>Buổi phỏng vấn đã khóa lúc {when(d.session.ended_at)}.</p>
                <p className="live-pre">Câu hỏi: {d.session.questions}</p>
                <p className="live-pre">Trả lời: {d.session.answers}</p>
                <p className="live-pre">Tổng kết: {d.session.summary}</p>
              </>
            ) : (
              !joined &&
              (r.isExpert || r.isStudent) && (
                <>
                  <label className="live-check">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />{" "}
                    Tôi đồng ý dùng camera/micro và ghi hình buổi phỏng vấn tối
                    đa 15 phút.
                  </label>
                  {preflight === "idle" && (
                    <Button disabled={!consent || busy} onClick={startPreflight}>
                      Bắt đầu kiểm tra thiết bị (10 giây)
                    </Button>
                  )}
                  {preflight !== "idle" && !joined && (
                    <section aria-label="Kiểm tra camera và micro">
                      <video
                        ref={(node) => {
                          if (node && preflightStream.current && node.srcObject !== preflightStream.current) {
                            node.srcObject = preflightStream.current;
                            void node.play().catch(() => {});
                          }
                        }}
                        muted autoPlay playsInline aria-label="Hình xem trước camera"
                        style={{ width: "min(100%, 320px)", borderRadius: "var(--pd-radius-lg)" }}
                      />
                      <p role="status">Đang kiểm tra {preflightSeconds}/10 giây. Micro: {audioLevel === null ? "chưa đo được" : audioLevel > 0.01 ? "có tín hiệu" : "chưa thấy tín hiệu"}. Camera: {brightness === null ? "chưa đo được" : brightness < 0.15 ? "hình tối" : brightness > 0.9 ? "hình quá sáng" : "độ sáng ổn"}.</p>
                      <p>Kiểm tra âm thanh và độ sáng hình ảnh tại thiết bị này; không đo tốc độ mạng.</p>
                      {preflight === "ready" ? (
                        <Button disabled={!consent || busy} onClick={() => void join()}>
                          {busy ? "Đang kết nối…" : "Tham gia phỏng vấn"}
                        </Button>
                      ) : (
                        <Button variant="secondary" onClick={cancelPreflight}>Hủy kiểm tra</Button>
                      )}
                    </section>
                  )}
                  {mediaError && <p role="alert">{mediaError}</p>}
                  {error && <p role="alert">{error}</p>}
                </>
              )
            )}
            {joined && (
              <>
                <div className="academic-video">
                  <video
                    ref={attachLocal}
                    muted
                    autoPlay
                    playsInline
                    aria-label="Camera của bạn"
                  />
                  <video
                    ref={attachRemote}
                    autoPlay
                    playsInline
                    controls
                    aria-label="Camera người đối diện"
                  />
                </div>
                <p role="status">
                  {recording ? "Đang ghi hình" : "Đang chờ kết nối để ghi hình"}{" "}
                  · Còn {Math.floor(remaining / 60)}:
                  {String(remaining % 60).padStart(2, "0")}
                </p>
                <Button
                  variant="danger"
                  onClick={async () => {
                    try {
                      await api(base + "/end", "POST");
                      stop();
                      state.reload();
                    } catch (e) {
                      setError(
                        e instanceof Error
                          ? e.message
                          : "Không kết thúc được cuộc gọi.",
                      );
                    }
                  }}
                >
                  Kết thúc phỏng vấn
                </Button>
              </>
            )}
            {r.isExpert && joined && (
              <ActionForm
                submit="Lưu nội dung phỏng vấn"
                onSubmit={(f) =>
                  api(base + "/notes", "PUT", {
                    questions: text(f, "questions"),
                    answers: text(f, "answers"),
                    summary: text(f, "summary"),
                  })
                }
              >
                <Area
                  name="questions"
                  label="Câu hỏi trong phỏng vấn"
                  initial={d.session?.questions}
                />
                <Area
                  name="answers"
                  label="Câu trả lời trong phỏng vấn"
                  initial={d.session?.answers}
                />
                <Area
                  name="summary"
                  label="Tổng kết buổi phỏng vấn"
                  initial={d.session?.summary}
                />
              </ActionForm>
            )}
          </>
        )}
      </Load>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      {download && (
        <p>
          <a href={download} download={"phong-van-" + r.id + ".webm"}>
            Tải video phỏng vấn về máy
          </a>{" "}
          ·{" "}
          <a href="https://drive.google.com/" target="_blank" rel="noreferrer">
            Đưa video lên Google Drive
          </a>
        </p>
      )}
      {download && (
        <p>Cấp quyền xem cho giảng viên rồi dán link Drive khi nộp báo cáo.</p>
      )}
    </Card>
  );
}
export function ExpertRating({ request: r }: { request: Evaluation }) {
  const state = useData<{ score: number | null }>(
    "/evaluation-requests/" + r.id + "/rating",
  );
  if (r.status !== "Completed") return null;
  return (
    <Load state={state}>
      {(d) => (
        <Card title="Mức hữu ích của góp ý">
          {d.score ? (
            <p>{d.score} / 5 — đã đánh giá</p>
          ) : r.isStudent ? (
            <ActionForm
              submit="Gửi đánh giá hữu ích"
              confirm="Gửi đánh giá một lần cho góp ý này?"
              onSubmit={(f) =>
                api("/evaluation-requests/" + r.id + "/rating", "POST", {
                  score: Number(text(f, "score")),
                })
              }
              onDone={state.reload}
            >
              <Field label="Mức hữu ích">
                <select aria-label="Mức hữu ích" name="score" required>
                  <option value="">Chọn mức hữu ích</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} / 5
                    </option>
                  ))}
                </select>
              </Field>
            </ActionForm>
          ) : (
            <p>Chưa có đánh giá hữu ích.</p>
          )}
        </Card>
      )}
    </Load>
  );
}
