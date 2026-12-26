export function readConfig(env = process.env) {
  const port = Number(env.PORT ?? 5080);
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw new Error("PORT must be an integer between 0 and 65535.");
  const origins = env.CORS_ALLOWED_ORIGINS;
  const enabled = env.DB_ENABLED === "true";
  if (enabled && (env.SESSION_SECRET ?? "").length < 32)
    throw new Error(
      "SESSION_SECRET must be configured before enabling the database.",
    );
  if (enabled && (env.SURVEY_HMAC_SECRET ?? "").length < 32)
    throw new Error(
      "SURVEY_HMAC_SECRET must be configured before enabling the database.",
    );
  return {
    port,
    trustProxy: env.TRUST_PROXY === "loopback" ? "loopback" : false,
    host: env.HOST || "127.0.0.1",
    production: env.NODE_ENV === "production",
    allowedOrigins:
      origins === undefined
        ? env.NODE_ENV === "production"
          ? []
          : ["http://127.0.0.1:5173", "http://localhost:5173"]
        : origins
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean),
    mailMode:
      env.SMTP_MODE === "capture" && env.NODE_ENV !== "production"
        ? "capture"
        : "smtp",
    sessionSecret: env.SESSION_SECRET,
    surveySecret: env.SURVEY_HMAC_SECRET,
    database: {
      enabled,
      server: env.DB_SERVER || "localhost",
      name: env.DB_NAME || "ProjectDesign2027_Dev",
      auth: env.DB_AUTH || "windows",
      driver: env.DB_ODBC_DRIVER || "ODBC Driver 17 for SQL Server",
      trustCertificate:
        env.DB_TRUST_CERTIFICATE === "true" ||
        (!enabled && env.NODE_ENV !== "production"),
      user: env.DB_USER,
      password: env.DB_PASSWORD,
    },
    storageRoot: env.STORAGE_ROOT,
    iceServers: env.WEBRTC_ICE_SERVERS
      ? JSON.parse(env.WEBRTC_ICE_SERVERS)
      : [],
  };
}
