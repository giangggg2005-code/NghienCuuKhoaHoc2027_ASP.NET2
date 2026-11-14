import { Router } from "express";
export const systemRouter = Router();
systemRouter.get("/status", (req, res) =>
  res.json({
    service: "ProjectDesign.Api",
    stage: req.app.locals.database ? "enhancement" : "foundation",
    authenticationConfigured: Boolean(req.app.locals.database),
    databaseConfigured: Boolean(req.app.locals.database),
  }),
);
