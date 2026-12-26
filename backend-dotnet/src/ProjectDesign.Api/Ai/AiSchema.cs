using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Ai;

/// <summary>
/// Dựng JSON Schema cho tham số "format" của Ollama (đầu ra có cấu trúc). Mọi thuộc tính đều bắt buộc
/// để mô hình nhỏ không bỏ sót trường; giá trị trống dùng chuỗi rỗng hoặc mảng rỗng.
/// </summary>
public static class AiSchema
{
    public static Obj Str(string? description = null) => With(new Obj { ["type"] = "string" }, description);
    public static Obj Num(double? min = null, double? max = null, string? description = null)
    {
        var o = new Obj { ["type"] = "number" };
        if (min is not null) o["minimum"] = min;
        if (max is not null) o["maximum"] = max;
        return With(o, description);
    }
    public static Obj Int(int? min = null, int? max = null, string? description = null)
    {
        var o = new Obj { ["type"] = "integer" };
        if (min is not null) o["minimum"] = min;
        if (max is not null) o["maximum"] = max;
        return With(o, description);
    }
    public static Obj Bool(string? description = null) => With(new Obj { ["type"] = "boolean" }, description);
    public static Obj Enum(params string[] values) =>
        new() { ["type"] = "string", ["enum"] = values.Cast<object?>().ToList() };
    public static Obj Arr(Obj items, int? maxItems = null)
    {
        var o = new Obj { ["type"] = "array", ["items"] = items };
        if (maxItems is not null) o["maxItems"] = maxItems;
        return o;
    }
    public static Obj Object(params (string Name, Obj Schema)[] properties)
    {
        var props = new Obj();
        foreach (var (name, schema) in properties) props[name] = schema;
        return new Obj
        {
            ["type"] = "object",
            ["properties"] = props,
            ["required"] = properties.Select(p => (object?)p.Name).ToList(),
        };
    }

    private static Obj With(Obj o, string? description)
    {
        if (!string.IsNullOrEmpty(description)) o["description"] = description;
        return o;
    }
}
