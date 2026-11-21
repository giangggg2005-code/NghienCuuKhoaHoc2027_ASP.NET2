export function mailConfig(env = process.env) {
  return {
    mode: env.SMTP_MODE === "capture" ? "capture" : "smtp",
    enabled: env.SMTP_ENABLED !== "false",
    capturePort: Number(env.SMTP_CAPTURE_PORT || 1025),
    tokenSecret: env.SESSION_SECRET,
    host: env.SMTP_HOST || "smtp.gmail.com",
    port: Number(env.SMTP_PORT || 587),
    secure: (env.SMTP_PORT || "587") === "465",
    user: env.SMTP_USER || "",
    password: (env.SMTP_PASS || "").replace(/\s/g, ""),
    from: env.SMTP_FROM || env.SMTP_USER || "",
    senderName: env.SMTP_SENDER_NAME || "Project Design UEF",
    publicOrigin: env.APP_PUBLIC_URL || "http://127.0.0.1:5173",
    sampleRecipients: [],
    version: 0,
  };
}
export const mailReady = (c) =>
  c.mode === "capture" || Boolean(c.user && c.password);
export function deliverableEmail(email) {
  const domain = String(email).trim().toLowerCase().split("@")[1] || "";
  return (
    !!domain &&
    domain.includes(".") &&
    !/\.(?:invalid|test|localhost)$/.test(domain) &&
    !["example.com", "example.org", "example.net", "localhost"].includes(domain)
  );
}
export function mailError(error) {
  const raw = error?.code || "SMTP_ERROR",
    responseCode = Number.isInteger(error?.responseCode)
      ? error.responseCode
      : null;
  let code, message;
  if (raw === "MAIL_NOT_CONFIGURED") {
    code = raw;
    message = "Chưa cấu hình Gmail gửi thư và mật khẩu ứng dụng.";
  } else if (raw === "EAUTH" || [534, 535].includes(responseCode)) {
    code = "EAUTH";
    message =
      "Gmail từ chối xác thực. Kiểm tra Gmail gửi và mật khẩu ứng dụng 16 ký tự; không dùng mật khẩu đăng nhập Google.";
  } else if (
    raw === "EENVELOPE" ||
    raw === "RECIPIENT_REJECTED" ||
    responseCode === 550
  ) {
    code = "RECIPIENT_REJECTED";
    message =
      "Máy chủ không chấp nhận địa chỉ nhận. Kiểm tra lại email tài khoản.";
  } else if (
    [
      "RECIPIENT_INACTIVE",
      "SAMPLE_RECIPIENT_BLOCKED",
      "INVALID_RECIPIENT",
    ].includes(raw)
  ) {
    code = raw;
    message =
      "Địa chỉ này chưa được phép nhận thư thật hoặc tài khoản không còn hoạt động.";
  } else if (raw === "RESET_EXPIRED") {
    code = raw;
    message =
      "Liên kết khôi phục đã hết hạn hoặc bị thay thế. Hãy yêu cầu liên kết mới.";
  } else if (
    [
      "ETIMEDOUT",
      "ECONNREFUSED",
      "ESOCKET",
      "EDNS",
      "ECONNRESET",
      "ENOTFOUND",
    ].includes(raw)
  ) {
    code = raw;
    message =
      "Không kết nối được máy chủ gửi thư. Kiểm tra mạng và cấu hình SMTP rồi thử lại.";
  } else if (
    [
      "CERT_HAS_EXPIRED",
      "DEPTH_ZERO_SELF_SIGNED_CERT",
      "ERR_TLS_CERT_ALTNAME_INVALID",
    ].includes(raw)
  ) {
    code = "SMTP_TLS";
    message = "Không xác minh được chứng chỉ máy chủ gửi thư.";
  } else {
    code = /^[A-Z_0-9]{1,60}$/.test(raw) ? raw : "SMTP_ERROR";
    message = "Chưa gửi được thư. Kiểm tra cấu hình hoặc thử lại sau.";
  }
  return { code, message, responseCode };
}
