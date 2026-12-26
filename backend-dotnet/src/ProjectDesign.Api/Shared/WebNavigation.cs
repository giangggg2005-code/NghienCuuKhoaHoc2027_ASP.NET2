using System.Text;
using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Shared;

/// <summary>URLSearchParams with the WHATWG application/x-www-form-urlencoded rules.</summary>
public sealed class SearchParams
{
    private readonly List<(string Name, string Value)> items = [];

    public SearchParams(string? search = "")
    {
        var text = search ?? "";
        if (text.StartsWith('?')) text = text[1..];
        foreach (var part in text.Split('&'))
        {
            if (part.Length == 0) continue;
            var index = part.IndexOf('=');
            var name = index < 0 ? part : part[..index];
            var value = index < 0 ? "" : part[(index + 1)..];
            items.Add((Decode(name), Decode(value)));
        }
    }

    public bool Has(string name) => items.Any(i => i.Name == name);
    public string? Get(string name) => items.Where(i => i.Name == name).Select(i => i.Value).FirstOrDefault();

    public void Set(string name, string? value)
    {
        var text = value ?? "null";
        var index = items.FindIndex(i => i.Name == name);
        if (index < 0) { items.Add((name, text)); return; }
        items[index] = (name, text);
        for (var i = items.Count - 1; i > index; i--)
            if (items[i].Name == name) items.RemoveAt(i);
    }

    public void Delete(string name) => items.RemoveAll(i => i.Name == name);

    public override string ToString() =>
        string.Join("&", items.Select(i => Encode(i.Name) + "=" + Encode(i.Value)));

    private static string Decode(string text)
    {
        var bytes = new List<byte>(text.Length);
        var source = Encoding.UTF8.GetBytes(text.Replace('+', ' '));
        for (var i = 0; i < source.Length; i++)
        {
            if (source[i] == (byte)'%' && i + 2 < source.Length + 0 && IsHex(source[i + 1]) && IsHex(source[i + 2]))
            {
                bytes.Add(Convert.ToByte(Encoding.ASCII.GetString(source, i + 1, 2), 16));
                i += 2;
            }
            else bytes.Add(source[i]);
        }
        return new UTF8Encoding(false, false).GetString(bytes.ToArray());
    }

    private static bool IsHex(byte b) => b is >= (byte)'0' and <= (byte)'9' or >= (byte)'a' and <= (byte)'f' or >= (byte)'A' and <= (byte)'F';

    private static string Encode(string text)
    {
        var sb = new StringBuilder();
        foreach (var b in Encoding.UTF8.GetBytes(text))
        {
            var c = (char)b;
            if (b == 0x20) sb.Append('+');
            else if (b < 0x80 && (char.IsAsciiLetterOrDigit(c) || c is '*' or '-' or '.' or '_')) sb.Append(c);
            else sb.Append('%').Append(b.ToString("X2"));
        }
        return sb.ToString();
    }
}

/// <summary>
/// The parts of a WHATWG URL that shared/navigation.js reads after
/// <c>new URL(text, "https://project-design.invalid")</c> for path-absolute input.
/// </summary>
public sealed record WebUrl(string Pathname, string Search, string Hash)
{
    public static WebUrl Parse(string text)
    {
        // Leading/trailing C0 control or space are stripped by the URL parser.
        var input = text.Trim(' ');
        var hashIndex = input.IndexOf('#');
        var fragment = hashIndex < 0 ? null : input[(hashIndex + 1)..];
        if (hashIndex >= 0) input = input[..hashIndex];
        var queryIndex = input.IndexOf('?');
        var query = queryIndex < 0 ? null : input[(queryIndex + 1)..];
        if (queryIndex >= 0) input = input[..queryIndex];

        var segments = new List<string>();
        var raw = input.Split('/');
        for (var i = 1; i < raw.Length; i++)
        {
            var segment = raw[i];
            var last = i == raw.Length - 1;
            var lower = segment.ToLowerInvariant();
            if (lower is ".." or ".%2e" or "%2e." or "%2e%2e")
            {
                if (segments.Count > 0) segments.RemoveAt(segments.Count - 1);
                if (last) segments.Add("");
            }
            else if (lower is "." or "%2e")
            {
                if (last) segments.Add("");
            }
            else segments.Add(Percent(segment, PathSet));
        }
        var pathname = "/" + string.Join("/", segments);
        var search = string.IsNullOrEmpty(query) ? "" : "?" + Percent(query, QuerySet);
        var hash = string.IsNullOrEmpty(fragment) ? "" : "#" + Percent(fragment, FragmentSet);
        return new WebUrl(pathname, search, hash);
    }

