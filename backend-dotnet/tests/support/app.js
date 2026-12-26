// Thay createApp() của backend Node: listen() khởi động backend ASP.NET Core trên cổng ngẫu nhiên.
// Mỗi tệp kiểm thử có một tiến trình riêng nên bộ giới hạn tần suất trong bộ nhớ được đặt lại như bản Node.
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bridgeToken } from "./bridge.js";

const assembly =
  process.env.PD_DOTNET_DLL ||
  fileURLToPath(new URL("../../src/ProjectDesign.Api/bin/Debug/net10.0/ProjectDesign.Api.dll", import.meta.url));

function environment(config, host, port, socketOrigins = []) {
  return {
    ...process.env,
    PD_ENV_FILE: "",
    PORT: String(port),
    HOST: host || "127.0.0.1",
    NODE_ENV: config.production ? "production" : "development",
    TRUST_PROXY: config.trustProxy === "loopback" ? "loopback" : "",
    // attachRealtime() của Node nhận danh sách origin riêng cho Socket.IO; .NET dùng chung một danh sách.
    CORS_ALLOWED_ORIGINS: [...new Set([...(config.allowedOrigins ?? []), ...socketOrigins])].join(","),
    SMTP_MODE: config.mailMode === "capture" ? "capture" : "smtp",
    SESSION_SECRET: config.sessionSecret ?? "",
    SURVEY_HMAC_SECRET: config.surveySecret ?? "",
    DB_ENABLED: "true",
    DB_NAME: "ProjectDesign2027_Test",
    STORAGE_ROOT: config.storageRoot ?? "",
    WEBRTC_ICE_SERVERS: config.iceServers?.length ? JSON.stringify(config.iceServers) : "",
    PD_TEST_BRIDGE_TOKEN: bridgeToken,
  };
}

export function createApp(config) {
  return {
    locals: {},
    listen(port = 0, host = "127.0.0.1", callback) {
      if (!existsSync(assembly))
        throw new Error("Chưa build backend .NET: chạy dotnet build trong backend-dotnet trước.");
      const server = new EventEmitter();
      const helperMode = !!globalThis.__pdBridgeHelperStarting;
      let address = null,
        output = "",
        child = null,
        exited = false;
      server.listening = false;
      server.socketOrigins = [];
      // Khởi động ở lượt sau để attachRealtime(server, …) gọi ngay sau listen() kịp ghi origin Socket.IO.
      setImmediate(() => {
        child = spawn("dotnet", [assembly], {
          env: environment(config, host, port, server.socketOrigins),
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true,
        });
        child.stdout.setEncoding("utf8").on("data", (chunk) => {
          output += chunk;
          const match = /Project Design API: http:\/\/([^:\s]+):(\d+)/.exec(output);
          if (match && !server.listening) {
            address = { address: match[1], family: "IPv4", port: Number(match[2]) };
            server.listening = true;
            // Tiến trình phụ của bridge.js (nếu có) không ghi đè địa chỉ của app thật.
            if (!helperMode) {
              globalThis.__pdDotnetBase = "http://127.0.0.1:" + address.port;
              globalThis.__pdBridgeHelperClose?.();
            }
            callback?.();
            server.emit("listening");
          }
        });
        child.stderr.setEncoding("utf8").on("data", (chunk) => {
          if (process.env.PD_DOTNET_LOG === "true") process.stderr.write("[dotnet] " + chunk);
        });
        child.once("exit", (code) => {
          exited = true;
          const started = server.listening;
          if (!helperMode && address && globalThis.__pdDotnetBase === "http://127.0.0.1:" + address.port)
            globalThis.__pdDotnetBase = undefined;
          server.listening = false;
          if (!started) server.emit("error", new Error("Backend .NET dừng khi khởi động (mã " + code + "): " + output));
          server.emit("close");
        });
      });
      server.address = () => address;
      server.close = (done) => {
        if (!child || exited) return done?.();
        child.once("exit", () => done?.());
        child.kill();
      };
      process.once("exit", () => child?.kill());
      return server;
    },
  };
}
