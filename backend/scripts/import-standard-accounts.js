import { parseArgs } from "node:util";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { importStandardAccounts } from "../demo/standard-import.js";
const { values } = parseArgs({
    options: {
      database: { type: "string" },
      "allow-dev": { type: "boolean", default: false },
    },
  }),
  file = resolve("storage/standard-accounts.json"),
  config = readConfig();
let previous = null;
try {
  previous = JSON.parse(await readFile(file, "utf8"));
} catch {}
const db = await connectDatabase({ ...config.database, name: values.database });
try {
  const result = await importStandardAccounts(db, {
    database: values.database,
    allowDev: values["allow-dev"],
    previous,
  });
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(result, null, 2), { mode: 0o600 });
  const roleNames = {
    student: "Sinh viên",
    lecturer: "Giảng viên",
    expert: "Chuyên gia",
    admin: "Quản trị viên",
  };
  const table = [
    "# Tài khoản mẫu Project Design",
    "",
    "Chỉ dùng cho ứng dụng local, không phải mật khẩu Gmail/UEF. Không đưa file này lên GitHub. Mật khẩu là mẫu ban đầu; dùng đổi/đặt lại nếu đã thay đổi.",
    "",
    "| Họ tên | Email đăng nhập | Vai trò | Mật khẩu mẫu ban đầu | Trạng thái |",
    "|---|---|---|---|---|",
    ...result.accounts.map(
      (a) =>
        "| " +
        [
          a.name,
          a.email,
          a.roles.map((r) => roleNames[r]).join(", "),
          a.password || "Đã thay đổi; dùng khôi phục",
          a.active ? "Hoạt động" : "Tạm khóa",
        ].join(" | ") +
        " |",
    ),
  ];
  await writeFile(
    resolve("storage/Tai_khoan_mau_ProjectDesign.md"),
    table.join("\n") + "\n",
    { mode: 0o600 },
  );
  // Refresh only identity/initial sample credentials in the ignored local manifest, retaining all resource IDs.
  const oldFile = resolve("storage/demo-accounts.json");
  try {
    const old = JSON.parse(await readFile(oldFile, "utf8"));
    if (
      old.database === result.database &&
      old.namespace === result.namespace
    ) {
      delete old.password;
      old.accounts = result.accounts;
      old.credentialNotes = result.notes;
      await writeFile(oldFile, JSON.stringify(old, null, 2), { mode: 0o600 });
    }
  } catch {}
  console.log(
    JSON.stringify({
      database: result.database,
      accounts: result.accounts.length,
      students: result.accounts.filter((a) => a.roles.includes("student"))
        .length,
      lecturers: result.accounts.filter((a) => a.roles.includes("lecturer"))
        .length,
      admins: result.accounts.filter((a) => a.roles.includes("admin")).length,
      credentialFile: "backend/storage/standard-accounts.json",
      externalDelivery: false,
    }),
  );
} finally {
  await db.close();
}