    private const string QuerySet = " \"#<>'";
    private const string PathSet = " \"#<>?^`{}";
    private const string FragmentSet = " \"<>`";

    private static string Percent(string text, string set)
    {
        var sb = new StringBuilder(text.Length);
        Span<byte> buffer = stackalloc byte[4];
        foreach (var rune in text.EnumerateRunes())
        {
            if (rune.Value > 0x7E || rune.Value < 0x20 || (rune.Value < 0x80 && set.Contains((char)rune.Value)))
            {
                var count = rune.EncodeToUtf8(buffer);
                for (var i = 0; i < count; i++) sb.Append('%').Append(buffer[i].ToString("X2"));
            }
            else sb.Append((char)rune.Value);
        }
        return sb.ToString();
    }
}

public sealed record WebPath(string Pathname, string Search, string Hash, string? Role, bool Canonical);

/// <summary>
/// C# port of the functions the backend uses from shared/navigation.js (the route table shared with the
/// React frontend). tests/Fixtures/navigation-vectors.json is generated from the JavaScript source and
/// asserts both implementations agree; regenerate it when shared/navigation.js changes.
/// </summary>
public static partial class WebNavigation
{
    public const string WebBase = "/project-design";
    public const string UserLoginPath = WebBase + "/cong-khai/dang-nhap";
    public const string AdminLoginPath = WebBase + "/cong-khai/dang-nhap-quan-tri";

    private static readonly (string Key, string Value)[] RoleSlugs =
        [("student", "sinh-vien"), ("lecturer", "giang-vien"), ("expert", "chuyen-gia"), ("admin", "quan-tri-vien")];
    public static readonly string[] RoleNames = RoleSlugs.Select(r => r.Key).ToArray();

    private static readonly (string Key, string Value)[] Main =
    [
        ("", "tong-quan"), ("hoc-vu", "hoc-vu"), ("nhiem-vu", "nhiem-vu"), ("nhom", "nhom"), ("tin-nhan", "tin-nhan"),
        ("khao-sat", "khao-sat"), ("chuyen-gia", "danh-ba-chuyen-gia"), ("yeu-cau", "yeu-cau-gop-y"),
        ("ho-so", "ho-so-chuyen-gia"), ("tai-khoan", "tai-khoan-ca-nhan"), ("tep-ca-nhan", "tep-ca-nhan"),
        ("ho-so-du-an", "ho-so-du-an"), ("bai-nop", "bai-nop"), ("canh-bao-tien-do", "canh-bao-tien-do"), ("tro-ly-ai", "tro-ly-ai"),
        ("huong-dan", "huong-dan"), ("thong-bao", "thong-bao"), ("quan-tri", "quan-tri-he-thong"),
        ("quan-tri-hoc-vu", "quan-tri-hoc-vu"), ("giam-sat", "giam-sat-va-bao-cao"),
    ];
    private static readonly (string Key, string Value)[] Academic =
    [
        ("semesters", "hoc-ky"), ("courses", "lop-hoc-phan"), ("subjects", "hoc-phan"), ("enrollments", "ghi-danh"),
        ("rubrics", "tieu-chi"), ("appeals", "khieu-nai"), ("email", "email"),
    ];
    private static readonly (string Key, string Value)[] SystemSections =
        [("accounts", "tai-khoan"), ("categories", "linh-vuc"), ("enrollment", "ghi-danh")];
    private static readonly (string Key, string Value)[] Groups =
        [("all", "tat-ca"), ("student", "sinh-vien"), ("academic", "giang-vien-va-chuyen-gia"), ("staff", "nhan-su")];

    private sealed record Section(Regex Re, string Key, string Initial, (string Key, string Value)[] Values);

