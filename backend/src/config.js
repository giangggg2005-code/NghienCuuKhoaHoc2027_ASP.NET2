export function readConfig(env = process.env) {
  const port = Number(env.PORT ?? 5080);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }
  const origins = env.CORS_ALLOWED_ORIGINS;
  return {
    port,
    host: env.HOST || "127.0.0.1",
    allowedOrigins: origins === undefined
      ? (env.NODE_ENV === "production" ? [] : ["http://127.0.0.1:5173", "http://localhost:5173"])
      : origins.split(",").map((origin) => origin.trim()).filter(Boolean)
  };
}
