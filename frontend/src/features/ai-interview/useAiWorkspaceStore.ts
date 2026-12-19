import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../adapters/platform";
import { deriveProactiveBubble } from "./proactive-bubble";
import type { AiSessionAlert, AiWorkspaceStoreState, AlertsResponse, WordArtifact } from "./types";

/**
 * Store dùng chung cho khung chat dock và không gian hai khung.
 *
 * Lưu ở cấp module để trạng thái (chế độ, bản nháp, tài liệu đang mở, danh sách
 * lưu ý) không mất khi mở rộng/thu nhỏ hoặc khi component được gắn lại ở vị trí
 * khác. Không lưu dữ liệu hội thoại thô ở đây: nội dung tin nhắn do máy chủ giữ.
 */
const state: AiWorkspaceStoreState = {
  mode: "closed",
  activeRequestId: null,
  activeArtifact: null,
  splitRatio: 0.58,
  draftText: "",
  quotedExcerpt: undefined,
  isStreaming: false,
  alerts: [],
  isAlertsModalOpen: false,
  activeBubble: null,
  dismissedBubbleIds: [],
  isChatRouteMinimized: false,
};

const listeners = new Set<() => void>();
function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Đọc một phần trạng thái; component chỉ vẽ lại khi phần đó đổi giá trị. */
export function useAiWorkspaceValue<T>(select: (state: AiWorkspaceStoreState) => T): T {
  const selectRef = useRef(select);
  selectRef.current = select;
  const [value, setValue] = useState(() => select(state));
  useEffect(() => {
    const check = () => {
      const next = selectRef.current(state);
      setValue((previous) => (Object.is(previous, next) ? previous : next));
    };
    check();
    return subscribe(check);
  }, []);
  return value;
}

const actions = {
  setMode(mode: AiWorkspaceStoreState["mode"]) {
    state.mode = mode;
    // Luật 2: mở khung chat thì bong bóng ngoài ẩn ngay, nhường chỗ cho thanh ghim.
    if (mode !== "closed") state.activeBubble = null;
    emit();
  },
  open(requestId: string | null) {
    state.activeRequestId = requestId;
    state.mode = "dock";
    emit();
  },
  expand() {
    state.mode = "expanded";
    emit();
  },
  collapse() {
    state.mode = "dock";
    emit();
  },
  close() {
    state.mode = "closed";
    emit();
  },
  openArtifact(artifact: WordArtifact | null) {
    state.activeArtifact = artifact;
    if (artifact && state.mode !== "expanded") state.mode = "expanded";
    emit();
  },
  closeArtifact() {
    state.activeArtifact = null;
    emit();
  },
  setSplitRatio(ratio: number) {
    state.splitRatio = Math.min(0.7, Math.max(0.35, ratio));
    emit();
  },
  setDraftText(text: string) {
    state.draftText = text;
    emit();
  },
  setQuotedExcerpt(excerpt: string | undefined) {
    state.quotedExcerpt = excerpt;
    emit();
  },
  setStreaming(streaming: boolean) {
    state.isStreaming = streaming;
    emit();
  },
  setAlerts(alerts: AiSessionAlert[]) {
    state.alerts = alerts;
    // Luật 5: lỗi đang hiện trên bong bóng vừa được khắc phục thì tự đóng bong bóng.
    if (state.activeBubble?.variant === "alert" && !alerts.some((a) => a.id === state.activeBubble!.id && a.status === "UNRESOLVED")) {
      state.activeBubble = null;
    }
    emit();
  },
  showBubble(bubble: import("./proactive-bubble").ProactiveBubblePayload | null) {
    if (state.mode !== "closed" || state.isChatRouteMinimized) return;
    if (bubble && state.dismissedBubbleIds.includes(bubble.id)) return;
    state.activeBubble = bubble;
    emit();
  },
  dismissBubble(bubbleId: string) {
    if (!state.dismissedBubbleIds.includes(bubbleId)) state.dismissedBubbleIds = [...state.dismissedBubbleIds, bubbleId];
    if (state.activeBubble?.id === bubbleId) state.activeBubble = null;
    emit();
  },
  setChatRouteMinimized(minimized: boolean) {
    state.isChatRouteMinimized = minimized;
    if (minimized) state.activeBubble = null;
    emit();
  },
  openAlertsModal() {
    state.isAlertsModalOpen = true;
    emit();
  },
  closeAlertsModal() {
    state.isAlertsModalOpen = false;
    emit();
  },
};

