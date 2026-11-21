import { sampleMailAllowed } from "../notifications/policy.js";
import { notificationUrl } from "./navigation.js";
import { isDemoEmail } from "./demo-identity.js";
import { randomUUID } from "node:crypto";
export async function getUser(db, id, tx) {
  const row = await db.one(
    "SELECT u.id,u.display_name AS name,u.email,u.active,u.is_sample AS isSample,u.must_change_password AS mustChangePassword,u.credential_version AS credentialVersion,p.avatar_id AS avatarId FROM dbo.users u LEFT JOIN dbo.user_profiles p ON p.user_id=u.id WHERE u.id=@id",
    { id },
    tx,
  );
  if (!row || !row.active) return null;
  const roles = (
    await db.rows(
      "SELECT role FROM dbo.user_roles WHERE user_id=@id",
      { id },
      tx,
    )
  ).map((r) => r.role);
  return {
    ...row,
    isDemo: Boolean(row.isSample) || isDemoEmail(row.email),
    isSample: undefined,
    active: undefined,
    roles,
    initials: row.name
      .replace(/^Mẫu\s*[·:-]\s*/u, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((v) => [...v][0])
      .join("")
      .toUpperCase(),
    groupId: null,
    courseCode: null,
    isGroupLeader: false,
  };
}
export async function audit(db, tx, actor, action, type, id, detail = {}) {
  await db.exec(
    "INSERT dbo.audit_logs(actor_id,action,resource_type,resource_id,detail_json) VALUES(@actor,@action,@type,@id,@detail)",
    {
      actor: actor ?? null,
      action,
      type,
      id: String(id ?? ""),
      detail: JSON.stringify(detail),
    },
    tx,
  );
}
export async function notify(db, tx, userId, kind, title, path, roleHint) {
  path = await notificationUrl(db, userId, path, kind, tx, undefined, roleHint);
  title = String(title).slice(0, 200);
  await db.exec(
    "INSERT dbo.notifications(id,user_id,kind,title,resource_path) VALUES(@id,@userId,@kind,@title,@path)",
    { id: randomUUID(), userId, kind, title, path },
    tx,
  );
  const recipient = await db.one(
    "SELECT email,is_sample FROM dbo.users WHERE id=@id",
    { id: userId },
    tx,
  );
  if (
    (recipient?.is_sample || isDemoEmail(recipient?.email)) &&
    !(await sampleMailAllowed(db, recipient.email, tx))
  )
    return;
  await db.exec(
    "INSERT dbo.email_outbox(id,user_id,subject,resource_path) VALUES(@id,@userId,@title,@path)",
    { id: randomUUID(), userId, title: title.slice(0, 200), path },
    tx,
  );
}
export function paging(query) {
  const page = Math.max(1, Math.min(1000000, Number(query.page) || 1));
  const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 20));
  return {
    page: Math.floor(page),
    pageSize: Math.floor(pageSize),
    offset: (Math.floor(page) - 1) * Math.floor(pageSize),
  };
}
export const like = (value) =>
  "%" +
  String(value ?? "")
    .slice(0, 200)
    .replace(/[\[%_]/g, (c) => "[" + c + "]") +
  "%";
