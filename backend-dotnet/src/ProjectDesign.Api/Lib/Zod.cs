using System.Text.RegularExpressions;

namespace ProjectDesign.Api.Lib;

/// <summary>
/// Input schemas with the same accept/reject decisions and transforms as the zod 4 schemas
/// in the Node backend. A failed parse throws <see cref="ValidationError"/> (HTTP 422 VALIDATION);
/// individual messages are never sent to clients, so only pass/fail and output values matter.
/// Values use the Js model: Obj, List&lt;object?&gt;, string, double, bool, null, Js.Undefined.
/// </summary>
public abstract class Schema
{
    /// <summary>Validates and returns the output value; throws ValidationError when rejected.</summary>
    public abstract object? Run(object? input);

    public object? Parse(object? input) => Run(input);
    public Obj ParseObj(object? input) => Run(input) as Obj ?? throw new ValidationError();
    public string ParseString(object? input) => Run(input) as string ?? throw new ValidationError();

    public bool SafeParse(object? input, out object? value)
    {
        try { value = Run(input); return true; }
        catch (ValidationError) { value = null; return false; }
    }

    public Schema Optional() => new Wrapped(this, WrapKind.Optional, null);
    public Schema Nullable() => new Wrapped(this, WrapKind.Nullable, null);
    /// <summary>zod 4 default: undefined input returns the default without validating it.</summary>
    public Schema Default(object? value) => new Wrapped(this, WrapKind.Default, Normalize(value));
    public Schema Catch(object? value) => new Wrapped(this, WrapKind.Catch, Normalize(value));
    public Schema Refine(Func<object?, bool> predicate) => new Refined(this, predicate);
    public Schema Transform(Func<object?, object?> map) => new Transformed(this, map);
    public Schema Pipe(Schema next) => new Transformed(this, next.Run);

    protected static ValidationError Fail(string? why = null) => new(why);

    internal static object? Normalize(object? value) => value switch
    {
        int i => (double)i,
        long l => (double)l,
        float f => (double)f,
        decimal m => (double)m,
        _ => value,
    };

    private enum WrapKind { Optional, Nullable, Default, Catch }

    private sealed class Wrapped(Schema inner, WrapKind kind, object? fallback) : Schema
    {
        public override object? Run(object? input)
        {
            switch (kind)
            {
                case WrapKind.Optional:
                    return input is JsUndefined ? Js.Undefined : inner.Run(input);
                case WrapKind.Nullable:
                    return input is null ? null : inner.Run(input);
                case WrapKind.Default:
                    return input is JsUndefined ? fallback : inner.Run(input);
                default:
                    try { return inner.Run(input); }
                    catch (ValidationError) { return fallback; }
            }
        }
    }

    private sealed class Refined(Schema inner, Func<object?, bool> predicate) : Schema
    {
        public override object? Run(object? input)
        {
            var value = inner.Run(input);
            return predicate(value) ? value : throw Fail("refine");
        }
    }

    private sealed class Transformed(Schema inner, Func<object?, object?> map) : Schema
    {
        public override object? Run(object? input) => map(inner.Run(input));
    }
}

public sealed class StringSchema(bool coerce = false) : Schema
{
    private readonly List<Func<string, string?>> checks = [];

    public override object? Run(object? input)
    {
        if (coerce) input = Js.JsString(input);
        if (input is not string text) throw Fail("string");
        foreach (var check in checks) text = check(text) ?? throw Fail("string check");
        return text;
    }

    private StringSchema Add(Func<string, string?> check) { checks.Add(check); return this; }
    private StringSchema Test(Func<string, bool> test) => Add(s => test(s) ? s : null);

    public StringSchema Min(int length) => Test(s => s.Length >= length);
    public StringSchema Max(int length) => Test(s => s.Length <= length);
    public StringSchema Length(int length) => Test(s => s.Length == length);
    public StringSchema Regex(Regex pattern) => Test(pattern.IsMatch);
    /// <summary>JavaScript regex source and flags, translated by <see cref="Js.Re"/>.</summary>
    public StringSchema Regex(string jsPattern, string flags = "") => Regex(Js.Re(jsPattern, flags));
    public StringSchema Includes(string part) => Test(s => s.Contains(part, StringComparison.Ordinal));
    public StringSchema StartsWith(string part) => Test(s => s.StartsWith(part, StringComparison.Ordinal));
    public StringSchema EndsWith(string part) => Test(s => s.EndsWith(part, StringComparison.Ordinal));
    public StringSchema Trim() => Add(Js.Trim);
    public StringSchema ToLowerCase() => Add(s => s.ToLowerInvariant());
    public StringSchema ToUpperCase() => Add(s => s.ToUpperInvariant());
}

