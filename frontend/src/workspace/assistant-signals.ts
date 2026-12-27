export const ASSISTANT_SIGNAL = "pd:assistant-video";
export interface AssistantSignal { id: string; title: string; body: string; }
export function notifyAssistantVideo(signal: AssistantSignal) {
  window.dispatchEvent(new CustomEvent<AssistantSignal>(ASSISTANT_SIGNAL, { detail: signal }));
}
