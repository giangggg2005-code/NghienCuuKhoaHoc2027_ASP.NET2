import { z } from "zod";
import { ensure } from "../lib/errors.js";
import { getUser, audit } from "../lib/repository.js";
import { bindAttachment } from "../files/service.js";

const text = (max) => z.string().trim().max(max).optional();
const birthDate = z.iso
  .date()
  .nullable()
  .optional()
  .refine((value) => {
    if (!value) return true;
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    return value >= "1900-01-01" && value <= today;
  }, "Ngày sinh không hợp lệ.");
export const profileInput = z
  .object({
    name: z.string().trim().min(2).max(120),
    phone: text(32).refine(
      (value) =>
        !value ||
        (/^\+?[0-9 ()-]+$/.test(value) &&
          value.replace(/\D/g, "").length >= 7 &&
          value.replace(/\D/g, "").length <= 15),
      "Số điện thoại cần từ 7 đến 15 chữ số.",
    ),
    birthDate,
    gender: z.enum(["Unspecified", "Male", "Female", "Other"]).optional(),
    institutionCode: text(40),
    faculty: text(150),
    major: text(150),
    cohort: text(40),
    className: text(80),
    organization: text(200),
    jobTitle: text(150),
    contactAddress: text(300),
    biography: text(2000),
    avatarId: z.uuid().nullable().optional(),
    version: z.number().int().min(0).optional(),
  })
  .strict();
const columns = {
  phone: "phone",
  birthDate: "birth_date",
  gender: "gender",
  institutionCode: "institution_code",
  faculty: "faculty",
  major: "major",
  cohort: "cohort",
  className: "class_name",
  organization: "organization",
  jobTitle: "job_title",
  contactAddress: "contact_address",
  biography: "biography",
  avatarId: "avatar_id",
};
const defaults = {
  phone: "",
  birthDate: null,
  gender: "Unspecified",
  institutionCode: "",
  faculty: "",
  major: "",
  cohort: "",
  className: "",
  organization: "",
  jobTitle: "",
  contactAddress: "",
  biography: "",
  avatarId: null,
  version: 0,
  updatedAt: null,
};
export async function personalProfile(db, userId) {
  const user = await getUser(db, userId);
  ensure(user, 401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn.");
  const profile = await db.one(
    "SELECT phone,birth_date AS birthDate,gender,institution_code AS institutionCode,faculty,major,cohort,class_name AS className,organization,job_title AS jobTitle,contact_address AS contactAddress,biography,avatar_id AS avatarId,version,updated_at AS updatedAt FROM dbo.user_profiles WHERE user_id=@id",
    { id: userId },
  );
  return {
    ...user,
    ...defaults,
    ...profile,
    birthDate: profile?.birthDate
      ? profile.birthDate.toISOString().slice(0, 10)
      : null,
  };
}
export async function updatePersonalProfile(db, userId, input) {
  await db.transaction(async (tx) => {
    const user = await db.one(
      "SELECT id,active FROM dbo.users WITH(UPDLOCK,HOLDLOCK) WHERE id=@id",
      { id: userId },
      tx,
    );
    ensure(user?.active, 401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn.");
    const current = await db.one(
      "SELECT version FROM dbo.user_profiles WITH(UPDLOCK,HOLDLOCK) WHERE user_id=@id",
      { id: userId },
      tx,
    );
    ensure(
      input.version === undefined || input.version === (current?.version ?? 0),
      409,
      "PROFILE_CHANGED",
      "Thông tin vừa thay đổi. Tải lại hồ sơ trước khi lưu.",
    );
    if (input.avatarId) {
      const file = await db.one(
        "SELECT owner_id,status,mime,byte_size FROM dbo.attachments WHERE id=@id",
        { id: input.avatarId },
        tx,
      );
      ensure(
        file &&
          file.owner_id === userId &&
          file.status === "Clean" &&
          ["image/png", "image/jpeg"].includes(file.mime) &&
          file.byte_size <= 5000000,
        422,
        "PROFILE_AVATAR",
        "Chọn ảnh PNG/JPEG của bạn, đã quét an toàn và không quá 5 MB.",
      );
      await bindAttachment(
        db,
        userId,
        input.avatarId,
        "user-avatar",
        userId,
        tx,
      );
    }
    if (!current)
      await db.exec(
        "INSERT dbo.user_profiles(user_id,version) VALUES(@id,0)",
        { id: userId },
        tx,
      );
    const changed = Object.entries(columns).filter(
      ([key]) => input[key] !== undefined,
    );
    const params = { id: userId };
    for (const [key] of changed) params[key] = input[key];
    await db.exec(
      "UPDATE dbo.user_profiles SET " +
        changed
          .map(([key, column]) => column + "=@" + key)
          .concat("version=version+1", "updated_at=SYSUTCDATETIME()")
          .join(",") +
        " WHERE user_id=@id",
      params,
      tx,
    );
    await db.exec(
      "UPDATE dbo.users SET display_name=@name,updated_at=SYSUTCDATETIME() WHERE id=@id",
      { id: userId, name: input.name },
      tx,
    );
    await audit(db, tx, userId, "profile.updated", "user", userId, {
      fields: ["name", ...changed.map(([key]) => key)],
    });
  });
  return personalProfile(db, userId);
}
