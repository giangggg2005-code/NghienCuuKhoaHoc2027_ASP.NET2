import assert from "node:assert/strict";
import { test } from "node:test";
import {
  toWebPath,
  fromWebPath,
  isAppPath,
  allowedRoles,
  ADMIN_LOGIN_PATH,
  USER_LOGIN_PATH,
  loginPathForRole,
  roleHome,
} from "../../shared/navigation.js";
test("AI workspace keeps canonical routes and role boundaries", () => {
  for (const role of ["student", "lecturer", "expert"]) {
    const path = toWebPath("/lam-viec/tro-ly-ai", { role, roles: [role] });
    assert.equal(fromWebPath(path).pathname, "/lam-viec/tro-ly-ai");
    assert.equal(fromWebPath(path).role, role);
    assert.ok(allowedRoles("/lam-viec/tro-ly-ai").includes(role));
  }
  assert.ok(!allowedRoles("/lam-viec/tro-ly-ai").includes("admin"));
});
test("every real role has a named site and overview URL", () => {
  for (const [role, slug] of Object.entries({
    student: "sinh-vien",
    lecturer: "giang-vien",
    expert: "chuyen-gia",
    admin: "quan-tri-vien",
  })) {
    assert.equal(
      toWebPath("/lam-viec", { role, roles: [role] }),
      "/project-design/" + slug + "/tong-quan",
    );
    assert.equal(fromWebPath(roleHome(role)).role, role);
  }
});
test("main and subsidiary screens encode section selectors as path segments", () => {
  const cases = [
    [
      "/lam-viec/hoc-vu?studySection=enrollment",
      "student",
      "/project-design/sinh-vien/hoc-vu/xin-ghi-danh",
    ],
    [
      "/lam-viec/hoc-vu/lop-hoc-phan/abc?courseSection=students&search=test",
      "lecturer",
      "/project-design/giang-vien/hoc-vu/lop-hoc-phan/abc/sinh-vien?search=test",
    ],
    [
      "/lam-viec/hoc-vu/nhom/g?groupSection=reports",
      "student",
      "/project-design/sinh-vien/hoc-vu/nhom/g/bao-cao",
    ],
    [
      "/lam-viec/nhiem-vu/t?taskSection=history",
      "student",
      "/project-design/sinh-vien/nhiem-vu/t/lich-su",
    ],
    [
      "/lam-viec/yeu-cau/r?requestSection=response",
      "expert",
      "/project-design/chuyen-gia/yeu-cau-gop-y/r/phan-hoi",
    ],
    [
      "/lam-viec/quan-tri-hoc-vu?tab=courses&page=2",
      "admin",
      "/project-design/quan-tri-vien/quan-tri-hoc-vu/lop-hoc-phan?page=2",
    ],
    [
      "/lam-viec/quan-tri?adminSection=categories",
      "admin",
      "/project-design/quan-tri-vien/quan-tri-he-thong/linh-vuc",
    ],
    [
      "/lam-viec/quan-tri?group=academic",
      "admin",
      "/project-design/quan-tri-vien/quan-tri-he-thong/tai-khoan/giang-vien-va-chuyen-gia",
    ],
    [
      "/lam-viec/quan-tri-hoc-vu/lop-hoc-phan/abc/sua?tab=courses",
      "admin",
      "/project-design/quan-tri-vien/quan-tri-hoc-vu/lop-hoc-phan/abc/sua",
    ],
    [
      "/lam-viec/giam-sat",
      "admin",
      "/project-design/quan-tri-vien/giam-sat-va-bao-cao",
    ],
  ];
  for (const [path, role, expected] of cases) {
    const canonical = toWebPath(path, { role, roles: [role] });
    assert.equal(canonical, expected);
    assert.equal(toWebPath(canonical, { roles: [role] }), canonical);
    const decoded = fromWebPath(canonical);
    assert.ok(decoded.pathname.startsWith("/lam-viec"));
  }
});
test("path selector wins over a conflicting query while ordinary filters and hash survive", () => {
  const p = fromWebPath(
    "/project-design/sinh-vien/hoc-vu/nhom/g/bao-cao?groupSection=grades&page=2#content",
  );
  assert.equal(new URLSearchParams(p.search).get("groupSection"), "reports");
  assert.equal(new URLSearchParams(p.search).get("page"), "2");
  assert.equal(p.hash, "#content");
});
test("legacy public surveys, gallery and login remain separate from authenticated role routes", () => {
  assert.equal(
    toWebPath("/khao-sat-cong-khai/abc"),
    "/project-design/cong-khai/khao-sat/abc",
  );
  assert.equal(
    fromWebPath("/project-design/cong-khai/khao-sat/abc").pathname,
    "/khao-sat-cong-khai/abc",
  );
  assert.equal(
    toWebPath("/sinh-vien"),
    "/project-design/cong-khai/thu-vien/sinh-vien/tong-quan",
  );
  assert.equal(
    toWebPath("/lam-viec?auth=register"),
    "/project-design/cong-khai/dang-ky",
  );
  assert.equal(toWebPath("/lam-viec?auth=login"), USER_LOGIN_PATH);
  assert.equal(toWebPath("/lam-viec?auth=admin"), ADMIN_LOGIN_PATH);
  assert.equal(
    new URLSearchParams(fromWebPath(ADMIN_LOGIN_PATH).search).get("auth"),
    "admin",
  );
  const deep = "/project-design/sinh-vien/nhiem-vu/t/lich-su";
  const login =
    "/project-design/cong-khai/dang-nhap?returnTo=" + encodeURIComponent(deep);
  assert.equal(fromWebPath(login).pathname, "/lam-viec");
  assert.equal(
    new URLSearchParams(fromWebPath(login).search).get("returnTo"),
    deep,
  );
  assert.equal(toWebPath(login), login);
  for (const page of [
    "chinh-sach-bao-mat",
    "quen-mat-khau",
    "dat-lai-mat-khau",
  ]) {
    const target = "/project-design/cong-khai/" + page;
    assert.equal(toWebPath("/" + page), target);
    assert.equal(fromWebPath(target).pathname, "/" + page);
    assert.equal(toWebPath(target), target);
  }
  const next = "/lam-viec/hoc-vu/nhom/g";
  assert.equal(
    new URLSearchParams(
      toWebPath("/lam-viec?returnTo=" + encodeURIComponent(next)).split("?")[1],
    ).get("returnTo"),
    next,
  );
});
test("unauthenticated role URLs select the matching login portal", () => {
  const student = "/project-design/sinh-vien/nhiem-vu",
    lecturer = "/project-design/giang-vien/hoc-vu/hoc-phan-cua-toi",
    expert = "/project-design/chuyen-gia/yeu-cau-gop-y",
    admin =
      "/project-design/quan-tri-vien/quan-tri-he-thong/tai-khoan/sinh-vien";
  for (const target of [student, lecturer, expert])
    assert.equal(
      loginPathForRole(fromWebPath(target).role, target),
      USER_LOGIN_PATH + "?returnTo=" + encodeURIComponent(target),
    );
  assert.equal(
    loginPathForRole(fromWebPath(admin).role, admin),
    ADMIN_LOGIN_PATH + "?returnTo=" + encodeURIComponent(admin),
  );
  const internalAdmin = toWebPath("/lam-viec/quan-tri");
  assert.ok(internalAdmin.startsWith(ADMIN_LOGIN_PATH + "?returnTo="));
  assert.equal(
    new URLSearchParams(internalAdmin.split("?")[1]).get("returnTo"),
    "/lam-viec/quan-tri",
  );
});
test("unsafe return targets and unknown roles cannot become authorized routes", () => {
  for (const target of [
    "//evil.invalid",
    "https://evil.invalid/lam-viec",
    "javascript:alert(1)",
    "/lam-viec\\evil",
    "/project-design/x/%2f%2fevil",
  ])
    assert.equal(isAppPath(target), false, target);
  assert.equal(fromWebPath("/project-design/super-admin/tong-quan"), null);
  assert.ok(!allowedRoles("/lam-viec/quan-tri").includes("student"));
  assert.deepEqual(allowedRoles("/lam-viec/giam-sat"), ["admin"]);
  const admin = "/project-design/quan-tri-vien/quan-tri-hoc-vu/hoc-ky";
  assert.equal(
    toWebPath(admin, { roles: ["student"] }),
    admin,
    "explicit role must remain visible for the authorization boundary to reject",
  );
});

