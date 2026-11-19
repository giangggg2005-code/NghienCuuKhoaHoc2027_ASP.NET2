import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { hashPassword } from "../src/lib/passwords.js";

if (!stdin.isTTY)
  throw new Error(
    "Run this command in an interactive terminal. No default admin password is provided.",
  );
const input = createInterface({ input: stdin, output: stdout });
const name = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .parse(await input.question("Admin display name: "));
const email = z
  .email()
  .parse((await input.question("Admin email: ")).trim().toLowerCase());
input.close();
stdout.write("Admin password (12+ characters, hidden): ");
stdin.setRawMode(true);
stdin.resume();
const password = await new Promise((resolve) => {
  let value = "";
  const onData = (buffer) => {
    for (const char of buffer.toString()) {
      if (char === "\u0003") {
        process.exit(130);
      }
      if (char === "\r" || char === "\n") {
        stdin.off("data", onData);
        stdin.setRawMode(false);
        stdin.pause();
        stdout.write("\n");
        resolve(value);
        return;
      }
      if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
      else if (char >= " ") value += char;
    }
  };
  stdin.on("data", onData);
});
z.string()
  .min(6)
  .max(128)
  .regex(/\p{Lu}/u)
  .regex(/[^\p{L}\p{N}\s]/u)
  .parse(password);
const db = await connectDatabase(readConfig().database);
try {
  const id = randomUUID(),
    hash = await hashPassword(password);
  await db.transaction(async (tx) => {
    const existing = await db.one(
      "SELECT id FROM dbo.users WHERE normalized_email=@email",
      { email },
      tx,
    );
    if (existing)
      throw new Error(
        "Account already exists; use an existing admin to grant permissions.",
      );
    await db.exec(
      "INSERT dbo.users(id,email,normalized_email,display_name,password_hash) VALUES(@id,@email,@email,@name,@hash)",
      { id, email, name, hash },
      tx,
    );
    await db.exec(
      "INSERT dbo.user_roles(user_id,role) VALUES(@id,'admin')",
      { id },
      tx,
    );
  });
  console.log(
    "Admin account created. No password was written to source or logs.",
  );
} finally {
  await db.close();
}
