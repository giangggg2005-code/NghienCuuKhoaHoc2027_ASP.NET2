import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mailConfig,
  mailError,
  deliverableEmail,
} from "../src/notifications/config.js";
import {
  createMailTransport,
  acceptedRecipient,
} from "../src/notifications/transport.js";
import { renderMail } from "../src/notifications/template.js";
import {
  originInput,
  sealMailPassword,
  openMailPassword,
} from "../src/notifications/settings.js";
test("Gmail uses STARTTLS 587 with strict certificates and grouped app passwords normalize", () => {
  const c = mailConfig({
    SMTP_USER: "sender@gmail.com",
    SMTP_PASS: "abcd efgh ijkl mnop",
  });
  assert.equal(c.port, 587);
  assert.equal(c.secure, false);
  assert.equal(c.password, "abcdefghijklmnop");
  const t = createMailTransport(c);
  try {
    assert.equal(t.options.requireTLS, true);
    assert.equal(t.options.tls.rejectUnauthorized, true);
    assert.equal(t.options.tls.minVersion, "TLSv1.2");
  } finally {
    t.close();
  }
});
test("mail HTML escapes all user strings, provides plain text and refuses active action URLs", () => {
  const r = renderMail({
    subject: "Thông báo\r\n<script>alert(1)</script>",
    name: "<img src=x onerror=alert(1)>",
    senderName: "PD & UEF",
    url: "https://pd.example.org/project-design/sinh-vien/thong-bao",
    mode: "capture",
  });
  assert.ok(!r.html.includes("<script>"));
  assert.ok(!r.html.includes("<img"));
  assert.ok(r.html.includes("&lt;script&gt;"));
  assert.ok(r.html.includes("PD &amp; UEF"));
  assert.ok(r.text.includes("chưa chuyển tới hộp thư người nhận"));
  assert.ok(!r.subject.includes("\n"));
  assert.throws(() => renderMail({ subject: "x", url: "javascript:alert(1)" }));
});
test("SMTP errors are useful without echoing remote diagnostics or secrets", () => {
  const r = mailError({
    code: "EAUTH",
    responseCode: 535,
    message: "SMTP private password",
    response: "SMTP private password",
  });
  assert.equal(r.code, "EAUTH");
  assert.ok(r.message.includes("16 ký tự"));
  assert.ok(!JSON.stringify(r).includes("SMTP private password"));
  assert.equal(mailError({ code: "ECONNREFUSED" }).code, "ECONNREFUSED");
  assert.equal(mailError({ responseCode: 550 }).code, "RECIPIENT_REJECTED");
});
test("mail origins prohibit credentials and unsafe schemes; SMTP syntax does not pretend to verify inbox existence", () => {
  assert.equal(
    originInput.parse("http://127.0.0.1:5173/"),
    "http://127.0.0.1:5173",
  );
  assert.equal(
    originInput.parse("https://pd.example.org"),
    "https://pd.example.org",
  );
  for (const u of [
    "javascript:alert(1)",
    "http://outside.example.org",
    "https://user:secret@pd.example.org",
    "https://pd.example.org/sub",
    "https://pd.example.org/?token=x",
  ])
    assert.equal(originInput.safeParse(u).success, false);
  for (const e of ["a@example.invalid", "a@harbor.test", "a@example.com"])
    assert.equal(deliverableEmail(e), false);
  assert.equal(deliverableEmail("student@uef.edu.vn"), true);
  assert.equal(
    acceptedRecipient(
      { accepted: [], rejected: ["a@gmail.com"] },
      "a@gmail.com",
    ),
    false,
  );
  assert.equal(
    acceptedRecipient({ accepted: ["A@gmail.com"] }, "a@gmail.com"),
    true,
  );
});
test("saved Gmail credentials use independent authenticated encryption", () => {
  const secret = "q".repeat(40),
    password = "abcdefghijklmnop",
    c = sealMailPassword(password, secret);
  assert.ok(!c.includes(password));
  assert.equal(openMailPassword(c, secret), password);
  assert.notEqual(sealMailPassword(password, secret), c);
  assert.throws(() => openMailPassword(c, "x".repeat(40)));
});
