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
import { useMascotFeedback, type MascotActivity } from "../features/ai-interview/useMascotFeedback";
import { useAssistantDockMotion } from "../features/ai-interview/useAssistantDockMotion";
import { MASCOT_LABELS } from "../features/ai-interview/InteractiveMascot";
import { useAssistantSnapshot } from "../features/ai/assistant/store";
import { GameCompanionLayers } from "../features/ai-interview/GameCompanion";
import { useGameCompanion } from "../features/ai-interview/useGameCompanion";
import { CompanionQuickMenu } from "../features/ai-interview/CompanionQuickMenu";
import { CompanionSpeechBubble } from "../features/ai-interview/CompanionSpeechBubble";
import { useContextCompanion } from "../features/ai-interview/useContextCompanion";
import type { CompanionReaction, CompanionRole } from "../features/ai-interview/companion-context";
import { PortalWarp } from "../features/ai-interview/PortalWarp";
import { useCompanionLife } from "../features/ai-interview/useCompanionLife";
import { useCompanionAudio, type CompanionSound } from "../features/ai-interview/useCompanionAudio";
import { CompanionAccessories } from "../features/ai-interview/CompanionAccessories";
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

export { InteractiveMascot as AssistantMascot } from "../features/ai-interview/InteractiveMascot";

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
 * Với sinh viên/giảng viên (`courseRole`), mặc định dùng cùng chatbot BT-AI-03/API/store với menu chính.
 * Chế độ tổng hợp vẫn phục vụ báo cáo/phỏng vấn/nhiệm vụ và chuyên gia.
 */
