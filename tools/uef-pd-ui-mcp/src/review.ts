/**
 * Kiểm tra tĩnh mã UI theo chuẩn UEF Project Design. Dựa trên mẫu (heuristic): bắt lỗi phổ biến,
 * không thay thế review của người và kiểm thử truy cập thật.
 */

export type Severity = "error" | "warn";

export interface Finding {
  rule: string;
  severity: Severity;
  line: number;
  snippet: string;
  message: string;
  fix: string;
}

interface Ctx {
  code: string;
  lines: string[];
  filename: string;
  isCss: boolean;
  isAdapter: boolean;
  isTokens: boolean;
  /** tokens.css / ui.css là nguồn design system, được phép chứa giá trị màu gốc */
  isDesignSource: boolean;
}

interface Rule {
  id: string;
  severity: Severity;
  message: string;
  fix: string;
  check: (ctx: Ctx) => number[]; // trả về index ký tự (cho full-code) hoặc -line-1 (cho theo dòng)
}

// ---------- tiện ích ----------

function lineOf(code: string, index: number): number {
  let n = 1;
  for (let i = 0; i < index && i < code.length; i++)
    if (code.charCodeAt(i) === 10) n++;
  return n;
}

const isCommentLine = (l: string) => /^\s*(\/\/|\/\*|\*)/.test(l);

/** Dòng (1-based) khớp regex, bỏ dòng comment. Mã hóa thành số âm để phân biệt với index ký tự. */
function byLine(
  ctx: Ctx,
  re: RegExp,
  skip?: (line: string) => boolean,
): number[] {
  const out: number[] = [];
  ctx.lines.forEach((l, i) => {
    if (isCommentLine(l)) return;
    if (skip && skip(l)) return;
    re.lastIndex = 0;
    if (re.test(l)) out.push(-(i + 1));
  });
  return out;
}

