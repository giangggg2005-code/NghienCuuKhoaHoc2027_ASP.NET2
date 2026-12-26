# Quy ước chuyển backend Node.js sang ASP.NET Core + EF Core

Tài liệu này dành cho người (hoặc agent) chuyển từng module từ `backend/src/**.js`
sang `backend-dotnet/src/ProjectDesign.Api/**.cs`. Mục tiêu duy nhất: **hành vi quan sát
được giống hệt bản Node** (URL, mã trạng thái, JSON, mã lỗi, câu thông báo, SQL, quyền,
transaction, thứ tự kiểm tra). Frontend và bộ kiểm thử tích hợp hiện có không được sửa.

## 1. Nguyên tắc

1. Chuyển **từng dòng theo nghĩa**, không "cải tiến", không gộp/bỏ bước kiểm tra, không
   đổi thứ tự `ensure(...)`, không đổi câu chữ tiếng Việt, không đổi tên trường JSON.
2. **SQL giữ nguyên văn** (kể cả hint `WITH(UPDLOCK,HOLDLOCK)`, `SYSUTCDATETIME()`,
   alias cột). Tên tham số `@name` giữ nguyên. Không viết lại bằng LINQ.
3. Một tệp JS → một tệp C# cùng thư mục (PascalCase), `namespace ProjectDesign.Api.<ThưMục>`.
   Tên lớp theo bảng ở mục 7. Hàm `export function fooBar` → `public static ... FooBar`.
   Hàm nội bộ của tệp → `private static`.
4. Không sửa các tệp nền (mục 2) và không sửa tệp thuộc module của người khác. Thiếu gì
   ở lớp nền thì ghi vào báo cáo, **không** tự thêm vào tệp nền (trừ khi được giao).
5. Không thêm package NuGet. Đã có: EF Core SqlServer, MailKit, DocumentFormat.OpenXml.
6. Không seed dữ liệu, không tạo tài khoản/mật khẩu mặc định, không chạm DB Dev.
7. Ghi chú `// PORT-NOTE:` ngắn gọn tại nơi buộc phải khác bản Node (kèm lý do).

## 2. Lớp nền đã có (đọc mã trước khi viết)

| Tệp | Nội dung |
| --- | --- |
| `Lib/Js.cs` | `Obj`, `Js.Undefined`, JSON, ép kiểu kiểu JS, `Js.Re` |
| `Lib/Zod.cs` | `Z.*` – bản chuyển của zod 4 |
| `Lib/Errors.cs` | `AppError`, `ValidationError`, `Errors.Ensure` |
| `Lib/Http.cs` | `ctx.Body()/Query()/Param()/CurrentUser()/Events()`, `Http.Json` |
| `Lib/Repository.cs` | `Repository.GetUser/Audit/Notify/NewId/Paging/Like`, `DemoIdentity` |
| `Lib/ListQuery.cs` | `ListQuery.ListingInput(...)` |
| `Lib/Multipart.cs` | `Multipart.Single(...)` thay multer memory storage |
| `Lib/Passwords.cs`, `Lib/Navigation.cs`, `Shared/*.cs` | scrypt, URL thông báo, bảng điều hướng |
| `Db/Database.cs` | `db.Exec/Rows/One/Transaction`, `Tx`, `Database.HashKey` |
| `Auth/Session.cs` | `SessionManager`, `Gates.*`, `.Use(...)` |
| `Auth/CurrentUser.cs` | `CurrentUser`, `RoleContext` |
| `Groups/GroupAccess.cs`, `Groups/GroupConfiguration.cs` | `groupAccess`, cấu hình hoạt động nhóm |
| `Auth/Routes.cs`, `Auth/Security.cs` | **ví dụ mẫu** về route và service đã chuyển |

### 2.1 Mô hình giá trị kiểu JS

- Object JS → `Obj` (từ điển giữ thứ tự chèn; thứ tự khóa trong JSON trả về phải giống
  bản Node, kể cả khi dùng spread `{...a, b}` → `a.With(("b", b))` hoặc tạo `Obj` mới rồi gán lần lượt).
