import { z } from "zod";

const status = z.enum([
  "Assigned",
  "Accepted",
  "InProgress",
  "Rejected",
  "PendingReview",
  "Completed",
  "Cancelled",
]);
const timeZone = z
  .string()
  .min(1)
  .max(100)
  .refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }, "Múi giờ không hợp lệ.");
export const myTaskQuery = z.object({
  courseId: z.uuid().optional(),
  status: status.optional(),
  filter: z
    .enum(["all", "completed", "incomplete", "due-today"])
    .default("all"),
  timeZone: timeZone.default("Asia/Ho_Chi_Minh"),
});
export const calendarQuery = z
  .object({
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }),
  })
  .refine(({ start, end }) => {
    const duration = Date.parse(end) - Date.parse(start);
    return duration > 0 && duration <= 8 * 86400000;
  }, "Khoảng lịch phải lớn hơn 0 và không quá 8 ngày.");

// Find the next civil-date boundary, even when a zone skips/repeats midnight.
export function endOfLocalDay(now, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const today = formatter.format(now);
  let low = now.getTime();
  let high = low + 48 * 3600000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (formatter.format(new Date(middle)) === today) low = middle;
    else high = middle;
  }
  return new Date(high);
}

const myTaskOwnerScope =
  "EXISTS(SELECT 1 FROM dbo.project_groups sg JOIN dbo.enrollments se ON se.course_id=sg.course_id WHERE sg.id=t.group_id AND se.user_id=@userId AND se.role='student' AND se.active=1) AND a.user_id=@userId AND t.status<>'Draft'";
export const myTaskScope = myTaskOwnerScope + " AND m.active=1";
export const myTaskCourseScope =
  myTaskOwnerScope +
  " AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1)) AND EXISTS(SELECT 1 FROM dbo.courses sc WHERE sc.id=g.course_id AND sc.deleted_at IS NULL)";
export const myTaskFrom =
  " FROM dbo.tasks t JOIN dbo.task_assignees a ON a.task_id=t.id JOIN dbo.project_groups g ON g.id=t.group_id JOIN dbo.group_members m ON m.group_id=g.id AND m.user_id=@userId";
export const myTaskSelect =
  "SELECT t.id,t.group_id AS groupId,g.name AS groupName,t.title,t.description,t.status,t.priority,t.due_at AS dueAt,t.version,a.progress,a.accepted_at AS acceptedAt,a.submitted_at AS submittedAt,CASE WHEN t.due_at<@now AND t.status NOT IN ('Completed','Cancelled') THEN CAST(1 AS bit) ELSE CAST(0 AS bit) END AS overdue";
