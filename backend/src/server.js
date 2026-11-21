import { startMailer } from "./notifications/mail.js";
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { readConfig } from "./config.js";
import { connectDatabase } from "./db/database.js";
import { attachRealtime } from "./collaboration/realtime.js";
import { startScheduler } from "./jobs/scheduler.js";
const config = readConfig();
const database = config.database.enabled
  ? await connectDatabase(config.database)
  : null;
if (database) {
  const schema = await database.one(
    "SELECT OBJECT_ID(N'dbo.schema_migrations') AS id",
  );
  if (!schema?.id) {
    await database.close();
    throw new Error("Run database migrations before starting the application.");
  }
}
const app = createApp({ ...config, database }),
  server = createServer(app);
const realtime = database
  ? attachRealtime(server, app, database, config)
  : null;
const scheduler =
  database && config.database.name !== "ProjectDesign2027_Test"
    ? startScheduler(database, {
        onPollClosed: ({ id, groupId }) =>
          realtime?.events.group(groupId, "poll:changed", { id }),
      })
    : null;
const mailer =
  database && config.database.name !== "ProjectDesign2027_Test"
    ? startMailer(database)
    : null;
if (scheduler) await scheduler.ready;
server.listen(config.port, config.host, () =>
  console.log(
    "Project Design API: http://" + config.host + ":" + server.address().port,
  ),
);
server.on("error", (error) => {
  console.error("Backend could not start:", error.code || "UNKNOWN");
  process.exitCode = 1;
});
let stopping = false;
async function shutdown() {
  if (stopping) return;
  stopping = true;
  scheduler?.stop();
  mailer?.stop();
  if (realtime) await realtime.close();
  if (server.listening)
    server.close(async (error) => {
      if (database) await database.close();
      process.exitCode = error ? 1 : 0;
    });
  else {
    if (database) await database.close();
    process.exitCode = 0;
  }
  setTimeout(() => server.closeAllConnections(), 5000).unref();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
