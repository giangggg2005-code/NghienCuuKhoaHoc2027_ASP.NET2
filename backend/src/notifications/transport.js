import nodemailer from "nodemailer";
import { mailConfig } from "./config.js";
export function createMailTransport(config = mailConfig()) {
  if (config.mode === "capture") {
    if (
      process.env.NODE_ENV === "production" ||
      !Number.isInteger(config.capturePort) ||
      config.capturePort < 1 ||
      config.capturePort > 65535
    )
      throw Error("Invalid capture transport configuration");
    return nodemailer.createTransport({
      host: "127.0.0.1",
      port: config.capturePort,
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 5000,
      socketTimeout: 10000,
    });
  }
  if (!config.user || !config.password)
    throw Object.assign(Error("Missing mail configuration"), {
      code: "MAIL_NOT_CONFIGURED",
    });
  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.password },
    connectionTimeout: 10000,
    socketTimeout: 15000,
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
  });
}
export function acceptedRecipient(info, to) {
  return (
    Array.isArray(info?.accepted) &&
    info.accepted.some(
      (a) => String(a).trim().toLowerCase() === to.toLowerCase(),
    )
  );
}
