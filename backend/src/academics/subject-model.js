import { randomUUID } from "node:crypto";
import { z } from "zod";
import { ensure } from "../lib/errors.js";
export const subjectInput = z
  .object({
    code: z.string().trim().min(2).max(60),
    name: z.string().trim().min(2).max(200),
    description: z.string().trim().max(4000).default(""),
    credits: z
      .number()
      .positive()
      .max(30)
      .multipleOf(0.1)
      .nullable()
      .default(null),
    active: z.boolean().default(true),
    prerequisites: z
      .array(
        z
          .object({
            subjectId: z.uuid(),
            minimumScore: z.number().min(0).max(10).default(5),
          })
          .strict(),
      )
      .max(30)
      .optional(),
    version: z.number().int().positive().optional(),
  })
  .strict();
// Compatibility with the pre-separation class endpoint. New /classes commands require subjectId.
export async function legacySubject(db, name, tx) {
  const match = name.match(/Project Design\s*([123])\b/i);
  name = match ? "Project Design " + match[1] : name.trim();
  const existing = await db.one(
    "SELECT id FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE name=@name AND deleted_at IS NULL ORDER BY created_at,id",
    { name },
    tx,
  );
  if (existing) return existing.id;
  const id = randomUUID(),
    code = match ? "PD" + match[1] : "HP-" + id;
  ensure(
    !(await db.one(
      "SELECT id FROM dbo.academic_subjects WHERE code=@code",
      { code },
      tx,
    )),
    409,
    "SUBJECT_CODE_EXISTS",
    "Mã học phần đã tồn tại; chọn học phần từ danh mục.",
  );
  await db.exec(
    "INSERT dbo.academic_subjects(id,code,name) VALUES(@id,@code,@name)",
    { id, code, name },
    tx,
  );
  return id;
}
