import { z } from "zod";
import { ensure } from "../lib/errors.js";

export const ACTIVITY_KEYS = [
  "chat",
  "polls",
  "leaderElection",
  "topics",
  "tasks",
  "reports",
  "surveys",
  "expert",
];

export const activityInput = z
  .object(Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, z.boolean()])))
  .strict();

export const defaults = () =>
  Object.fromEntries(ACTIVITY_KEYS.map((key) => [key, true]));

export function parseActivities() {
  // Mọi nhóm có cùng bộ chức năng. activities_json chỉ còn để tương thích dữ
  // liệu đã tạo trước khi bỏ phân loại nhóm.
  return defaults();
}

export function requireActivity(group, key, { write = false } = {}) {
  if (write && key !== "chat")
    ensure(
      group.status === "Active",
      409,
      "GROUP_NOT_APPROVED",
      "Hoạt động được mở sau khi giảng viên duyệt thành lập nhóm.",
    );
}

export function validateConfiguration(min, max) {
  ensure(
    min == null || max == null || min <= max,
    422,
    "GROUP_CAPACITY",
    "Sĩ số tối thiểu không được vượt sĩ số tối đa.",
  );
}

export async function groupSize(db, group, tx) {
  return (
    await db.one(
      "SELECT COUNT(*) AS n FROM dbo.group_members m WHERE m.group_id=@id AND m.active=1",
      { id: group.id },
      tx,
    )
  ).n;
}

export async function checkMemberAddition(db, group, userId, tx) {
  const existing = await db.one(
    "SELECT user_id FROM dbo.group_members WHERE group_id=@id AND user_id=@user AND active=1",
    { id: group.id, user: userId },
    tx,
  );
  ensure(
    !existing,
    409,
    "ALREADY_IN_GROUP",
    "Người này đã là thành viên của nhóm.",
  );
  const size = await groupSize(db, group, tx);
  ensure(
    group.maxMembers == null || size < group.maxMembers,
    409,
    "GROUP_CAPACITY",
    "Nhóm đã đạt sĩ số tối đa.",
  );
}
