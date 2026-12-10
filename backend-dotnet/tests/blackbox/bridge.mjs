// Cầu kiểm thử: gọi bản .NET của các hàm mà kiểm thử tích hợp import trực tiếp từ backend Node
// (job hết hạn, nhắc việc, cảnh báo tiến độ, gửi thư, quyền tệp). Hàm JS truyền vào (callback, client giả)
// được máy chủ .NET gọi ngược về tiến trình kiểm thử qua một cổng loopback.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { AppError } from "../../../backend/src/lib/errors.js";

export const bridgeToken = randomBytes(32).toString("hex");
const callbacks = new Map();
let nextId = 1,
  listener;

function encode(value) {
  if (value === undefined) return { $t: "undefined" };
  if (value === null || typeof value !== "object") {
    if (typeof value === "function") {
      const id = nextId++;
      callbacks.set(id, value);
      return { $t: "fn", id };
    }
    return value;
  }
  if (value instanceof Date) return { $t: "date", v: value.toISOString() };
  if (Buffer.isBuffer(value)) return { $t: "buffer", v: value.toString("base64") };
  if (Array.isArray(value)) return value.map(encode);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encode(item)]));
}

function decode(value) {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(decode);
  if (value.$t === "undefined") return undefined;
  if (value.$t === "date") return new Date(value.v);
  if (value.$t === "buffer") return Buffer.from(value.v, "base64");
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decode(item)]));
}

async function callbackUrl() {
  if (!listener) {
    listener = createServer(async (req, res) => {
      let text = "";
      for await (const chunk of req) text += chunk;
      let reply;
      try {
        if (req.headers["x-pd-test-bridge"] !== bridgeToken) throw new Error("Forbidden");
        const { id, args } = JSON.parse(text);
        reply = { ok: true, result: encode(await callbacks.get(id)(...decode(args))) };
      } catch (error) {
        reply = {
          ok: false,
          error: { message: error?.message ?? String(error), code: error?.code, responseCode: error?.responseCode, name: error?.name },
        };
      }
      res.setHeader("Content-Type", "application/json").end(JSON.stringify(reply));
    });
    await new Promise((ready) => listener.listen(0, "127.0.0.1", ready));
    listener.unref();
  }
  return "http://127.0.0.1:" + listener.address().port + "/";
}

/** Gọi hàm đã đăng ký ở Platform/TestBridge.cs của máy chủ .NET đang chạy cho tệp kiểm thử này. */
export async function invoke(fn, args) {
  const base = globalThis.__pdDotnetBase;
  if (!base) throw new Error("Backend .NET chưa khởi động: gọi createApp(...).listen() trước.");
  const response = await fetch(base + "/__test/invoke", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-PD-Test-Bridge": bridgeToken },
    body: JSON.stringify({ fn, args: encode(args), callback: await callbackUrl() }),
  });
  if (!response.ok) throw new Error("Cầu kiểm thử .NET không sẵn sàng (HTTP " + response.status + ").");
  const reply = await response.json();
  if (reply.ok) return decode(reply.result);
  const e = reply.error ?? {};
  if (e.kind === "app") throw new AppError(e.status, e.code, e.message);
  if (e.kind === "callback") throw Object.assign(new Error(e.message), e.error);
  throw Object.assign(new Error(e.message ?? "Lỗi cầu kiểm thử"), { kind: e.kind, number: e.number, type: e.type });
}
