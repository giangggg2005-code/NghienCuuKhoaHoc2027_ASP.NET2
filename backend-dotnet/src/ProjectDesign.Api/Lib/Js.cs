using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Lib;

/// <summary>
/// Ordered JSON-like object. Mirrors a plain JavaScript object so rows from SQL,
/// request bodies and response payloads keep the exact keys the Node backend used.
/// Keys are case-sensitive and keep insertion order.
/// </summary>
[JsonConverter(typeof(ObjJsonConverter))]
public sealed class Obj : OrderedDictionary<string, object?>
{
    public Obj() : base(StringComparer.Ordinal) { }
    public Obj(IEnumerable<KeyValuePair<string, object?>> items) : base(StringComparer.Ordinal)
    {
        foreach (var (k, v) in items) this[k] = v;
    }

    /// <summary>True when the key exists (even with a null value) — JS <c>key in obj</c> / <c>!== undefined</c>.</summary>
    public bool Has(string key) => TryGetValue(key, out var v) && v is not JsUndefined;

    /// <summary>Value or null when missing (JS undefined and null both become null).</summary>
    public object? Get(string key) => TryGetValue(key, out var v) && v is not JsUndefined ? v : null;

    public string? Str(string key) => Js.ToStr(Get(key));
    public int? Int(string key) => Js.ToInt(Get(key));
    public long? Long(string key) => Js.ToLong(Get(key));
    public double? Dbl(string key) => Js.ToDouble(Get(key));
    public decimal? Dec(string key) => Js.ToDecimal(Get(key));
    public bool? Bool(string key) => Get(key) switch { null => null, bool b => b, var v => Js.Truthy(v) };
    public DateTime? Date(string key) => Js.ToDate(Get(key));
    public Obj? O(string key) => Get(key) as Obj;
    public List<object?>? Arr(string key) => Get(key) as List<object?>;
    public List<string> Strings(string key) => Arr(key)?.Select(Js.ToStr).Where(s => s is not null).Select(s => s!).ToList() ?? [];
    public bool Truthy(string key) => Js.Truthy(Get(key));

    /// <summary>JS object spread: <c>{...a, ...b}</c>.</summary>
    public Obj With(params (string Key, object? Value)[] items)
    {
        var copy = new Obj(this);
        foreach (var (k, v) in items) copy[k] = v;
        return copy;
    }

    public Obj Merge(Obj? other)
    {
        var copy = new Obj(this);
        if (other is not null) foreach (var (k, v) in other) copy[k] = v;
        return copy;
    }

    public Obj Without(params string[] keys)
    {
        var copy = new Obj(this);
        foreach (var k in keys) copy.Remove(k);
        return copy;
    }

    public static Obj From(object? anonymous)
    {
        if (anonymous is null) return new Obj();
        if (anonymous is Obj o) return o;
        if (anonymous is IEnumerable<KeyValuePair<string, object?>> pairs) return new Obj(pairs);
        var result = new Obj();
        foreach (var p in anonymous.GetType().GetProperties()) result[p.Name] = p.GetValue(anonymous);
        return result;
    }
}

/// <summary>Sentinel for JavaScript <c>undefined</c>: omitted from JSON objects, distinct from null.</summary>
public sealed class JsUndefined
{
    public static readonly JsUndefined Value = new();
    private JsUndefined() { }
    public override string ToString() => "undefined";
}

public static partial class Js
{
    public static readonly JsUndefined Undefined = JsUndefined.Value;

    public static readonly JsonSerializerOptions Options = CreateOptions();

    private static JsonSerializerOptions CreateOptions()
    {
        var options = new JsonSerializerOptions
        {
            PropertyNamingPolicy = null,
            DictionaryKeyPolicy = null,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
            NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
            WriteIndented = false,
        };
        options.Converters.Add(new JsDateTimeConverter());
        options.Converters.Add(new JsDateTimeOffsetConverter());
        options.Converters.Add(new JsDoubleConverter());
        options.Converters.Add(new JsUndefinedConverter());
        options.Converters.Add(new JsBufferConverter());
        options.MakeReadOnly(populateMissingResolver: true);
        return options;
    }

    public static string Stringify(object? value) => JsonSerializer.Serialize(value, Options);

    /// <summary>JSON.parse into Obj / List&lt;object?&gt; / string / double / bool / null.</summary>
    public static object? Parse(string text)
    {
        using var document = JsonDocument.Parse(text, new JsonDocumentOptions { MaxDepth = 256 });
        return FromElement(document.RootElement);
    }

