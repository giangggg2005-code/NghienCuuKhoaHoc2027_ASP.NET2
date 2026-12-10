using ProjectDesign.Api.Db;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Academics;

/// <summary>Port of backend/src/academics/subject-model.js.</summary>
public static class SubjectModel
{
    /// <summary>subjectInput (strict). Use <c>SubjectInput.Extend(("version", Z.Number().Int().Positive()))</c> for updates.</summary>
    public static readonly ObjectSchema SubjectInput = Z.Object(
        ("code", Z.String().Trim().Min(2).Max(60)),
        ("name", Z.String().Trim().Min(2).Max(200)),
        ("description", Z.String().Trim().Max(4000).Default("")),
        // PORT-NOTE: zod's multipleOf(0.1) is floatSafeRemainder(value, 0.1) === 0 (relative tolerance);
        // Z.MultipleOf uses a plain remainder that rejects values such as 0.3, so the zod check is ported here.
        ("credits", Z.Number().Positive().Max(30)
            .Refine(value => FloatSafeRemainder((double)value!, 0.1) == 0)
            .Nullable().Default(null)),
        ("active", Z.Boolean().Default(true)),
        ("prerequisites", Z.Array(
                Z.Object(
                    ("subjectId", Z.Uuid()),
                    ("minimumScore", Z.Number().Min(0).Max(10).Default(5))).Strict())
            .Max(30).Optional()),
        ("version", Z.Number().Int().Positive().Optional())).Strict();

    /// <summary>zod 4.6 util.floatSafeRemainder(val, step).</summary>
    private static double FloatSafeRemainder(double val, double step)
    {
        var ratio = val / step;
        // Math.round: halves go towards +Infinity.
        var floor = Math.Floor(ratio);
        var roundedRatio = ratio - floor >= 0.5 ? floor + 1 : floor;
        var tolerance = 4 * Math.Pow(2, -52) * Math.Max(Math.Abs(ratio), 1);
        if (Math.Abs(ratio - roundedRatio) < tolerance) return 0;
        return ratio - roundedRatio;
    }

    // ECMAScript \s written out: .NET \s also matches U+0085 and does not match U+FEFF.
    private const string JsSpace = @"[\t\n\v\f\r    -     　﻿]";

    /// <summary>
    /// legacySubject(db, name, tx): subject id for the pre-separation class endpoint (finds or creates by name).
    /// New /classes commands require subjectId.
    /// </summary>
    public static async Task<string> LegacySubject(Database db, string name, Tx? tx = null)
    {
        // /Project Design\s*([123])\b/i — ASCII-only case folding and word boundary as in a non-unicode JS regex.
        var match = Js.Re(
            "[Pp][Rr][Oo][Jj][Ee][Cc][Tt] [Dd][Ee][Ss][Ii][Gg][Nn]" + JsSpace + "*([123])(?![a-zA-Z0-9_])").Match(name);
        name = match.Success ? "Project Design " + match.Groups[1].Value : Js.Trim(name);
        var existing = await db.One(
            "SELECT id FROM dbo.academic_subjects WITH(UPDLOCK,HOLDLOCK) WHERE name=@name AND deleted_at IS NULL ORDER BY created_at,id",
            new { name }, tx);
        if (existing is not null) return existing.Str("id")!;
        var id = Repository.NewId();
        var code = match.Success ? "PD" + match.Groups[1].Value : "HP-" + id;
        Errors.Ensure(
            await db.One("SELECT id FROM dbo.academic_subjects WHERE code=@code", new { code }, tx) is null,
            409, "SUBJECT_CODE_EXISTS", "Mã học phần đã tồn tại; chọn học phần từ danh mục.");
        await db.Exec(
            "INSERT dbo.academic_subjects(id,code,name) VALUES(@id,@code,@name)",
            new { id, code, name }, tx);
        return id;
    }
}
