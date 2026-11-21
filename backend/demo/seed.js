import { hashPassword } from "../src/lib/passwords.js";
import {
  contributionSnapshot,
  rubricScore,
  decimal,
  decimalText,
  roundDiv,
} from "../src/academics/service.js";
import { buildDemoData, demoId, DEMO_NAMESPACE } from "./data.js";

export function assertDemoTarget({
  requested,
  actual,
  allowDev = false,
  production = false,
}) {
  if (production)
    throw new Error("Không tạo dữ liệu mẫu trong môi trường production.");
  if (
    !["ProjectDesign2027_Dev", "ProjectDesign2027_Test"].includes(requested) ||
    actual !== requested
  )
    throw new Error(
      "Chỉ tạo mẫu trong đúng database Dev/Test được chỉ định rõ.",
    );
  if (requested === "ProjectDesign2027_Dev" && !allowDev)
    throw new Error(
      "Database Dev cần cờ --allow-dev khi đã có yêu cầu tạo dữ liệu mẫu.",
    );
}
function validatePassword(password) {
  if (
    typeof password !== "string" ||
    password.length < 6 ||
    password.length > 128 ||
    !/\p{Lu}/u.test(password) ||
    !/[^\p{L}\p{N}\s]/u.test(password)
  )
    throw new Error(
      "Mật khẩu mẫu cần ít nhất 6 ký tự, có chữ hoa và ký tự đặc biệt.",
    );
}
async function insert(db, table, row, tx) {
  const fields = Object.keys(row);
  if (!/^[a-z_]+$/.test(table) || fields.some((f) => !/^[a-z_]+$/.test(f)))
    throw new Error("Invalid demo table/column.");
  return db.exec(
    "INSERT dbo." +
      table +
      "(" +
      fields.join(",") +
      ") VALUES(" +
      fields.map((f) => "@" + f).join(",") +
      ")",
    row,
    tx,
  );
}
export async function seedDemo(
  db,
  {
    database,
    allowDev = false,
    production = process.env.NODE_ENV === "production",
    password,
    now = new Date(),
    namespace = DEMO_NAMESPACE,
  } = {},
) {
  const actual = await db.one(
    "SELECT DB_NAME() AS name,OBJECT_ID('dbo.user_profiles') AS schemaReady",
  );
  assertDemoTarget({
    requested: database,
    actual: actual.name,
    allowDev,
    production,
  });
  if (!actual.schemaReady)
    throw new Error(
      "Cần áp dụng migrations 001–012 trước khi tạo dữ liệu mẫu.",
    );
  validatePassword(password);
  const data = buildDemoData(now, namespace);
  const ids = Object.fromEntries(data.users.map((u) => [u.key, u.id]));
  const result = await db.transaction(async (tx) => {
    const lock = await db.one(
      "DECLARE @result int; EXEC @result=sp_getapplock @Resource=@resource,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000; SELECT @result AS result",
      { resource: namespace },
      tx,
    );
    if (lock.result < 0)
      throw new Error(
        "Bộ dữ liệu mẫu đang được tạo bởi tiến trình khác. Hãy thử lại.",
      );
    const existing = await db.one(
      "SELECT id FROM dbo.courses WHERE id=@id",
      { id: data.ids.currentCourse },
      tx,
    );
    if (existing) {
      const userCount = await db.one(
        "SELECT COUNT(*) AS n FROM dbo.users WHERE id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
        { ids: JSON.stringify(data.users.map((u) => u.id)) },
        tx,
      );
      if (userCount.n !== data.users.length)
        throw new Error(
          "Bộ mẫu đã thay đổi hoặc thiếu tài khoản. Không tự ghi đè dữ liệu hiện có.",
        );
      for (const { record } of data.records.filter(
        (r) => r.table === "user_profiles",
      )) {
        if (
          !(await db.one(
            "SELECT user_id FROM dbo.user_profiles WHERE user_id=@id",
            { id: record.user_id },
            tx,
          ))
        )
          await insert(db, "user_profiles", record, tx);
      }
      return { created: false };
    }
    for (const user of data.users) {
      const collision = await db.one(
        "SELECT id FROM dbo.users WHERE normalized_email=@email",
        { email: user.email },
        tx,
      );
      if (collision)
        throw new Error(
          "Email mẫu đã tồn tại ngoài bộ dữ liệu. Không thay đổi tài khoản cũ.",
        );
      const hash = await hashPassword(password);
      await insert(
        db,
        "users",
        {
          id: user.id,
          email: user.email,
          normalized_email: user.email,
          display_name: user.name,
          password_hash: hash,
          is_sample: true,
          active: user.active,
        },
        tx,
      );
      for (const role of user.roles)
        await insert(db, "user_roles", { user_id: user.id, role }, tx);
    }
    for (const { table, record } of data.records)
      await insert(db, table, record, tx);
    for (const c of data.contributions) {
      const snapshot = await contributionSnapshot(
        db,
        c.groupId,
        c.milestoneId,
        tx,
      );
      const id = demoId(c.key, namespace);
      await insert(
        db,
        "contribution_versions",
        {
          id,
          group_id: c.groupId,
          milestone_id: c.milestoneId,
          version: c.version,
          snapshot_json: JSON.stringify(snapshot),
          note: c.note,
          status: c.status,
          submitted_at:
            c.status === "Submitted"
              ? new Date(
                  now.getTime() -
                    (c.groupId === data.ids.pastGroup ? 34 : 1) * 86400000,
                )
              : null,
        },
        tx,
      );
      for (const userId of c.confirm)
        await insert(
          db,
          "contribution_confirmations",
          {
            contribution_id: id,
            user_id: userId,
            agreed: true,
            note: "Mẫu · Đã thống nhất nội dung phân công.",
            updated_at: new Date(now.getTime() - 86400000),
          },
          tx,
        );
    }
    for (const g of data.grades) {
      const process = data.criteria.map((c, i) => ({
        id: c.id,
        score: g.process[i],
      }));
      const final = data.criteria.map((c, i) => ({
        id: c.id,
        score: g.final[i],
      }));
      const processScore = rubricScore(data.criteria, process),
        finalScore = rubricScore(data.criteria, final);
      const course = await db.one(
        "SELECT c.process_weight,c.final_weight FROM dbo.courses c JOIN dbo.project_groups g ON g.course_id=c.id WHERE g.id=@id",
        { id: g.groupId },
        tx,
      );
      const score = roundDiv(
        processScore * decimal(course.process_weight) +
          finalScore * decimal(course.final_weight),
        1000000000n,
      );
      const id = demoId(g.key, namespace);
      await insert(
        db,
        "group_grades",
        {
          id,
          group_id: g.groupId,
          version: g.version,
          rubric_id: data.ids.rubric,
          process_json: JSON.stringify(process),
          final_json: JSON.stringify(final),
          process_score: decimalText(processScore),
          final_score: decimalText(finalScore),
          group_score: decimalText(score),
          contribution_id: demoId(g.contributionKey, namespace),
          created_by: ids.lecturer,
          published_at: g.published
            ? new Date(now.getTime() - 31 * 86400000)
            : null,
          created_at: new Date(
            now.getTime() - (g.published ? 32 : 1) * 86400000,
          ),
        },
        tx,
      );
      for (const [i, userId] of data.currentMembers.entries())
        await insert(
          db,
          "individual_grades",
          {
            grade_id: id,
            user_id: userId,
            score: ["8.5", "8.0", "9.0", "8.7"][i],
            note: "Điểm cá nhân mẫu do giảng viên nhập; không tính từ tỷ lệ đóng góp.",
          },
          tx,
        );
    }
    const latest = await db.one(
      "SELECT MAX(id) AS id FROM dbo.chat_messages WHERE group_id=@id",
      { id: data.ids.activeGroup },
      tx,
    );
    for (const [i, userId] of data.currentMembers.entries())
      await insert(
        db,
        "chat_message_reads",
        {
          group_id: data.ids.activeGroup,
          user_id: userId,
          last_message_id: Math.max(0, Number(latest.id) - (i + 1) * 2),
        },
        tx,
      );
    await insert(
      db,
      "audit_logs",
      {
        actor_id: ids.admin,
        action: "demo.seed",
        resource_type: "demo",
        resource_id: namespace,
        detail_json: JSON.stringify({
          synthetic: true,
          userRequested: true,
          records: data.records.length,
          createdAt: data.createdAt,
        }),
      },
      tx,
    );
    return { created: true };
  });
  const savedAccounts = await db.rows(
    "SELECT id,email,display_name AS name,active FROM dbo.users WHERE id IN (SELECT TRY_CONVERT(uniqueidentifier,[value]) FROM OPENJSON(@ids))",
    { ids: JSON.stringify(data.users.map((u) => u.id)) },
  );
  const savedById = new Map(savedAccounts.map((u) => [u.id.toLowerCase(), u]));
  return {
    ...result,
    database,
    namespace,
    createdAt: data.createdAt,
    accounts: data.users.map(({ key, email, name, roles, active, id }) => ({
      key,
      email: savedById.get(id.toLowerCase())?.email ?? email,
      name: savedById.get(id.toLowerCase())?.name ?? name,
      roles,
      active: Boolean(savedById.get(id.toLowerCase())?.active ?? active),
      id,
    })),
    ids: data.ids,
    files: data.files,
    counts: Object.fromEntries(
      [...new Set(data.records.map((r) => r.table))].map((table) => [
        table,
        data.records.filter((r) => r.table === table).length,
      ]),
    ),
  };
}
