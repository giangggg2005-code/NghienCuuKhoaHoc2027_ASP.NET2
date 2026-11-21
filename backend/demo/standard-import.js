import { STANDARD_ACCOUNTS } from "./standard-accounts.js";
import { demoId, DEMO_NAMESPACE } from "./data.js";
import { assertDemoTarget } from "./seed.js";
import { isDemoEmail } from "../src/lib/demo-identity.js";
import { hashPassword } from "../src/lib/passwords.js";
import { revokeCredentials } from "../src/auth/security.js";
import { audit } from "../src/lib/repository.js";
export const samplePassword = (email) => {
  const local = email.split("@")[0];
  return local[0].toUpperCase() + local.slice(1) + "@2027";
};
export async function importStandardAccounts(
  db,
  {
    database,
    allowDev = false,
    previous = null,
    namespace = DEMO_NAMESPACE,
  } = {},
) {
  const actual = await db.one("SELECT DB_NAME() AS name");
  assertDemoTarget({
    requested: database,
    actual: actual.name,
    allowDev,
    production: process.env.NODE_ENV === "production",
  });
  if (database !== "ProjectDesign2027_Test" && namespace !== DEMO_NAMESPACE)
    throw Error("Custom sample namespace is test-only");
  const courseId = demoId("course-current", namespace),
    accounts = [];
  await db.transaction(async (tx) => {
    const lock = await db.one(
      "DECLARE @r int;EXEC @r=sp_getapplock @Resource=@namespace,@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=10000;SELECT @r AS result",
      { namespace },
      tx,
    );
    if (lock.result < 0) throw Error("Sample import is busy");
    if (
      !(await db.one(
        "SELECT id FROM dbo.courses WHERE id=@id",
        { id: courseId },
        tx,
      ))
    )
      throw Error(
        "Run the explicit demo seed before importing the standard roster",
      );
    for (const spec of STANDARD_ACCOUNTS) {
      const id = demoId("user-" + spec.key, namespace),
        existing = await db.one(
          "SELECT id,email,is_sample,active,credential_version FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
          { id },
          tx,
        ),
        collision = await db.one(
          "SELECT id FROM dbo.users WHERE normalized_email=@email AND id<>@id",
          { id, email: spec.email },
          tx,
        );
      if (collision)
        throw Error(
          "A standard sample email belongs to another account; import stopped without overwriting it",
        );
      if (existing && !existing.is_sample && !isDemoEmail(existing.email))
        throw Error("Refusing to modify a non-sample account");
      const needsPassword = !existing || existing.email !== spec.email,
        password = samplePassword(spec.email);
      if (!existing)
        await db.exec(
          "INSERT dbo.users(id,email,normalized_email,display_name,password_hash,is_sample) VALUES(@id,@email,@email,@name,@hash,1)",
          {
            id,
            email: spec.email,
            name: spec.name,
            hash: await hashPassword(password),
          },
          tx,
        );
      else {
        await db.exec(
          "UPDATE dbo.users SET email=@email,normalized_email=@email,display_name=@name,is_sample=1,updated_at=SYSUTCDATETIME() WHERE id=@id",
          { id, email: spec.email, name: spec.name },
          tx,
        );
        if (needsPassword)
          await revokeCredentials(db, tx, id, await hashPassword(password), {
            mustChange: false,
          });
      }
      for (const role of spec.roles)
        await db.exec(
          "IF NOT EXISTS(SELECT 1 FROM dbo.user_roles WHERE user_id=@id AND role=@role) INSERT dbo.user_roles(user_id,role) VALUES(@id,@role)",
          { id, role },
          tx,
        );
      if (
        !(await db.one(
          "SELECT user_id FROM dbo.user_profiles WHERE user_id=@id",
          { id },
          tx,
        ))
      )
        await db.exec(
          "INSERT dbo.user_profiles(user_id) VALUES(@id)",
          { id },
          tx,
        );
      await db.exec(
        "UPDATE dbo.user_profiles SET institution_code=@code,cohort=@cohort,organization=@organization,version=version+1,updated_at=SYSUTCDATETIME() WHERE user_id=@id",
        {
          id,
          code: spec.roles.includes("student")
            ? spec.email.split("@")[0].toUpperCase()
            : "",
          cohort: spec.cohort || "",
          organization: spec.roles.includes("admin")
            ? "Nhóm quản trị Project Design"
            : "UEF · Dữ liệu minh họa",
        },
        tx,
      );
      for (const role of spec.roles.filter((r) =>
        ["student", "lecturer"].includes(r),
      ))
        if (!["applicant", "locked"].includes(spec.key))
          await db.exec(
            "IF NOT EXISTS(SELECT 1 FROM dbo.enrollments WHERE course_id=@course AND user_id=@id AND role=@role) INSERT dbo.enrollments(course_id,user_id,role,active) VALUES(@course,@id,@role,1)",
            { course: courseId, id, role },
            tx,
          );
      const saved = previous?.accounts?.find((a) => a.id === id);
      accounts.push({
        ...spec,
        id,
        active: existing ? Boolean(existing.active) : true,
        credentialVersion: existing
          ? existing.credential_version + (needsPassword ? 1 : 0)
          : 0,
        password: needsPassword
          ? password
          : saved?.credentialVersion === existing.credential_version
            ? (saved?.password ?? null)
            : null,
      });
    }
    await audit(db, tx, null, "demo.standard-accounts", "demo", namespace, {
      synthetic: true,
      accounts: accounts.length,
      source: "standard-role-email-document",
      externalDelivery: false,
    });
  });
  return {
    database,
    namespace,
    source: "Danh_sach_Email_Tieu_chuan_Theo_Vai_tro.docx",
    accounts,
    notes:
      "Mật khẩu chỉ là mẫu ban đầu; thao tác đổi/đặt lại mật khẩu trên web được giữ khi chạy CLI lại. Không dùng để đăng nhập hộp thư Gmail/UEF. Email mẫu bị chặn gửi ra ngoài.",
  };
}