    private static readonly Section[] Sections =
    [
        new(new Regex(@"^/lam-viec/hoc-vu\z"), "studySection", "courses",
            [("courses", "hoc-phan-cua-toi"), ("enrollment", "xin-ghi-danh"), ("appeals", "khieu-nai")]),
        new(new Regex(@"^/lam-viec/hoc-vu/lop-hoc-phan/[^/]+\z"), "courseSection", "overview",
        [
            ("overview", "tong-quan"), ("groups", "nhom-va-bau-truong-nhom"), ("approvals", "duyet-de-tai"),
            ("projects", "du-an-thuc-hien"), ("students", "sinh-vien"), ("topics", "de-tai"), ("milestones", "giao-moc"),
        ]),
        new(new Regex(@"^/lam-viec/hoc-vu/nhom/[^/]+\z"), "groupSection", "plan",
        [
            ("plan", "ke-hoach"), ("topic", "de-tai"), ("reports", "bao-cao"), ("opinions", "y-kien"),
            ("contributions", "dong-gop"), ("grades", "diem"),
        ]),
        new(new Regex(@"^/lam-viec/nhiem-vu/[^/]+\z"), "taskSection", "work",
            [("work", "noi-dung"), ("comments", "trao-doi"), ("history", "lich-su")]),
        new(new Regex(@"^/lam-viec/yeu-cau/[^/]+\z"), "requestSection", "content",
            [("content", "noi-dung"), ("response", "phan-hoi"), ("appointments", "lich-phong-van"), ("history", "lich-su")]),
    ];

    private static readonly (string Key, string Value)[] Gallery =
    [
        ("/thu-vien-giao-dien", ""), ("/dang-nhap", "dang-nhap"), ("/trang-thai", "trang-thai"),
        ("/sinh-vien", "sinh-vien/tong-quan"), ("/sinh-vien/nhom", "sinh-vien/nhom"),
        ("/sinh-vien/ke-hoach", "sinh-vien/ke-hoach"), ("/sinh-vien/nhiem-vu", "sinh-vien/nhiem-vu"),
        ("/sinh-vien/bao-cao", "sinh-vien/bao-cao"), ("/khao-sat", "khao-sat"),
        ("/giang-vien", "giang-vien/tong-quan"), ("/giang-vien/hang-duyet", "giang-vien/hang-duyet"),
        ("/giang-vien/ket-qua", "giang-vien/ket-qua"), ("/cham", "nguoi-cham/danh-gia"),
        ("/quan-tri", "quan-tri-vien/tong-quan"),
    ];

    /// <summary>map[key] or null when the key is missing (JS undefined).</summary>
    private static string? Lookup((string Key, string Value)[] map, string? key)
    {
        if (key is null) return null;
        foreach (var (k, v) in map) if (k == key) return v;
        return null;
    }

    /// <summary>reverse(map, value): first key holding the value, or null (JS undefined).</summary>
    private static string? Reverse((string Key, string Value)[] map, string? value)
    {
        foreach (var (k, v) in map) if (v == value) return k;
        return null;
    }

    private static string Join(string path, SearchParams query, string hash = "")
    {
        var text = query.ToString();
        return path + (text.Length > 0 ? "?" + text : "") + hash;
    }

    private static WebUrl? Url(string text)
    {
        if (!text.StartsWith('/') || text.StartsWith("//", StringComparison.Ordinal) ||
            ControlOrBackslash().IsMatch(text) ||
            EncodedSeparator().IsMatch(text.Split('?', '#')[0]) ||
            DotSegment().IsMatch(text.Split('?')[0]))
            return null;
        return WebUrl.Parse(text);
    }

