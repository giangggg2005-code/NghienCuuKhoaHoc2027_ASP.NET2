using System.Globalization;
using System.Text;
using ProjectDesign.Api.Lib;

namespace ProjectDesign.Api.Collaboration;

/// <summary>
/// Port of backend/src/collaboration/poll-assistant.js: local multinomial Naive Bayes that suggests
/// the kind of a poll. Pure function, no network, no chat history.
/// </summary>
public static class PollAssistant
{
    public static readonly string IntentModel = "pd-intent-nb-1";

    private static string Normalize(string text)
    {
        // .normalize("NFD").replace(/\p{M}/gu, "")
        var value = AssistantJs.StripMarks(text);
        value = value.Replace("đ", "d", StringComparison.Ordinal).Replace("Đ", "d", StringComparison.Ordinal);
        // PORT-NOTE: toLowerCase() → ToLowerInvariant(). After NFD only A–Z can end up as [a-z0-9]; every other
        // character becomes a separator below, so the two case mappings cannot produce different output here.
        value = value.ToLowerInvariant();
        // PORT-NOTE: \s of .NET (adds U+0085, lacks U+FEFF) differs from JavaScript, but a character outside
        // [a-z0-9] ends up as a single space either way after the next two replacements.
        value = Js.Re(@"[^a-z0-9\s]", "g").Replace(value, " ");
        value = Js.Re(@"\s+", "g").Replace(value, " ");
        return Js.Trim(value);
    }

    /// <summary>JavaScript Set of "w:word" and "b:previous word" features, in insertion order.</summary>
    private static List<string> Features(string text)
    {
        var words = Normalize(text).Split(' ').Where(word => word.Length > 0).ToArray();
        var result = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);
        for (var i = 0; i < words.Length; i++)
        {
            var word = "w:" + words[i];
            if (seen.Add(word)) result.Add(word);
            if (i == 0) continue;
            var bigram = "b:" + words[i - 1] + " " + words[i];
            if (seen.Add(bigram)) result.Add(bigram);
        }
        return result;
    }

    private sealed record Model(string Kind, Dictionary<string, int> Counts, int Total);

    // Multinomial Naive Bayes on word/bigram presence, with Laplace smoothing.
    private static readonly List<Model> Models = PollIntents.IntentCorpus.Select(entry =>
    {
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        var total = 0;
        foreach (var sentence in (List<object?>)entry.Value!)
            foreach (var token in Features((string)sentence!))
            {
                counts[token] = counts.GetValueOrDefault(token) + 1;
                total++;
            }
        return new Model(entry.Key, counts, total);
    }).ToList();

    private static readonly HashSet<string> Vocabulary =
        new(Models.SelectMany(model => model.Counts.Keys), StringComparer.Ordinal);

    private static readonly string[] CompoundPatterns =
    [
        @"\b(truong nhom|nhom truong|team leader|group leader)\b",
        @"\b(phan cong|giao viec|giao nhiem vu|assign tasks)\b",
        @"\b(chon de tai|dang ky de tai|research topic|project topic)\b",
    ];

    public static Obj ClassifyPollIntent(string text)
    {
        var tokens = Features(text).Where(Vocabulary.Contains).ToList();
        var scores = Models.Select(model =>
        {
            // reduce(..., Math.log(1 / models.length)) – same left-to-right order of additions.
            var score = AssistantJs.MathLog(1.0 / Models.Count);
            foreach (var token in tokens)
                score += AssistantJs.MathLog((model.Counts.GetValueOrDefault(token) + 1) / (double)(model.Total + Vocabulary.Count));
            return (model.Kind, Score: score);
        }).ToList();
        var max = scores.Max(item => item.Score);
        var denominator = 0.0;
        foreach (var item in scores) denominator += AssistantJs.MathExp((item.Score - max) / 1.8);
        // Array.prototype.sort is stable; so is OrderByDescending.
        var ranked = scores
            .Select(item => (item.Kind, Confidence: AssistantJs.MathExp((item.Score - max) / 1.8) / denominator))
            .OrderByDescending(item => item.Confidence)
            .ToList();
        var value = Normalize(text);
        // Multi-intent and explicit negation require the user's choice, never an automated side effect.
        var negated = Js.Re(@"\b(khong|dung|chua|not|dont)\b.{0,28}\b(bau|truong nhom|nhom truong|phan cong|giao viec|de tai|leader|assign)\b")
            .IsMatch(value);
        var compound = CompoundPatterns.Count(pattern => Js.Re(pattern).IsMatch(value)) > 1;
        var uncertain = compound
            || tokens.Count < 2
            || ranked[0].Confidence < 0.55
            || ranked[0].Confidence - ranked[1].Confidence < 0.18
            || negated;
        return new Obj
        {
            ["model"] = IntentModel,
            ["provider"] = "local",
            ["kind"] = uncertain ? null : ranked[0].Kind,
            ["needsChoice"] = uncertain,
            ["confidence"] = AssistantJs.MathRound(ranked[0].Confidence * 100),
            ["alternatives"] = ranked.Select(item => (object?)new Obj
            {
                ["kind"] = item.Kind,
                ["confidence"] = AssistantJs.MathRound(item.Confidence * 100),
            }).ToList(),
            ["reason"] = uncertain
                ? "Nội dung còn mơ hồ hoặc chứa phủ định. Hãy chọn loại bình chọn."
                : "Đề xuất từ mô hình phân loại tiếng Việt/Anh chạy trên máy chủ; bạn có thể chỉnh trước khi đăng.",
        };
    }
}