/** Tìm thẻ JSX mở `<tag ...>` có xét ngoặc nhọn/chuỗi để không bị cắt bởi `=>`. */
function jsxTags(
  code: string,
  tag: string,
): { start: number; end: number; text: string; selfClosing: boolean }[] {
  const out: {
    start: number;
    end: number;
    text: string;
    selfClosing: boolean;
  }[] = [];
  const re = new RegExp(`<${tag}(?=[\\s/>])`, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    let i = m.index + m[0].length;
    let depth = 0;
    let quote: string | null = null;
    for (; i < code.length; i++) {
      const c = code[i];
      if (quote) {
        if (c === quote && code[i - 1] !== "\\") quote = null;
        continue;
      }
      if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    const text = code.slice(m.index, i + 1);
    out.push({
      start: m.index,
      end: i + 1,
      text,
      selfClosing: /\/\s*>$/.test(text),
    });
  }
  return out;
}

const hasAttr = (tagText: string, attr: string) =>
  new RegExp(`\\s${attr}\\s*=`).test(tagText);

// ---------- luật ----------

const RULES: Rule[] = [
  {
    id: "raw-color",
    severity: "error",
    message: "Mã màu rời (hex/rgb/hsl) ngoài tokens.css.",
    fix: "Dùng biến var(--pd-…) từ tokens.css (gọi uefui_get_tokens) hoặc class pd-* có sẵn.",
    check: (ctx) =>
      ctx.isDesignSource
        ? []
        : byLine(
            ctx,
            /(?<![\w&/-])#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgba?|hsla?)\(/,
            (l) => /\b(href|to|id)=["'{`]/.test(l),
          ),
  },
  {
    id: "named-color",
    severity: "warn",
    message: "Màu đặt theo tên (red, blue…) thay vì token.",
    fix: "Dùng var(--pd-danger), var(--pd-primary)… theo vai trò.",
    check: (ctx) =>
      ctx.isDesignSource
        ? []
        : byLine(
            ctx,
            /\b(color|background|fill|stroke|border-color|borderColor)\s*:\s*["']?(red|blue|green|black|white|gray|grey|orange|yellow|purple|pink)\b/i,
          ),
  },
  {
    id: "font-family",
    severity: "warn",
    message: "Đặt font riêng thay vì --pd-font (Be Vietnam Pro).",
    fix: "Xóa font-family hoặc dùng var(--pd-font).",
    check: (ctx) =>
      ctx.isTokens
        ? []
        : byLine(
            ctx,
            /font-?family\s*:\s*["'`]?(?!\s*(var\(--pd-font|inherit))/i,
          ),
  },
  {
    id: "uppercase",
    severity: "warn",
    message: "Chữ IN HOA làm nhãn/tiêu đề.",
    fix: "Dùng chữ thường câu (sentence case); nhấn mạnh bằng cỡ/độ đậm.",
    check: (ctx) => [
      ...byLine(ctx, /text-?transform\s*:\s*["']?uppercase/i),
      ...(ctx.isCss
        ? []
        : byLine(ctx, />\s*\p{Lu}{2,}(?:\s+\p{Lu}{2,})+\s*</u)),
    ],
  },
  {
    id: "gradient",
    severity: "warn",
    message: "Gradient trang trí.",
    fix: "Chỉ hero dùng class pd-hero có sẵn; khối khác dùng màu nền phẳng từ token.",
    check: (ctx) =>
      ctx.isDesignSource ? [] : byLine(ctx, /(linear|radial|conic)-gradient\(/),
  },
  {
    id: "emoji",
    severity: "error",
    message: "Emoji trong giao diện.",
    fix: "Dùng <Icon name=…/> từ kit.",
    check: (ctx) => byLine(ctx, /(?![©®™])\p{Extended_Pictographic}/u),
  },
  {
    id: "clickable-non-interactive",
    severity: "error",
    message:
      "onClick trên phần tử không tương tác (div/span/li/td/tr/p/img/section).",
    fix: "Dùng <Button>, <button> hoặc <Link>/LinkButton để có bàn phím + focus.",
    check: (ctx) =>
      ctx.isCss
        ? []
        : [
            "div",
            "span",
            "li",
            "td",
            "tr",
            "p",
            "img",
            "section",
            "article",
          ].flatMap((t) =>
            jsxTags(ctx.code, t)
              // Ngoại lệ: lớp nền của dialog đóng khi bấm ra ngoài (bàn phím đã có Esc trong ConfirmDialog)
              .filter(
                (x) =>
                  hasAttr(x.text, "onClick") && !/currentTarget/.test(x.text),
              )
              .map((x) => x.start),
          ),
  },
  {
    id: "role-button",
    severity: "warn",
    message: 'role="button" trên phần tử tự dựng.',
    fix: "Dùng <button> thật (component Button).",
    check: (ctx) => byLine(ctx, /role=["']button["']/),
  },
  {
    id: "icon-button-label",
    severity: "error",
    message: "Nút chỉ có icon nhưng thiếu aria-label.",
    fix: 'Thêm aria-label nói rõ hành động, vd aria-label="Đóng chi tiết".',
    check: (ctx) => {
      if (ctx.isCss) return [];
      const out: number[] = [];
      for (const t of jsxTags(ctx.code, "Button")) {
        if (
          t.selfClosing &&
          hasAttr(t.text, "icon") &&
          !hasAttr(t.text, "aria-label") &&
          !hasAttr(t.text, "aria-labelledby")
        )
          out.push(t.start);
      }
      for (const t of jsxTags(ctx.code, "button")) {
        if (
          t.selfClosing ||
          hasAttr(t.text, "aria-label") ||
          hasAttr(t.text, "aria-labelledby")
        )
          continue;
        const close = ctx.code.indexOf("</button>", t.end);
        if (close < 0) continue;
        const inner = ctx.code.slice(t.end, close).trim();
        if (
          /^<Icon\b[^]*\/>$/.test(inner) &&
          !/<Icon\b[^>]*\blabel=/.test(inner)
        )
          out.push(t.start);
      }
      return out;
    },
  },
  {
    id: "input-label",
    severity: "error",
    message: "Ô nhập (input/textarea/select) không gắn nhãn.",
    fix: "Bọc trong <label>, hoặc thêm id + <label htmlFor>, hoặc aria-label. Ô lý do dùng ReasonField.",
    check: (ctx) => {
      if (ctx.isCss) return [];
      const out: number[] = [];
      for (const tag of ["input", "textarea", "select"]) {
        for (const t of jsxTags(ctx.code, tag)) {
          if (/type=["']hidden["']/.test(t.text)) continue;
          if (
            hasAttr(t.text, "aria-label") ||
            hasAttr(t.text, "aria-labelledby") ||
            hasAttr(t.text, "id")
          )
            continue;
          const before = ctx.code.slice(0, t.start);
          if (before.lastIndexOf("<label") > before.lastIndexOf("</label>"))
            continue;
          out.push(t.start);
        }
      }
      return out;
    },
  },
  {
    id: "img-alt",
    severity: "error",
    message: "<img> thiếu alt.",
    fix: 'Thêm alt mô tả (hoặc alt="" nếu chỉ trang trí).',
    check: (ctx) =>
      ctx.isCss
        ? []
        : jsxTags(ctx.code, "img")
            .filter((t) => !hasAttr(t.text, "alt"))
            .map((t) => t.start),
  },
  {
    id: "official-logo",
    severity: "error",
    message: "Có vẻ dùng logo/con dấu UEF.",
    fix: 'Không dùng logo/con dấu khi chưa có asset chính thức; dùng wordmark "Project Design" + ô "PD" trong AppShell.',
    check: (ctx) =>
      byLine(ctx, /logo[-_ ]?uef|uef[-_ ]?logo|con[ _-]?d[aấ]u|\bseal\b/i),
  },
  {
    id: "status-dropdown",
    severity: "error",
    message: "Đổi trạng thái bằng dropdown/select.",
    fix: "Render nút hành động có tên từ availableTaskActions()/TASK_TRANSITIONS; hành động cần lý do dùng ReasonField.",
    check: (ctx) => {
      if (ctx.isCss) return [];
      const out = jsxTags(ctx.code, "select")
        .filter(
          (t) =>
            !hasAttr(t.text, "data-filter") &&
            /status|state|trạng thái|trang_?thai/i.test(
              t.text.replace(/\sdisabled\s*=\s*\{[^}]*\}/g, ""),
            ),
        )
        .map((t) => t.start);
      return out;
    },
  },
  {
    id: "drag-status",
    severity: "warn",
    message: "Kéo-thả có thể đang dùng để đổi trạng thái.",
    fix: "Đổi trạng thái chỉ qua nút hành động có tên; kéo-thả không có lý do/kiểm tra quyền.",
    check: (ctx) => byLine(ctx, /\b(draggable|onDragStart|onDrop)\b/),
  },
  {
    id: "hardcoded-score",
    severity: "error",
    message: "Điểm/trọng số/thang điểm được gán cứng.",
    fix: 'Không tự đặt điểm hay công thức. Lấy từ adapter; chưa có thì <NotConfigured label="Công thức điểm chưa cấu hình" />.',
    check: (ctx) => [
      ...byLine(
        ctx,
        /\b(score|scores|grade|gpa|diem|tongDiem|totalScore|finalScore)\b\s*[:=]\s*["'`]?\d/i,
      ),
      ...byLine(ctx, /(?<![\w-])(weight|weights|trongSo)\b\s*[:=]\s*[\d[{]/i),
      // "8.5/10" chỉ tính khi cùng dòng có ngữ cảnh điểm (tránh nhầm ngày dd/10)
      ...byLine(ctx, /\b\d{1,2}(?:[.,]\d+)?\s*\/\s*10\b/).filter((n) =>
        /điểm|diem|score|grade|thang/i.test(ctx.lines[-n - 1]),
      ),
    ],
  },
  {
    id: "averaged-result",
    severity: "error",
    message: "Tính trung bình/tổng hợp điểm hoặc kết quả.",
    fix: "Kết quả nhóm ≠ trung bình cá nhân. Không tự cộng/trung bình/làm tròn; hiển thị giá trị server trả về hoặc NotConfigured.",
    check: (ctx) =>
      byLine(
        ctx,
        /\b(average|avg|mean|trungBinh)\w*\s*(?:\(|=)|\.reduce\([^\n]*\/\s*[\w.]+\.length/i,
      ).filter((n) =>
        /score|result|diem|điểm|grade|ketQua|kết quả|individual|level/i.test(
          ctx.lines[-n - 1],
        ),
      ),
  },
  {
    id: "percent-progress",
    severity: "warn",
    message: "Hiển thị % tiến độ.",
    fix: "Ưu tiên số đếm x/y (taskCompletion, mốc đạt/mốc đến hạn). Không dùng một % chung cho nhiều khái niệm.",
    check: (ctx) =>
      ctx.isCss
        ? []
        : byLine(ctx, /(\}|\d)\s*%/, (l) =>
            /(width|height|flex|basis|left|top|right|bottom|inset|translate|radius|minmax|calc|style|opacity|gradient|keyframes|aria-valuenow|insight\.(?:actual|expected)|policy\.minimumElapsed|\bmax\b|\bmin\b|upload|UPLOADING|tải lên)/i.test(
              l,
            ),
          ),
  },
  {
    id: "secret",
    severity: "error",
    message: "Có thể đang nhúng secret/token/khóa/đường dẫn lưu trữ.",
    fix: "Xóa khỏi mã client. Secret chỉ ở server; minh chứng tải qua hành động có quyền, không hiện storage key/bucket.",
    check: (ctx) => [
      ...byLine(
        ctx,
        /\b(api[_-]?key|secret|password|passwd|access[_-]?token|refresh[_-]?token|private[_-]?key|client[_-]?secret)\b\s*[:=]\s*["'`][^"'`]{4,}/i,
      ),
      ...byLine(
        ctx,
        /\bsk-[A-Za-z0-9_-]{12,}|\bAKIA[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{12,}/,
      ),
      ...(ctx.isAdapter
        ? []
        : byLine(
            ctx,
            /storage[_-]?key|storageKey|\bbucket\b|s3:\/\/|\.amazonaws\.com/i,
          )),
    ],
  },
  {
    id: "console-log",
    severity: "warn",
    message:
      "console.* trong mã UI (có thể lộ dữ liệu cá nhân, token, câu trả lời khảo sát).",
    fix: "Xóa; lỗi hiển thị qua ErrorState với requestId.",
    check: (ctx) =>
      byLine(ctx, /\bconsole\.(log|debug|info|table|dir|error|warn)\s*\(/),
  },
  {
    id: "stack-trace",
    severity: "error",
    message: "Hiển thị stack/thông điệp lỗi thô.",
    fix: "Dùng <ErrorState kind={err.kind} requestId={err.requestId} />.",
    check: (ctx) =>
      byLine(ctx, /\{\s*\w*(e|err|error)\??\.(stack|message)\s*\}|\.stack\b/),
  },
  {
    id: "dangerous-html",
    severity: "error",
    message: "dangerouslySetInnerHTML.",
    fix: "Render văn bản thường; nội dung người dùng không được chèn HTML.",
    check: (ctx) => byLine(ctx, /dangerouslySetInnerHTML/),
  },
  {
    id: "survey-identity",
    severity: "error",
    message: "Khảo sát ẩn danh nhưng mã có đọc danh tính người trả lời.",
    fix: "Không hiển thị tên/mã SV/email/avatar/initials của người trả lời ở bất kỳ màn nào của khảo sát ẩn danh.",
    check: (ctx) =>
      /survey|khảo sát|khao_?sat/i.test(ctx.code) &&
      /anonymous|ẩn danh|an_?danh/i.test(ctx.code)
        ? byLine(
            ctx,
            /\b(respondent|responder|nguoiTraLoi|answeredBy|submittedBy|author|student|user)\??\.(name|fullName|email|studentId|code|initials|avatar)\b/,
          )
        : [],
  },
  {
    id: "native-dialog",
    severity: "error",
    message: "alert/confirm/prompt của trình duyệt.",
    fix: "Dùng ConfirmDialog (+ ReasonField nếu cần lý do), Banner hoặc Toast.",
    check: (ctx) =>
      byLine(ctx, /(?<![\w.])(window\.)?(alert|confirm|prompt)\s*\(\s*["'`]/),
  },
  {
    id: "direct-fetch",
    severity: "error",
    message: "Gọi API trực tiếp trong component.",
    fix: "Thêm method vào DataAdapter (src/adapters/types.ts), cài ở http.ts + mock.ts, gọi qua adapter và <Resource>.",
    check: (ctx) =>
      ctx.isAdapter
        ? []
        : byLine(ctx, /(?<![\w.])fetch\s*\(|\baxios\b|new\s+XMLHttpRequest/),
  },
  {
    id: "mock-import",
    severity: "error",
    message: "Màn hình dùng trực tiếp dữ liệu/ngày demo của mock.",
    fix: "Import `adapter` từ src/adapters; dùng adapter.today() thay DEMO_TODAY; dữ liệu demo chỉ nằm trong mock.ts.",
    check: (ctx) =>
      ctx.isAdapter
        ? []
        : byLine(
            ctx,
            /from\s+["'][^"']*adapters\/mock["']|\bmockAdapter\b|\bDEMO_TODAY\b/,
          ),
  },
  {
    id: "demo-literal",
    severity: "error",
    message: "Dữ liệu/định danh demo nhúng trong màn hình.",
    fix: "Dữ liệu demo chỉ nằm trong src/adapters/mock.ts. Người dùng hiện tại lấy qua useViewer(); id/nhóm/học phần lấy từ dữ liệu adapter.",
    check: (ctx) =>
      ctx.isAdapter
        ? []
        : byLine(
            ctx,
            /\b(GRP|TOP|PD|SV)-DEMO\b|\b(GRP|TOP)-DEMO-\d|\b(student|lecturer|admin)-demo-\d|\b(SV|GV|Admin) Demo \d/,
          ),
  },
  {
    id: "group-size",
    severity: "warn",
    message: "Tự so sánh sĩ số nhóm bằng số cứng.",
    fix: "Dùng GROUP_SIZE và checkGroupSize(confirmed) từ src/domain/rules.ts (3–5).",
    check: (ctx) => [
      ...byLine(
        ctx,
        /\b(members?|thanhVien|confirmed)\w*(\.length)?\s*(<=?|>=?|===?)\s*\d\b/,
      ),
      ...byLine(ctx, /\b(min|max)(Members|GroupSize|Size)\b\s*[:=]\s*\d/),
    ],
  },
  {
    id: "generic-button-text",
    severity: "warn",
    message: "Nhãn nút chung chung hoặc tiếng Anh.",
    fix: 'Nêu rõ việc sẽ xảy ra, giữ tên trong cả luồng: "Gửi đăng ký" → "Đã gửi đăng ký".',
    check: (ctx) => {
      const out: number[] = [];
      const re =
        />\s*(Submit|OK|Ok|Cancel|Save|Delete|Confirm|Yes|No|Click here|Send|Edit|Close|Xác nhận|Đồng ý)\s*<\/(Button|button|LinkButton)>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(ctx.code))) out.push(m.index);
      return out;
    },
  },
  {
    id: "english-status",
    severity: "warn",
    message: "Nhãn trạng thái tự viết (tiếng Anh/không theo status.ts).",
    fix: "Dùng StatusChip meta={TASK_STATUS[x]} / REGISTRATION_STATUS / REVIEW_STATUS… để nhãn thống nhất.",
    check: (ctx) =>
      ctx.isCss
        ? []
        : byLine(
            ctx,
            />\s*(To ?do|In progress|Done|Pending|Approved|Rejected|Blocked|Draft|Submitted|In review|Finalized)\s*</i,
          ),
  },
  {
    id: "destructive-no-confirm",
    severity: "warn",
    message:
      "Hành động quan trọng (xóa, từ chối, chốt, vô hiệu hóa) không có ConfirmDialog.",
    fix: "Bọc bằng <ConfirmDialog> (focus nút an toàn); hành động cần lý do thêm <ReasonField>.",
    check: (ctx) => {
      if (/ConfirmDialog/.test(ctx.code)) return [];
      const out: number[] = [];
      const re =
        />[^<{]*(Xóa|Từ chối|Chốt kết quả|Vô hiệu hóa|Gửi phiếu|Delete|Reject|Finalize|Remove)[^<]*<\/(Button|button)>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(ctx.code))) out.push(m.index);
      return out;
    },
  },
  {
    id: "reopen-no-reason",
    severity: "warn",
    message: "Mở lại/Hủy/Báo bị chặn mà không có ô lý do.",
    fix: "Thêm <ReasonField> bắt buộc và gửi reason cùng mutation.",
    check: (ctx) => {
      if (/ReasonField|reason/i.test(ctx.code)) return [];
      const out: number[] = [];
      const re =
        />[^<{]*(Mở lại|Báo bị chặn|Hủy nhiệm vụ|Yêu cầu đổi đề tài)[^<]*<\/(Button|button)>/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(ctx.code))) out.push(m.index);
      return out;
    },
  },
  {
    id: "mock-success-message",
    severity: "warn",
    message: "Có thao tác ghi nhưng không phân biệt kết quả mock.",
    fix: 'Sau khi await mutation: nếu result.mock thì thông báo "(bản thử, chưa lưu lên máy chủ)". Không báo thành công trước khi promise resolve.',
    check: (ctx) => {
      if (ctx.isAdapter) return [];
      const re =
        /adapter\.(submit|transition|decide|set|request|create|update|delete)\w*\s*\(/g;
      const m = re.exec(ctx.code);
      return m && !/\.mock\b/.test(ctx.code) ? [m.index] : [];
    },
  },
  {
    id: "positive-tabindex",
    severity: "warn",
    message: "tabIndex dương làm lệch thứ tự focus.",
    fix: "Dùng thứ tự DOM; chỉ tabIndex={0} hoặc -1.",
    check: (ctx) => byLine(ctx, /tabIndex=\{?\s*["']?[1-9]/),
  },
];

export const REVIEW_RULE_IDS = RULES.map((r) => r.id);

export interface ReviewResult {
  filename: string;
  errors: number;
  warnings: number;
  findings: Finding[];
}

export function reviewCode(
  code: string,
  filename = "Component.tsx",
): ReviewResult {
  const ctx: Ctx = {
    code,
    lines: code.split("\n"),
    filename,
    isCss: /\.css$/i.test(filename),
    isAdapter: /(^|\/)adapters\//.test(filename),
    isTokens: /tokens\.css$/i.test(filename),
    isDesignSource: /(tokens|ui)\.css$/i.test(filename),
  };
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const rule of RULES) {
    for (const pos of rule.check(ctx)) {
      const line = pos < 0 ? -pos : lineOf(code, pos);
      const key = `${rule.id}:${line}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({
        rule: rule.id,
        severity: rule.severity,
        line,
        snippet: (ctx.lines[line - 1] ?? "").trim().slice(0, 160),
        message: rule.message,
        fix: rule.fix,
      });
    }
  }
  findings.sort((a, b) =>
    a.severity === b.severity
      ? a.line - b.line
      : a.severity === "error"
        ? -1
        : 1,
  );
  return {
    filename,
    errors: findings.filter((f) => f.severity === "error").length,
    warnings: findings.filter((f) => f.severity === "warn").length,
    findings,
  };
}

export function reviewMarkdown(r: ReviewResult): string {
  if (!r.findings.length)
    return `# Review \`${r.filename}\`\nKhông thấy vi phạm nào theo ${RULES.length} luật tự động. Vẫn cần tự kiểm tra: trạng thái tải/trống/lỗi, bàn phím, và dữ liệu đúng qua adapter.`;
  const head = `# Review \`${r.filename}\`\n${r.errors} lỗi · ${r.warnings} cảnh báo. Sửa hết lỗi trước khi bàn giao.\n`;
  const body = r.findings.map(
    (f) =>
      `- **${f.severity === "error" ? "Lỗi" : "Cảnh báo"}** \`${f.rule}\` dòng ${f.line}: ${f.message}\n  - Mã: \`${f.snippet.replace(/`/g, "'")}\`\n  - Sửa: ${f.fix}`,
  );
  return [head, ...body].join("\n");
}
