import { Router } from "express";
import { z } from "zod";

// Only daily aggregate counts leave this endpoint. No survey answers or unpublished grades.
export function overviewReportRoutes(db) {
  const router = Router();
  router.get("/overview/reports", async (req, res) => {
    const { days } = z
      .object({ days: z.enum(["7", "30", "90"]).default("30") })
      .strict()
      .parse(req.query);
    const span = Number(days),
      asOf = new Date();
    // Calendar days in Asia/Ho_Chi_Minh, converted back to UTC for indexed date predicates.
    const today = new Date(asOf.getTime() + 7 * 3600000)
      .toISOString()
      .slice(0, 10);
    const end = new Date(Date.parse(today + "T00:00:00+07:00") + 86400000);
    const start = new Date(end.getTime() - span * 86400000),
      previousStart = new Date(start.getTime() - span * 86400000);
    const academicScope =
      "EXISTS(SELECT 1 FROM dbo.project_groups g JOIN dbo.courses c ON c.id=g.course_id WHERE g.id=x.group_id AND c.deleted_at IS NULL AND ((@teacher=1 AND EXISTS(SELECT 1 FROM dbo.enrollments e WHERE e.course_id=c.id AND e.user_id=@userId AND e.role='lecturer' AND e.active=1)) OR (@student=1 AND EXISTS(SELECT 1 FROM dbo.group_members m JOIN dbo.enrollments e ON e.course_id=m.course_id AND e.user_id=m.user_id AND e.role='student' AND e.active=1 WHERE m.group_id=g.id AND m.user_id=@userId AND (m.active=1 OR (g.status='Archived' AND m.course_end_member=1))))))";
    const role = req.user.activeRole ?? req.user.roles[0];
    const definitions =
      role === "admin"
        ? [
            {
              key: "accounts",
              label: "Tài khoản tạo mới",
              unit: "tài khoản",
              table: "users",
              date: "created_at",
              where: "1=1",
              path: "/lam-viec/quan-tri",
            },
            {
              key: "subjects",
              label: "Học phần tạo mới",
              unit: "học phần",
              table: "academic_subjects",
              date: "created_at",
              where: "x.deleted_at IS NULL",
              path: "/lam-viec/quan-tri-hoc-vu?tab=subjects",
            },
            {
              key: "courses",
              label: "Lớp học phần tạo mới",
              unit: "lớp học phần",
              table: "courses",
              date: "created_at",
              where: "x.deleted_at IS NULL",
              path: "/lam-viec/quan-tri-hoc-vu?tab=courses",
            },
          ]
        : role === "expert"
          ? [
              {
                key: "requests",
                label: "Yêu cầu gửi đến",
                unit: "yêu cầu",
                table: "evaluation_requests",
                date: "created_at",
                where: "x.expert_id=@userId AND x.status<>'Draft'",
                path: "/lam-viec/yeu-cau",
              },
              {
                key: "responses",
                label: "Phản hồi đã gửi",
                unit: "phản hồi",
                table: "evaluation_responses",
                date: "submitted_at",
                where:
                  "EXISTS(SELECT 1 FROM dbo.evaluation_requests r WHERE r.id=x.request_id AND r.expert_id=@userId AND r.status<>'Draft')",
                path: "/lam-viec/yeu-cau",
              },
            ]
          : [
              {
                key: "tasks",
                label:
                  role === "student"
                    ? "Nhiệm vụ được giao tạo mới"
                    : "Nhiệm vụ nhóm tạo mới",
                unit: "nhiệm vụ",
                table: "tasks",
                date: "created_at",
                where:
                  "x.status<>'Draft' AND " +
                  academicScope +
                  (role === "student"
                    ? " AND EXISTS(SELECT 1 FROM dbo.task_assignees a WHERE a.task_id=x.id AND a.user_id=@userId)"
                    : ""),
                path:
                  "/lam-viec/" + (role === "student" ? "nhiem-vu" : "hoc-vu"),
              },
              ...(role === "lecturer"
                ? [
                    {
                      key: "reports",
                      label: "Bản báo cáo đã nộp",
                      unit: "bản nộp",
                      table: "report_versions",
                      date: "submitted_at",
                      where: academicScope,
                      path: "/lam-viec/ho-so-du-an",
                    },
                  ]
                : [
                    {
                      key: "surveys",
                      label: "Khảo sát bạn tạo",
                      unit: "khảo sát",
                      table: "surveys",
                      date: "created_at",
                      where: "x.owner_id=@userId AND x.deleted_at IS NULL",
                      path: "/lam-viec/khao-sat",
                    },
                    {
                      key: "requests",
                      label: "Yêu cầu góp ý đã tạo và gửi",
                      unit: "yêu cầu",
                      table: "evaluation_requests",
                      date: "created_at",
                      where: "x.student_id=@userId AND x.status<>'Draft'",
                      path: "/lam-viec/yeu-cau",
                    },
                  ]),
            ];
    const params = {
      userId: req.user.id,
      teacher: role === "lecturer",
      student: role === "student",
      start,
      previousStart,
      end,
    };
    const series = await db.transaction(async (tx) => {
      const output = [];
      for (const def of definitions) {
        const rows = await db.rows(
          "SELECT CONVERT(char(10),DATEADD(hour,7,x." +
            def.date +
            "),23) AS day,COUNT(*) AS count FROM dbo." +
            def.table +
            " x WHERE " +
            def.where +
            " AND x." +
            def.date +
            ">=@previousStart AND x." +
            def.date +
            "<@end GROUP BY CONVERT(char(10),DATEADD(hour,7,x." +
            def.date +
            "),23)",
          params,
          tx,
        );
        const counts = new Map(rows.map((r) => [r.day, r.count]));
        const points = Array.from({ length: span }, (_, i) => {
          const day = new Date(start.getTime() + i * 86400000 + 7 * 3600000)
            .toISOString()
            .slice(0, 10);
          return { day, value: counts.get(day) ?? 0 };
        });
        const previous = rows
          .filter((r) => r.day < points[0].day)
          .reduce((s, r) => s + r.count, 0);
        output.push({
          key: def.key,
          label: def.label,
          unit: def.unit,
          path: def.path,
          points,
          total: points.reduce((s, p) => s + p.value, 0),
          previous,
        });
      }
      return output;
    });
    res.set("Cache-Control", "private, no-store").json({
      asOf: asOf.toISOString(),
      days: span,
      timezone: "Asia/Ho_Chi_Minh",
      from: start.toISOString(),
      to: end.toISOString(),
      series,
    });
  });
  return router;
}