/// <summary>
/// PORT-NOTE: JavaScript primitives the local assistants (poll, checklist, progress) depend on and that
/// .NET does not reproduce bit for bit. They have no counterpart file in the Node backend; they live here
/// because the foundation (Lib/Js.cs) has no equivalent. Verified against V8 in AssistantParityTests.
/// </summary>
public static class AssistantJs
{
    /// <summary>
    /// <c>Math.round</c>: nearest integer, ties toward +∞ (keeps -0). Unlike <c>Math.Floor(x + 0.5)</c> it is
    /// exact for values such as 0.49999999999999994 and for |x| ≥ 2^52.
    /// </summary>
    public static double MathRound(double x)
    {
        if (double.IsNaN(x) || double.IsInfinity(x)) return x;
        var floor = Math.Floor(x);
        var result = x - floor >= 0.5 ? floor + 1 : floor;
        return result == 0 && (x < 0 || double.IsNegative(x)) ? -0.0 : result;
    }

    private static int HighWord(double x) => (int)(BitConverter.DoubleToInt64Bits(x) >> 32);
    private static uint LowWord(double x) => (uint)BitConverter.DoubleToInt64Bits(x);
    private static double WithHighWord(double x, int high) =>
        BitConverter.Int64BitsToDouble(((long)high << 32) | LowWord(x));
    private static double FromWords(int high, uint low) => BitConverter.Int64BitsToDouble(((long)high << 32) | low);

    /// <summary>
    /// <c>Math.log</c> exactly as V8 computes it (fdlibm e_log.c, v8/src/base/ieee754.cc).
    /// PORT-NOTE: System.Math.Log uses the platform C runtime and differs from V8 in the last bit for
    /// about 2% of arguments; the scores must add up to the same doubles as in Node.
    /// </summary>
    public static double MathLog(double x)
    {
        const double ln2Hi = 6.93147180369123816490e-01, ln2Lo = 1.90821492927058770002e-10, two54 = 1.80143985094819840000e+16,
            lg1 = 6.666666666666735130e-01, lg2 = 3.999999999940941908e-01, lg3 = 2.857142874366239149e-01,
            lg4 = 2.222219843214978396e-01, lg5 = 1.818357216161805012e-01, lg6 = 1.531383769920937332e-01,
            lg7 = 1.479819860511658591e-01;
        var hx = HighWord(x);
        var lx = LowWord(x);
        var k = 0;
        if (hx < 0x00100000)
        {
            if (((hx & 0x7FFFFFFF) | (int)lx) == 0) return double.NegativeInfinity; // log(+-0) = -inf
            if (hx < 0) return double.NaN;                                          // log(-#) = NaN
            k -= 54;
            x *= two54; // subnormal number, scale up x
            hx = HighWord(x);
        }
        if (hx >= 0x7FF00000) return x + x;
        k += (hx >> 20) - 1023;
        hx &= 0x000FFFFF;
        var i = (hx + 0x95F64) & 0x100000;
        x = WithHighWord(x, hx | (i ^ 0x3FF00000)); // normalize x or x/2
        k += i >> 20;
        var f = x - 1.0;
        double dk, r;
        if ((0x000FFFFF & (2 + hx)) < 3)
        {
            // -2**-20 <= f < 2**-20
            if (f == 0.0)
            {
                if (k == 0) return 0.0;
                dk = k;
                return dk * ln2Hi + dk * ln2Lo;
            }
            r = f * f * (0.5 - 0.33333333333333333 * f);
            if (k == 0) return f - r;
            dk = k;
            return dk * ln2Hi - ((r - dk * ln2Lo) - f);
        }
        var s = f / (2.0 + f);
        dk = k;
        var z = s * s;
        i = hx - 0x6147A;
        var w = z * z;
        var j = 0x6B851 - hx;
        var t1 = w * (lg2 + w * (lg4 + w * lg6));
        var t2 = z * (lg1 + w * (lg3 + w * (lg5 + w * lg7)));
        i |= j;
        r = t2 + t1;
        if (i > 0)
        {
            var hfsq = 0.5 * f * f;
            if (k == 0) return f - (hfsq - s * (hfsq + r));
            return dk * ln2Hi - ((hfsq - (s * (hfsq + r) + dk * ln2Lo)) - f);
        }
        if (k == 0) return f - s * (f - r);
        return dk * ln2Hi - ((s * (f - r) - dk * ln2Lo) - f);
    }

