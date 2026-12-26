import { createHash } from "node:crypto";
export async function connectDatabase(config) {
  const module = await import(
    config.auth === "sql" ? "mssql" : "mssql/msnodesqlv8.js"
  );
  const sql = module.default;
  const settings =
    config.auth === "sql"
      ? {
          server: config.server,
          database: config.name,
          user: config.user,
          password: config.password,
          options: {
            encrypt: true,
            trustServerCertificate: config.trustCertificate,
          },
        }
      : {
          connectionString:
            "Driver={" +
            config.driver +
            "};Server=" +
            config.server +
            ";Database=" +
            config.name +
            ";Trusted_Connection=Yes;Encrypt=Yes;TrustServerCertificate=" +
            (config.trustCertificate ? "Yes" : "No") +
            ";",
        };
  const pool = await new sql.ConnectionPool({
    ...settings,
    pool: { min: 0, max: 10, idleTimeoutMillis: 30000 },
    connectionTimeout: 10000,
    requestTimeout: 15000,
  }).connect();
  const database = {
    sql,
    pool,
    async exec(text, params = {}, tx) {
      const request = new sql.Request(tx || pool);
      for (const [name, value] of Object.entries(params)) {
        if (!text.match(new RegExp("@" + name + "(?![a-z0-9_])", "i")))
          continue;
        if (!/^[a-z][a-z0-9_]*$/i.test(name))
          throw new Error("Invalid SQL parameter name.");
        if (value instanceof Date) request.input(name, sql.DateTime2, value);
        else if (typeof value === "boolean")
          request.input(name, sql.Bit, value);
        else if (typeof value === "number")
          request.input(
            name,
            Number.isInteger(value)
              ? Math.abs(value) > 2147483647
                ? sql.BigInt
                : sql.Int
              : sql.Float,
            value,
          );
        else if (Buffer.isBuffer(value))
          request.input(name, sql.VarBinary(sql.MAX), value);
        else if (
          typeof value === "string" &&
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
            value,
          )
        )
          request.input(name, sql.UniqueIdentifier, value);
        else
          request.input(
            name,
            sql.NVarChar(
              typeof value === "string" && value.length > 3500 ? sql.MAX : 4000,
            ),
            value ?? null,
          );
      }
      return request.query(text);
    },
    async rows(text, params, tx) {
      return ((await database.exec(text, params, tx)).recordset ?? []).map(
        (row) =>
          Object.fromEntries(
            Object.entries(row).map(([key, value]) => [
              key,
              typeof value === "string" &&
              /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
                value,
              )
                ? value.toLowerCase()
                : value,
            ]),
          ),
      );
    },
    async one(text, params, tx) {
      return (await database.rows(text, params, tx))[0];
    },
    async transaction(work) {
      const tx = new sql.Transaction(pool);
      await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
      try {
        const result = await work(tx);
        await tx.commit();
        return result;
      } catch (error) {
        try {
          await tx.rollback();
        } catch {
          /* Driver may already have rolled back. */
        }
        throw error;
      }
    },
    async close() {
      await pool.close();
    },
  };
  return database;
}
export const hashKey = (value) =>
  createHash("sha256").update(value).digest("hex");
