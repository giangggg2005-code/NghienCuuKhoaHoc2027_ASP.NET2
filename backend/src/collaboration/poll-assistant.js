import { INTENT_CORPUS } from "./poll-intents.js";
export const INTENT_MODEL = "pd-intent-nb-1";
const normalize = (text) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d")
    .replaceAll("Đ", "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
function features(text) {
  const words = normalize(text).split(" ").filter(Boolean),
    result = new Set();
  for (let i = 0; i < words.length; i++) {
    result.add("w:" + words[i]);
    if (i) result.add("b:" + words[i - 1] + " " + words[i]);
  }
  return result;
}
// Multinomial Naive Bayes on word/bigram presence, with Laplace smoothing.
const models = Object.entries(INTENT_CORPUS).map(([kind, sentences]) => {
  const counts = new Map();
  let total = 0;
  for (const sentence of sentences)
    for (const token of features(sentence)) {
      counts.set(token, (counts.get(token) ?? 0) + 1);
      total++;
    }
  return { kind, counts, total };
});
const vocabulary = new Set(models.flatMap((m) => [...m.counts.keys()]));
export function classifyPollIntent(text) {
  const tokens = [...features(text)].filter((t) => vocabulary.has(t));
  const scores = models.map((m) => ({
    kind: m.kind,
    score: tokens.reduce(
      (s, t) =>
        s +
        Math.log(((m.counts.get(t) ?? 0) + 1) / (m.total + vocabulary.size)),
      Math.log(1 / models.length),
    ),
  }));
  const max = Math.max(...scores.map((s) => s.score));
  const denominator = scores.reduce(
    (s, m) => s + Math.exp((m.score - max) / 1.8),
    0,
  );
  const ranked = scores
    .map((m) => ({
      kind: m.kind,
      confidence: Math.exp((m.score - max) / 1.8) / denominator,
    }))
    .sort((a, b) => b.confidence - a.confidence);
  const value = normalize(text);
  // Multi-intent and explicit negation require the user's choice, never an automated side effect.
  const negated =
    /\b(khong|dung|chua|not|dont)\b.{0,28}\b(bau|truong nhom|nhom truong|phan cong|giao viec|de tai|leader|assign)\b/.test(
      value,
    );
  const compound =
    [
      /\b(truong nhom|nhom truong|team leader|group leader)\b/,
      /\b(phan cong|giao viec|giao nhiem vu|assign tasks)\b/,
      /\b(chon de tai|dang ky de tai|research topic|project topic)\b/,
    ].filter((r) => r.test(value)).length > 1;
  const uncertain =
    compound ||
    tokens.length < 2 ||
    ranked[0].confidence < 0.55 ||
    ranked[0].confidence - ranked[1].confidence < 0.18 ||
    negated;
  return {
    model: INTENT_MODEL,
    provider: "local",
    kind: uncertain ? null : ranked[0].kind,
    needsChoice: uncertain,
    confidence: Math.round(ranked[0].confidence * 100),
    alternatives: ranked.map((m) => ({
      kind: m.kind,
      confidence: Math.round(m.confidence * 100),
    })),
    reason: uncertain
      ? "Nội dung còn mơ hồ hoặc chứa phủ định. Hãy chọn loại bình chọn."
      : "Đề xuất từ mô hình phân loại tiếng Việt/Anh chạy trên máy chủ; bạn có thể chỉnh trước khi đăng.",
  };
}
