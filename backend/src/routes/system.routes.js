import { Router } from "express";

export const systemRouter = Router();
systemRouter.get("/status", (_req, res) => {
  res.json({
    service: "ProjectDesign.Api",
    stage: "foundation",
    authenticationConfigured: false,
    databaseConfigured: false
  });
});