- Mảng → `List<object?>` hoặc `List<Obj>`. Chuỗi → `string`. Số → `double` (hoặc `int`
  khi chắc chắn nguyên). `true/false` → `bool`. `null` → `null`. `undefined` → `Js.Undefined`
  (bị bỏ khỏi JSON, như `JSON.stringify`).
- Truy cập: `o.Str("k")`, `o.Int("k")`, `o.Dbl("k")`, `o.Bool("k")`, `o.Date("k")`,
  `o.O("k")`, `o.Arr("k")`, `o.Get("k")`, `o.Has("k")` (phân biệt thiếu khóa với null),
  `o.Truthy("k")` (tính truthy kiểu JS).
- `x ?? y` của JS coi cả `undefined` và `null`; `x || y` dùng `Js.Truthy`.
- Dòng SQL trả về là `Obj`: GUID là chuỗi **chữ thường**, `datetime2` là `DateTime` UTC,
  `decimal`/`float` là `double`, `int` là `int`, `bigint` là `long`, `bit` là `bool`.
  JSON xuất ngày theo `toISOString()` (`yyyy-MM-ddTHH:mm:ss.fffZ`).
- So sánh số từ DB: dùng `o.Int/Dbl`, không ép `(int)o["k"]` (kiểu thực có thể là `long`/`double`).
- Regex của JS: dùng `Js.Re(pattern, flags)` (đã đổi `$` → `\z`, `\d`/`\w` ASCII). Không
  dùng `new Regex` trực tiếp cho pattern chép từ JS.
- `String(v)` → `Js.JsString(v)`, `Number(v)` → `Js.Number(v)`, `new Date()` → `Js.Now()`,
  `Date.now()` → `Js.NowMs()`, `s.trim()` → `Js.Trim(s)`, `randomUUID()` → `Repository.NewId()`.
- `toLowerCase()/toUpperCase()` → `ToLowerInvariant()/ToUpperInvariant()`. So sánh chuỗi
  luôn ordinal (`==`, `StringComparison.Ordinal`); sắp xếp theo `localeCompare("vi")`
  → `StringComparer.Create(new CultureInfo("vi"), false)` và ghi PORT-NOTE.
- `JSON.stringify(x)` → `Js.Stringify(x)`; `JSON.parse(s)` → `Js.Parse(s)`.

### 2.2 Kiểm tra đầu vào (zod → `Z`)

```csharp
private static readonly Schema Input = Z.Object(
    ("name", Z.String().Trim().Min(2).Max(120)),
    ("courseId", Z.Uuid()),
    ("note", Z.String().Max(500).Optional()),
    ("size", Z.CoerceNumber().Int().Min(1).Max(100).Default(20.0))).Strict();
var input = Input.ParseObj(ctx.Body());      // lỗi → ValidationError → 422 VALIDATION
var id = Z.ParseUuid(ctx.Param("id"));        // z.uuid().parse(req.params.id)
```

Có: `Z.String/Number/Boolean/Any/Uuid/Email/IsoDatetime(offset)/IsoDate/Enum/Literal/
Array/Object/Record/Union/CoerceNumber/CoerceString/CoerceDate`, và trên schema:
`Optional/Nullable/Default/Catch/Refine/Transform/Pipe`, chuỗi `Min/Max/Length/Regex/
Includes/StartsWith/EndsWith/Trim/ToLowerCase/ToUpperCase`, số `Int/Min/Max/Gt/Lt/
Positive/Nonnegative/MultipleOf`, mảng `Min/Max/Length/Nonempty`, object
`Strict/Extend/Partial`. `z.object` mặc định **bỏ** khóa lạ; `.strict()` thì từ chối.
Các phương thức chuỗi fluent sửa trực tiếp instance → mỗi schema tạo instance riêng
(không dùng chung một `Z.String()` rồi nối thêm ở hai nơi). `safeParse` →
`schema.SafeParse(value, out var parsed)`. Thiếu tính năng zod nào thì báo lại, đừng nới lỏng.

### 2.3 Lỗi

