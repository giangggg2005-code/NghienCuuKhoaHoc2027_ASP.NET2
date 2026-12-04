namespace ProjectDesign.Api.Lib;

/// <summary>Port of backend/src/lib/list-query.js.</summary>
public static class ListQuery
{
    /// <summary>
    /// listingInput(fields): strict query schema with search, from/to (ISO date-time with offset, from &lt; to),
    /// page and pageSize, plus the caller's own fields.
    /// </summary>
    public static Schema ListingInput(params (string Key, Schema Value)[] fields)
    {
        var shape = new List<(string Key, Schema Value)>
        {
            ("search", Z.String().Trim().Max(160).Optional()),
            ("from", Z.IsoDatetime(offset: true).Optional()),
            ("to", Z.IsoDatetime(offset: true).Optional()),
            ("page", Z.CoerceNumber().Int().Min(1).Default(1)),
            ("pageSize", Z.CoerceNumber().Int().Min(1).Max(100).Default(20)),
        };
        foreach (var field in fields)
        {
            // Object spread keeps the position of a key that is overridden.
            var index = shape.FindIndex(existing => existing.Key == field.Key);
            if (index >= 0) shape[index] = field;
            else shape.Add(field);
        }
        return new ObjectSchema(shape).Strict().Refine(value =>
        {
            var q = (Obj)value!;
            var from = q.Str("from");
            var to = q.Str("to");
            return string.IsNullOrEmpty(from) || string.IsNullOrEmpty(to) ||
                   DateTimeOffset.Parse(from, System.Globalization.CultureInfo.InvariantCulture) <
                   DateTimeOffset.Parse(to, System.Globalization.CultureInfo.InvariantCulture);
        });
    }
}
