import cors from "cors";

export function corsPolicy(allowedOrigins = [], credentials = false) {
  const origins = new Set(allowedOrigins);
  return cors({
    origin: (origin, callback) =>
      callback(null, Boolean(origin && origins.has(origin))),
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: [
      "Content-Type",
      "Accept",
      "X-CSRF-Token",
      "X-Project-Role",
      "Idempotency-Key",
      "If-Match",
    ],
    exposedHeaders: ["X-Request-Id"],
    credentials,
  });
}
