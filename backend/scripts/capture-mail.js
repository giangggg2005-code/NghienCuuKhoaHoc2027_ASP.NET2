import { createServer } from "node:net";
import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
const port = Number(process.env.SMTP_CAPTURE_PORT || 1025),
  directory = resolve("storage/mail-capture");
if (process.env.NODE_ENV === "production")
  throw Error("Local SMTP capture is not a production service");
await mkdir(directory, { recursive: true });
const server = createServer((socket) => {
  let pending = "",
    data = false,
    message = [];
  socket.setEncoding("utf8");
  socket.setTimeout(60000, () => socket.destroy());
  socket.on("error", () => {});
  socket.write("220 localhost ProjectDesign capture\r\n");
  let queue = Promise.resolve();
  socket.on("data", (chunk) => {
    pending += chunk;
    if (pending.length > 2000000) {
      socket.destroy();
      return;
    }
    let i;
    while ((i = pending.indexOf("\r\n")) >= 0) {
      const line = pending.slice(0, i);
      pending = pending.slice(i + 2);
      queue = queue
        .then(async () => {
          if (data) {
            if (line === ".") {
              data = false;
              await writeFile(
                resolve(directory, randomUUID() + ".eml"),
                message.join("\r\n") + "\r\n",
                { flag: "wx", mode: 0o600 },
              );
              message = [];
              socket.write("250 Message captured locally\r\n");
            } else {
              message.push(line.replace(/^\.\./, "."));
              if (message.length > 20000) socket.destroy();
            }
            return;
          }
          if (/^EHLO/i.test(line))
            socket.write("250-localhost\r\n250 SIZE 2000000\r\n");
          else if (/^HELO|^MAIL FROM:|^RCPT TO:|^RSET|^NOOP/i.test(line))
            socket.write("250 OK\r\n");
          else if (/^DATA$/i.test(line)) {
            data = true;
            socket.write("354 End with dot\r\n");
          } else if (/^QUIT$/i.test(line)) {
            socket.end("221 Bye\r\n");
          } else socket.write("502 Command not supported\r\n");
        })
        .catch(() => socket.destroy());
    }
  });
});
server.listen(port, "127.0.0.1", () =>
  console.log("Local SMTP capture listening on 127.0.0.1:" + port),
);
server.on("error", (e) => {
  console.error("Capture SMTP failed: " + e.code);
  process.exitCode = 1;
});
process.on("SIGINT", () => server.close());
process.on("SIGTERM", () => server.close());
