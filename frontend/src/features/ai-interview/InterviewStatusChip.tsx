import { Chip } from "../../ui/Basics";
import {
  INTERVIEW_SESSION_META,
  INTERVIEW_VERIFY_META,
  type InterviewSessionState,
  type InterviewVerifyGrade
} from "../../domain/status";

export type InterviewStatusChipProps =
  | { kind: "verify"; value: InterviewVerifyGrade }
  | { kind: "session"; value: InterviewSessionState };

/** Chip trạng thái kiểm định/biên bản phỏng vấn, có vai trò trạng thái cho trình đọc màn hình. */
export function InterviewStatusChip(props: InterviewStatusChipProps) {
  const meta =
    props.kind === "verify"
      ? INTERVIEW_VERIFY_META[props.value]
      : INTERVIEW_SESSION_META[props.value];
  return (
    <span role="status">
      <Chip tone={meta.tone}>{meta.label}</Chip>
    </span>
  );
}
