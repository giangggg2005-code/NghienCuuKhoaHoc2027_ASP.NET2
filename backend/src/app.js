import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { systemRouter } from "./routes/system.routes.js";
import { errorHandler, sendProblem } from "./middleware/problem-details.js";

export function createApp({ allowedOrigins = [] } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.locals.traceId = randomUUID();
    next();
  });
  app.use(cors({
    origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigins.includes(origin))),
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Accept"],
    credentials: false
  }));
  app.use(express.json({ limit: "1mb" }));
  app.get("/health", (_req, res) => res.type("text/plain").send("Healthy"));
  app.use("/api/v1/system", systemRouter);
  app.use((req, res) => sendProblem(req, res, 404, "Not Found"));
  app.use(errorHandler);
  return app;
}
