import { z } from "zod";
import { groupAccess } from "./access.js";
import { requireActivity } from "./configuration.js";
import { ensure } from "../lib/errors.js";
export function groupActivities(db) {
  return async (req, res, next) => {
    try {
      const path = req.path;
      let id,
        key,
        formal = false,
        memberOnly = false;
      let m = path.match(/^\/(?:academic\/)?groups\/([^/]+)\/([^/]+)/);
      if (m) {
        id = m[1];
        const part = m[2];
        if (
          [
            "messages",
            "chat-settings",
            "chat-preferences",
            "chat-board",
            "chat-notes",
            "chat-resources",
          ].includes(part)
        ) {
          key = "chat";
          memberOnly = true;
        } else if (["polls", "poll-assistant"].includes(part)) {
          key = "polls";
          memberOnly = true;
        } else
          key = {
            tasks: "tasks",
            plan: "tasks",
            reports: "reports",
            topic: "topics",
            grades: "reports",
            contributions: "reports",
            opinions: "opinions",
          }[part];
        formal = ["grades", "contributions"].includes(part);
      }
      const tables = { tasks: "tasks", polls: "polls" };
      m = path.match(/^\/(tasks|polls)\/([^/]+)/);
      if (m) {
        const r = await db.one(
          "SELECT group_id, " +
            (m[1] === "polls" ? "kind" : "NULL AS kind") +
            " FROM dbo." +
            tables[m[1]] +
            " WHERE id=@id",
          { id: z.uuid().parse(m[2]) },
        );
        id = r?.group_id;
        key = m[1];
        memberOnly = m[1] === "polls";
      }
      m = path.match(
        /^\/(submissions|submission-drafts)\/(task|report)\/([^/]+)/,
      );
      if (m) {
        const r = await db.one(
          "SELECT group_id FROM dbo." +
            (m[2] === "task" ? "tasks" : "group_milestones") +
            " WHERE id=@id",
          { id: z.uuid().parse(m[3]) },
        );
        id = r?.group_id;
        key = m[2] === "task" ? "tasks" : "reports";
      }
      if (
        ["/surveys", "/evaluation-requests"].includes(path) &&
        req.method === "POST" &&
        req.body?.groupId
      ) {
        id = req.body.groupId;
        key = path === "/surveys" ? "surveys" : "expert";
      }
      if (id && key) {
        const g = await groupAccess(db, req.user, z.uuid().parse(id), {
          memberOnly,
        });
        if (key === "opinions")
          ensure(
            g.activities.surveys || g.activities.expert,
            403,
            "ACTIVITY_DISABLED",
            "Nhóm chưa bật khảo sát hoặc góp ý chuyên gia.",
          );
        else
          requireActivity(g, key, {
            write: !formal && !["GET", "HEAD"].includes(req.method),
          });
        if (formal)
          ensure(
            g.status === "Active" || g.status === "Archived",
            409,
            "GROUP_NOT_APPROVED",
            "Chấm điểm và đóng góp học thuật áp dụng sau khi nhóm được duyệt.",
          );
      }
      next();
    } catch (e) {
      next(e);
    }
  };
}