    [GeneratedRegex(@"[\\\u0000-\u001f]")]
    private static partial Regex ControlOrBackslash();
    [GeneratedRegex("%(?:2f|5c|00)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex EncodedSeparator();
    [GeneratedRegex(@"(?:^|/)\.{1,2}(?:/|\z)")]
    private static partial Regex DotSegment();

    public static bool IsAppPath(string? value)
    {
        if (value is null) return false;
        var u = Url(value);
        return u is not null &&
               (u.Pathname == "/lam-viec" || u.Pathname.StartsWith("/lam-viec/", StringComparison.Ordinal) ||
                u.Pathname == WebBase || u.Pathname.StartsWith(WebBase + "/", StringComparison.Ordinal) ||
                u.Pathname.StartsWith("/khao-sat-cong-khai/", StringComparison.Ordinal));
    }

    public static string LoginPathForRole(string? role, string? returnTo = null)
    {
        var path = role == "admin" ? AdminLoginPath : UserLoginPath;
        var query = new SearchParams();
        if (!string.IsNullOrEmpty(returnTo) && IsAppPath(returnTo)) query.Set("returnTo", returnTo);
        return Join(path, query);
    }

    public static string[] AllowedRoles(string path)
    {
        if (path == "/lam-viec" || Regex.IsMatch(path, @"^/lam-viec/(?:thong-bao|tai-khoan|tep-ca-nhan|huong-dan)(?:/|\z)"))
            return RoleNames;
        if (Regex.IsMatch(path, @"^/lam-viec/(?:ho-so-du-an|canh-bao-tien-do|bai-nop|tro-ly-ai)(?:/|\z)")) return ["student", "lecturer"];
        if (Regex.IsMatch(path, @"^/lam-viec/(?:quan-tri(?:-hoc-vu)?|giam-sat)(?:/|\z)")) return ["admin"];
        if (Regex.IsMatch(path, @"^/lam-viec/ho-so(?:/|\z)")) return ["expert"];
        if (Regex.IsMatch(path, @"^/lam-viec/tin-nhan(?:/|\z)")) return ["student", "lecturer"];
        if (path == "/lam-viec/nhiem-vu") return ["student", "lecturer"];
        if (Regex.IsMatch(path, @"^/lam-viec/khao-sat(?:/|\z)"))
            return path == "/lam-viec/khao-sat" || Regex.IsMatch(path, @"/(?:moi|sua)\z") ? ["student"] : ["student", "lecturer"];
        if (Regex.IsMatch(path, @"^/lam-viec/(?:hoc-vu|nhom|nhiem-vu|binh-chon)(?:/|\z)")) return ["student", "lecturer"];
        if (Regex.IsMatch(path, @"^/lam-viec/(?:chuyen-gia|yeu-cau)(?:/|\z)")) return ["student", "lecturer", "expert"];
        return [];
    }

    public static string PickRole(string path, IReadOnlyList<string>? roles = null, string? preferred = null)
    {
        roles ??= [];
        var allowed = AllowedRoles(path);
        if (!string.IsNullOrEmpty(preferred) && allowed.Contains(preferred) && (roles.Count == 0 || roles.Contains(preferred)))
            return preferred;
        return RoleNames.FirstOrDefault(r => roles.Contains(r) && allowed.Contains(r))
               ?? roles.FirstOrDefault(r => RoleNames.Contains(r))
               ?? allowed.FirstOrDefault()
               ?? "student";
    }

    public static string RoleHome(string role) => WebBase + "/" + Lookup(RoleSlugs, role) + "/tong-quan";

    public static string PublicSurveyPath(string slug) => WebBase + "/cong-khai/khao-sat/" + EncodeUriComponent(slug);

    /// <summary>encodeURIComponent</summary>
    public static string EncodeUriComponent(string text)
    {
        var sb = new StringBuilder();
        foreach (var b in Encoding.UTF8.GetBytes(text))
        {
            var c = (char)b;
            if (b < 0x80 && (char.IsAsciiLetterOrDigit(c) || "-_.!~*'()".Contains(c))) sb.Append(c);
            else sb.Append('%').Append(b.ToString("X2"));
        }
        return sb.ToString();
    }

    public static WebPath? FromWebPath(string value)
    {
        var u = Url(value);
        if (u is null) return null;
        var path = TrailingSlashes().Replace(u.Pathname, "");
        if (path.Length == 0) path = "/";
        var query = new SearchParams(u.Search);
        var hash = u.Hash;
        if (!path.StartsWith(WebBase + "/", StringComparison.Ordinal) && path != WebBase)
            return new WebPath(path, u.Search, hash, null, false);
        if (path == WebBase) return new WebPath("/lam-viec", u.Search, hash, null, true);
        var parts = path[(WebBase.Length + 1)..].Split('/');
        var role = Reverse(RoleSlugs, parts[0]);
        if (parts[0] == "cong-khai")
        {
            var sub = string.Join("/", parts.Skip(1));
            if (sub is "chinh-sach-bao-mat" or "quen-mat-khau" or "dat-lai-mat-khau")
                return new WebPath("/" + sub, u.Search, hash, null, true);
            if (sub is "dang-nhap" or "dang-ky" or "dang-nhap-quan-tri")
            {
                query.Set("auth", sub == "dang-ky" ? "register" : sub == "dang-nhap-quan-tri" ? "admin" : "login");
                return new WebPath("/lam-viec", "?" + query, hash, null, true);
            }
            if (parts.Length == 3 && parts[1] == "khao-sat")
                return new WebPath("/khao-sat-cong-khai/" + parts[2], u.Search, hash, null, true);
            if (parts.Length > 1 && parts[1] == "thu-vien")
            {
                var old = Reverse(Gallery, string.Join("/", parts.Skip(2)));
                if (old is not null) return new WebPath(old, u.Search, hash, null, true);
            }
            return null;
        }
        if (role is null) return null;
        var tail = parts.Skip(1).ToList();
        string legacy;
        if (tail.Count >= 4 && tail[0] == "hoc-vu" && tail[1] == "hoc-phan") tail[1] = "lop-hoc-phan";
        if (tail.Count == 0 || tail[0] == "tong-quan")
        {
            if (tail.Count > 1) return null;
            legacy = "/lam-viec";
        }
        else if (tail[0] == "nhom" && tail.Count > 1 && tail[1] == "binh-chon")
        {
            legacy = "/lam-viec/binh-chon/" + string.Join("/", tail.Skip(2));
        }
        else
        {
            var key = Reverse(Main, tail[0]);
            if (string.IsNullOrEmpty(key)) return null;
            legacy = "/lam-viec/" + string.Join("/", new[] { key }.Concat(tail.Skip(1)));
            if (key == "quan-tri-hoc-vu")
            {
                if (tail.Count == 1)
                {
                    legacy = "/lam-viec/quan-tri-hoc-vu";
                    query.Set("tab", "semesters");
                }
                else if (tail.Count == 2)
                {
                    var tab = Reverse(Academic, tail[1]);
                    if (string.IsNullOrEmpty(tab)) return null;
                    legacy = "/lam-viec/quan-tri-hoc-vu";
                    query.Set("tab", tab);
                }
                else
                {
                    if (tail[1] is not ("hoc-ky" or "hoc-phan" or "lop-hoc-phan")) return null;
                    query.Set("tab", tail[1] == "hoc-ky" ? "semesters" : tail[1] == "hoc-phan" ? "subjects" : "courses");
                }
            }
            else if (key == "quan-tri")
            {
                if (tail.Count == 1)
                {
                    legacy = "/lam-viec/quan-tri";
                    query.Set("adminSection", "accounts");
                }
                else if (tail[1] == "tai-khoan" && tail.Count == 3 && !string.IsNullOrEmpty(Reverse(Groups, tail[2])))
                {
                    legacy = "/lam-viec/quan-tri";
                    query.Set("adminSection", "accounts");
                    query.Set("group", Reverse(Groups, tail[2]));
                }
                else if (tail.Count == 2)
                {
                    var section = Reverse(SystemSections, tail[1]);
                    if (string.IsNullOrEmpty(section)) return null;
                    legacy = "/lam-viec/quan-tri";
                    query.Set("adminSection", section);
                }
                else if (tail[1] != "tai-khoan" || tail.Count != 3) return null;
            }
            else
            {
                foreach (var section in Sections)
                {
                    var baseParts = new[] { key }.Concat(tail.Skip(1).Take(Math.Max(0, tail.Count - 2)));
                    var basePath = "/lam-viec/" + string.Join("/", baseParts);
                    var selection = Reverse(section.Values, tail[^1]);
                    if (section.Re.IsMatch(basePath) && !string.IsNullOrEmpty(selection))
                    {
                        legacy = basePath;
                        query.Set(section.Key, selection);
                        break;
                    }
                }
            }
        }
        var search = query.ToString();
        return new WebPath(legacy, search.Length > 0 ? "?" + search : "", hash, role, true);
    }

    [GeneratedRegex(@"/+\z")]
    private static partial Regex TrailingSlashes();

    public static string ToWebPath(string value, string? role = null, IReadOnlyList<string>? roles = null)
    {
        roles ??= [];
        var u = Url(value);
        if (u is null) return value;
        var path = TrailingSlashes().Replace(u.Pathname, "");
        if (path.Length == 0) path = "/";
        var query = new SearchParams(u.Search);
        var hash = u.Hash;
        string? explicitRole = null;
        if (path.StartsWith(WebBase + "/", StringComparison.Ordinal) || path == WebBase)
        {
            var parsed = FromWebPath(value);
            if (parsed is null) return Join(path, query, hash);
            if (!string.IsNullOrEmpty(parsed.Role))
            {
                role = parsed.Role;
                explicitRole = parsed.Role;
            }
            path = parsed.Pathname;
            query = new SearchParams(parsed.Search);
        }
        if (path == "/") return Join(WebBase, query, hash);
        if (path is "/chinh-sach-bao-mat" or "/quen-mat-khau" or "/dat-lai-mat-khau")
            return Join(WebBase + "/cong-khai" + path, query, hash);
        if (Lookup(Gallery, path) is { } gallery)
            return Join(WebBase + "/cong-khai/thu-vien" + (gallery.Length > 0 ? "/" + gallery : ""), query, hash);
        if (path.StartsWith("/khao-sat-cong-khai/", StringComparison.Ordinal))
            return Join(WebBase + "/cong-khai/khao-sat/" + path["/khao-sat-cong-khai/".Length..], query, hash);
        if (path != "/lam-viec" && !path.StartsWith("/lam-viec/", StringComparison.Ordinal))
            return Join(path, query, hash);
        if (query.Has("auth"))
        {
            var auth = query.Get("auth") == "register" ? "dang-ky" : query.Get("auth") == "admin" ? "dang-nhap-quan-tri" : "dang-nhap";
            query.Delete("auth");
            return Join(WebBase + "/cong-khai/" + auth, query, hash);
        }
        if (string.IsNullOrEmpty(role) && roles.Count == 0)
        {
            var supplied = query.Get("returnTo");
            var target = Join(path, query, hash);
            var allowed = AllowedRoles(path);
            var loginRole = allowed.Length == 1 && allowed[0] == "admin" ? "admin" : null;
            query = new SearchParams();
            if (!string.IsNullOrEmpty(supplied) && IsAppPath(supplied)) query.Set("returnTo", supplied);
            else if (path != "/lam-viec") query.Set("returnTo", target);
            return Join(loginRole == "admin" ? AdminLoginPath : UserLoginPath, query, hash);
        }
        var selected = explicitRole ?? PickRole(path, roles, role);
        var root = WebBase + "/" + Lookup(RoleSlugs, selected);
        if (path == "/lam-viec") return Join(root + "/tong-quan", query, hash);
        var pieces = path["/lam-viec/".Length..].Split('/');
        string tailPath;
        if (pieces[0] == "binh-chon") tailPath = "nhom/binh-chon/" + string.Join("/", pieces.Skip(1));
        else
        {
            tailPath = (Lookup(Main, pieces[0]) ?? pieces[0]) + (pieces.Length > 1 ? "/" + string.Join("/", pieces.Skip(1)) : "");
            if (pieces[0] == "quan-tri-hoc-vu")
            {
                if (pieces.Length == 1) tailPath += "/" + (Lookup(Academic, query.Get("tab")) ?? "hoc-ky");
                query.Delete("tab");
            }
            else if (pieces[0] == "quan-tri" && pieces.Length == 1)
            {
                var section = Lookup(SystemSections, query.Get("adminSection")) ?? "tai-khoan";
                tailPath += "/" + section;
                if (section == "tai-khoan")
                {
                    tailPath += "/" + (Lookup(Groups, query.Get("group")) ?? "sinh-vien");
                    query.Delete("group");
                }
                query.Delete("adminSection");
            }
            else
                foreach (var section in Sections)
                    if (section.Re.IsMatch(path))
                    {
                        tailPath += "/" + (Lookup(section.Values, query.Get(section.Key)) ?? Lookup(section.Values, section.Initial));
                        query.Delete(section.Key);
                        break;
                    }
        }
        if (pieces[0] == "quan-tri" && pieces.Length > 1) query.Delete("adminSection");
        return Join(root + "/" + tailPath, query, hash);
    }
}