test("header-only functions have canonical URLs and retain role boundaries", () => {
  for (const path of ["tep-ca-nhan", "huong-dan"])
    for (const role of ["student", "lecturer", "expert", "admin"]) {
      const web = toWebPath("/lam-viec/" + path, { role, roles: [role] });
      assert.equal(fromWebPath(web).pathname, "/lam-viec/" + path);
      assert.equal(fromWebPath(web).role, role);
      assert.ok(allowedRoles("/lam-viec/" + path).includes(role));
    }
  for (const path of ["ho-so-du-an", "canh-bao-tien-do"]) {
    assert.deepEqual(allowedRoles("/lam-viec/" + path), [
      "student",
      "lecturer",
    ]);
    for (const role of ["student", "lecturer"])
      assert.equal(
        fromWebPath(toWebPath("/lam-viec/" + path, { role, roles: [role] }))
          .pathname,
        "/lam-viec/" + path,
      );
  }
});

test("submission workspaces have separate canonical role routes", () => {
  for (const role of ["student", "lecturer"])
    for (const kind of ["nhom", "giang-vien"]) {
      const path = "/lam-viec/bai-nop/" + kind + "/abc",
        web = toWebPath(path, { role, roles: [role] });
      assert.equal(fromWebPath(web).pathname, path);
      assert.equal(fromWebPath(web).role, role);
    }
  assert.deepEqual(allowedRoles("/lam-viec/bai-nop/nhom/abc"), [
    "student",
    "lecturer",
  ]);
});

