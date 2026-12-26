// Khung Canvas: hiển thị đầy đủ câu trả lời dài/bản nháp/danh sách bước để đọc, chỉnh tạm và sao chép.
// Nội dung chỉnh ở đây không được lưu và không ghi vào dữ liệu nghiệp vụ.
import { useEffect, useId, useState } from "react";
import { Button, Icon } from "../../../ui";
import { useAssistant } from "./store";

export function AssistantCanvas({ role }: { role: "student" | "lecturer" }) {
  const { state } = useAssistant(role);
  const canvas = state.canvas;
  const [text, setText] = useState(canvas?.content ?? "");
  const [copied, setCopied] = useState("");
  const id = useId();
  useEffect(() => {
    setText(canvas?.content ?? "");
    setCopied("");
  }, [canvas?.messageId, canvas?.content]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Đã sao chép vào bộ nhớ tạm.");
    } catch {
      const area = document.getElementById(id) as HTMLTextAreaElement | null;
      area?.select();
      setCopied("Trình duyệt chặn sao chép tự động: nội dung đã được chọn, hãy nhấn Ctrl+C.");
    }
  }

  return (
    <section className="ai-canvas" aria-labelledby={id + "-title"}>
      <header className="ai-canvas__head">
        <h3 id={id + "-title"}>
          <Icon name="file" size={16} /> {canvas?.title ?? "Canvas"}
        </h3>
        <Button size="sm" variant="soft" icon="checkSquare" onClick={() => void copy()} disabled={!text}>
          Sao chép
        </Button>
      </header>
      {canvas ? (
        <>
          <label className="pd-sr-only" htmlFor={id}>
            Nội dung gợi ý (có thể chỉnh tạm trước khi sao chép)
          </label>
          <textarea
            id={id}
            className="ai-canvas__text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
          />
          <p className="ai-canvas__note">
            Gợi ý của AI – cần tự kiểm tra. Chỉnh sửa ở đây chỉ để sao chép, không được lưu.
          </p>
        </>
      ) : (
        <p className="ai-canvas__empty">
          Câu trả lời dài, bản nháp đoạn văn hoặc danh sách bước sẽ hiển thị đầy đủ tại đây. Bấm “Mở trên Canvas”
          ở một câu trả lời để xem.
        </p>
      )}
      <p className="ai-canvas__copied" role="status" aria-live="polite">
        {copied}
      </p>
    </section>
  );
}
