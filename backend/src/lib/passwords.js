import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return ["scrypt", "32768", "8", "1", salt, key.toString("hex")].join("$");
}
export async function verifyPassword(password, encoded) {
  if (!encoded) {
    await hashPassword(password);
    return false;
  }
  const [algorithm, n, r, p, salt, hash] = encoded.split("$");
  if (
    algorithm !== "scrypt" ||
    !salt ||
    !/^[a-f0-9]{128}$/.test(hash ?? "") ||
    Number(n) !== 32768 ||
    Number(r) !== 8 ||
    Number(p) !== 1
  )
    return false;
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  return timingSafeEqual(key, Buffer.from(hash, "hex"));
}
