import { parseArgs } from "node:util";
import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { mailConfig } from "../src/notifications/config.js";
import {
  settingsInput,
  saveMailSettings,
} from "../src/notifications/settings.js";
const { values } = parseArgs({
    options: {
      stdin: { type: "boolean", default: false },
      enabled: { type: "boolean", default: false },
    },
  }),
  c = readConfig();
if (
  !["ProjectDesign2027_Dev", "ProjectDesign2027_Test"].includes(
    c.database.name,
  ) ||
  c.production
)
  throw Error(
    "Use the authenticated settings page outside the approved local database",
  );
let input = {};
if (values.stdin) {
  let raw = "";
  for await (const chunk of process.stdin) {
    raw += chunk;
    if (raw.length > 16384) throw Error("Configuration input too large");
  }
  input = JSON.parse(raw);
}
const env = mailConfig(),
  db = await connectDatabase(c.database);
try {
  const current = await db.one(
      "SELECT version,sender_name,public_origin,sample_recipients_json FROM dbo.mail_settings WHERE id=1",
    ),
    p = settingsInput.parse({
      mode: "smtp",
      enabled: values.enabled,
      user: input.user ?? env.user,
      appPassword: input.appPassword ?? env.password,
      senderName:
        input.senderName ?? current?.sender_name ?? "Project Design UEF",
      publicOrigin:
        input.publicOrigin ?? current?.public_origin ?? env.publicOrigin,
      sampleRecipients:
        input.sampleRecipients ??
        (current ? JSON.parse(current.sample_recipients_json) : []),
      version: current?.version ?? 0,
      administratorPassword: "local",
    });
  const result = await saveMailSettings(db, p, {
    local: true,
    secret: c.sessionSecret,
  });
  console.log(
    JSON.stringify({
      mode: result.mode,
      user: result.user,
      hasPassword: result.hasPassword,
      enabled: result.enabled,
      version: result.version,
      secretStoredEncrypted: true,
    }),
  );
} finally {
  await db.close();
}
