import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api } from "../../adapters/platform";
import { Icon } from "../../ui/Icon";
import { WordArtifactViewer } from "./WordArtifactViewer";
import { useAiWorkspaceActions, useAiWorkspaceValue } from "./useAiWorkspaceStore";
import { AiMessageBubble, AiTypingBubble, AI_SCOPE_SUGGESTIONS, useAiConversation } from "./ai-conversation";
import type { WordArtifact } from "./types";

interface DocumentSummary {
  id: string;
  title: string;
  fileName: string;
  version: number;
  createdAt: string;
  download: string;
  content?: { questions?: string[]; answers?: string[]; summary?: string[]; transcript?: string };
  missing?: string[];
}

function sectionsFrom(document: DocumentSummary) {
  const content = document.content ?? {};
  return [
    { title: "1. Tổng kết", paragraphs: content.summary?.length ? content.summary : ["Chưa có tổng kết trong nội dung nguồn."] },
    { title: "2. Câu hỏi", paragraphs: content.questions?.length ? content.questions : ["Chưa ghi nhận câu hỏi."] },
    { title: "3. Trả lời", paragraphs: content.answers?.length ? content.answers : ["Chưa ghi nhận câu trả lời."] },
    {
      title: "4. Nội dung trao đổi",
      paragraphs: (content.transcript ?? "").split(/\r?\n/).filter(Boolean),
    },
  ];
}

/**
 * Giao diện chi tiết hai khung của nhân vật AI.
 *
 * Khung trái: tài liệu Word do AI đã tạo/chỉnh sửa, xem TRỰC TIẾP trong ứng
 * dụng (không cần tải xuống) hoặc video gốc; khung rỗng khi chưa chọn gì.
 * Khung phải: hội thoại với AI, giữ bản nháp khi chuyển qua lại.
 */
