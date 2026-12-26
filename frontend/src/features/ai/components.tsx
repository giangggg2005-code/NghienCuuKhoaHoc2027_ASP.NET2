// Thành phần dùng chung cho mọi chức năng AI: khung kết quả có nhãn "gợi ý cần tự kiểm tra",
// nút xác nhận/bỏ qua, trạng thái đang chạy và lỗi.
import { useState, type ReactNode } from "react";
import { Banner, Button, Chip, Icon } from "../../ui";
import { aiErrorText, reviewAiRun, type AiRun } from "./api";

/** Props chung truyền cho từng bảng chức năng trong màn Trợ lý AI. */
export interface AiPanelProps {
  /** Vai trò đang dùng: student hoặc lecturer. */
  role: "student" | "lecturer";
  /** Nhóm đang chọn (null nếu chưa có nhóm). */
  groupId: string | null;
  /** Lớp học phần của nhóm đang chọn. */
  courseId: string | null;
  /** Tham số bổ sung từ URL (ví dụ reportId, attachmentId, surveyId…). */
  params: URLSearchParams;
  /** Trạng thái mô hình cục bộ. */
  modelReady: boolean;
  visionReady: boolean;
  whisperReady: boolean;
}

/** Chạy một tác vụ AI bất đồng bộ, giữ trạng thái đang chạy và lỗi. */
export function useAiAction<T>() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [run, setRun] = useState<AiRun<T> | null>(null);
  async function execute(task: () => Promise<AiRun<T>>) {
    setBusy(true);
    setError("");
    try {
      const result = await task();
      setRun(result);
      return result;
    } catch (e) {
      setError(aiErrorText(e));
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, setRun, execute, setError };
}

export function AiBusy({ children = "AI đang phân tích trên máy chủ…" }: { children?: ReactNode }) {
  return (
    <div className="ai-busy" role="status" aria-live="polite">
      <span className="ai-busy__dot" aria-hidden="true" />
      {children}
    </div>
  );
}

export function AiError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <Banner tone="danger" title="Chưa chạy được trợ lý AI">
      {message}
    </Banner>
  );
}

/**
 * Khung kết quả AI: ghi rõ đây là gợi ý (không ghi đè dữ liệu gốc), mô hình đã dùng, thời điểm và
 * nút xác nhận đã tự kiểm tra hoặc bỏ qua.
 */
export function AiResultFrame<T>({
  run,
  title,
  children,
  onChange,
}: {
  run: AiRun<T>;
  title: ReactNode;
  children: ReactNode;
  onChange?: (run: AiRun<T>) => void;
}) {
  const [saving, setSaving] = useState(false);
  async function review(state: "Accepted" | "Dismissed") {
    setSaving(true);
    try {
      onChange?.(await reviewAiRun<T>(run.id, state));
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="ai-result" aria-label="Kết quả gợi ý của AI">
      <header className="ai-result__head">
        <div>
          <h3 className="ai-result__title">
            <Icon name="bulb" size={18} /> {title}
          </h3>
          <p className="ai-result__meta">
            {run.engine === "rules" ? "Quy tắc cục bộ" : run.model || run.engine}
            {" · "}
            {new Date(run.completedAt ?? run.createdAt).toLocaleString("vi-VN")}
            {run.cached ? " · kết quả đã lưu" : ""}
          </p>
        </div>
        <div className="pd-row">
          {run.reviewState === "Accepted" && <Chip tone="success">Đã tự kiểm tra</Chip>}
          {run.reviewState === "Dismissed" && <Chip tone="neutral">Đã bỏ qua</Chip>}
          {run.reviewState === "Pending" && <Chip tone="warning">Gợi ý – cần tự kiểm tra</Chip>}
        </div>
      </header>
      <div className="ai-result__body">{children}</div>
      {run.reviewState === "Pending" && run.status === "Completed" && (
        <footer className="ai-result__foot">
          <p className="section-note">
            AI chỉ gợi ý, không sửa dữ liệu gốc. Hãy đối chiếu trước khi dùng.
          </p>
          <div className="pd-row">
            <Button size="sm" variant="soft" icon="check" disabled={saving} onClick={() => review("Accepted")}>
              Đã kiểm tra, dùng gợi ý
            </Button>
            <Button size="sm" variant="ghost" icon="x" disabled={saving} onClick={() => review("Dismissed")}>
              Bỏ qua
            </Button>
          </div>
        </footer>
      )}
    </section>
  );
}

/** Bảng chức năng chưa sẵn sàng (khung trống trong lúc phát triển). */
export function AiPanelPending({ code, title }: { code: string; title: string }) {
  return (
    <Banner tone="info" title={code + " · " + title}>
      Chức năng đang được hoàn thiện.
    </Banner>
  );
}
