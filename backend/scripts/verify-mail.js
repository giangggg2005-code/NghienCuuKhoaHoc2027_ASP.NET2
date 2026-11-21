import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { verifyMailSettings } from "../src/notifications/settings.js";
const c = readConfig(),
  db = await connectDatabase(c.database);
try {
  const result = await verifyMailSettings(db);
  console.log(JSON.stringify(result));
  if (!result.verified) process.exitCode = 1;
} finally {
  await db.close();
}