`ensure(cond, status, code, message)` → `Errors.Ensure(cond, status, code, message)`;
`throw new AppError(...)` giữ nguyên. Lỗi khóa trùng SQL 2601/2627 tự thành 409 `CONFLICT`.
Mọi lỗi khác thành 500 – đừng nuốt lỗi trừ khi bản Node có `try/catch` tương ứng.

### 2.4 CSDL và transaction

```csharp
var row  = await db.One("SELECT ... WHERE id=@id", new { id }, tx);     // Obj? (null nếu không có)
var rows = await db.Rows("SELECT ...", new { userId = user.Id }, tx);     // List<Obj>
var done = await db.Exec("UPDATE ...", new { id }, tx);                   // .Affected, .Recordsets
var result = await db.Transaction(async tx => { ...; return value; });    // SERIALIZABLE như bản Node
```

- Tham số: anonymous object hoặc `Dictionary<string, object?>`/`Obj`. Chỉ tham số có mặt
  trong câu SQL mới được gắn. Chuỗi dạng GUID tự thành `uniqueidentifier`; `null` hợp lệ.
  Số nguyên truyền `int`/`long`, số thực `double`, ngày `DateTime` (UTC).
- `tx` của JS có thể `undefined` → tham số `Tx? tx = null`; luôn chuyển tiếp `tx` đúng
  như bản Node (lệnh nào chạy ngoài transaction ở Node thì ở đây cũng vậy).
- `result.rowsAffected[0]` → `done.Affected`; `result.recordsets[i]` → `done.Recordsets[i]`.

### 2.5 Route

Mỗi `export function xxxRoutes(db[, config])` thành
`public static void XxxRoutes(RouteGroupBuilder router, Database db[, AppConfig config])`.
`router` đã gắn tiền tố `/api/v1` và chuỗi cổng chung
(`authenticated → roleContext → csrf → groupActivities → vùng admin`).

```csharp
router.MapPost("/tasks/{id}/progress", async (HttpContext ctx) =>
{
    var user = ctx.CurrentUser();
    var id = Z.ParseUuid(ctx.Param("id"));
    var input = Progress.ParseObj(ctx.Body());
    var result = await TaskService.SaveProgress(db, user, id, input);
    ctx.Events().Group(result.Str("groupId")!, "task:changed", new Obj { ["id"] = id });
    return Http.Json(result, 201);
}).Use(Gates.Roles("student"));
```

- Handler luôn có dạng `(HttpContext ctx) => ...` trả `IResult` (`Http.Json(value[, status])`,
  `Http.NoContent()`, `Http.Text(...)`). **Không** dùng binding tham số, `[FromBody]`,
  ràng buộc route (`{id:guid}`) hay DTO: tham số đường dẫn lấy bằng `ctx.Param("id")` rồi
  kiểm tra đúng như bản Node (lỗi định dạng phải ra 422 chứ không phải 404).
- Middleware trên từng route (`roles(...)`, `rateLimit(...)`) → `.Use(Gates.Roles(...), ...)`
  theo đúng thứ tự. `res.set("Cache-Control", v)` → `ctx.CacheControl(v)` trước khi trả kết quả.
- `req.user` → `ctx.CurrentUser()` (`Id, Name, Email, Roles, ActiveRole, Has(role),
  HasAny(...)`); `req.query` → `ctx.Query()` (Obj chuỗi); `req.body` → `ctx.Body()`;
  `req.classApi` → `ctx.ClassApi()`; `req.app.locals.events?.x(...)` → `ctx.Events().X(...)`;
  `req.session` → `SessionManager.Of(ctx)`.
- Cổng `r.use("/academic/admin" | "/admin/users" | "/admin/monitoring", roles("admin"))`
  đã được gắn tập trung ở `Platform/Router.cs` – **không** gắn lại `Gates.Roles("admin")`
  cho các route dưới ba tiền tố đó trừ khi chính route trong bản Node có `roles(...)` riêng.
- `r.use(fn)` không có đường dẫn bên trong một module: áp dụng đúng phạm vi tương đương
  (chỉ những route đăng ký sau nó trong cùng router và các router gắn sau) và ghi PORT-NOTE.
