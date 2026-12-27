import { useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "react-router-dom";
import { AiCompanionAvatar, useAiCompanion, AiDetailWorkspace } from "../features/ai-interview";
import { AiMessageBubble, AiTypingBubble, AI_SCOPE_SUGGESTIONS, useAiConversation } from "../features/ai-interview/ai-conversation";
import { UserContext } from "./session";
import { ASSISTANT_SIGNAL, type AssistantSignal } from "./assistant-signals";
import { api } from "../adapters/platform";
import { Button } from "../ui";
import { Icon } from "../ui/Icon";
import {
  CourseAlertBubbles,
  CourseAssistantBody,
  CourseAssistantOverlay,
  isCourseAssistantPage,
  useAiAlerts,
  type CourseAssistantRole,
  type CourseAssistantView,
} from "../features/ai/assistant/AssistantDock";
import "./ai-assistant.css";

export type AssistantMood = "idle" | "thinking" | "alert" | "speaking" | "happy";

/**
 * Nhân vật trợ lý AI: SVG nội tuyến, không dùng ảnh ngoài.
 *
 * Vẽ theo phong cách "robot trợ lý" có chiều sâu:
 *  - thân dạng gradient nhiều lớp (nền → thân → ánh sáng viền → bóng đổ);
 *  - mắt có đồng tử, mí mắt nhấp nháy và ánh nhìn dịch chuyển;
 *  - ăng-ten có đèn LED phát sáng và vòng sáng lan;
 *  - miệng đổi hình theo trạng thái (nghỉ / suy nghĩ / cảnh báo / đang nói);
 *  - điểm suy nghĩ bay quanh đầu khi đang tổng hợp.
 *
 * Mọi màu đọc từ token --pd-*, không có mã hex rời.
 */
export function AssistantMascot({
  size = 64,
  mood = "idle",
  className = "",
  speaking = false,
}: {
  size?: number;
  mood?: AssistantMood;
  className?: string;
  /** Đang phát âm thanh: miệng dao động liên tục. */
  speaking?: boolean;
}) {
  const effectiveMood: AssistantMood = speaking ? "speaking" : mood;
  return (
    <svg
      className={`ai-mascot ai-mascot--${effectiveMood} ${className}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={`Trợ lý AI, trạng thái ${MOOD_LABEL[effectiveMood]}`}
    >
      <title>Trợ lý AI — {MOOD_LABEL[effectiveMood]}</title>
      <defs>
        {/* Thân: gradient dọc cho khối lượng + ánh sáng nhấn. */}
        <linearGradient id="ai-body" x1="0.2" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="var(--pd-brand-violet)" />
          <stop offset="55%" stopColor="var(--pd-brand-violet-deep)" />
          <stop offset="100%" stopColor="var(--pd-brand-violet-dark)" />
        </linearGradient>
        {/* Áo choàng trên vỏ: lớp sáng mảnh ở rìa trên. */}
        <linearGradient id="ai-body-rim" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="var(--pd-on-primary)" stopOpacity="0.38" />
          <stop offset="45%" stopColor="var(--pd-on-primary)" stopOpacity="0.04" />
          <stop offset="100%" stopColor="var(--pd-on-primary)" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="ai-body-sheen" cx="0.32" cy="0.24" r="0.62">
          <stop offset="0%" stopColor="var(--pd-on-primary)" stopOpacity="0.55" />
          <stop offset="60%" stopColor="var(--pd-on-primary)" stopOpacity="0.06" />
          <stop offset="100%" stopColor="var(--pd-on-primary)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ai-led" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="var(--pd-accent)" />
          <stop offset="55%" stopColor="var(--pd-accent-soft)" />
          <stop offset="100%" stopColor="var(--pd-accent-a30)" />
        </radialGradient>
        {/* Vòng sáng quanh LED ăn-ten. */}
        <radialGradient id="ai-led-halo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="var(--pd-accent)" stopOpacity="0.75" />
          <stop offset="100%" stopColor="var(--pd-accent)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ai-eye" cx="0.38" cy="0.32" r="0.7">
          <stop offset="0%" stopColor="var(--pd-on-primary)" />
          <stop offset="100%" stopColor="var(--pd-surface-2)" />
        </radialGradient>
        {/* Ánh sáng xanh lạnh hắt ra từ màn kính. */}
        <radialGradient id="ai-visor-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="var(--pd-accent)" stopOpacity="0.4" />
          <stop offset="100%" stopColor="var(--pd-accent)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ai-shadow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="var(--pd-violet-soft)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--pd-violet-soft)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ai-cheek" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--pd-danger)" stopOpacity="0.4" />
          <stop offset="100%" stopColor="var(--pd-danger)" stopOpacity="0" />
        </linearGradient>
        {/* Mặt kính: lớp phản chiếu chéo. */}
        <linearGradient id="ai-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--pd-on-primary)" stopOpacity="0.3" />
          <stop offset="42%" stopColor="var(--pd-on-primary)" stopOpacity="0.04" />
          <stop offset="100%" stopColor="var(--pd-on-primary)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Quầng sáng toàn thân: làm nhân vật nổi trên nền sáng. */}
      <circle
        className="ai-mascot__aura"
        cx="32"
        cy="30"
        r="27"
        fill="url(#ai-led-halo)"
      />

      {/* Bóng đổ mềm dưới thân. */}
      <ellipse className="ai-mascot__shadow" cx="32" cy="57.5" rx="17" ry="4.2" fill="url(#ai-shadow)" />

      <g className="ai-mascot__body">
        {/* Ăng-ten: cần + LED phát sáng. */}
        <g className="ai-mascot__antenna">
          <path
            d="M32 10.5 C32 7.2 33.4 5.2 36.4 4.2"
            fill="none"
            stroke="var(--pd-brand-violet-deep)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M32 10.5 C32 7.2 33.4 5.2 36.4 4.2"
            fill="none"
            stroke="var(--pd-on-primary)"
            strokeOpacity="0.3"
            strokeWidth="0.9"
            strokeLinecap="round"
            transform="translate(-0.5, -0.4)"
          />
          <circle cx="37.6" cy="3.6" r="6" fill="url(#ai-led-halo)" opacity="0.6" />
          <circle cx="37.6" cy="3.6" r="2.9" fill="url(#ai-led)" />
          <circle
            className="ai-mascot__antenna-halo"
            cx="37.6"
            cy="3.6"
            r="5.4"
            fill="none"
            stroke="var(--pd-accent)"
            strokeWidth="1.4"
            opacity="0.5"
          />
        </g>

        {/* Modulo tai: tăng khối lượng, cho cảm giác thiết bị thật. */}
        <g className="ai-mascot__ears">
          <rect x="8.6" y="22.5" width="5.4" height="11" rx="2.6" fill="var(--pd-brand-violet-deep)" />
          <rect x="9.6" y="24.4" width="3.4" height="7.2" rx="1.7" fill="var(--pd-on-primary)" fillOpacity="0.16" />
          <rect x="50" y="22.5" width="5.4" height="11" rx="2.6" fill="var(--pd-brand-violet-deep)" />
          <rect x="51" y="24.4" width="3.4" height="7.2" rx="1.7" fill="var(--pd-on-primary)" fillOpacity="0.16" />
        </g>

        {/* Vỏ ngoài thân. */}
        <path
          className="ai-mascot__shell"
          d="M32 9.6c9.9 0 17.9 7.7 17.9 17.2 0 7-4.1 13-10.2 16.1v3.9c0 1.5-1.3 2.7-2.8 2.7H27.1c-1.5 0-2.8-1.2-2.8-2.7v-3.9C18.2 39.8 14.1 33.8 14.1 26.8c0-9.5 8-17.2 17.9-17.2z"
          fill="url(#ai-body)"
        />
        {/* Lớp sáng bên trong tạo khối. */}
        <path
          d="M32 9.6c9.9 0 17.9 7.7 17.9 17.2 0 7-4.1 13-10.2 16.1v3.9c0 1.5-1.3 2.7-2.8 2.7H27.1c-1.5 0-2.8-1.2-2.8-2.7v-3.9C18.2 39.8 14.1 33.8 14.1 26.8c0-9.5 8-17.2 17.9-17.2z"
          fill="url(#ai-body-sheen)"
        />
        {/* Áo choàng sáng ở rìa trên. */}
        <path
          d="M32 9.6c9.9 0 17.9 7.7 17.9 17.2 0 7-4.1 13-10.2 16.1v3.9c0 1.5-1.3 2.7-2.8 2.7H27.1c-1.5 0-2.8-1.2-2.8-2.7v-3.9C18.2 39.8 14.1 33.8 14.1 26.8c0-9.5 8-17.2 17.9-17.2z"
          fill="url(#ai-body-rim)"
        />
        {/* Ánh sáng viền bên phải. */}
        <path
          d="M45.6 15.1c3.4 3.1 5.4 7.3 5.4 11.7 0 7-4.1 13-10.2 16.1"
          fill="none"
          stroke="var(--pd-on-primary)"
          strokeOpacity="0.22"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {/* Đường viền dưới thân tạo bóng tiếp xúc. */}
        <path
          d="M23.4 45.6c2.6 2.2 5.4 3.3 8.6 3.3s6-1.1 8.6-3.3"
          fill="none"
          stroke="var(--pd-brand-violet-dark)"
          strokeOpacity="0.55"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        {/* Vạch mạch trang trí trên thân (không dùng emoji). */}
        <path
          d="M20.5 36.2h6.2l2.6-3.4h6.2"
          fill="none"
          stroke="var(--pd-on-primary)"
          strokeOpacity="0.28"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20.5" cy="36.2" r="1.5" fill="var(--pd-on-primary)" fillOpacity="0.4" />

        {/* Bảng ngực: màn hình nhỏ hiện trạng thái. */}
        <g className="ai-mascot__chest">
          <rect
            x="26"
            y="40.4"
            width="12"
            height="6.6"
            rx="2.4"
            fill="var(--pd-ink)"
            fillOpacity="0.72"
          />
          <rect
            className="ai-mascot__chest-bar"
            x="27.6"
            y="42"
            width="8.8"
            height="3.4"
            rx="1.4"
            fill="var(--pd-accent)"
            fillOpacity="0.85"
          />
        </g>

        {/* Vùng mặt: màn kính tối. */}
        <path
          className="ai-mascot__visor"
          d="M18.6 21.4c3.6-4.1 8.4-6.3 13.4-6.3s9.8 2.2 13.4 6.3c1.7 2 2.6 4.4 2.6 7 0 5.6-4.3 10.2-10 11.2-2 .3-4 .3-6 0-5.7-1-10-5.6-10-11.2 0-2.6.9-5 2.6-7z"
          fill="var(--pd-ink)"
          fillOpacity="0.92"
        />
        {/* Ánh sáng màn kính phát ra. */}
        <path
          d="M18.6 21.4c3.6-4.1 8.4-6.3 13.4-6.3s9.8 2.2 13.4 6.3c1.7 2 2.6 4.4 2.6 7 0 5.6-4.3 10.2-10 11.2-2 .3-4 .3-6 0-5.7-1-10-5.6-10-11.2 0-2.6.9-5 2.6-7z"
          fill="url(#ai-visor-glow)"
          opacity="0.5"
        />
        {/* Lớp phản chiếu trên kính. */}
        <path
          d="M20.4 22.6c3.2-3.4 7.2-5.2 11.6-5.2s8.4 1.8 11.6 5.2c-2.6-1.6-6.7-2.5-11.6-2.5s-9 0.9-11.6 2.5z"
          fill="url(#ai-glass)"
        />
        {/* Vệt quét dọc trên màn kính. */}
        <rect
          className="ai-mascot__scan"
          x="18"
          y="16"
          width="6"
          height="24"
          fill="var(--pd-on-primary)"
          fillOpacity="0.07"
        />

        {/* Mắt: tròng trắng + đồng tử + mí nhấp nháy. */}
        <g className="ai-mascot__eyes">
          <circle cx="25.4" cy="26.4" r="5.2" fill="url(#ai-eye)" />
          <circle cx="38.6" cy="26.4" r="5.2" fill="url(#ai-eye)" />
          <g className="ai-mascot__pupils">
            <circle cx="25.9" cy="27" r="2.6" fill="var(--pd-violet-ink)" />
            <circle cx="39.1" cy="27" r="2.6" fill="var(--pd-violet-ink)" />
            <circle cx="24.9" cy="25.8" r="0.9" fill="var(--pd-on-primary)" fillOpacity="0.9" />
            <circle cx="38.1" cy="25.8" r="0.9" fill="var(--pd-on-primary)" fillOpacity="0.9" />
            <circle cx="26.9" cy="28.4" r="0.5" fill="var(--pd-on-primary)" fillOpacity="0.45" />
            <circle cx="40.1" cy="28.4" r="0.5" fill="var(--pd-on-primary)" fillOpacity="0.45" />
          </g>
          {/* Mí mắt: dùng mask hình chữ nhật co lại để nháy. */}
          <g className="ai-mascot__lids">
            <rect x="20.2" y="21.2" width="10.4" height="10.4" rx="5.2" fill="var(--pd-ink)" />
            <rect x="33.4" y="21.2" width="10.4" height="10.4" rx="5.2" fill="var(--pd-ink)" />
          </g>
        </g>

        {/* Má hồng. */}
        <ellipse className="ai-mascot__blush" cx="20.8" cy="33.4" rx="3.4" ry="2" fill="url(#ai-cheek)" />
        <ellipse className="ai-mascot__blush" cx="43.2" cy="33.4" rx="3.4" ry="2" fill="url(#ai-cheek)" />

        {/* Miệng: một hình mỗi trạng thái, ẩn/hiện bằng CSS. */}
        <g className="ai-mascot__mouths" fill="none" stroke="var(--pd-accent)" strokeWidth="2" strokeLinecap="round">
          {/* Nghỉ: cười nhẹ. */}
          <path
            className="ai-mascot__mouth ai-mascot__mouth--idle"
            d="M26.6 35.4c1.6 1.9 3.4 2.8 5.4 2.8s3.8-0.9 5.4-2.8"
          />
          {/* Vui: cười rộng có răng. */}
          <path
            className="ai-mascot__mouth ai-mascot__mouth--happy"
            d="M25.8 34.6h12.4c0 3.6-2.8 6-6.2 6s-6.2-2.4-6.2-6z"
            fill="var(--pd-accent)"
            fillOpacity="0.9"
            stroke="none"
          />
          {/* Suy nghĩ: hình tròn nhỏ. */}
          <ellipse
            className="ai-mascot__mouth ai-mascot__mouth--thinking"
            cx="32"
            cy="35.8"
            rx="2.6"
            ry="3.2"
          />
          {/* Cảnh báo: miệng méo. */}
          <path
            className="ai-mascot__mouth ai-mascot__mouth--alert"
            d="M26.2 34.4c2 2.6 3.4 2.6 5.8 2.6s3.8 0 5.8-2.6"
            stroke="var(--pd-danger)"
          />
          {/* Đang nói: hình bầu dục (được scale theo âm thanh). */}
          <ellipse
            className="ai-mascot__mouth ai-mascot__mouth--speaking"
            cx="32"
            cy="35.8"
            rx="3.4"
            ry="4.4"
            fill="var(--pd-accent)"
            stroke="none"
          />
        </g>

        {/* Ba chấm suy nghĩ bay quanh đầu. */}
        <g className="ai-mascot__thoughts">
          <circle className="ai-mascot__thought ai-mascot__thought--1" cx="49" cy="12" r="2.4" fill="var(--pd-accent)" />
          <circle className="ai-mascot__thought ai-mascot__thought--2" cx="54.5" cy="7" r="1.7" fill="var(--pd-accent)" />
          <circle className="ai-mascot__thought ai-mascot__thought--3" cx="58.5" cy="3.6" r="1.1" fill="var(--pd-accent)" />
        </g>

        {/* Tia lấp lánh bay quanh nhân vật. */}
        <g className="ai-mascot__sparkles">
          <path className="ai-mascot__sparkle ai-mascot__sparkle--1" d="M9 12l1.1 2.6L12.7 15.7l-2.6 1.1L9 19.4l-1.1-2.6L5.3 15.7l2.6-1.1z" fill="var(--pd-accent)" />
          <path className="ai-mascot__sparkle ai-mascot__sparkle--2" d="M55 44l0.9 2.1 2.1 0.9-2.1 0.9-0.9 2.1-0.9-2.1-2.1-0.9 2.1-0.9z" fill="var(--pd-brand-violet)" />
        </g>

        {/* Huy hiệu cảnh báo khi có thông báo cần xử lý. */}
        <g className="ai-mascot__badge">
          <circle cx="50.5" cy="14" r="7.2" fill="var(--pd-danger)" />
          <circle cx="50.5" cy="14" r="8.6" fill="none" stroke="var(--pd-danger)" strokeOpacity="0.4" strokeWidth="1.4" />
          <path
            d="M50.5 9.4v5.4"
            stroke="var(--pd-on-primary)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <circle cx="50.5" cy="17.4" r="1.25" fill="var(--pd-on-primary)" />
        </g>
      </g>
    </svg>
  );
}

/** Nhãn trạng thái hiển thị bằng lời cho trợ năng đọc màn hình. */
const MOOD_LABEL: Record<AssistantMood, string> = {
  idle: "đang chờ",
  thinking: "đang phân tích",
  alert: "cần lưu ý",
  speaking: "đang trả lời",
  happy: "vui",
};

interface Notice {
  id: string;
  topic: string;
  title: string;
  body: string;
  link: string;
  readAt: string | null;
  createdAt: string;
}

export interface AssistantContext {
  scope?: "general" | "report" | "interview" | "task";
  reportId?: string;
  requestId?: string;
  taskId?: string;
  groupId?: string;
  content?: string;
}

const SCOPE_LABEL: Record<string, string> = {
  general: "Trợ lý AI",
  report: "Trợ lý AI · Báo cáo",
  interview: "Trợ lý AI · Phỏng vấn",
  task: "Trợ lý AI · Nhiệm vụ",
};

const SCOPE_SUGGESTIONS = AI_SCOPE_SUGGESTIONS;

/**
 * Khung chat trợ lý AI nổi ở góc phải dưới — nút nổi DUY NHẤT của workspace (mọi vai trò trừ quản trị).
 * Nhân vật bám vào khung chat; mở rộng được sang khung hai cột.
 * Với sinh viên/giảng viên (`courseRole`), khung có thêm chế độ "Hỏi đáp học phần" (BT-AI-03: hỏi đáp theo
 * trang đang mở + cảnh báo AI, features/ai/assistant) thay cho nút nổi riêng trước đây.
 */
export function AiAssistant({
  context: suppliedContext,
  onExpandChange,
  embedded = false,
  courseRole,
}: {
  context?: AssistantContext;
  onExpandChange?: (expanded: boolean) => void;
  embedded?: boolean;
  /** Chỉ truyền cho sinh viên/giảng viên: bật chế độ Hỏi đáp học phần và cảnh báo AI. */
  courseRole?: CourseAssistantRole;
}) {
  const user = useContext(UserContext);
  const companion = useAiCompanion();
  const context = suppliedContext ?? companion?.context ?? {};
  const incomingQuestion = companion?.question;
  const inputId = useId();
  const [greeting, setGreeting] = useState(false);
  const [signal, setSignal] = useState<AssistantSignal | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    if (!user) return;
    const key = "pd.ai.greeted." + user.id;
    try {
      if (!sessionStorage.getItem(key)) {
        setGreeting(true);
        sessionStorage.setItem(key, "1");
      }
    } catch { setGreeting(true); }
    const timer = window.setTimeout(() => setGreeting(false), 14000);
    return () => window.clearTimeout(timer);
  }, [user?.id]);
  useEffect(() => {
    const receive = (event: Event) => setSignal((event as CustomEvent<AssistantSignal>).detail);
    window.addEventListener(ASSISTANT_SIGNAL, receive);
    return () => window.removeEventListener(ASSISTANT_SIGNAL, receive);
  }, []);
  const [open, setOpen] = useState(false);
  const [expanded] = useState(false);
  /** Giao diện chi tiết hai khung: Word xem trực tiếp bên trái, chat bên phải. */
  const [detail, setDetail] = useState(false);
  const [showAllNotices, setShowAllNotices] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [input, setInput] = useState("");
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const mascotRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  // Hỏi đáp học phần: không mở ở màn Trợ lý hỏi đáp đầy đủ (đã có khung chat cùng hội thoại).
  const courseAvailable = !!courseRole && !isCourseAssistantPage(location.pathname, location.search);
  const courseAlerts = useAiAlerts(courseRole ?? "student", !!courseRole);
  const [panelMode, setPanelMode] = useState<"general" | "course">("general");
  const [courseView, setCourseView] = useState<CourseAssistantView>("chat");
  const [courseExpanded, setCourseExpanded] = useState(false);
  const [hiddenBubbles, setHiddenBubbles] = useState<string[]>([]);
  const mode = courseAvailable ? panelMode : "general";
  const courseUnread = courseRole ? courseAlerts.unread.length : 0;
  const messaging = location.pathname.startsWith("/lam-viec/tin-nhan");
  const courseBubbles = courseAvailable && !messaging
    ? courseAlerts.unread.filter((a) => !hiddenBubbles.includes(a.id)).slice(0, 2)
    : [];
  useEffect(() => {
    if (!courseAvailable) setCourseExpanded(false);
  }, [courseAvailable]);
  const scope = context.scope ?? "general";
  // Cùng store hội thoại với giao diện chi tiết: hỏi/đáp đồng bộ tức thì hai nơi.
  const conversation = useAiConversation(scope, {
    reportId: context.reportId,
    requestId: context.requestId,
    taskId: context.taskId,
    groupId: context.groupId,
    content: context.content,
  });
  const { messages, busy, loading, loadError, sendError: error, load } = conversation;
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!embedded) { setPortalTarget(null); return; }
    const update = () => setPortalTarget(document.getElementById("ai-workspace-chat"));
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [embedded]);
  useEffect(() => {
    if (!incomingQuestion) return;
    setInput(incomingQuestion.text);
    setPanelMode("general");
    setOpen(true);
    inputRef.current?.focus();
  }, [incomingQuestion]);

  const loadNotices = useCallback(async () => {
    try {
      const data = await api<{ items: Notice[] }>("/ai/notices");
      setNotices(data.items ?? []);
      setUnread((data.items ?? []).filter((n) => !n.readAt).length);
    } catch {
      // Không có thông báo cũng là trạng thái bình thường.
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    void loadNotices();
    const timer = setInterval(() => void loadNotices(), 60000);
    return () => clearInterval(timer);
  }, [loadNotices]);

  useEffect(() => {
    onExpandChange?.(expanded);
  }, [expanded, onExpandChange]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, open]);

  // Khi mở khung, đưa con trỏ vào ô nhập để có thể gõ ngay; khi đóng,
  // trả focus về nút nhân vật để bàn phím không bị mất vị trí.
  useEffect(() => {
    if (open) inputRef.current?.focus();
    // Khi mới tải trang, không giành focus khỏi nội dung đang đọc.
  }, [open]);

  function onPanelKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      setOpen(false);
      mascotRef.current?.focus();
    }
  }

  async function send(text: string) {
    const body = text.trim();
    if (!body || busy) return;
    setInput("");
    const ok = await conversation.send(body);
    if (!ok) setInput(body);
  }

  function toggle() {
    setOpen((v) => {
      const next = !v;
      if (next) {
        setUnread(0);
        void load();
      }
      return next;
    });
  }

  /** Mở khung ở chế độ Hỏi đáp học phần (từ bong bóng cảnh báo hoặc công tắc chế độ). */
  function openCourse(view: CourseAssistantView) {
    setPanelMode("course");
    setCourseView(view);
    setOpen(true);
  }

  const mood = signal || courseAlerts.unread.some((a) => courseAvailable && a.severity === "critical")
    ? "alert"
    : greeting ? "happy" : notices.some((n) => !n.readAt && n.topic === "recording-quality")
    ? "alert"
    : busy
      ? "thinking"
      : "idle";

  /** Trạng thái kết nối hiển thị trên đầu khung. */
  const status: { key: string; label: string } = busy
    ? { key: "analyzing", label: "Đang phân tích" }
    : loadError
      ? { key: "error", label: "Mất kết nối" }
      : loading
        ? { key: "loading", label: "Đang kết nối" }
        : { key: "ready", label: "Sẵn sàng" };

  /** Thông báo ghi hình chưa đọc: ưu tiên cảnh báo chất lượng. */
  const alertNotices = notices.filter((n) => !n.readAt && n.topic === "recording-quality");

  const proactive = [signal, ...alertNotices].find(n => n && !dismissed.includes(n.id));
  /** Gợi ý nhanh chỉ hiện khi chưa có hội thoại nào. */
  const showSuggestions = !loading && !loadError && messages.length === 0;

  const panel = (
    <>
      <div
        className={
          "ai-assistant" + (embedded ? " ai-assistant--embedded" : "") + (expanded ? " ai-assistant--expanded" : "") + (open || embedded ? " ai-assistant--open" : "")
        }
      >
        {!open && !embedded && (
          <CourseAlertBubbles
            items={courseBubbles}
            onOpen={() => openCourse("alerts")}
            onHide={(a) => {
              setHiddenBubbles((list) => [...list, a.id]);
              void courseAlerts.markRead(a.id);
            }}
          />
        )}
        {!open && !embedded && (proactive || greeting) && (
          <aside className={"ai-assistant__peek" + (proactive ? " ai-assistant__peek--warning" : "")} aria-label="Lời nhắn trợ lý AI">
            <button className="ai-assistant__peek-close" type="button" aria-label="Ẩn lời nhắn" onClick={() => {
              if (proactive) setDismissed(ids => [...ids, proactive.id]);
              setGreeting(false);
            }}><Icon name="x" size={16} /></button>
            <div role="status">
              <strong>{proactive?.title ?? "Hello! Chào bạn"}</strong>
              <p>{proactive?.body ?? `Mình là trợ lý Project Design. Chúc ${user?.name ?? "bạn"} một buổi làm việc hiệu quả!`}</p>
            </div>
            <button type="button" className="ai-assistant__peek-action" onClick={() => { setGreeting(false); toggle(); }}>
              {proactive ? "Xem cùng trợ lý" : "Trò chuyện ngay"} <Icon name="arrowRight" size={14} />
            </button>
          </aside>
        )}
        {(open || embedded) && (
          <section
            className="ai-assistant__panel"
            role="dialog"
            aria-label={SCOPE_LABEL[scope] ?? "Trợ lý AI"}
            onKeyDown={onPanelKeyDown}
          >
            <header className="ai-assistant__head">
              <div className="ai-assistant__title">
                <strong>{mode === "course" ? "Trợ lý AI · Hỏi đáp học phần" : SCOPE_LABEL[scope] ?? "Trợ lý AI"}</strong>
                {mode === "general" && (
                  <span className="ai-assistant__status" data-status={status.key}>
                    <span className="ai-assistant__status-dot" aria-hidden="true" />
                    {status.label}
                  </span>
                )}
                <small>
                  {mode === "course"
                    ? "Theo trang đang mở · chạy cục bộ · chỉ gợi ý"
                    : "Chạy trên máy chủ · không gửi ra ngoài"}
                </small>
              </div>
              <div className="ai-assistant__head-actions">
                <button
                  type="button"
                  className="ai-assistant__icon"
                  aria-label={
                    mode === "course"
                      ? "Mở rộng toàn màn hình: trò chuyện và Canvas"
                      : "Mở giao diện chi tiết hai khung"
                  }
                  aria-pressed={mode === "course" ? courseExpanded : detail}
                  onClick={() => (mode === "course" ? setCourseExpanded(true) : setDetail(true))}
                >
                  <Icon name="maximize" size={16} />
                </button>
                <button
                  type="button"
                  className="ai-assistant__icon"
                  aria-label="Đóng khung trợ lý"
                  onClick={toggle}
                >
                  <Icon name="x" size={16} />
                </button>
              </div>
            </header>

            {courseAvailable && (
              <div className="pd-segmented ai-assistant__modes" role="group" aria-label="Chế độ trợ lý">
                <button
                  type="button"
                  className="pd-segmented__btn"
                  aria-pressed={mode === "general"}
                  onClick={() => setPanelMode("general")}
                >
                  Trợ lý tổng hợp
                </button>
                <button
                  type="button"
                  className="pd-segmented__btn"
                  aria-pressed={mode === "course"}
                  onClick={() => setPanelMode("course")}
                >
                  Hỏi đáp học phần
                  {courseUnread > 0 && (
                    <span className="ai-assistant__mode-count" aria-label={courseUnread + " cảnh báo chưa đọc"}>
                      {courseUnread > 9 ? "9+" : courseUnread}
                    </span>
                  )}
                </button>
              </div>
            )}

            {mode === "course" && courseRole ? (
              <CourseAssistantBody
                role={courseRole}
                alerts={courseAlerts}
                view={courseView}
                onViewChange={setCourseView}
                autoFocus
                onShowCanvas={() => setCourseExpanded(true)}
              />
            ) : (
            <>
            {signal && <div className="ai-assistant__bubble ai-assistant__bubble--warning" role="status"><strong>{signal.title}</strong><p>{signal.body}</p><small>Hãy kiểm tra lại tệp gốc trước khi sử dụng.</small></div>}
            {notices.length > 0 && (
              <div className="ai-assistant__pinned">
                <button
                  type="button"
                  className="ai-assistant__pinned-head"
                  aria-expanded={showAllNotices}
                  onClick={() => setShowAllNotices((value) => !value)}
                >
                  <Icon name="pin" size={14} />
                  <strong>{notices[0].title}</strong>
                  <span className="ai-assistant__pinned-count">
                    {notices.length > 1 ? `+${notices.length - 1} mục` : "mục mới nhất"}
                  </span>
                  <Icon name={showAllNotices ? "chevronDown" : "chevronRight"} size={14} />
                </button>
                {showAllNotices && (
                  <ul className="ai-assistant__notices">
                    {notices.map((n) => (
                      <li key={n.id}>
                        <strong>{n.title}</strong>
                        <span>{n.body}</span>
                        {n.link && (
                          <Button size="sm" variant="ghost" onClick={() => { window.location.href = n.link; }}>
                            Mở hồ sơ
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div
              className="ai-assistant__messages"
              ref={listRef}
              aria-live="polite"
              aria-busy={loading || busy}
            >
              {loading && (
                <div className="ai-assistant__bubble ai-assistant__bubble--assistant">
                  <span className="ai-assistant__typing">Đang tải hội thoại…</span>
                </div>
              )}
              {!loading && loadError && (
                <div className="ai-assistant__bubble ai-assistant__bubble--warning">
                  <p>Không tải được hội thoại: {loadError}</p>
                  <Button size="sm" variant="secondary" onClick={() => void load()}>
                    Thử lại
                  </Button>
                </div>
              )}
              {!loading && !loadError && messages.length === 0 && (
                <p className="ai-assistant__empty">
                  Tôi có thể đối chiếu báo cáo với đề yêu cầu, tìm nội dung
                  trùng với đề tài cũ, kiểm tra nội dung phỏng vấn, đánh giá
                  chất lượng ghi hình và dự báo tiến độ theo kế hoạch.
                </p>
              )}

              {/* Cảnh báo chủ động: chất lượng ghi hình có dấu hiệu không thật. */}
              {alertNotices.length > 0 && (
                <div className="ai-assistant__bubble ai-assistant__bubble--warning">
                  <p>{alertNotices[0].title}</p>
                  <span>{alertNotices[0].body}</span>
                  {alertNotices[0].link && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        window.location.href = alertNotices[0].link;
                      }}
                    >
                      Mở hồ sơ
                    </Button>
                  )}
                </div>
              )}

              {/* Gợi ý nhanh trước câu hỏi đầu tiên. */}
              {showSuggestions && (
                <div className="ai-assistant__suggestions" role="group" aria-label="Gợi ý câu hỏi cho trợ lý AI">
                  {(SCOPE_SUGGESTIONS[scope] ?? SCOPE_SUGGESTIONS.general).map((text) => (
                    <Button key={text} size="sm" variant="secondary" disabled={busy} onClick={() => void send(text)}>
                      {text}
                    </Button>
                  ))}
                </div>
              )}
              {messages.map((m) => (
                <AiMessageBubble key={m.id} message={m} />
              ))}
              {busy && <AiTypingBubble />}
            </div>

            {error && (
              <p className="ai-assistant__error" role="alert">
                {error}
              </p>
            )}

            <form
              className="ai-assistant__composer"
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <label className="pd-sr-only" htmlFor={inputId}>
                Nhập câu hỏi cho trợ lý AI
              </label>
              <input
                id={inputId}
                ref={inputRef}
                value={input}
                maxLength={4000}
                placeholder="Hỏi trợ lý AI về nội dung của bạn…"
                onChange={(e) => setInput(e.target.value)}
              />
              <Button type="submit" size="sm" disabled={busy || !input.trim()}>
                Gửi
              </Button>
            </form>
            </>
            )}
          </section>
        )}

        <button
          type="button"
          className="ai-assistant__mascot"
          ref={mascotRef}
          aria-label={
            open
              ? "Ẩn trợ lý AI"
              : unread + courseUnread
                ? `Mở trợ lý AI, có ${unread + courseUnread} thông báo mới`
                : "Mở trợ lý AI"
          }
          aria-expanded={open}
          onClick={toggle}
        >
          <AiCompanionAvatar size={open ? 56 : 64} mood={busy ? "analyzing" : mood === "alert" ? "alert" : loading ? "idle" : "ready"} />
          {!open && unread + courseUnread > 0 && (
            <span className="ai-assistant__badge" aria-hidden="true">
              {unread + courseUnread > 9 ? "9+" : unread + courseUnread}
            </span>
          )}
        </button>
      </div>
      {detail && <AiDetailWorkspace requestId={context.requestId ?? null} scope={scope} onClose={() => setDetail(false)} />}
      {courseExpanded && courseAvailable && courseRole && (
        <CourseAssistantOverlay
          role={courseRole}
          alerts={courseAlerts}
          view={courseView}
          onViewChange={setCourseView}
          onCollapse={() => {
            setCourseExpanded(false);
            setPanelMode("course");
            setOpen(true);
          }}
          onClose={() => {
            setCourseExpanded(false);
            setOpen(false);
            requestAnimationFrame(() => mascotRef.current?.focus());
          }}
        />
      )}
    </>
  );
  return embedded && portalTarget ? createPortal(panel, portalTarget) : panel;
}