    public static object? FromElement(JsonElement element) => element.ValueKind switch
    {
        JsonValueKind.Object => new Obj(element.EnumerateObject().Select(p => new KeyValuePair<string, object?>(p.Name, FromElement(p.Value)))),
        JsonValueKind.Array => element.EnumerateArray().Select(FromElement).ToList(),
        JsonValueKind.String => element.GetString(),
        JsonValueKind.Number => element.GetDouble(),
        JsonValueKind.True => true,
        JsonValueKind.False => false,
        _ => null,
    };

    /// <summary>JavaScript truthiness.</summary>
    public static bool Truthy(object? v) => v switch
    {
        null => false,
        JsUndefined => false,
        bool b => b,
        string s => s.Length > 0,
        double d => d != 0 && !double.IsNaN(d),
        float f => f != 0 && !float.IsNaN(f),
        int i => i != 0,
        long l => l != 0,
        decimal m => m != 0,
        short sh => sh != 0,
        byte by => by != 0,
        _ => true,
    };

    public static string? ToStr(object? v) => v switch
    {
        null or JsUndefined => null,
        string s => s,
        bool b => b ? "true" : "false",
        double d => NumberToString(d),
        float f => NumberToString(f),
        decimal m => NumberToString((double)m),
        int or long or short or byte => Convert.ToString(v, CultureInfo.InvariantCulture),
        DateTime dt => DateIso(dt),
        Guid g => g.ToString(),
        _ => Convert.ToString(v, CultureInfo.InvariantCulture),
    };

    /// <summary>JavaScript <c>String(value)</c> (null → "null").</summary>
    public static string JsString(object? v) => v switch
    {
        null => "null",
        JsUndefined => "undefined",
        List<object?> list => string.Join(",", list.Select(x => x is null or JsUndefined ? "" : JsString(x))),
        Obj => "[object Object]",
        DateTime dt => dt.ToUniversalTime().ToString("ddd MMM dd yyyy HH:mm:ss 'GMT+0000 (Coordinated Universal Time)'", CultureInfo.InvariantCulture),
        _ => ToStr(v) ?? "",
    };

    public static double? ToDouble(object? v) => v switch
    {
        null or JsUndefined => null,
        double d => d,
        float f => f,
        int i => i,
        long l => l,
        decimal m => (double)m,
        short s => s,
        byte b => b,
        bool b => b ? 1 : 0,
        string s => Number(s) is var n && !double.IsNaN(n) ? n : null,
        _ => null,
    };

    public static decimal? ToDecimal(object? v) => v switch
    {
        null or JsUndefined => null,
        decimal m => m,
        double d when double.IsFinite(d) => (decimal)d,
        _ => ToDouble(v) is double x && double.IsFinite(x) ? (decimal)x : null,
    };

    public static int? ToInt(object? v) => ToDouble(v) is double d && double.IsFinite(d) ? (int)Math.Truncate(d) : null;
    public static long? ToLong(object? v) => ToDouble(v) is double d && double.IsFinite(d) ? (long)Math.Truncate(d) : null;

    public static DateTime? ToDate(object? v) => v switch
    {
        null or JsUndefined => null,
        DateTime dt => dt.Kind == DateTimeKind.Utc ? dt : DateTime.SpecifyKind(dt, DateTimeKind.Utc),
        DateTimeOffset dto => dto.UtcDateTime,
        string s => ParseDate(s),
        double d => DateTime.UnixEpoch.AddMilliseconds(d),
        _ => null,
    };

    /// <summary>JavaScript <c>Number(string)</c>.</summary>
    public static double Number(string text)
    {
        var s = Trim(text);
        if (s.Length == 0) return 0;
        if (s is "Infinity" or "+Infinity") return double.PositiveInfinity;
        if (s == "-Infinity") return double.NegativeInfinity;
        if (s.Length > 2 && s[0] == '0' && (s[1] is 'x' or 'X' or 'o' or 'O' or 'b' or 'B'))
        {
            var radix = s[1] is 'x' or 'X' ? 16 : s[1] is 'o' or 'O' ? 8 : 2;
            double acc = 0;
            foreach (var c in s[2..])
            {
                var digit = Uri.IsHexDigit(c) ? Convert.ToInt32(c.ToString(), 16) : 99;
                if (digit >= radix) return double.NaN;
                acc = acc * radix + digit;
            }
            return acc;
        }
        if (!JsNumberPattern().IsMatch(s)) return double.NaN;
        return double.Parse(s, NumberStyles.Float, CultureInfo.InvariantCulture);
    }

    /// <summary>JavaScript <c>Number(value)</c> for any value.</summary>
    public static double Number(object? v) => v switch
    {
        null => 0,
        JsUndefined => double.NaN,
        bool b => b ? 1 : 0,
        string s => Number(s),
        List<object?> l => l.Count == 0 ? 0 : l.Count == 1 ? Number(JsString(l[0])) : double.NaN,
        Obj => double.NaN,
        DateTime dt => (dt.ToUniversalTime() - DateTime.UnixEpoch).TotalMilliseconds,
        _ => ToDouble(v) ?? double.NaN,
    };

