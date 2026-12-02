import { randomUUID } from "node:crypto";

/**
 * Creates a server-owned request id before any router runs.
 * Client supplied ids are intentionally ignored to keep logs trustworthy.
 */
export function requestContext(_req, res, next) {
  const traceId = randomUUID();
  res.locals.traceId = traceId;
  res.setHeader("X-Request-Id", traceId);
  next();
}