- **Thứ tự khớp route**: Express chọn route đăng ký trước, ASP.NET chọn route cụ thể hơn.
  Nếu trong bản Node một route tham số (`/x/:id`) đứng **trước** route chữ (`/x/mine`) cùng
  phương thức thì route chữ không bao giờ chạy: phải giữ đúng hành vi đó (đừng đăng ký
  route chữ) và ghi PORT-NOTE. Trường hợp ngược lại thì ASP.NET đã giống sẵn.
- Tệp tải lên: `var file = await Multipart.Single(ctx, "file", fileSize: 50_000_000, files: 1, fields: 0);`
  (`file.OriginalName/MimeType/Buffer/Size`; các trường text nằm trong `ctx.Body()`).
- Phân trang/lọc: `var q = ListQuery.ListingInput(("status", Z.Enum(...).Optional())).ParseObj(ctx.Query()); var p = Repository.Paging(q);`
  `{ ...p, userId }` → `p.ToObj().With(("userId", user.Id))`; `{ ...data, ...p }` → `data.Merge(p.ToObj())`
  (`With`/`Merge` trả `Obj` mới, giữ vị trí khóa cũ như spread của JS).

### 2.6 Hàm service và lời gọi chéo module

- Giữ **thứ tự tham số** của JS. Tham số options `{ write = false, leader } = {}` thành các
  tham số tùy chọn có tên đặt đúng vị trí đó; `tx` cuối thành `Tx? tx = null`.
  Ví dụ `courseAccess(db, user, id, { write }, tx)` →
  `CourseAccess(Database db, CurrentUser user, string id, bool write = false, Tx? tx = null)`.
- Khi gọi hàm của module khác: truyền theo vị trí cho phần bắt buộc, **theo tên** cho
  options và `tx` (`write: true, tx: tx`). Nếu lớp/hàm đó chưa có (module khác đang được
  chuyển song song) cứ gọi theo quy ước và liệt kê trong báo cáo; lỗi biên dịch chỉ do thiếu
  ký hiệu của module khác được chấp nhận tạm thời.
- Kiểu: id → `string`; người dùng → `CurrentUser`; dòng/đối tượng → `Obj`; danh sách →
  `List<Obj>`; không trả gì → `Task`. Ngoại lệ đã có sẵn: `GroupAccess.Check(db, user, id,
  new GroupAccessOptions(MemberOnly: true, Activity: "chat", Write: true, Leader: false, Active: false), tx)`.
- Hằng/đối tượng export (`export const X = ...`) → `public static readonly`.

## 3. Thứ tự gắn route (platform/router.js)

`/auth` → `/public-surveys` → `GET /me` → [cổng chung] → subjects → mail settings →
academic admin (+catalog) → academic routes → topics → reports → grades → dashboard →
overview reports → adjustments → groups (+workflow) → files → surveys → expert extra →
expert profiles → expert requests → chat board → group profile → chat → polls → tasks →
submissions → work center → progress alerts → inbox → accounts → monitoring.

Người tích hợp gắn các registrar vào `Platform/Router.cs` theo đúng thứ tự này.

## 4. Biên dịch và kiểm chứng

- Biên dịch riêng, không khóa lẫn nhau:
  `dotnet build backend-dotnet/src/ProjectDesign.Api -nologo -v q --artifacts-path <thư mục tạm riêng>`
  (đặt thư mục tạm ngoài repo). Chỉ sửa lỗi nằm trong tệp của mình.
- Kiểm thử đối chiếu Node (hàm thuần): `backend-dotnet/tests/fixtures/*.mjs` đã sinh vector từ
  mã Node → `tests/ProjectDesign.Api.Tests/Fixtures/*.json` → xUnit so khớp. `backend/` Node đã xoá
  (25/12/2026); vector đã chốt trong Fixtures. Muốn sinh lại phải lấy `backend/` từ lịch sử Git.
- Kiểm thử hộp đen: bộ Node cũ đã chuyển sang `backend-dotnet/tests/integration/*.test.js`, chạy trên
  máy chủ .NET qua `backend-dotnet/tests/support/*` (chỉ DB `ProjectDesign2027_Test`):
  `npm run test:integration`.

