import { parseArgs } from "node:util";
import { randomBytes } from "node:crypto";
import { writeFile, mkdir, readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { seedDemo, assertDemoTarget } from "../demo/seed.js";
import { seedDemoFiles } from "../demo/files.js";

const { values } = parseArgs({
  options: {
    database: { type: "string" },
    "allow-dev": { type: "boolean", default: false },
    "with-files": { type: "boolean", default: false },
    "credentials-file": { type: "string" },
  },
});
const config = readConfig();
assertDemoTarget({
  requested: values.database,
  actual: values.database,
  allowDev: values["allow-dev"],
  production: config.production,
});
const password =
  process.env.DEMO_PASSWORD || "PdDemo!" + randomBytes(9).toString("base64url");
const db = await connectDatabase({ ...config.database, name: values.database });
try {
  const result = await seedDemo(db, {
    database: values.database,
    allowDev: values["allow-dev"],
    production: config.production,
    password,
  });
  if (result.created)
    console.log(
      "Mật khẩu dùng chung cho các tài khoản MẪU (chỉ local): " + password,
    );
  if (values["with-files"])
    result.attachmentResults = await seedDemoFiles(
      db,
      config,
      result,
      console.log,
    );
  if (values["credentials-file"]) {
    const file = resolve(values["credentials-file"]);
    if (result.created) {
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify({ ...result, password }, null, 2), {
        flag: "wx",
        mode: 0o600,
      });
    } else {
      let previous = null;
      try {
        previous = JSON.parse(await readFile(file, "utf8"));
      } catch {
        /* Keep the existing credential file untouched. */
      }
      if (
        previous?.namespace !== result.namespace ||
        previous.database !== result.database
      )
        console.log(
          "Bộ mẫu đã có. Không ghi file mật khẩu mới hoặc đặt lại mật khẩu.",
        );
    }
  }
  console.log(
    JSON.stringify(
      {
        created: result.created,
        database: result.database,
        accounts: result.accounts.map((x) => ({
          email: x.email,
          roles: x.roles,
          active: x.active,
        })),
        counts: result.counts,
        links: {
          workspace: "http://127.0.0.1:5173/lam-viec",
          tasks: "http://127.0.0.1:5173/lam-viec/nhiem-vu",
          group:
            "http://127.0.0.1:5173/lam-viec/nhom/" + result.ids.activeGroup,
        },
      },
      null,
      2,
    ),
  );
  if (!result.created)
    console.log(
      "Dữ liệu mẫu đã có; giữ nguyên bản ghi, tiến độ và mật khẩu hiện tại.",
    );
} finally {
  await db.close();
}