public sealed class NumberSchema(bool coerce = false) : Schema
{
    private readonly List<Func<double, bool>> checks = [];

    public override object? Run(object? input)
    {
        if (coerce) input = Js.Number(input);
        var number = input switch
        {
            double d => d,
            int i => i,
            long l => l,
            float f => f,
            decimal m => (double)m,
            _ => throw Fail("number"),
        };
        if (!double.IsFinite(number)) throw Fail("finite");
        foreach (var check in checks) if (!check(number)) throw Fail("number check");
        return number;
    }

    private NumberSchema Add(Func<double, bool> check) { checks.Add(check); return this; }
    public NumberSchema Int() => Add(n => Math.Floor(n) == n && Math.Abs(n) <= 9007199254740991d);
    public NumberSchema Min(double value) => Add(n => n >= value);
    public NumberSchema Max(double value) => Add(n => n <= value);
    public NumberSchema Gt(double value) => Add(n => n > value);
    public NumberSchema Lt(double value) => Add(n => n < value);
    public NumberSchema Positive() => Add(n => n > 0);
    public NumberSchema Nonnegative() => Add(n => n >= 0);
    public NumberSchema MultipleOf(double step) => Add(n => Math.Abs(n % step) < 1e-9);
}

public sealed class BooleanSchema : Schema
{
    public override object? Run(object? input) => input is bool b ? b : throw Fail("boolean");
}

public sealed class DateSchema : Schema
{
    /// <summary>z.coerce.date(): <c>new Date(input)</c>; invalid dates are rejected.</summary>
    public override object? Run(object? input)
    {
        DateTime? date = input switch
        {
            string s => Js.ParseDate(s),
            double d when double.IsFinite(d) && Math.Abs(d) <= 8.64e15 => DateTime.UnixEpoch.AddMilliseconds(Math.Truncate(d)),
            DateTime dt => Js.ToDate(dt),
            null => DateTime.UnixEpoch,
            bool b => DateTime.UnixEpoch.AddMilliseconds(b ? 1 : 0),
            _ => null,
        };
        return date ?? throw Fail("date");
    }
}

public sealed class EnumSchema(IReadOnlyCollection<string> values) : Schema
{
    public override object? Run(object? input) =>
        input is string s && values.Contains(s) ? s : throw Fail("enum");
}

public sealed class LiteralSchema(object? literal) : Schema
{
    private readonly object? expected = Normalize(literal);
    public override object? Run(object? input) =>
        Equals(Normalize(input), expected) ? input : throw Fail("literal");
}

public sealed class ArraySchema(Schema item) : Schema
{
    private int min = 0, max = int.MaxValue;
    public ArraySchema Min(int count) { min = count; return this; }
    public ArraySchema Max(int count) { max = count; return this; }
    public ArraySchema Length(int count) { min = max = count; return this; }
    public ArraySchema Nonempty() => Min(1);

    public override object? Run(object? input)
    {
        if (input is not List<object?> list) throw Fail("array");
        if (list.Count < min || list.Count > max) throw Fail("array size");
        var output = new List<object?>(list.Count);
        foreach (var element in list) output.Add(item.Run(element));
        return output;
    }
}

public sealed class ObjectSchema : Schema
{
    private readonly List<(string Key, Schema Value)> shape;
    private bool strict;

    public ObjectSchema(IEnumerable<(string Key, Schema Value)> fields) => shape = [.. fields];

    /// <summary>Unknown keys are rejected instead of stripped.</summary>
    public ObjectSchema Strict() => new(shape) { strict = true };

    /// <summary>zod extend: later definitions replace earlier keys; keeps strict mode off like zod.</summary>
    public ObjectSchema Extend(params (string Key, Schema Value)[] fields)
    {
        var merged = shape.Where(f => fields.All(n => n.Key != f.Key)).ToList();
        merged.AddRange(fields);
        return new ObjectSchema(merged) { strict = strict };
    }