## 5. Báo cáo sau khi chuyển một module

Liệt kê: tệp đã tạo; chữ ký công khai (một dòng mỗi hàm); route đã đăng ký (phương thức +
đường dẫn + cổng); lời gọi chéo module chưa biên dịch được; mọi PORT-NOTE; phần chưa làm.

## 6. Các bẫy thường gặp

- `a?.b` trên dòng DB null → `row?.Str("b")`; `row.x === null` khác `row.x === undefined`.
- `Number(x)` trên chuỗi rỗng là 0; `parseInt`, `Math.round` (làm tròn .5 **lên** về +∞,
  khác `Math.Round` mặc định) → `Math.Floor(x + 0.5)`; `toFixed(n)` → định dạng InvariantCulture.
- Chia số nguyên: JS luôn chia thực → ép `double` trước khi chia.
- `array.sort()` của JS ổn định và so theo UTF-16 → `OrderBy(..., StringComparer.Ordinal)`
  hoặc `List.Sort` ổn định tương đương (LINQ `OrderBy` ổn định; `List.Sort` thì không).
- `Promise.all([...])` trong transaction: các lệnh đã được `Tx` tuần tự hóa; ngoài
  transaction dùng `Task.WhenAll`.
- `new Date(x)`/so sánh ngày: mọi thứ là UTC; múi giờ Việt Nam (UTC+7) chỉ khi bản Node tính rõ.
- `Buffer`/`crypto`: `createHash("sha256")` → `SHA256.HashData`, `randomBytes(n).toString("hex")`
  → `Js.Hex(RandomNumberGenerator.GetBytes(n))`, base64url → `Security.Base64Url`.
- Chuỗi tiếng Việt chép nguyên văn, giữ dấu và dấu câu (`·`, `–`, `…`).
- Tệp nguồn lưu UTF-8 không BOM, xuống dòng LF; không chèn ký tự điều khiển thô vào literal.

## 7. Bảng tên lớp

| JS | C# |
| --- | --- |
| academics/adjustments, admin, catalog-service, catalog, dashboard | `Adjustments`, `AcademicAdmin`, `CatalogService`, `Catalog`, `AcademicDashboard` |
| academics/enrollment-import, enrollment-policy, grades, poll-tasks, reports | `EnrollmentImport`, `EnrollmentPolicy`, `Grades`, `PollTasks`, `Reports` |
| academics/routes, service, subject-model, subjects, topics | `AcademicRoutes`, `AcademicService`, `SubjectModel`, `Subjects`, `Topics` |
| auth/profile | `Profile` |
| collaboration/chat-board, chat-service, chat, checklist-assistant, group-profile | `ChatBoard`, `ChatService`, `Chat`, `ChecklistAssistant`, `GroupProfile` |
| collaboration/poll-assistant, poll-intents, poll-task-assignment, polls | `PollAssistant`, `PollIntents`, `PollTaskAssignment`, `Polls` |
| collaboration/progress-alerts, progress-assistant, service, submissions | `ProgressAlerts`, `ProgressAssistant`, `CollaborationService`, `Submissions` |
| collaboration/task-queries, task-service, tasks, work-center | `TaskQueries`, `TaskService`, `Tasks`, `WorkCenter` |
| experts/profiles, requests, service, video | `ExpertProfiles`, `ExpertRequests`, `ExpertService` (partial), `ExpertVideo` (partial) |
| files/routes, service | `FileRoutes`, `FileService` |
| groups/routes, workflow | `GroupRoutes`, `GroupWorkflow` |
| jobs/scheduler | `Scheduler` |
| notifications/deadlines, inbox, mail, routes, settings, template, transport | `Deadlines`, `Inbox`, `Mailer`, `MailSettingsRoutes`, `MailSettings` (partial), `MailTemplate`, `MailTransport` |
| platform/accounts, monitoring, overview-reports | `Accounts`, `Monitoring`, `OverviewReports` |
| surveys/routes, service | `SurveyRoutes`, `SurveyService` |
