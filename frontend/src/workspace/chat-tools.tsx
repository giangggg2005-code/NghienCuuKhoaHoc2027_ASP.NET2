import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "../ui";
import type { Message } from "../adapters/platform";
export interface ChatSettings {
  membersCanSend: boolean;
  membersCanPin: boolean;
  membersCanNote: boolean;
  membersCanManagePolls: boolean;
  membersCanEditInfo: boolean;
  version: number;
  isLeader: boolean;
  writable: boolean;
  preference: { muted: boolean; pinned: boolean };
}
export interface ChatNote {
  id: string;
  title: string;
  body: string;
  authorId: string;
  authorName: string;
  pollId?: string | null;
  remindAt: string | null;
  notifiedAt: string | null;
  createdAt: string;
  version: number;
}
export interface ChatBoardData {
  pins: Message[];
  notes: ChatNote[];
  receipts: { userId: string; messageId: number; name: string }[];
}
export const REACTIONS: Record<string, string> = {
  like: "Thích",
  heart: "Yêu thích",
  laugh: "Vui",
  surprise: "Ngạc nhiên",
  thanks: "Cảm ơn",
};
export function ChatDialog({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const d = dialog.current,
      opener = document.activeElement;
    if (d && !d.open) d.showModal();
    return () => {
      d?.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      className="chat-dialog"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="chat-dialog-head">
        <h2 id={id}>{title}</h2>
        <Button
          variant="ghost"
          icon="x"
          aria-label={"Đóng " + title}
          onClick={onClose}
        />
      </div>
      <div className="chat-dialog-body">{children}</div>
    </dialog>
  );
}
/** React text nodes only; never interprets message content as HTML. */
export function MessageText({ body }: { body: string }) {
  const parts = body.split(/(https?:\/\/[^\s<>]+)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (!/^https?:\/\//i.test(part)) return part;
        try {
          const u = new URL(part);
          if (
            ["http:", "https:"].includes(u.protocol) &&
            !u.username &&
            !u.password
          )
            return (
              <a
                key={i}
                href={u.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {part}
              </a>
            );
        } catch {
          /* Render malformed links as text. */
        }
        return part;
      })}
    </>
  );
}

// Message content is Unicode data; the picker itself uses the shared SVG icon system.
export const CHAT_EXPRESSIONS = [
  { label: "Vui vẻ", text: String.fromCodePoint(0x1f60a), icon: "smile" },
  { label: "Tán thành", text: String.fromCodePoint(0x1f44d), icon: "thumbsUp" },
  {
    label: "Yêu thích",
    text: String.fromCodePoint(0x2764, 0xfe0f),
    icon: "heart",
  },
  {
    label: "Chúc mừng",
    text: String.fromCodePoint(0x1f389),
    icon: "celebrate",
  },
  { label: "Cảm ơn", text: String.fromCodePoint(0x1f64f), icon: "hands" },
] as const;
