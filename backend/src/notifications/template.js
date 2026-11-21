export const escapeMail = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export function renderMail({
  subject,
  name,
  url,
  kind = "Notification",
  senderName = "Project Design UEF",
  mode = "smtp",
}) {
  const target = new URL(url);
  if (
    !["http:", "https:"].includes(target.protocol) ||
    target.username ||
    target.password
  )
    throw Error("Invalid application link");
  const title = String(subject)
      .replace(/[\r\n]+/g, " ")
      .slice(0, 200),
    recovery = kind === "PasswordRecovery",
    test = kind === "Test",
    greeting = "Xin chào " + (name || "bạn") + ",",
    lead = recovery
      ? "Bạn đã yêu cầu khôi phục tài khoản Project Design. Xác minh yêu cầu để tạo mật khẩu tạm thời."
      : test
        ? "Đây là thư kiểm thử kết nối gửi email của Project Design."
        : "Bạn có cập nhật mới trong hệ thống Project Design. Đăng nhập để xem nội dung theo quyền của bạn.",
    action = recovery ? "Xác minh đặt lại mật khẩu" : "Mở Project Design",
    note = recovery
      ? "Liên kết chỉ dùng một lần, có hiệu lực 30 phút. Nếu không yêu cầu, bạn có thể bỏ qua thư; mật khẩu chưa bị thay đổi."
      : "Để bảo vệ dữ liệu học tập, thư chỉ chứa thông báo và liên kết. Không gửi mật khẩu hoặc dữ liệu riêng bằng cách trả lời thư này.",
    capture =
      mode === "capture"
        ? "SMTP thử nghiệm: thư chỉ được lưu cục bộ, chưa được giao đến hộp thư thật."
        : "";
  const text = [
      title,
      greeting,
      lead,
      action + ": " + url,
      note,
      capture,
      senderName,
    ]
      .filter(Boolean)
      .join("\n\n"),
    H = escapeMail;
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f3f6fb;font-family:Arial,sans-serif;color:#182942"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:auto;background:#fff;border:1px solid #dfe6f0;border-radius:16px"><tr><td style="padding:22px;background:#174fbf;color:#fff;border-radius:16px 16px 0 0"><div style="font-size:14px">${H(senderName)}</div><h1 style="font-size:22px;line-height:1.4;margin:10px 0 0">${H(title)}</h1></td></tr><tr><td style="padding:24px;line-height:1.7"><p>${H(greeting)}</p><p>${H(lead)}</p><p style="margin:26px 0"><a href="${H(url)}" style="display:inline-block;background:#174fbf;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">${H(action)}</a></p><p style="font-size:13px;color:#586a82">${H(note)}</p>${capture ? `<p style="font-size:13px;color:#765000">${H(capture)}</p>` : ""}<p style="font-size:12px;color:#586a82;word-break:break-all">Nếu nút không mở được, sao chép liên kết:<br>${H(url)}</p></td></tr><tr><td style="padding:16px 24px;border-top:1px solid #e5ebf3;font-size:12px;color:#586a82">${H(senderName)} · Hỗ trợ học phần Project Design</td></tr></table></td></tr></table></body></html>`;
  return { subject: title, text, html };
}
