import { readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { connectDatabase } from "../src/db/database.js";
import { readConfig } from "../src/config.js";

const requested = process.argv[process.argv.indexOf("--database") + 1];
const config = readConfig().database;
const name = process.argv.includes("--database") ? requested : config.name;
if (!["ProjectDesign2027_Dev", "ProjectDesign2027_Test"].includes(name))
  throw new Error("Migration target must be the approved dev/test database.");
const master = await connectDatabase({ ...config, name: "master" });
try {
  const found = await master.one(
    "SELECT name FROM sys.databases WHERE name=@name",
    { name },
  );
  if (!found) await master.exec("CREATE DATABASE [" + name + "]");
} finally {
  await master.close();
}
const db = await connectDatabase({ ...config, name });
try {
  await db.transaction(async (tx) => {
    await db.exec(
      "EXEC sys.sp_getapplock @Resource=N'ProjectDesignSchema',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000",
      {},
      tx,
    );
    const owned = await db.one(
      "SELECT OBJECT_ID(N'dbo.schema_migrations') AS id",
      {},
      tx,
    );
    if (!owned.id) {
      const existing = await db.one(
        "SELECT COUNT(*) AS count FROM sys.tables WHERE is_ms_shipped=0",
        {},
        tx,
      );
      if (existing.count > 0)
        throw new Error(
          "Refusing to migrate a database with an unrecognized existing schema.",
        );
      await db.exec(
        "CREATE TABLE dbo.schema_migrations(name nvarchar(180) NOT NULL PRIMARY KEY,checksum nvarchar(64) NOT NULL,applied_at datetime2 NOT NULL DEFAULT SYSUTCDATETIME())",
        {},
        tx,
      );
    }
    const directory = new URL("../migrations/", import.meta.url);
    for (const file of (await readdir(directory))
      .filter((f) => /^\d+_.+\.sql$/.test(f))
      .sort()) {
      const text = await readFile(new URL(file, directory), "utf8");
      const checksum = createHash("sha256")
        .update(text.replaceAll("\r\n", "\n"))
        .digest("hex");
      const applied = await db.one(
        "SELECT checksum FROM dbo.schema_migrations WHERE name=@name",
        { name: file },
        tx,
      );
      if (applied) {
        if (applied.checksum !== checksum)
          throw new Error("An applied migration was modified: " + file);
        continue;
      }
      await db.exec(text, {}, tx);
      await db.exec(
        "INSERT dbo.schema_migrations(name,checksum) VALUES(@name,@checksum)",
        { name: file, checksum },
        tx,
      );
      console.log("Applied " + file + " to " + name);
    }
  });
} finally {
  await db.close();
}
