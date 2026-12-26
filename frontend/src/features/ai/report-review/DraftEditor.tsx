// Khung biên tập mở rộng: vùng soạn thảo lớn (toàn màn hình) để xem/chỉnh tạm/sao chép đoạn nháp AI.
// Không có nút lưu: nội dung không bao giờ được ghi vào báo cáo đã nộp; người dùng tự đưa vào bản sửa.
import { useEffect, useId, useRef, useState } from "react";
import { Banner, Button, Chip } from "../../../ui";

export interface DraftEditorProps {
  title: string;
  subtitle?: string;
  value: string;
  warnings?: string[];
  onClose: () => void;
}

export function DraftEditor({ title, subtitle, value, warnings = [], onClose }: DraftEditorProps) {
  const [text, setText] = useState(value),
    [copied, setCopied] = useState(""),
    area = useRef<HTMLTextAreaElement>(null),
    titleId = useId();
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    area.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, [onClose]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Đã sao chép vào bộ nhớ tạm.");
    } catch {
      area.current?.select();
      setCopied("Trình duyệt chặn sao chép tự động: nội dung đã được chọn, hãy nhấn Ctrl+C.");
    }
  }
  return (
    <div className="rr-editor" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="rr-editor__panel">
        <header className="rr-editor__head">
          <div>
            <h2 id={titleId} className="rr-editor__title">
              {title}
            </h2>
            {subtitle && <p className="rr-editor__subtitle">{subtitle}</p>}
          </div>
          <div className="pd-row">
            <Chip tone="warning" icon="warn">
              Cần tự kiểm tra
            </Chip>
            <Button size="sm" variant="soft" icon="file" onClick={copy}>
              Sao chép
            </Button>
            <Button size="sm" variant="ghost" icon="x" onClick={onClose}>
              Đóng
            </Button>
          </div>
        </header>
        <Banner tone="warning" title="Đoạn nháp do AI gợi ý — không ghi vào báo cáo gốc">
          Chỉnh sửa ở đây không được lưu. Hãy kiểm tra lại từng ý, thay mọi chỗ “[cần bổ sung…]”
          bằng dữ liệu thật của nhóm rồi tự đưa vào bản báo cáo sửa.
        </Banner>
        {warnings.length > 0 && (
          <Banner tone="danger" title="Số liệu chưa thấy trong báo cáo">
            AI đã viết các con số {warnings.join(", ")} nhưng chúng không có trong báo cáo/đề bài.
            Không dùng các số này nếu nhóm không có minh chứng.
          </Banner>
        )}
        <textarea
          ref={area}
          className="rr-editor__field"
          aria-label="Nội dung đoạn nháp (không được lưu)"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck
        />
        <footer className="rr-editor__foot">
          <span className="section-note" aria-live="polite">
            {copied || text.trim().split(/\s+/).filter(Boolean).length + " từ"}
          </span>
          <Button size="sm" variant="ghost" onClick={() => setText(value)} disabled={text === value}>
            Khôi phục bản AI
          </Button>
        </footer>
      </div>
    </div>
  );
}
