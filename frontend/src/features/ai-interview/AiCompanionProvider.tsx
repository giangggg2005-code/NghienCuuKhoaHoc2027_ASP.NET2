import { createContext, useContext, useState, type ReactNode } from "react";

export interface CompanionContext {
  scope?: "general" | "report" | "interview" | "task";
  reportId?: string;
  requestId?: string;
  taskId?: string;
  groupId?: string;
  content?: string;
}
interface CompanionState {
  context: CompanionContext;
  setContext: (context: CompanionContext) => void;
  question: { text: string; nonce: number } | null;
  ask: (text: string) => void;
}
const Companion = createContext<CompanionState | null>(null);
/** Chỉ giữ bản nháp trong bộ nhớ phiên, tự xoá khi đổi tài khoản/vai trò. */
export function AiCompanionProvider({ children }: { children: ReactNode }) {
  const [context, setContext] = useState<CompanionContext>({});
  const [question, setQuestion] = useState<CompanionState["question"]>(null);
  return <Companion.Provider value={{ context, setContext, question, ask: text => setQuestion({ text, nonce: Date.now() }) }}>{children}</Companion.Provider>;
}
export function useAiCompanion() { return useContext(Companion); }