export function AiDetailWorkspace({
  requestId,
  scope = "general",
  onClose,
}: {
  requestId: string | null;
  /** Cùng phạm vi hội thoại với khung chat nhỏ — mở rộng chỉ đổi kích thước, nội dung y chang. */
  scope?: "general" | "report" | "interview" | "task";
  onClose: () => void;
}) {
  const actions = useAiWorkspaceActions();
  const draft = useAiWorkspaceValue((state) => state.draftText);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [opened, setOpened] = useState<WordArtifact | null>(null);
  const [sections, setSections] = useState<{ title: string; paragraphs: string[] }[]>([]);
  const [input, setInput] = useState("");
  const [resolvedRequestId, setResolvedRequestId] = useState<string | null>(requestId);
  const streamRef = useRef<HTMLDivElement>(null);
  // Cùng store hội thoại với khung chat nhỏ: mở rộng/thu nhỏ không mất hay đổi nội dung.
  const conversation = useAiConversation(scope, { requestId: resolvedRequestId ?? undefined });
  const { messages, busy, loadError, sendError } = conversation;

  // Khi mở từ khung chat nhỏ chưa chọn buổi nào: tự tìm buổi phỏng vấn
  // đã hoàn thành gần nhất của chính người dùng để khung trái có biên bản.
  useEffect(() => {
    let alive = true;
    setResolvedRequestId(requestId);
    if (requestId) return () => { alive = false; };
    api<{ items?: { id: string }[] }>("/evaluation-requests?view=outgoing&pageSize=20")
      .then((data) => {
        if (alive) setResolvedRequestId(data.items?.[0]?.id ?? null);
      })
      .catch(() => {
        if (alive) setResolvedRequestId(null);
      });
    return () => {
      alive = false;
    };
  }, [requestId]);

  useEffect(() => {
    let alive = true;
    if (!resolvedRequestId) {
      setDocuments([]);
      return;
    }
    api<{ items: DocumentSummary[] }>(`/ai/interviews/${encodeURIComponent(resolvedRequestId)}/documents`)
      .then((data) => {
        if (!alive) return;
        setDocuments(data.items ?? []);
        const latest = data.items?.[0];
        if (latest) {
          setOpened({
            id: latest.id,
            requestId: resolvedRequestId,
            fileName: latest.fileName,
            versionNo: latest.version,
            isImmutable: latest.version <= 1,
            viewMode: "word",
            downloadUrl: latest.download,
          });
          setSections(sectionsFrom(latest));
        }
      })
      .catch(() => {
        if (alive) setDocuments([]);
      });
    return () => {
      alive = false;
    };
  }, [resolvedRequestId]);

  useEffect(() => {
    streamRef.current?.scrollTo({ top: streamRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const openDocument = (document: DocumentSummary) => {
    if (!resolvedRequestId) return;
    setOpened({
      id: document.id,
      requestId: resolvedRequestId,
      fileName: document.fileName,
      versionNo: document.version,
      isImmutable: document.version <= 1,
      viewMode: "word",
      downloadUrl: document.download,
    });
    setSections(sectionsFrom(document));
  };

  const send = async (text?: string) => {
    const body = (text ?? input).trim();
    if (!body || busy) return;
    setInput("");
    const ok = await conversation.send(body);
    if (!ok) setInput(body);
  };

  const earliestFirst = useMemo(() => [...documents].reverse(), [documents]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return createPortal(
    <div className="pd-ai-detail" role="dialog" aria-modal="true" aria-label="Giao diện chi tiết trợ lý AI">
      <div className="pd-ai-detail__bar">
        <strong>Trợ lý AI · Giao diện chi tiết</strong>
        <div className="pd-ai-detail__bar-actions">
          <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={() => { onClose(); actions.collapse(); }}>
            Thu nhỏ về Dock <Icon name="minimize" size={14} />
          </button>
          <button type="button" className="pd-icon-btn" aria-label="Đóng giao diện chi tiết" onClick={onClose}>
            <Icon name="x" size={16} />
          </button>
        </div>
      </div>
      <div className="pd-ai-detail__grid">
        <div className="pd-ai-detail__left">
          {opened ? (
            <WordArtifactViewer
              artifact={opened}
              sections={sections}
              onClose={() => setOpened(null)}
              onQuote={(excerpt) => actions.setDraftText((draft ? draft + "\n" : "") + `> ${excerpt}\n`)}
            />
          ) : (
            <div className="pd-empty-canvas">
              <span className="pd-empty-canvas__icon" aria-hidden="true"><Icon name="file" size={28} /></span>
              <h2 className="pd-empty-canvas__title">Chưa có tài liệu nào đang mở</h2>
              <p className="pd-empty-canvas__hint">
                Mở tệp Word AI đã tạo hoặc chỉnh sửa ở danh sách bên dưới để xem trực tiếp tại đây, không cần tải xuống.
              </p>
            </div>
          )}
          <div className="pd-ai-detail__docs">
            <strong className="pd-small">Biên bản Word của buổi phỏng vấn</strong>
            {earliestFirst.length === 0 ? (
              <p className="pd-small pd-muted">{resolvedRequestId ? "Chưa có biên bản nào. Tạo ở trang bằng chứng phỏng vấn trước." : "Chọn một buổi phỏng vấn để xem biên bản."}</p>
            ) : (
              <ul>
                {[...earliestFirst].reverse().map((document) => (
                  <li key={document.id}>
                    <button type="button" className="pd-btn pd-btn--ghost pd-btn--sm" onClick={() => openDocument(document)} aria-current={opened?.id === document.id ? "true" : undefined}>
                      <Icon name="downloadDocx" size={14} /> {document.fileName}
                      <span className="pd-small pd-muted">v{document.version}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <div className="pd-ai-detail__right">
          <header className="pd-ai-detail__chat-head">
            <strong>Trò chuyện với trợ lý AI</strong>
            <span className="pd-small pd-muted">Cần kiểm tra</span>
          </header>
          <div className="pd-ai-detail__stream" ref={streamRef} aria-live="polite" aria-busy={busy}>
            {messages.length === 0 && !loadError && (
              <>
                <p className="pd-ai-chat__empty">
                  Hỏi về biên bản đang mở, độ phù hợp với đề tài hoặc hướng triển khai tiếp theo.
                </p>
                <div className="ai-assistant__suggestions ai-assistant__quick" role="group" aria-label="Gợi ý câu hỏi cho trợ lý AI">
                  {(AI_SCOPE_SUGGESTIONS[scope] ?? AI_SCOPE_SUGGESTIONS.general).map((text) => (
                    <button key={text} type="button" className="pd-btn pd-btn--secondary pd-btn--sm" disabled={busy} onClick={() => void send(text)}>
                      {text}
                    </button>
                  ))}
                </div>
              </>
            )}
            {loadError && (
              <div className="ai-assistant__bubble ai-assistant__bubble--warning" role="alert">
                <p>Không tải được hội thoại: {loadError}</p>
                <button type="button" className="pd-btn pd-btn--secondary pd-btn--sm" onClick={() => void conversation.load()}>Thử lại</button>
              </div>
            )}
            {messages.map((message) => (
              <AiMessageBubble key={message.id} message={message} />
            ))}
            {busy && <AiTypingBubble />}
          </div>
          {(sendError || loadError) && <p className="pd-error" role="alert">{sendError || loadError}</p>}
          <form
            className="pd-ai-detail__composer"
            onSubmit={(event) => {
              event.preventDefault();
              void send();
            }}
          >
            <label className="pd-sr-only" htmlFor="pd-ai-detail-input">Nhập câu hỏi cho trợ lý AI</label>
            <textarea
              data-ai-composer="true"
              id="pd-ai-detail-input"
              rows={2}
              maxLength={4000}
              value={input || draft}
              placeholder="Hỏi trợ lý AI về nội dung đang mở…"
              onChange={(event) => {
                setInput(event.target.value);
                actions.setDraftText(event.target.value);
              }}
            />
            <button type="submit" className="pd-btn pd-btn--primary pd-btn--sm" disabled={busy || !(input || draft).trim()}>
              Gửi
            </button>
          </form>
        </div>
      </div>
    </div>,
    document.body,
  );
}