    [GeneratedRegex(@"^[+-]?(?:[0-9]+\.?[0-9]*|\.[0-9]+)(?:[eE][+-]?[0-9]+)?\z", RegexOptions.CultureInvariant)]
    private static partial Regex JsNumberPattern();

    /// <summary>JavaScript number to string (shortest round-trip, integers without decimals).</summary>
    public static string NumberToString(double d)
    {
        if (double.IsNaN(d)) return "NaN";
        if (double.IsPositiveInfinity(d)) return "Infinity";
        if (double.IsNegativeInfinity(d)) return "-Infinity";
        if (d == 0) return "0";
        var abs = Math.Abs(d);
        if (abs >= 1e21 || abs < 1e-6)
        {
            var r = d.ToString("R", CultureInfo.InvariantCulture);
            var e = r.IndexOf('E');
            if (e < 0) r = d.ToString("E16", CultureInfo.InvariantCulture);
            e = r.IndexOf('E');
            var exponent = int.Parse(r[(e + 1)..], CultureInfo.InvariantCulture);
            return r[..e] + "e" + (exponent < 0 ? "-" : "+") + Math.Abs(exponent).ToString(CultureInfo.InvariantCulture);
        }
        var text = d.ToString("R", CultureInfo.InvariantCulture);
        if (text.Contains('E'))
            text = decimal.Parse(text, NumberStyles.Float, CultureInfo.InvariantCulture).ToString(CultureInfo.InvariantCulture);
        return text;
    }

    /// <summary><c>Date.prototype.toISOString()</c>.</summary>
    public static string DateIso(DateTime value)
    {
        var utc = value.Kind switch
        {
            DateTimeKind.Local => value.ToUniversalTime(),
            DateTimeKind.Unspecified => DateTime.SpecifyKind(value, DateTimeKind.Utc),
            _ => value,
        };
        return utc.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);
    }

    /// <summary>Server UTC clock truncated to milliseconds like JavaScript <c>new Date()</c>.</summary>
    public static DateTime Now()
    {
        var now = DateTime.UtcNow;
        return new DateTime(now.Ticks - now.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }

    public static long NowMs() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    /// <summary><c>Date.parse</c> for the ISO formats used by the API (date-only = UTC, date-time without zone = local).</summary>
    public static DateTime? ParseDate(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return null;
        var s = text.Trim();
        if (Regex.IsMatch(s, @"^[0-9]{4}-[0-9]{2}-[0-9]{2}\z"))
            return DateTime.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal | DateTimeStyles.AssumeUniversal, out var d) ? DateTime.SpecifyKind(d, DateTimeKind.Utc) : null;
        if (Regex.IsMatch(s, @"^[0-9]{4}-[0-9]{2}(?:-[0-9]{2})?T[0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]+)?)?\z"))
            return DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal | DateTimeStyles.AdjustToUniversal, out var local) ? DateTime.SpecifyKind(local, DateTimeKind.Utc) : null;
        return DateTimeOffset.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var dto) ? dto.UtcDateTime : null;
    }

    /// <summary><c>String.prototype.trim()</c> (ECMAScript WhiteSpace + LineTerminator).</summary>
    public static string Trim(string s)
    {
        int start = 0, end = s.Length;
        while (start < end && IsJsSpace(s[start])) start++;
        while (end > start && IsJsSpace(s[end - 1])) end--;
        return s[start..end];
    }

    public static bool IsJsSpace(char c) =>
        c == 9 || c == 10 || c == 11 || c == 12 || c == 13 || c == 32 || c == 0xA0 || c == 0xFEFF || c == 0x2028 || c == 0x2029
        || (c > 127 && CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.SpaceSeparator);

    /// <summary>
    /// Compiles a JavaScript regular expression for .NET: <c>$</c> → <c>\z</c> (no trailing newline match),
    /// <c>\d</c>/<c>\w</c> → ASCII classes. Flags: i, m, s, u, g (g ignored).
    /// </summary>
    public static Regex Re(string pattern, string flags = "")
    {
        var key = flags + "/" + pattern;
        return RegexCache.GetOrAdd(key, _ =>
        {
            var options = RegexOptions.CultureInvariant;
            if (flags.Contains('i')) options |= RegexOptions.IgnoreCase;
            if (flags.Contains('m')) options |= RegexOptions.Multiline;
            if (flags.Contains('s')) options |= RegexOptions.Singleline;
            return new Regex(TranslatePattern(pattern, flags.Contains('m')), options);
        });
    }

    private static readonly System.Collections.Concurrent.ConcurrentDictionary<string, Regex> RegexCache = new();

    internal static string TranslatePattern(string pattern, bool multiline)
    {
        var sb = new StringBuilder(pattern.Length + 16);
        var inClass = false;
        for (var i = 0; i < pattern.Length; i++)
        {
            var c = pattern[i];
            if (c == '\\' && i + 1 < pattern.Length)
            {
                var n = pattern[i + 1];
                i++;
                switch (n)
                {
                    case 'd': sb.Append(inClass ? "0-9" : "[0-9]"); break;
                    case 'D': sb.Append(inClass ? @"\D" : "[^0-9]"); break;
                    case 'w': sb.Append(inClass ? "a-zA-Z0-9_" : "[a-zA-Z0-9_]"); break;
                    case 'W': sb.Append(inClass ? @"\W" : "[^a-zA-Z0-9_]"); break;
                    case 'u' when i + 1 < pattern.Length && pattern[i + 1] == '{':
                        var close = pattern.IndexOf('}', i + 1);
                        var hex = pattern[(i + 2)..close];
                        var cp = Convert.ToInt32(hex, 16);
                        sb.Append(Regex.Escape(char.ConvertFromUtf32(cp)));
                        i = close;
                        break;
                    default: sb.Append('\\').Append(n); break;
                }
                continue;
            }
            if (inClass)
            {
                if (c == ']') inClass = false;
                sb.Append(c);
                continue;
            }
            if (c == '[') { inClass = true; sb.Append(c); if (i + 1 < pattern.Length && pattern[i + 1] == '^') { sb.Append('^'); i++; } if (i + 1 < pattern.Length && pattern[i + 1] == ']') { sb.Append(@"\]"); i++; } continue; }
            if (c == '$' && !multiline) { sb.Append(@"\z"); continue; }
            sb.Append(c);
        }
        return sb.ToString();
    }

    /// <summary>First Unicode code point of a string (<c>[...s][0]</c>).</summary>
    public static string FirstCodePoint(string s)
    {
        if (string.IsNullOrEmpty(s)) return "";
        return char.IsHighSurrogate(s[0]) && s.Length > 1 ? s[..2] : s[..1];
    }

    public static string Hex(byte[] bytes) => Convert.ToHexStringLower(bytes);

    public static List<object?> List(params object?[] items) => [.. items];
}

