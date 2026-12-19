import { classAliases } from "../academics/class-aliases.js";
import { subjectRoutes } from "../academics/subjects.js";
import { groupActivities } from "../groups/activities.js";
import { overviewReportRoutes } from "./overview-reports.js";
import { inboxRoutes } from "../notifications/inbox.js";
import { submissionRoutes } from "../collaboration/submissions.js";
import { progressAlertRoutes } from "../collaboration/progress-alerts.js";
import { mailSettingsRoutes } from "../notifications/routes.js";
import { roleContext } from "../auth/role-context.js";
import { accountAdminRoutes } from "./accounts.js";
import { monitoringRoutes } from "./monitoring.js";
import { contributionAdjustmentRoutes } from "../academics/adjustments.js";
import { academicDashboardRoutes } from "../academics/dashboard.js";
import { expertExtraRoutes } from "../experts/video.js";
import { academicAdminRoutes } from "../academics/admin.js";
import { academicRoutes } from "../academics/routes.js";
import { topicRoutes } from "../academics/topics.js";
import { reportRoutes } from "../academics/reports.js";
import { gradeRoutes } from "../academics/grades.js";
import { Router } from "express";
import { chatBoardRoutes } from "../collaboration/chat-board.js";
import { groupProfileRoutes } from "../collaboration/group-profile.js";
import { chatRoutes } from "../collaboration/chat.js";
import { pollRoutes } from "../collaboration/polls.js";
import { workCenterRoutes } from "../collaboration/work-center.js";
import { taskRoutes } from "../collaboration/tasks.js";
import { expertProfileRoutes } from "../experts/profiles.js";
import { expertRequestRoutes } from "../experts/requests.js";
import { fileRoutes } from "../files/routes.js";
import { assistantRoutes } from "../ai/assistant.js";
import { surveyRoutes, publicSurveyRoutes } from "../surveys/routes.js";
import { groupRoutes } from "../groups/routes.js";
import { authRoutes } from "../auth/routes.js";
import { authenticated, csrf } from "../auth/session.js";

export function platformRouter(db, config) {
  const router = Router();
  router.use("/auth", authRoutes(db, config));
  router.use("/public-surveys", publicSurveyRoutes(db, config));
  router.get("/me", authenticated(db), (req, res) => res.json(req.user));
  router.use(
    authenticated(db),
    roleContext,
    csrf,
    classAliases,
    groupActivities(db),
  );
  router.use(subjectRoutes(db));
  router.use(
    mailSettingsRoutes(db),
    academicAdminRoutes(db),
    academicRoutes(db),
    topicRoutes(db),
    reportRoutes(db),
    gradeRoutes(db),
  );
  router.use(academicDashboardRoutes(db));
  router.use(overviewReportRoutes(db));
  router.use(contributionAdjustmentRoutes(db));
  router.use(groupRoutes(db));
  router.use(fileRoutes(db, config));
  router.use(surveyRoutes(db, config));
  router.use(expertExtraRoutes(db, config));
  router.use(expertProfileRoutes(db));
  router.use(expertRequestRoutes(db));
  router.use(chatBoardRoutes(db));
  router.use(groupProfileRoutes(db));
  router.use(chatRoutes(db));
  router.use(pollRoutes(db));
  router.use(taskRoutes(db));
  router.use(submissionRoutes(db));
  router.use(workCenterRoutes(db));
  router.use(progressAlertRoutes(db));
  router.use(inboxRoutes(db));
  router.use(accountAdminRoutes(db));
  router.use(monitoringRoutes(db));
  router.use(assistantRoutes(db, config));
  return router;
}