test("group creation has a dedicated canonical route for academic roles", () => {
  for (const [role, slug] of [
    ["student", "sinh-vien"],
    ["lecturer", "giang-vien"],
  ]) {
    const legacy = "/lam-viec/nhom/tao-moi?courseId=course-1";
    const web = toWebPath(legacy, { role, roles: [role] });
    assert.equal(
      web,
      "/project-design/" + slug + "/nhom/tao-moi?courseId=course-1",
    );
    const parsed = fromWebPath(web);
    assert.equal(parsed.pathname, "/lam-viec/nhom/tao-moi");
    assert.equal(
      new URLSearchParams(parsed.search).get("courseId"),
      "course-1",
    );
  }
});

test("course workflows remain children of the selected course for both academic roles", () => {
  for (const role of ["student", "lecturer"]) {
    const slug = role === "student" ? "sinh-vien" : "giang-vien";
    for (const [section, tail] of [
      ["groups", "nhom-va-bau-truong-nhom"],
      ["approvals", "duyet-de-tai"],
      ["projects", "du-an-thuc-hien"],
    ]) {
      const legacy =
        "/lam-viec/hoc-vu/lop-hoc-phan/course-1?courseSection=" + section;
      const web = toWebPath(legacy, { role, roles: [role] });
      assert.equal(
        web,
        "/project-design/" + slug + "/hoc-vu/lop-hoc-phan/course-1/" + tail,
      );
      const parsed = fromWebPath(web);
      assert.equal(parsed.pathname, "/lam-viec/hoc-vu/lop-hoc-phan/course-1");
      assert.equal(
        new URLSearchParams(parsed.search).get("courseSection"),
        section,
      );
    }
  }
});

test("subjects and class detail URLs stay distinct while old class deep links resolve", () => {
  const roles = ["student"];
  assert.equal(
    toWebPath("/lam-viec/hoc-vu/hoc-phan/subject-a", {
      role: "student",
      roles,
    }),
    "/project-design/sinh-vien/hoc-vu/hoc-phan/subject-a",
  );
  assert.equal(
    toWebPath("/lam-viec/hoc-vu/lop-hoc-phan/class-a?courseSection=groups", {
      role: "student",
      roles,
    }),
    "/project-design/sinh-vien/hoc-vu/lop-hoc-phan/class-a/nhom-va-bau-truong-nhom",
  );
  assert.equal(
    fromWebPath("/project-design/sinh-vien/hoc-vu/hoc-phan/class-a/tong-quan")
      .pathname,
    "/lam-viec/hoc-vu/lop-hoc-phan/class-a",
  );
});
