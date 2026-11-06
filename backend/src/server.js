import { createApp } from "./app.js";
import { readConfig } from "./config.js";

const config = readConfig();
const server = createApp(config).listen(config.port, config.host, () => {
  console.log("Project Design API: http://" + config.host + ":" + server.address().port);
});
server.on("error", (error) => {
  console.error("Backend could not start:", error.code || "UNKNOWN");
  process.exitCode = 1;
});

function shutdown() {
  server.close((error) => { process.exitCode = error ? 1 : 0; });
  setTimeout(() => { server.closeAllConnections(); }, 5000).unref();
}
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
