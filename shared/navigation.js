export const WEB_BASE = "/project-design";
export const USER_LOGIN_PATH = WEB_BASE + "/cong-khai/dang-nhap";
export const ADMIN_LOGIN_PATH = WEB_BASE + "/cong-khai/dang-nhap-quan-tri";
export const ROLE_SLUGS = {
  student: "sinh-vien",
  lecturer: "giang-vien",
  expert: "chuyen-gia",
  admin: "quan-tri-vien",
};
export const ROLE_LABELS = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};
const roleNames = Object.keys(ROLE_SLUGS),
  slugRoles = Object.fromEntries(
    Object.entries(ROLE_SLUGS).map(([r, s]) => [s, r]),
  );
const MAIN = {
  "": "tong-quan",
  "hoc-vu": "hoc-vu",
  "nhiem-vu": "nhiem-vu",
  nhom: "nhom",
  "tin-nhan": "tin-nhan",
  "khao-sat": "khao-sat",
  "chuyen-gia": "danh-ba-chuyen-gia",
  "yeu-cau": "yeu-cau-gop-y",
  "ho-so": "ho-so-chuyen-gia",
  "tai-khoan": "tai-khoan-ca-nhan",
  "tep-ca-nhan": "tep-ca-nhan",
  "ho-so-du-an": "ho-so-du-an",
  "bai-nop": "bai-nop",
  "canh-bao-tien-do": "canh-bao-tien-do",
  "tro-ly-ai": "tro-ly-ai",
  "huong-dan": "huong-dan",
  "thong-bao": "thong-bao",
  "quan-tri": "quan-tri-he-thong",
  "quan-tri-hoc-vu": "quan-tri-hoc-vu",
  "giam-sat": "giam-sat-va-bao-cao",
};
const ACADEMIC = {
  semesters: "hoc-ky",
  courses: "lop-hoc-phan",
  subjects: "hoc-phan",
  enrollments: "ghi-danh",
  rubrics: "tieu-chi",
  appeals: "khieu-nai",
  email: "email",
};
const SYSTEM = {
  accounts: "tai-khoan",
  categories: "linh-vuc",
  enrollment: "ghi-danh",
};
const GROUPS = {
  all: "tat-ca",
  student: "sinh-vien",
  academic: "giang-vien-va-chuyen-gia",
  staff: "nhan-su",
};
const SECTIONS = [
  {
    re: /^\/lam-viec\/hoc-vu$/,
    key: "studySection",
    initial: "courses",
    values: {
      courses: "hoc-phan-cua-toi",
      enrollment: "xin-ghi-danh",
      appeals: "khieu-nai",
    },
  },
  {
    re: /^\/lam-viec\/hoc-vu\/lop-hoc-phan\/[^/]+$/,
    key: "courseSection",
    initial: "overview",
    values: {
      overview: "tong-quan",
      groups: "nhom-va-bau-truong-nhom",
      approvals: "duyet-de-tai",
      projects: "du-an-thuc-hien",
      students: "sinh-vien",
      topics: "de-tai",
      milestones: "giao-moc",
    },
  },
  {
    re: /^\/lam-viec\/hoc-vu\/nhom\/[^/]+$/,
    key: "groupSection",
    initial: "plan",
    values: {
      plan: "ke-hoach",
      topic: "de-tai",
      reports: "bao-cao",
      opinions: "y-kien",
      contributions: "dong-gop",
      grades: "diem",
    },
  },
  {
    re: /^\/lam-viec\/nhiem-vu\/[^/]+$/,
    key: "taskSection",
    initial: "work",
    values: { work: "noi-dung", comments: "trao-doi", history: "lich-su" },
  },
  {
    re: /^\/lam-viec\/yeu-cau\/[^/]+$/,
    key: "requestSection",
    initial: "content",
    values: {
      content: "noi-dung",
      response: "phan-hoi",
      appointments: "lich-phong-van",
      history: "lich-su",
    },
  },
];
const GALLERY = {
  "/thu-vien-giao-dien": "",
  "/dang-nhap": "dang-nhap",
  "/trang-thai": "trang-thai",
  "/sinh-vien": "sinh-vien/tong-quan",
  "/sinh-vien/nhom": "sinh-vien/nhom",
  "/sinh-vien/ke-hoach": "sinh-vien/ke-hoach",
  "/sinh-vien/nhiem-vu": "sinh-vien/nhiem-vu",
  "/sinh-vien/bao-cao": "sinh-vien/bao-cao",
  "/khao-sat": "khao-sat",
  "/giang-vien": "giang-vien/tong-quan",
  "/giang-vien/hang-duyet": "giang-vien/hang-duyet",
  "/giang-vien/ket-qua": "giang-vien/ket-qua",
  "/cham": "nguoi-cham/danh-gia",
  "/quan-tri": "quan-tri-vien/tong-quan",
};
const reverse = (map, value) =>
  Object.keys(map).find((key) => map[key] === value);