export function useAiWorkspaceActions() {
  return useMemo(() => actions, []);
}

/**
 * Bong bóng chủ động suy ra từ danh sách ghim dùng chung (patch v4.1).
 *
 * Chỉ hiện khi khung chat ĐÓNG và không ở trang tin nhắn. Không tự mở khung chat;
 * bấm × chỉ ẩn bong bóng cho đúng ID đó, lưu ý vẫn còn trên thanh ghim/modal.
 */
export function useProactiveBubble() {
  const alerts = useAiWorkspaceValue((state) => state.alerts);
  const dismissed = useAiWorkspaceValue((state) => state.dismissedBubbleIds);
  const mode = useAiWorkspaceValue((state) => state.mode);
  const minimized = useAiWorkspaceValue((state) => state.isChatRouteMinimized);
  const activeBubble = useAiWorkspaceValue((state) => state.activeBubble);
  const derived = useMemo(() => deriveProactiveBubble(alerts, dismissed), [alerts, dismissed]);
  const bubble = activeBubble ?? (mode === "closed" && !minimized ? derived : null);
  const unresolvedCount = useMemo(() => alerts.filter((a) => a.status === "UNRESOLVED").length, [alerts]);
  return { bubble, unresolvedCount, suppressed: mode !== "closed" || minimized };
}

/** Đọc danh sách lưu ý của một buổi phỏng vấn và đồng bộ vào store. */
export function useInterviewAlerts(requestId: string | null, options: { sync?: boolean; enabled?: boolean } = {}) {
  const { sync = false, enabled = true } = options;
  const [data, setData] = useState<AlertsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const setAlerts = useCallback((alerts: AiSessionAlert[]) => actions.setAlerts(alerts), []);
  const reload = useCallback(
    async (token?: { cancelled: boolean }) => {
      if (!requestId || !enabled) return;
      actions.open(requestId);
      setLoading(true);
      setError("");
      try {
        const result = await api<AlertsResponse>(
          `/ai/interviews/${encodeURIComponent(requestId)}/alerts?sync=${sync ? "1" : "0"}`,
        );
        if (token?.cancelled) return;
        setData(result);
        setAlerts(result.items);
      } catch (reason) {
        if (!token?.cancelled) setError(reason instanceof Error ? reason.message : "Không đọc được lưu ý.");
      } finally {
        if (!token?.cancelled) setLoading(false);
      }
    },
    [requestId, sync, enabled, setAlerts],
  );
  useEffect(() => {
    const token = { cancelled: false };
    void reload(token);
    return () => {
      token.cancelled = true;
    };
  }, [reload]);
  return { data, loading, error, reload };
}

/** Đánh dấu khắc phục/giải trình hoặc mở lại lưu ý; trả danh sách đã cập nhật. */
export async function resolveInterviewAlert(
  requestId: string,
  alertId: string,
  status: "RESOLVED" | "EXPLAINED",
  note?: string,
) {
  return api<{ ok: boolean; nextLatestUnresolved: AiSessionAlert | null; unresolvedCount: number }>(
    `/ai/interviews/${encodeURIComponent(requestId)}/alerts/${encodeURIComponent(alertId)}/resolve`,
    "PATCH",
    { status, ...(note ? { note } : {}) },
  );
}

export async function reopenInterviewAlert(requestId: string, alertId: string) {
  return api<{ ok: boolean }>(
    `/ai/interviews/${encodeURIComponent(requestId)}/alerts/${encodeURIComponent(alertId)}/reopen`,
    "POST",
  );
}