    /// <summary>
    /// <c>Math.exp</c> exactly as V8 computes it (fdlibm e_exp.c, v8/src/base/ieee754.cc).
    /// PORT-NOTE: System.Math.Exp differs from V8 in the last bit for about 9% of arguments.
    /// </summary>
    public static double MathExp(double x)
    {
        const double oThreshold = 7.09782712893383973096e+02, uThreshold = -7.45133219101941108420e+02,
            ln2Hi = 6.93147180369123816490e-01, ln2Lo = 1.90821492927058770002e-10, invLn2 = 1.44269504088896338700e+00,
            p1 = 1.66666666666666019037e-01, p2 = -2.77777777770155933842e-03, p3 = 6.61375632143793436117e-05,
            p4 = -1.65339022054652515390e-06, p5 = 4.13813679705723846039e-08, e = 2.718281828459045,
            huge = 1.0e+300, twom1000 = 9.33263618503218878990e-302, two1023 = 8.988465674311579539e307;
        double hi = 0.0, lo = 0.0;
        var k = 0;
        var hx = (uint)HighWord(x);
        var xsb = (int)((hx >> 31) & 1); // sign bit of x
        hx &= 0x7FFFFFFF;                // high word of |x|

        // filter out non-finite argument
        if (hx >= 0x40862E42)
        {
            if (hx >= 0x7FF00000)
            {
                if (((hx & 0xFFFFF) | LowWord(x)) != 0) return x + x; // NaN
                return xsb == 0 ? x : 0.0;                             // exp(+-inf) = {inf, 0}
            }
            if (x > oThreshold) return double.PositiveInfinity; // overflow
            if (x < uThreshold) return 0.0;                     // underflow
        }

        // argument reduction
        if (hx > 0x3FD62E42)
        {
            if (hx < 0x3FF0A2B2)
            {
                if (x == 1.0) return e;
                hi = xsb == 0 ? x - ln2Hi : x + ln2Hi;
                lo = xsb == 0 ? ln2Lo : -ln2Lo;
                k = 1 - xsb - xsb;
            }
            else
            {
                k = (int)(invLn2 * x + (xsb == 0 ? 0.5 : -0.5));
                double t0 = k;
                hi = x - t0 * ln2Hi; // t*ln2HI is exact here
                lo = t0 * ln2Lo;
            }
            x = hi - lo;
        }
        else if (hx < 0x3E300000)
        {
            // when |x| < 2**-28
            if (huge + x > 1.0) return 1.0 + x;
        }
        else
        {
            k = 0;
        }

        // x is now in primary range
        var t = x * x;
        var twopk = k >= -1021
            ? FromWords(0x3FF00000 + (int)((uint)k << 20), 0)
            : FromWords(0x3FF00000 + (int)((uint)(k + 1000) << 20), 0);
        var c = x - t * (p1 + t * (p2 + t * (p3 + t * (p4 + t * p5))));
        if (k == 0) return 1.0 - ((x * c) / (c - 2.0) - x);
        var y = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi);
        if (k >= -1021)
        {
            if (k == 1024) return y * 2.0 * two1023;
            return y * twopk;
        }
        return y * twopk * twom1000;
    }

    /// <summary>
    /// <c>s.normalize("NFD").replace(/\p{M}/gu, "")</c>.
    /// PORT-NOTE: (1) string.Normalize throws on lone surrogates and U+FFFE where JavaScript passes them
    /// through, so only the well-formed runs between them are normalized (both are starters without a
    /// decomposition, the result is the same); (2) the <c>u</c> flag makes <c>\p{M}</c> match whole code
    /// points, including marks outside the BMP that a .NET regex only sees as surrogate halves.
    /// </summary>
    public static string StripMarks(string text)
    {
        var decomposed = NormalizeNfd(text);
        var builder = new StringBuilder(decomposed.Length);
        for (var i = 0; i < decomposed.Length; i++)
        {
            var c = decomposed[i];
            var pair = char.IsHighSurrogate(c) && i + 1 < decomposed.Length && char.IsLowSurrogate(decomposed[i + 1]);
            var category = pair
                ? CharUnicodeInfo.GetUnicodeCategory(char.ConvertToUtf32(c, decomposed[i + 1]))
                : CharUnicodeInfo.GetUnicodeCategory(c);
            var mark = category is UnicodeCategory.NonSpacingMark or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark;
            if (!mark) builder.Append(decomposed, i, pair ? 2 : 1);
            if (pair) i++;
        }
        return builder.ToString();
    }

    /// <summary><c>String.prototype.normalize("NFD")</c> that never throws.</summary>
    public static string NormalizeNfd(string text)
    {
        StringBuilder? builder = null;
        var start = 0;
        for (var i = 0; i < text.Length; i++)
        {
            var c = text[i];
            if (char.IsHighSurrogate(c) && i + 1 < text.Length && char.IsLowSurrogate(text[i + 1]))
            {
                i++;
                continue;
            }
            if (!char.IsSurrogate(c) && c != '￾') continue;
            builder ??= new StringBuilder(text.Length + 16);
            if (i > start) builder.Append(text[start..i].Normalize(NormalizationForm.FormD));
            builder.Append(c);
            start = i + 1;
        }
        if (builder is null) return text.Normalize(NormalizationForm.FormD);
        if (start < text.Length) builder.Append(text[start..].Normalize(NormalizationForm.FormD));
        return builder.ToString();
    }
}
