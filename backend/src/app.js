import express from "express";
import { systemRouter } from "./routes/system.routes.js";
import { errorHandler, sendProblem } from "./middleware/problem-details.js";
import { corsPolicy } from "./middleware/cors-policy.js";
import { requestContext } from "./middleware/request-context.js";
import { makeSession } from "./auth/session.js";
import { platformRouter } from "./platform/router.js";

export function createApp(config = {}) {
  const { allowedOrigins = [], database: db } = config;
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy || false);
  app.locals.database = db ?? null;
  app.use(requestContext);
  app.use(corsPolicy(allowedOrigins, Boolean(db)));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_req, res) => res.type("text/plain").send("Healthy"));
  app.use("/api/v1/system", systemRouter);
  if (db) {
    const sessionMiddleware = makeSession(db, config);
    app.locals.sessionMiddleware = sessionMiddleware;
    app.use("/api/v1", sessionMiddleware, platformRouter(db, config));
  }
  app.use((req, res) => sendProblem(req, res, 404, "Not Found"));
  app.use(errorHandler);
  return app;
}
