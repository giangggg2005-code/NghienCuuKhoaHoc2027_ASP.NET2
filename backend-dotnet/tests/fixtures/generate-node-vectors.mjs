// Generates parity vectors from the Node.js sources so the C# ports can be checked against them.
// Run from the repository root:  node backend-dotnet/tests/fixtures/generate-node-vectors.mjs
import { createRequire } from "node:module";
import { scryptSync, createHash, hkdfSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as nav from "../../../shared/navigation.js";
import { hashPassword } from "../../../backend/src/lib/passwords.js";
import { sealRecovery } from "../../../backend/src/auth/security.js";
import { z } from "../../../backend/node_modules/zod/index.js";

const require = createRequire(new URL("../../../backend/package.json", import.meta.url));
const signature = require("cookie-signature");
const id = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";

const paths = [
  "/lam-viec", "/lam-viec/", "/lam-viec/thong-bao", "/lam-viec/hoc-vu", "/lam-viec/hoc-vu?studySection=enrollment",
  `/lam-viec/hoc-vu/lop-hoc-phan/${id}`, `/lam-viec/hoc-vu/lop-hoc-phan/${id}?courseSection=groups`,
  `/lam-viec/hoc-vu/nhom/${id}?groupSection=grades`, `/lam-viec/hoc-vu/nhom/${id}?groupSection=unknown&keep=a+b&z=%C3%A9`,
  `/lam-viec/nhiem-vu/${id}?taskSection=comments#c1`, `/lam-viec/nhiem-vu/${id}/`, "/lam-viec/nhiem-vu",
  `/lam-viec/yeu-cau/${id}?requestSection=response`, `/lam-viec/yeu-cau/${id}`, "/lam-viec/quan-tri",
  "/lam-viec/quan-tri?adminSection=accounts&group=staff", "/lam-viec/quan-tri?adminSection=categories",
  "/lam-viec/quan-tri?adminSection=enrollment&group=all", "/lam-viec/quan-tri/tai-khoan/abc?adminSection=accounts",
  "/lam-viec/quan-tri-hoc-vu?tab=courses", "/lam-viec/quan-tri-hoc-vu", `/lam-viec/quan-tri-hoc-vu/hoc-ky/${id}?tab=semesters`,
  `/lam-viec/binh-chon/${id}`, "/lam-viec/khao-sat", "/lam-viec/khao-sat/moi", `/lam-viec/khao-sat/${id}`,
  `/lam-viec/khao-sat/${id}/sua`, "/lam-viec/chuyen-gia", "/lam-viec/ho-so", `/lam-viec/tin-nhan?group=${id}`,
  "/lam-viec/giam-sat", `/lam-viec/bai-nop/giang-vien/${id}`, "/lam-viec/canh-bao-tien-do", "/lam-viec/tai-khoan",
  "/lam-viec/tep-ca-nhan", "/lam-viec/ho-so-du-an", "/lam-viec/huong-dan", "/lam-viec/khong-ro/abc",
  "/lam-viec?auth=register", "/lam-viec?auth=admin&x=1", "/lam-viec?auth=login", "/", "/chinh-sach-bao-mat",
  "/quen-mat-khau?email=a%40b.c", "/dat-lai-mat-khau#token=abc", "/thu-vien-giao-dien", "/sinh-vien/nhom", "/cham",
  "/khao-sat-cong-khai/abc-123", "/other/path?x=1 2&y=é#h ä", "//evil", "/a\\b", "/lam-viec/../x", "/lam-viec/%2e%2e/x",
  "/lam-viec/%2Fx", "relative", "", "/lam-viec/thong-bao?returnTo=/lam-viec/hoc-vu", "/lam-viec/hoc-vu?returnTo=https://evil",
  "/lam-viec/hoc-vu?returnTo=%2Flam-viec%2Fthong-bao&a=1", "/lam-viec/thong-bao?q=a%20b+c&q=2&empty=&flag",
  "/project-design", "/project-design/", "/project-design/sinh-vien/tong-quan", "/project-design/sinh-vien",
  `/project-design/giang-vien/hoc-vu/lop-hoc-phan/${id}/nhom-va-bau-truong-nhom`,
  `/project-design/sinh-vien/hoc-vu/hoc-phan/${id}/de-tai`, `/project-design/sinh-vien/hoc-vu/nhom/${id}/diem`,
  `/project-design/sinh-vien/hoc-vu/nhom/${id}`, "/project-design/sinh-vien/hoc-vu/xin-ghi-danh",
  "/project-design/quan-tri-vien/quan-tri-he-thong", "/project-design/quan-tri-vien/quan-tri-he-thong/tai-khoan/nhan-su",
  "/project-design/quan-tri-vien/quan-tri-he-thong/linh-vuc", "/project-design/quan-tri-vien/quan-tri-he-thong/tai-khoan/xyz",
  "/project-design/quan-tri-vien/quan-tri-he-thong/khong-co", "/project-design/quan-tri-vien/quan-tri-hoc-vu",
  "/project-design/quan-tri-vien/quan-tri-hoc-vu/lop-hoc-phan", `/project-design/quan-tri-vien/quan-tri-hoc-vu/hoc-ky/${id}`,
  `/project-design/quan-tri-vien/quan-tri-hoc-vu/abc/${id}`, "/project-design/quan-tri-vien/giam-sat-va-bao-cao",
  "/project-design/cong-khai/dang-nhap?returnTo=%2Flam-viec%2Fthong-bao", "/project-design/cong-khai/dang-ky",
  "/project-design/cong-khai/dang-nhap-quan-tri", "/project-design/cong-khai/khao-sat/slug-1",
  "/project-design/cong-khai/thu-vien", "/project-design/cong-khai/thu-vien/sinh-vien/nhom",
  "/project-design/cong-khai/chinh-sach-bao-mat", "/project-design/cong-khai/unknown", "/project-design/khong-ro/abc",
  `/project-design/sinh-vien/nhom/binh-chon/${id}`, `/project-design/chuyen-gia/yeu-cau-gop-y/${id}/phan-hoi`,
  `/project-design/sinh-vien/nhiem-vu/${id}/trao-doi?x=1#h`, "/project-design/sinh-vien/tong-quan/extra",
  "/project-design/sinh-vien/khong-co", `/project-design/giang-vien/tin-nhan?group=${id}`,
  `/project-design/sinh-vien/bai-nop/nhom/${id}`, "/project-design/chuyen-gia/ho-so-chuyen-gia",
];
const options = [
  {}, { role: "student" }, { roles: ["lecturer", "admin"] }, { role: "expert", roles: ["student", "expert"] },
  { roles: ["admin"] }, { role: "lecturer", roles: ["student"] }, { roles: ["student", "lecturer", "expert", "admin"] },
];
const navigation = paths.map((path) => ({
  path,
  isAppPath: nav.isAppPath(path),
  allowedRoles: nav.allowedRoles(path),
  fromWebPath: nav.fromWebPath(path),
  toWebPath: options.map((o) => nav.toWebPath(path, o)),
  pickRole: options.map((o) => nav.pickRole(path, o.roles ?? [], o.role)),
  loginPath: [nav.loginPathForRole("admin", path), nav.loginPathForRole("student", path)],
}));

const secret = "fixture-session-secret-0123456789abcdef";
const sids = ["abc", "Zm9vYmFyLWJhel9xdXgtMTIzNDU2Nzg5MA", "a-b_c.d+e/f"];
const passwords = ["Abc@123", "Mật khẩu!1", "P".repeat(64) + "!a"];
const salt = "00112233445566778899aabbccddeeff";

const emailSchema = z.email();
const uuidSchema = z.uuid();
const datetimeSchema = z.iso.datetime({ offset: true });
const zodCases = {
  email: ["a@b.co", "A.B+c@x-y.example.org", "a@b", "a b@c.de", ".a@b.co", "a..b@c.de", "a@-b.co", "é@b.co", "a@b.c", "a'b@c.io", "a@b.co\n"],
  uuid: [id, id.toUpperCase(), "00000000-0000-0000-0000-000000000000", "3f2b8c1e-9a4d-0e6f-8b7a-1c2d3e4f5a6b", "3f2b8c1e-9a4d-4e6f-7b7a-1c2d3e4f5a6b", "not-a-uuid", id + "\n", "ffffffff-ffff-ffff-ffff-ffffffffffff"],
  datetime: ["2026-12-04T10:00:00Z", "2026-12-04T10:00:00.123+07:00", "2026-12-04T10:00:00", "2026-02-30T10:00:00Z", "2024-02-29T23:59:59-05:30", "2026-12-04 10:00:00Z", "2026-12-04T10:00Z", "2026-12-04T24:00:00Z"],
};
const coerce = ["", " 12 ", "abc", "1e3", "0x10", "-5", "1.5", null, true, "Infinity", "12px", [], ["7"], "0"];

const out = {
  generatedFrom: "shared/navigation.js, backend/src/lib/passwords.js, cookie-signature, zod " + require("zod/package.json").version,
  navigation,
  cookieSignature: { secret, items: sids.map((sid) => ({ sid, signed: signature.sign(sid, secret) })) },
  scrypt: {
    salt,
    items: passwords.map((password) => ({
      password,
      key: scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex"),
    })),
    encoded: { password: passwords[0], hash: await hashPassword(passwords[0]) },
  },
  hashKey: ["", "abc", "Xin chào"].map((value) => ({ value, hash: createHash("sha256").update(value).digest("hex") })),
  hkdf: {
    secret,
    recovery: Buffer.from(hkdfSync("sha256", secret, "ProjectDesign", "recovery-mail-v1", 32)).toString("hex"),
    sealed: { token: "a".repeat(64), value: sealRecovery("a".repeat(64), secret) },
  },
  zod: {
    email: zodCases.email.map((value) => ({ value, ok: emailSchema.safeParse(value).success })),
    uuid: zodCases.uuid.map((value) => ({ value, ok: uuidSchema.safeParse(value).success })),
    datetime: zodCases.datetime.map((value) => ({ value, ok: datetimeSchema.safeParse(value).success })),
    coerceNumber: coerce.map((value) => {
      const r = z.coerce.number().int().min(1).max(100).safeParse(value);
      return { value, ok: r.success, data: r.success ? r.data : null };
    }),
  },
  json: {
    date: JSON.stringify({ at: new Date(Date.UTC(2026, 11, 4, 3, 5, 9, 7)) }),
    numbers: JSON.stringify([1, 1.5, 0.1 + 0.2, 1e21, 1e-7, -0, 123456789012]),
  },
};
const target = fileURLToPath(new URL("../ProjectDesign.Api.Tests/Fixtures/node-vectors.json", import.meta.url));
writeFileSync(target, JSON.stringify(out, null, 1) + "\n");
console.log("Wrote " + target + " (" + navigation.length + " navigation cases)");
