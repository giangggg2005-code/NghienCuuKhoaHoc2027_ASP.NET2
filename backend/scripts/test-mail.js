import { parseArgs } from "node:util";
import { z } from "zod";
import { mailConfig, createMailTransport } from "../src/notifications/mail.js";
const { values } = parseArgs({
  options: {
    to: { type: "string", multiple: true },
    "allow-real": { type: "boolean", default: false },
  },
});
const recipients = z.array(z.email()).min(1).max(5).parse(values.to),
  config = mailConfig();
if (config.mode !== "capture" && !values["allow-real"])
  throw Error(
    "Real delivery requires explicit --allow-real and an authorized recipient",
  );
const transport = createMailTransport(config);
try {
  for (const to of recipients) {
    await transport.sendMail({
      from: config.from || "project-design@localhost.invalid",
      to,
      subject: "Project Design · Kiểm thử thông báo",
      text:
        "Đây là thư kiểm thử luồng thông báo Project Design theo yêu cầu chủ dự án. Không chứa mật khẩu hoặc dữ liệu học vụ.\n\n" +
        new URL("/project-design/cong-khai/dang-nhap", config.publicOrigin)
          .href,
    });
    console.log(
      JSON.stringify({
        mode: config.mode,
        accepted: to,
        actualInboxVerified: false,
      }),
    );
  }
} finally {
  transport.close?.();
}
