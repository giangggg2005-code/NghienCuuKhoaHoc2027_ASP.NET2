import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
const url = new URL("../.env", import.meta.url);
let text = await readFile(url, "utf8").catch((error) => {
  if (error.code !== "ENOENT") throw error;
  return "";
});
if (/^NODE_ENV=production$/m.test(text))
  throw new Error("Local setup cannot modify production configuration.");
const dbName = text.match(/^DB_NAME=(.+)$/m)?.[1]?.trim();
if (
  dbName &&
  !["ProjectDesign2027_Dev", "ProjectDesign2027_Test"].includes(dbName)
)
  throw new Error("Local setup only supports the approved dev/test databases.");
const defaults = {
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  PORT: "5080",
  DB_ENABLED: "true",
  DB_SERVER: "localhost",
  DB_NAME: "ProjectDesign2027_Dev",
  DB_AUTH: "windows",
  DB_ODBC_DRIVER: "ODBC Driver 17 for SQL Server",
  DB_TRUST_CERTIFICATE: "true",
  SESSION_SECRET: randomBytes(48).toString("base64url"),
  SURVEY_HMAC_SECRET: randomBytes(48).toString("base64url"),
};
for (const [key, value] of Object.entries(defaults)) {
  const pattern = new RegExp("^" + key + "=(.*)$", "m"),
    match = text.match(pattern);
  if (!match) text += "\n" + key + "=" + value;
  else if (key === "DB_ENABLED" || !match[1].trim())
    text = text.replace(pattern, key + "=" + value);
}
await writeFile(url, text.trim() + "\n", { mode: 0o600 });
console.log(
  "Local SQL configuration is ready. Secrets remain in ignored backend/.env.",
);
