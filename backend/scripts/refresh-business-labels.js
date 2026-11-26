import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import { readConfig } from "../src/config.js";
import { connectDatabase } from "../src/db/database.js";
import { assertDemoTarget } from "../demo/seed.js";
import { audit } from "../src/lib/repository.js";
const { values } = parseArgs({
  options: {
    database: { type: "string" },
    "allow-dev": { type: "boolean", default: false },
  },
});
const config = readConfig();
assertDemoTarget({
  requested: values.database,
  actual: values.database,
  allowDev: values["allow-dev"],
  production: config.production,
});
const plan = JSON.parse(
  await readFile(
    new URL("../demo/label-updates.json", import.meta.url),
    "utf8",
  ),
);
const db = await connectDatabase({ ...config.database, name: values.database });
try {
  const actual = await db.one("SELECT DB_NAME() name");
  assertDemoTarget({
    requested: values.database,
    actual: actual.name,
    allowDev: values["allow-dev"],
    production: config.production,
  });
  let changed = 0;
  await db.transaction(async (tx) => {
    for (const p of plan) {
      for (const identifier of [p.table, p.key, p.column])
        if (!/^[a-z_]+$/.test(identifier))
          throw Error("Invalid label manifest");
      const result = await db.one(
        "UPDATE dbo." +
          p.table +
          " SET " +
          p.column +
          "=@value WHERE " +
          p.key +
          "=@id AND " +
          p.column +
          "=@previous" +
          (p.targetId ? " AND target_id=@targetId" : "") +
          ";SELECT @@ROWCOUNT AS changed",
        p,
        tx,
      );
      changed += result.changed;
      if (result.changed)
        await audit(db, tx, null, "labels.refresh", p.table, p.id, {
          column: p.column,
          count: result.changed,
        });
    }
  });
  console.log(
    JSON.stringify({
      database: actual.name,
      labelsUpdated: changed,
      planned: plan.length,
    }),
  );
} finally {
  await db.close();
}
