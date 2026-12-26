// Cầu kiểm thử: gọi các hàm .NET (Platform/TestBridgeFunctions.cs) mà kiểm thử tích hợp cần dùng trực tiếp.
// Hàm JS truyền vào (callback, client thư giả, db.one giả) được máy chủ .NET gọi ngược về tiến trình kiểm thử
// qua một cổng loopback. Cầu chỉ bật khi có PD_TEST_BRIDGE_TOKEN và database ProjectDesign2027_Test.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { AppError } from "./errors.js";

export const bridgeToken = randomBytes(32).toString("hex");
const callbacks = new Map();
let nextId = 1,
  listener,
  listenerReady;

function encode(value) {
  if (value === undefined) return { $t: "undefined" };
  if (typeof value === "bigint") return { $t: "bigint", v: value.toString() };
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
  if (value.$t === "bigint") return BigInt(value.v);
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
    // Lời gọi song song phải chờ cùng một lần listen, nếu không address() còn null.
    listenerReady = new Promise((ready) => listener.listen(0, "127.0.0.1", ready));
    listener.unref();
  }
  await listenerReady;
  return "http://127.0.0.1:" + listener.address().port + "/";
}

// Bản Node gọi seedDemo… ngay trong tiến trình test, kể cả trước createApp().listen().
// Khi chưa có backend, bật một tiến trình .NET phụ trên DB Test; nó tắt khi app thật chạy hoặc sau 5 giây rảnh.
let helper = null,
  helperIdle = null;
async function helperBase() {
  if (!helper) {
    helper = (async () => {
      const [{ createApp }, { readConfig }] = await Promise.all([import("./app.js"), import("./config.js")]);
      globalThis.__pdBridgeHelperStarting = true;
      let server;
      try {
        server = createApp(readConfig()).listen(0, "127.0.0.1");
      } finally {
        globalThis.__pdBridgeHelperStarting = false;
      }
      await new Promise((ready, fail) => {
        server.once("listening", ready);
        server.once("error", fail);
      });
      return server;
    })();
    globalThis.__pdBridgeHelperClose = closeHelper;
  }
  const server = await helper;
  clearTimeout(helperIdle);
  return "http://127.0.0.1:" + server.address().port;
}
function closeHelper() {
  clearTimeout(helperIdle);
  const pending = helper;
  helper = null;
  pending?.then((server) => server.close(), () => {});
}

/** Gọi hàm đã đăng ký ở Platform/TestBridge.cs của máy chủ .NET đang chạy cho tệp kiểm thử này. */
export async function invoke(fn, args) {
  const viaHelper = !globalThis.__pdDotnetBase;
  const base = globalThis.__pdDotnetBase ?? (await helperBase());
  try {
    return await invokeAt(base, fn, args);
  } finally {
    // Chỉ đếm thời gian rảnh sau khi lời gọi (vd. seedDemo dài) đã xong.
    if (viaHelper && helper) {
      clearTimeout(helperIdle);
      helperIdle = setTimeout(closeHelper, 5000);
    }
  }
}

async function invokeAt(base, fn, args) {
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
