// BT-AI-06 · Thẩm định slide
// Chọn tệp slide (PDF/PPTX) trong hồ sơ nhóm hoặc tải PDF mới, chọn báo cáo để đối chiếu, chạy thẩm định
// (quy tắc + render trang chạy ngay; mô hình thị giác/văn bản chạy nền và được thăm dò).
import { useEffect, useState } from "react";
import { upload } from "../../../adapters/platform";
import { Button, Chip } from "../../../ui";
import { Empty, Load, useData, when } from "../../../workspace/shared";
import { AiBusy, AiError, AiResultFrame, useAiAction, type AiPanelProps } from "../components";
import { useRunPolling, type MilestoneItem } from "../report-review/api";
import { runSlideReview, slideLatest, type SlideFile, type SlideReviewResult } from "../slide-review/api";
import { SlideReviewResultView } from "../slide-review/SlideReviewResultView";
import "../../../styles/ai-report-review.css";
import "../../../styles/ai-slide-review.css";

const SOURCE_LABEL: Record<string, string> = { report: "báo cáo", task: "nhiệm vụ", mine: "tệp của tôi" };

export function SlideReviewPanel(props: AiPanelProps) {
  const { groupId } = props;
  const files = useData<{ items: SlideFile[] }>(
    groupId ? "/ai/slide-review/groups/" + encodeURIComponent(groupId) + "/files" : null,
  );
  const reports = useData<{ milestones: MilestoneItem[] }>(
    groupId ? "/ai/report-review/groups/" + encodeURIComponent(groupId) + "/reports" : null,
  );
  const [fileId, setFileId] = useState<string | null>(props.params.get("tep")),
    [compare, setCompare] = useState("latest"),
    [visionPages, setVisionPages] = useState(8),
    [uploading, setUploading] = useState(false),
    [uploadError, setUploadError] = useState("");

  async function onUpload(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    setUploading(true);
    try {
      const saved = await upload(file);
      setFileId(saved.id);
      files.reload();
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Không tải được tệp.");
    } finally {
      setUploading(false);
    }
  }

  if (!groupId) return <Empty>Chọn nhóm làm ngữ cảnh để thẩm định slide.</Empty>;
  return (
    <div className="sr-panel">
      <header className="rr-intro">
        <h2 className="pd-h2">Thẩm định slide thuyết trình</h2>
        <p>
          AI xem từng trang: nhồi chữ, thiếu hình/biểu đồ, bố cục lệch, mạch dẫn dắt; rồi đối chiếu luận điểm và số
          liệu với báo cáo của nhóm. Slide PDF được render để xem bố cục thật; PPTX chỉ phân tích cấu trúc.
        </p>
      </header>
      <div className="sr-setup">
        <Load state={files}>
          {(f) => (
            <label className="ai-context__field sr-setup__file">
              <span>Tệp slide trong hồ sơ</span>
              <select value={fileId ?? ""} onChange={(e) => setFileId(e.target.value || null)}>
                <option value="">— Chọn tệp PDF/PPTX —</option>
                {f.items.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {x.sources.map((s) => SOURCE_LABEL[s] ?? s).join(", ")} · {when(x.createdAt)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </Load>
        <label className="sr-upload">
          <span>Hoặc tải slide PDF/PPTX mới</span>
          <input
            type="file"
            accept="application/pdf,.pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation,.pptx"
            disabled={uploading}
            onChange={(e) => {
              void onUpload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <small className="section-note">
            Hệ thống nhận PDF hoặc PPTX tối đa 50 MB (quét an toàn trước khi dùng). PPTX được đọc chữ và bố cục khung;
            muốn AI nhìn hình ảnh từng trang, hãy xuất PDF.
          </small>
        </label>
        <Load state={reports}>
          {(r) => (
            <label className="ai-context__field">
              <span>Đối chiếu với báo cáo</span>
              <select value={compare} onChange={(e) => setCompare(e.target.value)}>
                <option value="latest">Phiên bản báo cáo mới nhất của nhóm</option>
                <option value="none">Không đối chiếu</option>
                {r.milestones.flatMap((m) =>
                  m.versions.map((v) => (
                    <option key={v.id} value={v.id}>
                      {m.title} · phiên bản {v.version}
                    </option>
                  )),
                )}
              </select>
            </label>
          )}
        </Load>
        {props.visionReady && (
          <label className="ai-context__field sr-setup__vision">
            <span>Số trang cho mô hình thị giác (0–20)</span>
            <input
              type="number"
              min={0}
              max={20}
              value={visionPages}
              onChange={(e) => setVisionPages(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
            />
          </label>
        )}
      </div>
      {uploading && <AiBusy>Đang tải và quét an toàn tệp…</AiBusy>}
      <AiError message={uploadError} />
      {fileId ? (
        <SlideRunner
          key={fileId}
          groupId={groupId}
          fileId={fileId}
          compare={compare}
          visionPages={props.visionReady ? visionPages : 0}
          modelReady={props.modelReady}
          visionReady={props.visionReady}
        />
      ) : (
        <p className="section-note">Chọn hoặc tải tệp slide để bắt đầu.</p>
      )}
    </div>
  );
}

function SlideRunner({
  groupId,
  fileId,
  compare,
  visionPages,
  modelReady,
  visionReady,
}: {
  groupId: string;
  fileId: string;
  compare: string;
  visionPages: number;
  modelReady: boolean;
  visionReady: boolean;
}) {
  const action = useAiAction<SlideReviewResult>();
  const { run, setRun, setError } = action;
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    slideLatest(groupId, fileId)
      .then((d) => {
        if (alive && d.run) setRun(d.run);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, [groupId, fileId, setRun, setError]);
  useRunPolling(run, setRun);
  const running = action.busy || run?.status === "Running";
  function start() {
    void action.execute(() =>
      runSlideReview(groupId, {
        attachmentId: fileId,
        ...(compare === "none" ? { compare: false } : compare === "latest" ? {} : { reportId: compare }),
        visionPages,
        refresh: !!run,
      }),
    );
  }
  return (
    <section className="sr-runner" aria-label="Thẩm định tệp slide">
      <div className="rr-runner__meta">
        <div className="pd-row">
          {!modelReady && <Chip tone="warning">Chưa có mô hình văn bản</Chip>}
          {!visionReady && <Chip tone="warning">Chưa có mô hình thị giác — dùng đo đạc ảnh trang</Chip>}
        </div>
        <Button icon={run ? "refresh" : "eye"} disabled={running || !loaded} onClick={start}>
          {run ? "Thẩm định lại" : "Thẩm định slide"}
        </Button>
      </div>
      {running && (
        <AiBusy>
          AI đang xem slide
          {visionReady && visionPages > 0 ? " (mỗi trang gửi mô hình thị giác mất khoảng 10–40 giây)…" : "…"}
        </AiBusy>
      )}
      <AiError message={action.error} />
      {run?.status === "Failed" && <AiError message={"Lần thẩm định trước không hoàn tất (" + (run.errorCode ?? "lỗi") + ")."} />}
      {run?.status === "Completed" && run.result && (
        <AiResultFrame run={run} title={"Thẩm định slide · " + run.result.file.name} onChange={setRun}>
          <SlideReviewResultView result={run.result} />
        </AiResultFrame>
      )}
      {!run && loaded && !running && !action.error && (
        <p className="section-note">Chưa có kết quả thẩm định cho tệp này.</p>
      )}
    </section>
  );
}