    public ObjectSchema Partial() => new(shape.Select(f => (f.Key, f.Value.Optional()))) { strict = strict };

    public override object? Run(object? input)
    {
        if (input is not Obj source) throw Fail("object");
        if (strict)
            foreach (var key in source.Keys)
                if (shape.All(f => f.Key != key)) throw Fail("unknown key " + key);
        var output = new Obj();
        foreach (var (key, schema) in shape)
        {
            var value = schema.Run(source.TryGetValue(key, out var found) ? found : Js.Undefined);
            if (value is JsUndefined) continue;
            output[key] = value;
        }
        return output;
    }
}

public sealed class RecordSchema(Schema key, Schema value) : Schema
{
    public override object? Run(object? input)
    {
        if (input is not Obj source) throw Fail("record");
        var output = new Obj();
        foreach (var (k, v) in source)
            output[key.Run(k) as string ?? throw Fail("record key")] = value.Run(v);
        return output;
    }
}

public sealed class UnionSchema(Schema[] options) : Schema
{
    public override object? Run(object? input)
    {
        foreach (var option in options)
            if (option.SafeParse(input, out var value)) return value;
        throw Fail("union");
    }
}

public sealed class AnySchema : Schema
{
    public override object? Run(object? input) => input;
}

/// <summary>Factory mirroring the <c>z</c> namespace of zod 4.6.</summary>
public static class Z
{
    public const string UuidPattern =
        @"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)\z";
    public const string EmailPattern =
        @"^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}\z";
    private const string DatePart =
        @"(?:(?:[0-9][0-9][2468][048]|[0-9][0-9][13579][26]|[0-9][0-9]0[48]|[02468][048]00|[13579][26]00)-02-29|[0-9]{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12][0-9]|3[01])|(?:0[469]|11)-(?:0[1-9]|[12][0-9]|30)|(?:02)-(?:0[1-9]|1[0-9]|2[0-8])))";
    public const string DatetimeOffsetPattern =
        "^" + DatePart + @"T(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]+)?(?:Z|([+-](?:[01][0-9]|2[0-3]):[0-5][0-9])))\z";
    public const string DatetimePattern =
        "^" + DatePart + @"T(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.[0-9]+)?(?:Z))\z";
    public const string DatePattern = "^" + DatePart + @"\z";

    private static readonly Regex UuidRegex = new(UuidPattern, RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex EmailRegex = new(EmailPattern, RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex DatetimeOffsetRegex = new(DatetimeOffsetPattern, RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex DatetimeRegex = new(DatetimePattern, RegexOptions.CultureInvariant | RegexOptions.Compiled);
    private static readonly Regex DateRegex = new(DatePattern, RegexOptions.CultureInvariant | RegexOptions.Compiled);

    public static StringSchema String() => new();
    public static NumberSchema Number() => new();
    public static BooleanSchema Boolean() => new();
    public static AnySchema Any() => new();
    /// <summary>z.uuid(): RFC 9562 versions 1–8 plus nil/max.</summary>
    public static StringSchema Uuid() => new StringSchema().Regex(UuidRegex);
    public static StringSchema Email() => new StringSchema().Regex(EmailRegex);
    /// <summary>z.iso.datetime({ offset }).</summary>
    public static StringSchema IsoDatetime(bool offset = false) => new StringSchema().Regex(offset ? DatetimeOffsetRegex : DatetimeRegex);
    public static StringSchema IsoDate() => new StringSchema().Regex(DateRegex);
    public static EnumSchema Enum(params string[] values) => new(values);
    public static LiteralSchema Literal(object? value) => new(value);
    public static ArraySchema Array(Schema item) => new(item);
    public static ObjectSchema Object(params (string Key, Schema Value)[] fields) => new(fields);
    public static RecordSchema Record(Schema key, Schema value) => new(key, value);
    public static UnionSchema Union(params Schema[] options) => new(options);
    public static NumberSchema CoerceNumber() => new(coerce: true);
    public static StringSchema CoerceString() => new(coerce: true);
    public static DateSchema CoerceDate() => new();

    public static bool IsUuid(object? value) => value is string s && UuidRegex.IsMatch(s);
    /// <summary>z.uuid().parse(value)</summary>
    public static string ParseUuid(object? value) => IsUuid(value) ? (string)value! : throw new ValidationError("uuid");
}
