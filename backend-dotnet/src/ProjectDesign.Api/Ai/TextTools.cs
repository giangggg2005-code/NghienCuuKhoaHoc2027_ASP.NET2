using System.Globalization;
using System.Text;

namespace ProjectDesign.Api.Ai;

/// <summary>Một đoạn văn bản kèm phạm vi trang gốc để AI trích dẫn số trang.</summary>
public sealed record TextChunk(int Index, int FromPage, int ToPage, string Text);

/// <summary>Một tài liệu cho tra cứu từ vựng (TF-IDF): id, tiêu đề và nội dung.</summary>
public sealed record SearchDoc(string Id, string Title, string Text, object? Payload = null);

/// <summary>Kết quả tra cứu với điểm tương đồng cosine 0..1.</summary>
public sealed record SearchHit(SearchDoc Doc, double Score);

/// <summary>
/// Công cụ văn bản thuần C# (không cần mô hình): chuẩn hóa tiếng Việt, tách từ + bigram, TF-IDF/cosine
/// để tra cứu và đo trùng lặp, chia đoạn theo trang và so khác hai phiên bản.
/// </summary>
public static class TextTools
{
    private static readonly HashSet<string> Stop = new(StringComparer.Ordinal)
    {
        "va", "la", "cua", "cac", "nhung", "mot", "cho", "voi", "trong", "duoc", "de", "khi", "thi", "co", "khong",
        "nay", "do", "tu", "theo", "tai", "ve", "nhu", "se", "da", "dang", "cung", "hay", "hoac", "neu", "vao", "ra",
        "len", "o", "bi", "boi", "nen", "vi", "the", "and", "or", "the", "of", "to", "in", "for", "on", "with", "a", "an",
        "is", "are", "be", "by", "at", "this", "that",
    };

    /// <summary>Chữ thường, bỏ dấu (đ→d), chỉ giữ chữ/số và khoảng trắng.</summary>
    public static string Fold(string text)
    {
        var decomposed = text.ToLowerInvariant().Replace('đ', 'd').Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        foreach (var c in decomposed)
        {
            var category = CharUnicodeInfo.GetUnicodeCategory(c);
            if (category == UnicodeCategory.NonSpacingMark) continue;
            builder.Append(char.IsLetterOrDigit(c) ? c : ' ');
        }
        return builder.ToString();
    }

    /// <summary>Từ đơn (bỏ từ dừng) và cặp từ liền kề (tiếng Việt có nhiều từ ghép hai âm tiết).</summary>
    public static List<string> Tokens(string text)
    {
        var words = Fold(text).Split(' ', StringSplitOptions.RemoveEmptyEntries).Where(w => w.Length >= 2).ToList();
        var tokens = new List<string>(words.Count * 2);
        for (var i = 0; i < words.Count; i++)
        {
            if (!Stop.Contains(words[i])) tokens.Add(words[i]);
            if (i + 1 < words.Count && !Stop.Contains(words[i]) && !Stop.Contains(words[i + 1]))
                tokens.Add(words[i] + "_" + words[i + 1]);
        }
        return tokens;
    }

    /// <summary>Chỉ mục TF-IDF dựng một lần cho một tập tài liệu.</summary>
    public sealed class Index
    {
        private readonly List<(SearchDoc Doc, Dictionary<string, double> Vector)> items = [];
        private readonly Dictionary<string, double> idf = new(StringComparer.Ordinal);

        public Index(IEnumerable<SearchDoc> docs)
        {
            var raw = docs.Select(d => (Doc: d, Counts: Count(Tokens(d.Title + " " + d.Title + " " + d.Text)))).ToList();
            var df = new Dictionary<string, int>(StringComparer.Ordinal);
            foreach (var (_, counts) in raw)
                foreach (var term in counts.Keys)
                    df[term] = df.GetValueOrDefault(term) + 1;
            foreach (var (term, n) in df) idf[term] = Math.Log((1.0 + raw.Count) / (1.0 + n)) + 1;
            foreach (var (doc, counts) in raw) items.Add((doc, Weigh(counts)));
        }

        public int Count => items.Count;

        public List<SearchHit> Search(string query, int top = 5, double minScore = 0.05)
        {
            var vector = Weigh(TextTools.Count(Tokens(query)));
            return items.Select(i => new SearchHit(i.Doc, Cosine(vector, i.Vector)))
                .Where(h => h.Score >= minScore)
                .OrderByDescending(h => h.Score)
                .Take(top)
                .ToList();
        }