const join = (path, query, hash = "") =>
  path + (query.toString() ? "?" + query : "") + hash;
function url(value) {
  const text =
    typeof value === "string"
      ? value
      : (value.pathname ?? "/") + (value.search ?? "") + (value.hash ?? "");
  if (
    !text.startsWith("/") ||
    text.startsWith("//") ||
    /[\\\u0000-\u001f]/.test(text) ||
    /%(?:2f|5c|00)/i.test(text.split(/[?#]/)[0]) ||
    /(?:^|\/)\.{1,2}(?:\/|$)/.test(text.split("?")[0])
  )
    return null;
  try {
    return new URL(text, "https://project-design.invalid");
  } catch {
    return null;
  }
}
export function isAppPath(value) {
  const u = url(value);
  return (
    !!u &&
    (u.pathname === "/lam-viec" ||
      u.pathname.startsWith("/lam-viec/") ||
      u.pathname === WEB_BASE ||
      u.pathname.startsWith(WEB_BASE + "/") ||
      u.pathname.startsWith("/khao-sat-cong-khai/"))
  );
}
export function loginPathForRole(role, returnTo) {
  const path = role === "admin" ? ADMIN_LOGIN_PATH : USER_LOGIN_PATH,
    params = new URLSearchParams();
  if (returnTo && isAppPath(returnTo)) params.set("returnTo", returnTo);
  return join(path, params);
}
export function allowedRoles(path) {
  if (
    path === "/lam-viec" ||
    /^\/lam-viec\/(?:thong-bao|tai-khoan|tep-ca-nhan|huong-dan)(?:\/|$)/.test(
      path,
    )
  )
    return roleNames;
  if (
    /^\/lam-viec\/(?:ho-so-du-an|canh-bao-tien-do|bai-nop|tro-ly-ai)(?:\/|$)/.test(path)
  )
    return ["student", "lecturer"];
  if (/^\/lam-viec\/(?:quan-tri(?:-hoc-vu)?|giam-sat)(?:\/|$)/.test(path))
    return ["admin"];
  if (/^\/lam-viec\/ho-so(?:\/|$)/.test(path)) return ["expert"];
  if (/^\/lam-viec\/tin-nhan(?:\/|$)/.test(path))
    return ["student", "lecturer"];
  if (path === "/lam-viec/nhiem-vu") return ["student", "lecturer"];
  if (/^\/lam-viec\/khao-sat(?:\/|$)/.test(path))
    return path === "/lam-viec/khao-sat" || /\/(?:moi|sua)$/.test(path)
      ? ["student"]
      : ["student", "lecturer"];
  if (/^\/lam-viec\/(?:hoc-vu|nhom|nhiem-vu|binh-chon)(?:\/|$)/.test(path))
    return ["student", "lecturer"];
  if (/^\/lam-viec\/(?:chuyen-gia|yeu-cau)(?:\/|$)/.test(path))
    return ["student", "lecturer", "expert"];
  return [];
}
export function pickRole(path, roles = [], preferred) {
  const allowed = allowedRoles(path);
  if (
    preferred &&
    allowed.includes(preferred) &&
    (!roles.length || roles.includes(preferred))
  )
    return preferred;
  return (
    roleNames.find((r) => roles.includes(r) && allowed.includes(r)) ??
    roles.find((r) => roleNames.includes(r)) ??
    allowed[0] ??
    "student"
  );
}
export const roleHome = (role) =>
  WEB_BASE + "/" + ROLE_SLUGS[role] + "/tong-quan";
export const publicSurveyPath = (slug) =>
  WEB_BASE + "/cong-khai/khao-sat/" + encodeURIComponent(slug);
export function fromWebPath(value) {
  const u = url(value);
  if (!u) return null;
  const path = u.pathname.replace(/\/+$/, "") || "/",
    params = new URLSearchParams(u.search),
    hash = u.hash;
  if (!path.startsWith(WEB_BASE + "/") && path !== WEB_BASE)
    return {
      pathname: path,
      search: u.search,
      hash,
      role: null,
      canonical: false,
    };
  if (path === WEB_BASE)
    return {
      pathname: "/lam-viec",
      search: u.search,
      hash,
      role: null,
      canonical: true,
    };
  const parts = path.slice(WEB_BASE.length + 1).split("/"),
    role = slugRoles[parts[0]];
  if (parts[0] === "cong-khai") {
    const sub = parts.slice(1).join("/");
    if (
      ["chinh-sach-bao-mat", "quen-mat-khau", "dat-lai-mat-khau"].includes(sub)
    )
      return {
        pathname: "/" + sub,
        search: u.search,
        hash,
        role: null,
        canonical: true,
      };
    if (
      sub === "dang-nhap" ||
      sub === "dang-ky" ||
      sub === "dang-nhap-quan-tri"
    ) {
      params.set(
        "auth",
        sub === "dang-ky"
          ? "register"
          : sub === "dang-nhap-quan-tri"
            ? "admin"
            : "login",
      );
      return {
        pathname: "/lam-viec",
        search: "?" + params,
        hash,
        role: null,
        canonical: true,
      };
    }
    if (parts[1] === "khao-sat" && parts.length === 3)
      return {
        pathname: "/khao-sat-cong-khai/" + parts[2],
        search: u.search,
        hash,
        role: null,
        canonical: true,
      };
    if (parts[1] === "thu-vien") {
      const old = reverse(GALLERY, parts.slice(2).join("/"));
      if (old !== undefined)
        return {
          pathname: old,
          search: u.search,
          hash,
          role: null,
          canonical: true,
        };
    }
    return null;
  }
  if (!role) return null;
  let tail = parts.slice(1),
    legacy;
  if (tail[0] === "hoc-vu" && tail[1] === "hoc-phan" && tail.length >= 4)
    tail[1] = "lop-hoc-phan";
  if (!tail.length || tail[0] === "tong-quan") {
    if (tail.length > 1) return null;
    legacy = "/lam-viec";
  } else if (tail[0] === "nhom" && tail[1] === "binh-chon") {
    legacy = "/lam-viec/binh-chon/" + tail.slice(2).join("/");
  } else {
    const key = reverse(MAIN, tail[0]);
    if (key === undefined || !key) return null;
    legacy = "/lam-viec/" + [key, ...tail.slice(1)].join("/");
    if (key === "quan-tri-hoc-vu") {
      if (tail.length === 1) {
        legacy = "/lam-viec/quan-tri-hoc-vu";
        params.set("tab", "semesters");
      } else if (tail.length === 2) {
        const tab = reverse(ACADEMIC, tail[1]);
        if (!tab) return null;
        legacy = "/lam-viec/quan-tri-hoc-vu";
        params.set("tab", tab);
      } else {
        if (!["hoc-ky", "hoc-phan", "lop-hoc-phan"].includes(tail[1]))
          return null;
        params.set(
          "tab",
          tail[1] === "hoc-ky"
            ? "semesters"
            : tail[1] === "hoc-phan"
              ? "subjects"
              : "courses",
        );
      }
    } else if (key === "quan-tri") {
      if (tail.length === 1) {
        legacy = "/lam-viec/quan-tri";
        params.set("adminSection", "accounts");
      } else if (
        tail[1] === "tai-khoan" &&
        tail.length === 3 &&
        reverse(GROUPS, tail[2])
      ) {
        legacy = "/lam-viec/quan-tri";
        params.set("adminSection", "accounts");
        params.set("group", reverse(GROUPS, tail[2]));
      } else if (tail.length === 2) {
        const section = reverse(SYSTEM, tail[1]);
        if (!section) return null;
        legacy = "/lam-viec/quan-tri";
        params.set("adminSection", section);
      } else if (tail[1] !== "tai-khoan" || tail.length !== 3) return null;
    } else {
      for (const section of SECTIONS) {
        const base = "/lam-viec/" + [key, ...tail.slice(1, -1)].join("/"),
          selection = reverse(section.values, tail.at(-1));
        if (section.re.test(base) && selection) {
          legacy = base;
          params.set(section.key, selection);
          break;
        }
      }
    }
  }
  return {
    pathname: legacy,
    search: params.toString() ? "?" + params : "",
    hash,
    role,
    canonical: true,
  };
}
export function toWebPath(value, { role, roles = [] } = {}) {
  const u = url(value);
  if (!u) return typeof value === "string" ? value : "/";
  let path = u.pathname.replace(/\/+$/, "") || "/",
    params = new URLSearchParams(u.search),
    hash = u.hash,
    explicitRole = null;
  if (path.startsWith(WEB_BASE + "/") || path === WEB_BASE) {
    const parsed = fromWebPath(value);
    if (!parsed) return join(path, params, hash);
    if (parsed.role) {
      role = parsed.role;
      explicitRole = parsed.role;
    }
    path = parsed.pathname;
    params = new URLSearchParams(parsed.search);
  }
  if (path === "/") return join(WEB_BASE, params, hash);
  if (
    ["/chinh-sach-bao-mat", "/quen-mat-khau", "/dat-lai-mat-khau"].includes(
      path,
    )
  )
    return join(WEB_BASE + "/cong-khai" + path, params, hash);
  if (path in GALLERY)
    return join(
      WEB_BASE +
        "/cong-khai/thu-vien" +
        (GALLERY[path] ? "/" + GALLERY[path] : ""),
      params,
      hash,
    );
  if (path.startsWith("/khao-sat-cong-khai/"))
    return join(
      WEB_BASE +
        "/cong-khai/khao-sat/" +
        path.slice("/khao-sat-cong-khai/".length),
      params,
      hash,
    );
  if (path !== "/lam-viec" && !path.startsWith("/lam-viec/"))
    return join(path, params, hash);
  if (params.has("auth")) {
    const auth =
      params.get("auth") === "register"
        ? "dang-ky"
        : params.get("auth") === "admin"
          ? "dang-nhap-quan-tri"
          : "dang-nhap";
    params.delete("auth");
    return join(WEB_BASE + "/cong-khai/" + auth, params, hash);
  }
  if (!role && !roles.length) {
    const supplied = params.get("returnTo"),
      target = join(path, params, hash),
      loginRole =
        allowedRoles(path).length === 1 && allowedRoles(path)[0] === "admin"
          ? "admin"
          : null;
    params = new URLSearchParams();
    if (supplied && isAppPath(supplied)) params.set("returnTo", supplied);
    else if (path !== "/lam-viec") params.set("returnTo", target);
    return join(
      loginRole === "admin" ? ADMIN_LOGIN_PATH : USER_LOGIN_PATH,
      params,
      hash,
    );
  }
  const selected = explicitRole ?? pickRole(path, roles, role),
    base = WEB_BASE + "/" + ROLE_SLUGS[selected];
  if (path === "/lam-viec") return join(base + "/tong-quan", params, hash);
  let pieces = path.slice("/lam-viec/".length).split("/"),
    tail;
  if (pieces[0] === "binh-chon")
    tail = "nhom/binh-chon/" + pieces.slice(1).join("/");
  else {
    tail =
      (MAIN[pieces[0]] ?? pieces[0]) +
      (pieces.length > 1 ? "/" + pieces.slice(1).join("/") : "");
    if (pieces[0] === "quan-tri-hoc-vu") {
      if (pieces.length === 1)
        tail += "/" + (ACADEMIC[params.get("tab")] ?? "hoc-ky");
      params.delete("tab");
    } else if (pieces[0] === "quan-tri" && pieces.length === 1) {
      const section = SYSTEM[params.get("adminSection")] ?? "tai-khoan";
      tail += "/" + section;
      if (section === "tai-khoan") {
        tail += "/" + (GROUPS[params.get("group")] ?? "sinh-vien");
        params.delete("group");
      }
      params.delete("adminSection");
    } else
      for (const section of SECTIONS)
        if (section.re.test(path)) {
          tail +=
            "/" +
            (section.values[params.get(section.key)] ??
              section.values[section.initial]);
          params.delete(section.key);
          break;
        }
  }
  if (pieces[0] === "quan-tri" && pieces.length > 1)
    params.delete("adminSection");
  return join(base + "/" + tail, params, hash);
}