internal sealed class ObjJsonConverter : JsonConverter<Obj>
{
    public override Obj? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        using var doc = JsonDocument.ParseValue(ref reader);
        return Js.FromElement(doc.RootElement) as Obj;
    }

    public override void Write(Utf8JsonWriter writer, Obj value, JsonSerializerOptions options)
    {
        writer.WriteStartObject();
        foreach (var (key, item) in value)
        {
            if (item is JsUndefined) continue;
            writer.WritePropertyName(key);
            JsonSerializer.Serialize(writer, item, item?.GetType() ?? typeof(object), options);
        }
        writer.WriteEndObject();
    }
}

internal sealed class JsDateTimeConverter : JsonConverter<DateTime>
{
    public override DateTime Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        Js.ParseDate(reader.GetString()) ?? throw new JsonException("Invalid date");
    public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options) =>
        writer.WriteStringValue(Js.DateIso(value));
}

internal sealed class JsDateTimeOffsetConverter : JsonConverter<DateTimeOffset>
{
    public override DateTimeOffset Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        DateTimeOffset.Parse(reader.GetString()!, CultureInfo.InvariantCulture);
    public override void Write(Utf8JsonWriter writer, DateTimeOffset value, JsonSerializerOptions options) =>
        writer.WriteStringValue(Js.DateIso(value.UtcDateTime));
}

internal sealed class JsDoubleConverter : JsonConverter<double>
{
    public override double Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) => reader.GetDouble();
    public override void Write(Utf8JsonWriter writer, double value, JsonSerializerOptions options)
    {
        if (!double.IsFinite(value)) writer.WriteNullValue();
        else writer.WriteRawValue(Js.NumberToString(value), skipInputValidation: true);
    }
}

internal sealed class JsUndefinedConverter : JsonConverter<JsUndefined>
{
    public override JsUndefined? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) => JsUndefined.Value;
    public override void Write(Utf8JsonWriter writer, JsUndefined value, JsonSerializerOptions options) => writer.WriteNullValue();
}

/// <summary>Node Buffer JSON shape: {"type":"Buffer","data":[...]}.</summary>
internal sealed class JsBufferConverter : JsonConverter<byte[]>
{
    public override byte[]? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        throw new NotSupportedException();
    public override void Write(Utf8JsonWriter writer, byte[] value, JsonSerializerOptions options)
    {
        writer.WriteStartObject();
        writer.WriteString("type", "Buffer");
        writer.WriteStartArray("data");
        foreach (var b in value) writer.WriteNumberValue(b);
        writer.WriteEndArray();
        writer.WriteEndObject();
    }
}
