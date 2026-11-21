import { parseArgs } from "node:util";
import { z } from "zod";
import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { mailConfig } from "../src/notifications/config.js";
import {
  resolveMailConfig,
  sendTestMail,
} from "../src/notifications/settings.js";
const { values } = parseArgs({
    options: {
      to: { type: "string", multiple: true },
      "allow-real": { type: "boolean", default: false },
      capture: { type: "boolean", default: false },
    },
  }),
  recipients = z.array(z.email()).min(1).max(5).parse(values.to),
  c = readConfig(),
  db = await connectDatabase(c.database);
try {
  const settings = values.capture
    ? { ...mailConfig(), mode: "capture" }
    : await resolveMailConfig(db);
  if (settings.mode !== "capture" && !values["allow-real"])
    throw Error(
      "Real delivery requires explicit --allow-real and an authorized recipient",
    );
  for (const to of recipients) {
    const r = await sendTestMail(db, to, { config: settings });
    console.log(
      JSON.stringify({
        mode: r.mode,
        to: r.to,
        sent: r.sent,
        message: r.message,
        actualInboxVerified: false,
      }),
    );
    if (!r.sent) process.exitCode = 1;
  }
} finally {
  await db.close();
}
