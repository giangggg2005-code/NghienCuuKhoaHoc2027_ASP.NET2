/** Explainable schedule baseline; no learned probabilities or academic scoring. */
export const PROGRESS_MODEL = "pd-schedule-baseline-1";
export const PROGRESS_POLICY = Object.freeze({
  minimumElapsed: 20,
  warningGap: 20,
  highGap: 40,
});
export function analyzeProgress(task, now = new Date()) {
  const timestamp = now instanceof Date ? now.getTime() : Date.parse(now),
    start = task.startsAt ? new Date(task.startsAt).getTime() : NaN,
    due = task.dueAt ? new Date(task.dueAt).getTime() : NaN,
    actual = task.progress == null ? NaN : Number(task.progress);
  const base = {
    model: PROGRESS_MODEL,
    assessedAt: Number.isFinite(timestamp)
      ? new Date(timestamp).toISOString()
      : null,
    requiresReview: true,
  };
  if (
    ![timestamp, start, due, actual].every(Number.isFinite) ||
    actual < 0 ||
    actual > 100 ||
    due <= start
  )
    return {
      ...base,
      state: "insufficient",
      level: null,
      reason:
        "Cần ngày bắt đầu, hạn chót hợp lệ và tiến độ được cập nhật để đối chiếu kế hoạch.",
    };
  if (
    ["Draft", "PendingReview", "Completed", "Cancelled"].includes(
      task.status,
    ) ||
    task.submittedAt
  )
    return {
      ...base,
      state: "inactive",
      level: null,
      reason: "Nhiệm vụ chưa phát hành, đã nộp hoặc đã kết thúc.",
    };
  if (timestamp >= due)
    return {
      ...base,
      state: "overdue",
      level: null,
      reason:
        "Đã tới hạn chót; theo dõi tại mục nhiệm vụ đến hạn hoặc quá hạn.",
    };
  if (timestamp <= start)
    return {
      ...base,
      state: "not-started",
      level: null,
      reason: "Chưa tới thời gian bắt đầu theo kế hoạch.",
    };
  const expectedRaw = Math.min(
      100,
      Math.max(0, ((timestamp - start) / (due - start)) * 100),
    ),
    gapRaw = Math.max(0, expectedRaw - actual),
    expected = Math.round(expectedRaw * 10) / 10,
    gap = Math.round(gapRaw * 10) / 10,
    level =
      expectedRaw >= PROGRESS_POLICY.minimumElapsed &&
      gapRaw >= PROGRESS_POLICY.warningGap
        ? gapRaw >= PROGRESS_POLICY.highGap
          ? "high"
          : "warning"
        : null;
  const remainingHours = Math.round(((due - timestamp) / 3600000) * 10) / 10;
  return {
    ...base,
    state: level ? "behind" : "on-track",
    level,
    expected,
    actual,
    gap,
    remainingHours,
    reason: level
      ? `Tiến độ đã cập nhật ${actual}%, mốc tham chiếu hiện tại ${expected}%; thấp hơn ${gap} điểm phần trăm.`
      : "Tiến độ đã cập nhật chưa chênh lệch đáng kể so với mốc tham chiếu.",
    recommendation: level
      ? task.acceptedAt
        ? "Rà soát phần việc còn lại, cập nhật tiến độ và trao đổi với trưởng nhóm để điều chỉnh cách thực hiện."
        : "Tiếp nhận nhiệm vụ, xác nhận phần việc và trao đổi với trưởng nhóm về kế hoạch thực hiện."
      : "Tiếp tục cập nhật tiến độ khi hoàn thành phần việc.",
  };
}
