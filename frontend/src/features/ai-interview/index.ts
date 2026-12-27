export { AiCompanionAvatar } from "./AiCompanionAvatar";
export type { AiMascotMood } from "./AiCompanionAvatar";
export { AiCompanionProvider, useAiCompanion } from "./AiCompanionProvider";
export type { CompanionContext } from "./AiCompanionProvider";
export { InterviewAnalysis, SelectiveDiffViewer } from "./SelectiveDiffViewer";
export { InterviewStatusChip } from "./InterviewStatusChip";
export type { InterviewStatusChipProps } from "./InterviewStatusChip";
export { AiChatPanel, type ChatMessage } from "./AiChatPanel";
export { AiChatComposer } from "./AiChatComposer";
export { WordArtifactCard } from "./WordArtifactCard";
export { WordArtifactViewer, type ArtifactView } from "./WordArtifactViewer";
export { EmptyArtifactCanvas } from "./EmptyArtifactCanvas";
export { PinnedAlertBar } from "./PinnedAlertBar";
export { PinnedAlertsModal } from "./PinnedAlertsModal";
export { ProactiveAlertBubble, ProactiveAlertFab } from "./ProactiveAlertBubble";
export type { ProactiveAlertBubbleProps } from "./ProactiveAlertBubble";
export {
  deriveProactiveBubble,
  readyBubble,
  bubbleAutoDismiss,
  clampBubbleText,
} from "./proactive-bubble";
export type { ProactiveBubblePayload, ProactiveBubbleTone, ProactiveBubbleVariant } from "./proactive-bubble";
export { FloatingAiDock } from "./FloatingAiDock";
export { InterviewWorkspace2Col } from "./InterviewWorkspace2Col";
export { AiDetailWorkspace } from "./AiDetailWorkspace";
export {
  useAiWorkspaceActions,
  useAiWorkspaceValue,
  useProactiveBubble,
  useInterviewAlerts,
  resolveInterviewAlert,
  reopenInterviewAlert,
} from "./useAiWorkspaceStore";
export type {
  AiSessionAlert,
  AiWorkspaceStoreState,
  AlertsResponse,
  GanttTaskNode,
  StudentHistoryEntry,
  WordArtifact,
} from "./types";