        /// <summary>Ma trận tương đồng giữa các tài liệu (dùng cho gom cụm).</summary>
        public double Similarity(int a, int b) => Cosine(items[a].Vector, items[b].Vector);

        public SearchDoc Doc(int i) => items[i].Doc;

        /// <summary>Các từ khóa có trọng số cao nhất của một nhóm tài liệu.</summary>
        public List<string> Keywords(IEnumerable<int> members, int top = 6)
        {
            var sum = new Dictionary<string, double>(StringComparer.Ordinal);
            foreach (var m in members)
                foreach (var (term, weight) in items[m].Vector)
                    sum[term] = sum.GetValueOrDefault(term) + weight;
            return sum.OrderByDescending(p => p.Value).Select(p => p.Key.Replace('_', ' ')).Take(top).ToList();
        }

        private Dictionary<string, double> Weigh(Dictionary<string, int> counts)
        {
            var vector = new Dictionary<string, double>(StringComparer.Ordinal);
            foreach (var (term, n) in counts)
                vector[term] = (1 + Math.Log(n)) * idf.GetValueOrDefault(term, Math.Log(1.0 + items.Count + 1) + 1);
            var norm = Math.Sqrt(vector.Values.Sum(v => v * v));
            if (norm > 0)
                foreach (var key in vector.Keys.ToList()) vector[key] /= norm;
            return vector;
        }
    }

    private static Dictionary<string, int> Count(List<string> tokens)
    {
        var counts = new Dictionary<string, int>(StringComparer.Ordinal);
        foreach (var t in tokens) counts[t] = counts.GetValueOrDefault(t) + 1;
        return counts;
    }

    private static double Cosine(Dictionary<string, double> a, Dictionary<string, double> b)
    {
        if (a.Count > b.Count) (a, b) = (b, a);
        var sum = 0.0;
        foreach (var (term, weight) in a)
            if (b.TryGetValue(term, out var other)) sum += weight * other;
        return Math.Round(sum, 6);
    }

    /// <summary>Chia các trang thành đoạn ≤ maxChars, giữ phạm vi trang để trích dẫn.</summary>
    public static List<TextChunk> Chunk(IReadOnlyList<DocPage> pages, int maxChars = 6000)
    {
        var chunks = new List<TextChunk>();
        var builder = new StringBuilder();
        int from = pages.Count > 0 ? pages[0].Number : 1, to = from;
        foreach (var page in pages)
        {
            var text = "[Trang " + page.Number + "]\n" + page.Text + "\n";
            if (builder.Length > 0 && builder.Length + text.Length > maxChars)
            {
                chunks.Add(new TextChunk(chunks.Count, from, to, builder.ToString()));
                builder.Clear();
                from = page.Number;
            }
            if (text.Length > maxChars) text = text[..maxChars];
            builder.Append(text);
            to = page.Number;
        }
        if (builder.Length > 0) chunks.Add(new TextChunk(chunks.Count, from, to, builder.ToString()));
        return chunks;
    }

    /// <summary>
    /// So khác theo đoạn văn giữa hai phiên bản: đoạn thêm mới, đoạn bị bỏ (so khớp sau khi chuẩn hóa).
    /// </summary>
    public static (List<string> Added, List<string> Removed) ParagraphDiff(string previous, string current)
    {
        static List<string> Paragraphs(string text) => text.Replace("\r\n", "\n")
            .Split("\n", StringSplitOptions.RemoveEmptyEntries)
            .Select(p => p.Trim())
            .Where(p => p.Length >= 20)
            .ToList();
        var before = Paragraphs(previous);
        var after = Paragraphs(current);
        var beforeKeys = before.Select(p => Fold(p).Trim()).ToHashSet(StringComparer.Ordinal);
        var afterKeys = after.Select(p => Fold(p).Trim()).ToHashSet(StringComparer.Ordinal);
        return (after.Where(p => !beforeKeys.Contains(Fold(p).Trim())).ToList(),
            before.Where(p => !afterKeys.Contains(Fold(p).Trim())).ToList());
    }

    /// <summary>Cắt văn bản dài giữ đầu và cuối để vừa ngữ cảnh mô hình.</summary>
    public static string Clip(string text, int max)
    {
        if (text.Length <= max) return text;
        var half = max / 2;
        return text[..half] + "\n…\n" + text[^half..];
    }
}