export function AiAssistant({
  context: suppliedContext,
  onExpandChange,
  embedded = false,
  courseRole,
  companionRole,
  companionOnly = false,
}: {
  context?: AssistantContext;
  onExpandChange?: (expanded: boolean) => void;
  embedded?: boolean;
  /** Chỉ truyền cho sinh viên/giảng viên: bật chế độ Hỏi đáp học phần và cảnh báo AI. */
  courseRole?: CourseAssistantRole;
  companionRole?: CompanionRole;
  /** Admin gets local companion interactions without AI requests or new permissions. */
  companionOnly?: boolean;
}) {
  const user = useContext(UserContext);
  const role = companionRole ?? courseRole ?? user?.roles[0] ?? "expert";
  const passive = companionOnly || role === "admin";
  const companion = useAiCompanion();
  const context = suppliedContext ?? companion?.context ?? {};
  const incomingQuestion = companion?.question;
  const inputId = useId();
  const [signal, setSignal] = useState<AssistantSignal | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    if (passive) return;
    const receive = (event: Event) => setSignal((event as CustomEvent<AssistantSignal>).detail);
    window.addEventListener(ASSISTANT_SIGNAL, receive);
    return () => window.removeEventListener(ASSISTANT_SIGNAL, receive);
  }, [passive]);
  const [open, setOpen] = useState(false);
  const [quickMenuActive, setQuickMenuActive] = useState(false);
  const [petMinimized, setPetMinimized] = useState(false);
  const [sleeping, setSleeping] = useState(false);
  const [warping, setWarping] = useState(false);
  const [socialReaction, setSocialReaction] = useState<CompanionReaction | null>(null);
  const cancelClicks = useRef<() => void>(() => {}), showHint = useRef<() => void>(() => {});
  const dock = useAssistantDockMotion(open, embedded);
  const courseState = useAssistantSnapshot(courseRole);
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
  // Cả trang chính và nhân vật dùng một store; mở ở trang AI vẫn tiếp tục đúng hội thoại đó.
  const courseAvailable = !!courseRole && !embedded && !passive;
  const courseAlerts = useAiAlerts(courseRole ?? "student", !!courseRole && !passive);
  const [panelMode, setPanelMode] = useState<"general" | "course">(courseAvailable ? "course" : "general");
  const [courseView, setCourseView] = useState<CourseAssistantView>("chat");
  const [courseExpanded, setCourseExpanded] = useState(false);
  const [hiddenBubbles, setHiddenBubbles] = useState<string[]>([]);
  const mode = courseAvailable ? panelMode : "general";
  const courseUnread = courseRole ? courseAlerts.unread.length : 0;
  const messaging = location.pathname.startsWith("/lam-viec/tin-nhan");
  const courseBubbles = courseAvailable && !messaging && !isCourseAssistantPage(location.pathname, location.search)
    ? courseAlerts.unread.filter((a) => !hiddenBubbles.includes(a.id)).slice(0, 2)
    : [];
  useEffect(() => {
    if (!courseAvailable) setCourseExpanded(false);
  }, [courseAvailable]);
  useEffect(() => {
    setPanelMode(courseRole && !embedded ? "course" : "general");
  }, [courseRole, embedded, user?.id]);
  const scope = context.scope ?? "general";
  // Cùng store hội thoại với giao diện chi tiết: hỏi/đáp đồng bộ tức thì hai nơi.
  const conversation = useAiConversation(scope, {
    reportId: context.reportId,
    requestId: context.requestId,
    taskId: context.taskId,
    groupId: context.groupId,
    content: context.content,
  }, !passive && mode === "general");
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
    if (passive) return;
    setInput(incomingQuestion.text);
    setPanelMode("general");
    setOpen(true);
    inputRef.current?.focus();
  }, [incomingQuestion, passive]);

  const loadNotices = useCallback(async () => {
    if (passive) { setNotices([]); setUnread(0); return; }
    try {
      const data = await api<{ items: Notice[] }>("/ai/notices");
      setNotices(data.items ?? []);
      setUnread((data.items ?? []).filter((n) => !n.readAt).length);
    } catch {
      // Không có thông báo cũng là trạng thái bình thường.
    }
  }, [passive]);

  useEffect(() => {
    if (!passive && mode === "general") void load();
  }, [load, mode, passive]);
  useEffect(() => {
    if (passive) return;
    void loadNotices();
    const timer = setInterval(() => void loadNotices(), 60000);
    return () => clearInterval(timer);
  }, [loadNotices, passive]);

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
    if (open) focusComposer();
    // Khi mới tải trang, không giành focus khỏi nội dung đang đọc.
  }, [open, mode, courseView]);

  function focusComposer() {
    const activePanel = document.querySelector<HTMLElement>(".ai-dock--expanded .ai-dock__panel,.pd-ai-detail__right") ?? dock.panelRef.current;
    activePanel?.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      'textarea:not([disabled]),input:not([disabled])',
    )?.focus();
  }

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
    if (passive) { showHint.current(); return; }
    if (open) { setOpen(false); mascotRef.current?.focus(); return; }
    setPetMinimized(false);
    setCourseView("chat");
    setUnread(0);
    setOpen(true);
    if (mode === "general") void load();
  }

  /** Mở khung ở chế độ Hỏi đáp học phần (từ bong bóng cảnh báo hoặc công tắc chế độ). */
  function openCourse(view: CourseAssistantView) {
    setPanelMode("course");
    setCourseView(view);
    setOpen(true);
  }

  const latestReply = [...messages].reverse().find((message) => message.author === "assistant");
  const latestCourseReply = [...courseState.messages].reverse().find((message) => message.sender === "assistant");
  const hasWarning = !passive && (!!signal || courseAlerts.unread.some((a) => courseAvailable && a.severity === "critical")
    || notices.some((n) => !n.readAt && n.topic === "recording-quality"));
  const activity: MascotActivity = passive ? { busy: false, loading: false, error: "", replyId: null, warning: false } : mode === "course" ? {
    busy: courseState.sending, loading: courseState.loading, error: courseState.error,
    replyId: latestCourseReply?.id ?? null, warning: false,
  } : {
    busy, loading, error: error || loadError, replyId: latestReply?.id ?? null,
    warning: latestReply?.kind === "warning",
  };
  const responseState = useMascotFeedback(activity,
    `${user?.id ?? "anonymous"}:${role}:${mode}:${scope}`);
  // Thông báo tồn đọng vẫn hiện cảnh báo, nhưng không khóa chuyển động như một phản hồi AI đang xử lý/lỗi.
  const mascotState = responseState === "idle" && hasWarning ? "warning" : responseState;
  const panelId = inputId + "-panel";
  const tooltipId = inputId + "-mascot-tip";
  const [levelNotice, setLevelNotice] = useState<number | null>(null);
  const soundRef = useRef<(sound: CompanionSound) => void>(() => {}), levelRef = useRef<(level: number) => void>(() => {});
  const life = useCompanionLife(user?.id ?? "anonymous", level => setLevelNotice(level));
  const warpParams = new URLSearchParams(location.search);
  const externalDock = courseExpanded ? "course" : detail ? "detail" : embedded ? "embedded" : null;
  const pet = useGameCompanion(mascotRef, {
    userId: user?.id ?? "anonymous",
    signature: [role, location.pathname, warpParams.get("workspace"), warpParams.get("chuc-nang"), warpParams.get("tab"), open, externalDock, mode].join("|"),
    docked: open || !!externalDock, external: externalDock, panelRef: dock.panelRef,
    priority: responseState !== "idle",
    menuActive: quickMenuActive,
    resting: sleeping, minimized: petMinimized,
    reaction: socialReaction,
    onDragStart: () => cancelClicks.current(),
    onWarpChange: setWarping,
    play: life.play, onSound: sound => soundRef.current(sound),
    preferenceId: `pd.ai.pet:${user?.id ?? "anonymous"}:${role}`,
  });
  const socialVisible = !petMinimized && !warping;
  const social = useContextCompanion({
    user, role, path: location.pathname + location.search, available: true,
    visible: socialVisible, enabled: pet.enabled, onSleepChange: setSleeping, onReaction: setSocialReaction,
    onSingleClick: () => { setPetMinimized(false); if (externalDock) focusComposer(); else toggle(); },
    onDoubleClick: pet.fly,
  });
  cancelClicks.current = social.resetClicks; showHint.current = social.hint;
  const playSound = useCompanionAudio(life.life.sound, social.motionAllowed);
  soundRef.current = playSound;
  levelRef.current = level => { social.announce("Lên cấp đồng hành!", `Cáo đã đạt Lv.${level}. Cảm ơn bạn đã cùng làm việc!`); playSound("levelup"); };
  useEffect(() => {
    if (!levelNotice || !socialVisible || quickMenuActive) return;
    const timer = window.setTimeout(() => { levelRef.current(levelNotice); setLevelNotice(null); }, 250);
    return () => clearTimeout(timer);
  }, [levelNotice, socialVisible, quickMenuActive]);

  /** Trạng thái kết nối hiển thị trên đầu khung. */
  const status: { key: string; label: string } = activity.busy
    ? { key: "analyzing", label: "Đang phân tích" }
    : activity.error
      ? { key: "error", label: "Cần kiểm tra" }
      : activity.loading
        ? { key: "loading", label: "Đang kết nối" }
        : { key: "ready", label: "Sẵn sàng" };

  /** Thông báo ghi hình chưa đọc: ưu tiên cảnh báo chất lượng. */
  const alertNotices = notices.filter((n) => !n.readAt && n.topic === "recording-quality");

  const proactive = [signal, ...alertNotices].find(n => n && !dismissed.includes(n.id));
  /** Gợi ý nhanh chỉ hiện khi chưa có hội thoại nào. */
  const showSuggestions = !loading && !loadError && messages.length === 0;

  const actor = createPortal(<div ref={pet.stageRef} className="ai-cinematic" data-role={role} data-motion={social.motionAllowed ? "on" : "off"} data-mascot-state={mascotState} data-energy={life.life.energy} data-level={life.level}><PortalWarp /><span className="ai-pet__laser" aria-hidden="true" />
        <button
          type="button"
          className="ai-assistant__mascot"
          ref={mascotRef}
          aria-label={
            passive ? "Gợi ý từ cáo đồng hành" : externalDock ? "Đưa con trỏ về khung chat trợ lý AI" : open
              ? "Ẩn trợ lý AI"
              : unread + courseUnread
                ? `Mở trợ lý AI, có ${unread + courseUnread} thông báo mới`
                : "Mở trợ lý AI"
          }
          aria-expanded={open || !!externalDock}
          aria-controls={passive || externalDock ? undefined : panelId}
          aria-describedby={!open ? tooltipId : undefined}
          onClick={social.onClick}
          onFocus={event => { if (event.currentTarget.matches(":focus-visible") && !open) social.hint(); }}
        >
          <AiCompanionAvatar size={88} state={mascotState} decorative motionEnabled={false} />
          <CompanionAccessories path={location.pathname + location.search} month={life.month} graduate={life.life.graduate} />
          <span className="ai-pet__envelope" aria-hidden="true"><svg width="24" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="2" y="3" width="20" height="14" rx="3" /><path d="m3 5 9 7 9-7" /></svg></span>
          <span className="ai-pet__evolution" aria-hidden="true"><Icon name="spark" size={13} /><Icon name="spark" size={11} /></span>
          <GameCompanionLayers sleeping={sleeping && responseState === "idle"}
            reaction={responseState === "idle" ? socialReaction : null} />
          <span className="ai-pet__mini-icon" aria-hidden="true"><Icon name="spark" size={21} /></span>
          <span className="ai-assistant__tooltip" role="tooltip" id={tooltipId}>
            {sleeping ? "Cáo đang nghỉ một chút." : social.routeHint} · {MASCOT_LABELS[mascotState]}
          </span>
          {!open && unread + courseUnread > 0 && (
            <span className="ai-assistant__badge" aria-hidden="true">
              {unread + courseUnread > 9 ? "9+" : unread + courseUnread}
            </span>
          )}
        </button>
  </div>, document.body);
  const panel = (
    <>
      <div
        ref={dock.rootRef}
        data-mascot-state={mascotState}
        data-companion-motion={social.motionAllowed ? "on" : "off"}
        data-companion-state={sleeping ? "sleeping" : socialReaction?.kind ?? "awake"}
        data-portal-active={warping}
        className={
          "ai-assistant ai-assistant--cinematic" + (embedded ? " ai-assistant--embedded" : "") + (expanded ? " ai-assistant--expanded" : "") + (open || embedded ? " ai-assistant--open" : "") + (dock.closing ? " ai-assistant--closing" : "") + (petMinimized ? " ai-assistant--pet-minimized" : "")
        }
      >
        {!open && !embedded && !social.bubble && !warping && (
          <CourseAlertBubbles
            items={courseBubbles}
            onOpen={() => openCourse("alerts")}
            onHide={(a) => {
              setHiddenBubbles((list) => [...list, a.id]);
              void courseAlerts.markRead(a.id);
            }}
          />
        )}
        {!open && !embedded && !passive && proactive && !social.bubble && !warping && (
          <aside className={"ai-assistant__peek" + (proactive ? " ai-assistant__peek--warning" : "")} aria-label="Lời nhắn trợ lý AI">
            <button className="ai-assistant__peek-close" type="button" aria-label="Ẩn lời nhắn" onClick={() => {
              if (proactive) setDismissed(ids => [...ids, proactive.id]);
            }}><Icon name="x" size={16} /></button>
            <div role="status">
              <strong>{proactive.title}</strong>
              <p>{proactive.body}</p>
            </div>
            <button type="button" className="ai-assistant__peek-action" onClick={toggle}>
              Xem cùng trợ lý <Icon name="arrowRight" size={14} />
            </button>
          </aside>
        )}
        {dock.present && !passive && (
          <section
            ref={dock.panelRef}
            id={panelId}
            className="ai-assistant__panel"
            role="dialog"
            aria-hidden={dock.closing || courseExpanded || detail || undefined}
            inert={dock.closing || courseExpanded || detail || undefined}
            aria-label={SCOPE_LABEL[scope] ?? "Trợ lý AI"}
            onKeyDown={onPanelKeyDown}
          >
            <header className="ai-assistant__head">
              <div className="ai-assistant__title">
                <strong>{mode === "course" ? "Trợ lý AI" : SCOPE_LABEL[scope] ?? "Trợ lý AI"}</strong>
                <span className="ai-assistant__status" data-status={status.key}>
                  <span className="ai-assistant__status-dot" aria-hidden="true" />
                  {status.label}
                </span>
                <small className="pd-sr-only">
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
                  aria-label={showAllNotices ? "Thu gọn thông báo mới" : "Xem tất cả thông báo mới"}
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


      </div>
      <CompanionSpeechBubble mascotRef={mascotRef} speech={social.bubble} visible={socialVisible && !quickMenuActive}
        motionAllowed={social.motionAllowed} onClose={social.dismiss} />
      <CompanionQuickMenu mascotRef={mascotRef} state={mascotState}
        visible={!warping} enabled={pet.enabled} minimized={petMinimized}
        canMinimize={!open && !externalDock} canHome onActiveChange={setQuickMenuActive}
        primaryLabel={passive ? "Gợi ý cho trang này" : undefined} hint={social.routeHint}
        onToggleMovement={pet.toggle} onHome={() => { setOpen(false); setCourseExpanded(false); setDetail(false); pet.home(); }} onMinimize={() => setPetMinimized(value => !value)}
        onFly={pet.fly} canFly={social.motionAllowed && responseState === "idle" && !petMinimized}
        xp={life.life.xp} level={life.level} energy={life.life.energy} sound={life.life.sound} play={life.play} fine={life.fine}
        onEnergy={life.setEnergy} onSound={life.toggleSound} onPlay={() => life.setPlay(value => !value)}
        onOpenChat={() => {
          setPetMinimized(false);
          if (passive) { social.hint(); return; }
          if (externalDock) focusComposer();
          else if (!open) toggle();
          else { setCourseView("chat"); focusComposer(); }
        }} />
      {detail && !passive && <AiDetailWorkspace requestId={context.requestId ?? null} scope={scope} onClose={() => setDetail(false)} />}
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
  return <>{actor}{embedded && portalTarget ? createPortal(panel, portalTarget) : panel}</>;
}
