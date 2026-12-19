/**
 * Engine phân tích nội dung báo cáo và nội dung trao đổi phỏng vấn.
 *
 * Nguyên tắc (giữ đúng giới hạn của dự án):
 * - Chạy cục bộ, không gọi dịch vụ AI bên ngoài, không cần API key.
 * - Không chấm điểm, không suy ra điểm học phần, không kết luận trung thực.
 * - Chỉ phân tích nội dung người dùng chủ động gửi lên máy chủ.
 * - Mọi kết quả đều kèm giải thích và cần người dùng xác nhận trước khi áp dụng.
 */
export const REPORT_MODEL = "pd-report-coverage-1";
export const INTERVIEW_MODEL = "pd-interview-nlu-1";

/** Chuẩn hóa tiếng Việt: bỏ dấu, đồng nhất đ/Đ và khoảng trắng. */
export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Tách câu theo dấu kết thúc tiếng Việt và dấu xuống dòng. */
export function splitSentences(text) {
  return String(text ?? "")
    .split(/(?<=[.!?;:])\s+|\r?\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Tách thành từ để so khớp từ khoá. */
export function tokenize(text) {
  return normalizeText(text).split(" ").filter(Boolean);
}

/**
 * Ma trận so khớp giữa nội dung và tiêu chí.
 * Mỗi tiêu chí là một danh sách từ khoá; điểm là phần từ khoá xuất hiện.
 * Từ khoá nhiều từ được so khớp theo cụm trong văn bản đã chuẩn hóa.
 */
export function matchCriteria(content, criteria) {
  const text = " " + normalizeText(content) + " ";
  return criteria.map((criterion) => {
    const hits = criterion.keywords.filter((k) =>
      text.includes(" " + normalizeText(k) + " "),
    ).length;
    const total = criterion.keywords.length || 1;
    const coverage = Math.round((hits / total) * 100);
    return {
      key: criterion.key,
      label: criterion.label,
      coverage,
      hits,
      total,
      matched: hits > 0,
    };
  });
}

/**
 * Đối chiếu nội dung với yêu cầu.
 * Kết quả có 4 phần đúng như bản người dùng yêu cầu:
 * - đáp ứng yêu cầu
 * - lệch đề (thiếu nội dung bắt buộc)
 * - dư thừa (nội dung không thuộc yêu cầu)
 * - đánh giá cao (điểm mạnh nổi bật)
 */
export function assessCoverage(content, requirements, options = {}) {
  const text = String(content ?? "");
  const matched = matchCriteria(text, requirements);
  const covered = matched.filter((m) => m.coverage >= 40);
  const partial = matched.filter((m) => m.coverage > 0 && m.coverage < 40);
  const missing = matched.filter((m) => m.coverage === 0);
  const totalWeight = matched.length || 1;
  const coverageScore = Math.round(
    matched.reduce((sum, m) => sum + m.coverage, 0) / totalWeight,
  );
  const sentences = splitSentences(text);
  const relevant = new Set();
  const keywordPhrases = requirements.flatMap((c) =>
    c.keywords.map((k) => normalizeText(k)),
  );
  for (const sentence of sentences) {
    const normalized = " " + normalizeText(sentence) + " ";
    const hits = keywordPhrases.filter((k) =>
      normalized.includes(" " + k + " "),
    ).length;
    if (hits > 0) relevant.add(sentence);
  }
  const redundant = sentences.filter(
    (s) => !relevant.has(s) && tokenize(s).length >= 6,
  );
  const strong = covered.filter((m) => m.coverage >= 70);
  return {
    model: REPORT_MODEL,
    provider: "local",
    coverageScore,
    requirements: matched,
    satisfied: covered.map((m) => ({
      key: m.key,
      label: m.label,
      coverage: m.coverage,
    })),
    partial: partial.map((m) => ({
      key: m.key,
      label: m.label,
      coverage: m.coverage,
    })),
    deviating: missing.map((m) => ({
      key: m.key,
      label: m.label,
      coverage: 0,
    })),
    redundant: redundant.map((s) => s.slice(0, 240)),
    strengths: strong.map((m) => ({
      key: m.key,
      label: m.label,
      coverage: m.coverage,
    })),
    summary:
      coverageScore >= 70
        ? "Nội dung đáp ứng phần lớn yêu cầu đề ra."
        : coverageScore >= 40
          ? "Nội dung đáp ứng một phần yêu cầu, còn các mục cần bổ sung."
          : "Nội dung hiện chưa đáp ứng nhiều yêu cầu đề ra.",
    requiresReview: true,
    notice:
      "Kết quả gợi ý do máy chủ tự đối chiếu từ khoá, chưa phải kết luận của giảng viên. Hãy tự kiểm tra trước khi dùng.",
    threshold: options.threshold ?? 40,
  };
}

/**
 * So sánh văn bản với một danh sách văn bản tham chiếu (bộ dữ liệu đề tài cũ).
 * Dùng độ tương đồng cosine trên vector tần suất từ — không dùng mô hình học.
 */
export function similarity(text, references) {
  const source = termVector(text);
  if (!source.size) return 0;
  let best = { score: 0, reference: null };
  for (const reference of references) {
    const target = termVector(reference.text);
    const score = cosine(source, target);
    if (score > best.score)
      best = { score, reference: reference };
  }
  return {
    score: Math.round(best.score * 100),
    reference: best.reference
      ? {
          id: best.reference.id,
          title: best.reference.title,
          label: best.reference.label,
        }
      : null,
  };
}

function termVector(text) {
  const counts = new Map();
  for (const token of tokenize(text)) counts.set(token, (counts.get(token) ?? 0) + 1);
  return counts;
}

function cosine(a, b) {
  let dot = 0,
    normA = 0,
    normB = 0;
  for (const [, count] of a) normA += count * count;
  for (const [token, count] of b) {
    normB += count * count;
    const shared = a.get(token);
    if (shared) dot += shared * count;
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Tách câu hỏi và câu trả lời trong nội dung trao đổi phỏng vấn.
 * Nhận diện bằng nhãn tiếng Việt và dấu hỏi; không dùng mô hình ngôn ngữ.
 */
export function parseInterviewDialogue(text) {
  // Tách theo dòng trước, sau đó mới tách câu. Không tách tại dấu ":" để giữ
  // nguyên nhãn ("Câu hỏi:", "Trả lời:", "Tổng kết:") đi kèm nội dung.
  const lines = String(text ?? "")
    .split(/\r?\n+/)
    .flatMap((line) =>
      line
        .split(/(?<=[.!?;])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    );
  const questions = [],
    answers = [],
    summary = [];
  for (const line of lines) {
    // Dòng tổng kết không phải câu trả lời của người được phỏng vấn.
    if (/^\s*(tổng kết|tổng kế|summary|kết luận)\b/i.test(line)) {
      const summaryText = line
        .replace(/^\s*(tổng kết|tổng kế|summary|kết luận)\s*[:\-–]\s*/i, "")
        .trim();
      if (summaryText) summary.push(summaryText);
      continue;
    }
    const isQuestion =
      line.includes("?") ||
      /^(câu hỏi|q|hỏi|question)\b/i.test(line) ||
      /\b(bạn|nhóm|các bạn|học viên)\b.*\?/i.test(line);
    const cleaned = line
      .replace(/^\s*(câu hỏi|q|hỏi|question)\s*[:\-–]\s*/i, "")
      .replace(/^\s*(trả lời|a|answer|câu trả lời)\s*[:\-–]\s*/i, "")
      .trim();
    if (!cleaned) continue;
    if (isQuestion) questions.push(cleaned);
    else answers.push(cleaned);
  }
  return { questions, answers, summary };
}

/**
 * Đối chiếu khối lượng công việc ghi nhận với tỉ lệ hoàn thành thực tế.
 *
 * Dùng bảng đóng góp đã lưu (tỉ lệ đã ghi) làm chuẩn, so với tỉ lệ khối
 * lượng đã hoàn thành tính từ nhiệm vụ. Không chấm điểm, không tự sửa bảng.
 *
 * @param {{members: {id: string, name: string, percentage: number, completedPercentage: number}[]}} snapshot
 */
export function assessWorkloadBalance(snapshot) {
  const members = snapshot?.members ?? [];
  const rows = members.map((m) => {
    const recorded = Number(m.percentage ?? 0);
    const completed = Number(m.completedPercentage ?? 0);
    const gap = Math.round((completed - recorded) * 10) / 10;
    return {
      id: m.id,
      name: m.name,
      recordedPercentage: Math.round(recorded * 10) / 10,
      completedPercentage: Math.round(completed * 10) / 10,
      gap,
      state:
        Math.abs(gap) <= 10
          ? "aligned"
          : gap > 0
            ? "understated"
            : "overstated",
      note:
        Math.abs(gap) <= 10
          ? "Khối lượng đã ghi khớp với phần đã hoàn thành."
          : gap > 0
            ? `Đã hoàn thành nhiều hơn ${Math.round(gap)} điểm phần trăm so với tỉ lệ đã ghi.`
            : `Khối lượng đã ghi cao hơn phần đã hoàn thành ${Math.round(Math.abs(gap))} điểm phần trăm.`,
    };
  });
  const deviations = rows.filter((r) => r.state !== "aligned");
  const total = rows.reduce((sum, r) => sum + r.recordedPercentage, 0);
  const balance =
    rows.length === 0
      ? null
      : Math.round(
          (rows.reduce((sum, r) => sum + r.recordedPercentage ** 2, 0) /
            rows.length) **
            0.5,
        );
  return {
    model: "pd-workload-balance-1",
    provider: "local",
    members: rows,
    totalRecordedPercentage: Math.round(total * 10) / 10,
    balanceIndex: balance,
    aligned: rows.filter((r) => r.state === "aligned").length,
    deviations,
    summary:
      rows.length === 0
        ? "Chưa có dữ liệu phân bổ công việc cho nhóm."
        : deviations.length === 0
          ? "Khối lượng công việc đã ghi khớp với tiến độ hoàn thành của các thành viên."
          : `${deviations.length} thành viên có khối lượng đã ghi lệch so với phần đã hoàn thành.`,
    requiresReview: true,
    notice:
      "Kết quả so sánh khối lượng đã ghi với tiến độ trên hệ thống, cần thành viên xác nhận lại.",
  };
}

/**
 * Đánh giá chất lượng ghi hình phỏng vấn từ các chỉ số đo được trên máy.
 * Không kết luận "có phải phỏng vấn thật hay không" một cách tuyệt đối;
 * chỉ nêu mức độ phù hợp và các dấu hiệu cần người dùng kiểm tra.
 */
export function assessRecordingQuality(metrics) {
  if (!metrics || typeof metrics !== "object" || !Object.keys(metrics).length)
    return {
      model: INTERVIEW_MODEL,
      provider: "local",
      score: null,
      issues: [],
      level: null,
      reason: "Chưa có chỉ số ghi hình để đánh giá.",
      requiresReview: true,
      notice: "Cần đo chỉ số ghi hình trước khi đánh giá.",
    };
  const noise = Number(metrics?.noiseLevel ?? 0),
    brightness = Number(metrics?.brightness ?? 0),
    sharpness = Number(metrics?.sharpness ?? 0),
    motionRatio = Number(metrics?.motionRatio ?? 0),
    speechRatio = Number(metrics?.speechRatio ?? 0),
    durationSeconds = Number(metrics?.durationSeconds ?? 0),
    speakerChanges = Number(metrics?.speakerChanges ?? 0),
    // Độ nhiễu ảnh: tỉ lệ khung hình bị nhiễu nặng do máy quét, tải lại hoặc rung tay.
    frameNoise = Number(metrics?.frameNoise ?? 0);
  // Chỉ đánh giá phép đo nào thực sự có trong dữ liệu, tránh cảnh báo giả
  // khi trình duyệt không gửi một chỉ số nào đó.
  const has = (key) =>
    Object.prototype.hasOwnProperty.call(metrics ?? {}, key) &&
    Number.isFinite(Number(metrics[key]));
  const issues = [];
  if (has("noiseLevel") && noise > 0.15)
    issues.push({
      key: "noise",
      level: noise > 0.3 ? "high" : "warning",
      message: "Âm thanh nền khá lớn, có thể ảnh hưởng đến việc nghe câu trả lời.",
    });
  if (has("brightness") && (brightness < 0.15 || brightness > 0.9))
    issues.push({
      key: "light",
      level: "warning",
      message: "Ánh sáng trong khung hình không ổn định.",
    });
  if (has("sharpness") && sharpness < 0.2)
    issues.push({
      key: "blur",
      level: "warning",
      message: "Khung hình có thể bị mờ, chưa rõ nét người nói.",
    });
  if (has("frameNoise") && frameNoise > 0.2)
    issues.push({
      key: "frame-noise",
      level: frameNoise > 0.4 ? "high" : "warning",
      message:
        "Nhiều khung hình bị nhiễu, có thể do rung tay, nét mạng yếu hoặc chất lượng tệp kém.",
    });
  if (has("motionRatio") && motionRatio < 0.02 && durationSeconds > 30)
    issues.push({
      key: "static",
      level: "warning",
      message: "Khung hình gần như không chuyển động, cần kiểm tra camera có ghi hình không.",
    });
  if (has("speechRatio") && speechRatio < 0.15 && durationSeconds > 30)
    issues.push({
      key: "silence",
      level: durationSeconds > 120 ? "high" : "warning",
      message: "Âm thanh ghi được rất ít, có thể chưa ghi kịp phần trình bày.",
    });

  // Mức độ giống một buổi phỏng vấn thực: có lời thoại, có chuyển động và
  // có sự đổi người nói. Đây là dấu hiệu gợi ý, không phải kết luận.
  // Chỉ xét dấu hiệu có phép đo tương ứng trong dữ liệu.
  const signs = {
    speech: has("speechRatio") ? speechRatio >= 0.15 : null,
    motion: has("motionRatio") ? motionRatio >= 0.02 : null,
    turns: has("speakerChanges") ? speakerChanges >= 1 : null,
  };
  const knownSigns = Object.values(signs).filter((v) => v !== null);
  const matched = knownSigns.filter(Boolean).length;
  const realness =
    knownSigns.length === 0
      ? "unknown"
      : matched === 3
        ? "likely"
        : matched === 2
          ? "possible"
          : "unlikely";
  if (realness === "unlikely" && durationSeconds > 30)
    issues.push({
      key: "realness",
      level: "warning",
      message:
        "Video không cho thấy dấu hiệu rõ của một buổi phỏng vấn thực. Hãy kiểm tra lại tệp đã tải lên.",
    });

  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        100 -
          (has("noiseLevel") ? Math.max(0, noise - 0.08) * 120 : 0) -
          (has("sharpness") && sharpness < 0.2 ? 20 : 0) -
          (has("motionRatio") && motionRatio < 0.02 ? 15 : 0) -
          (has("speechRatio") && speechRatio < 0.15 ? 20 : 0) -
          (has("frameNoise") && frameNoise > 0.2 ? 15 : 0) -
          (has("brightness") && (brightness < 0.15 || brightness > 0.9)
            ? 10
            : 0),
      ),
    ),
  );
  return {
    model: INTERVIEW_MODEL,
    provider: "local",
    score,
    issues,
    level: issues.some((i) => i.level === "high")
      ? "high"
      : issues.length
        ? "warning"
        : null,
    realness: {
      state: realness,
      signs,
      label:
        realness === "likely"
          ? "Có dấu hiệu của một buổi phỏng vấn thực."
          : realness === "possible"
            ? "Chưa đủ dấu hiệu để khẳng định là phỏng vấn thực."
            : realness === "unknown"
              ? "Chưa đủ chỉ số để đánh giá mức độ giống phỏng vấn thực."
              : "Chưa thấy dấu hiệu rõ của một buổi phỏng vấn thực.",
    },
    reason:
      issues.length === 0
        ? "Chỉ số ghi hình trong ngưỡng ổn định."
        : "Có dấu hiệu cần kiểm tra lại trước khi dùng làm minh chứng.",
    requiresReview: true,
    notice:
      "Chỉ số được máy chủ tính từ dữ liệu ghi hình phía trình duyệt, không khẳng định nội dung buổi phỏng vấn.",
  };
}

/**
 * Đối chiếu nội dung phỏng vấn với đề tài và bộ dữ liệu cũ.
 *
 * Hai phần đối chiếu:
 * 1. mức độ phù hợp giữa câu trả lời phỏng vấn và đề tài được đăng ký;
 * 2. các nội dung phỏng vấn cũ trong hệ thống có phần tương thích nào.
 *
 * Trả về gợi ý hướng triển khai để người dùng cân nhắc mở rộng nội dung.
 */
/** Deterministic review prompts; never infer audio/video facts from transcript text. */
export function analyzeInterviewTranscript(transcript) {
  const text = String(transcript ?? "");
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const patterns = [
    { key: "leading", label: "Câu hỏi có thể dẫn dắt", regex: /(bạn có đồng ý|đúng không|chắc hẳn|không phải là|phải chăng)/i },
    { key: "double-barrelled", label: "Câu hỏi có thể gộp nhiều ý", regex: /\?[^\n]{0,160}(và|cũng như|đồng thời)[^\n]*\?/i },
    { key: "closed", label: "Câu hỏi đóng, có thể cần hỏi mở rộng", regex: /^(bạn có|anh có|chị có|có phải|có thể)/i },
  ];
  const questions = [];
  for (const line of lines) {
    const question = line.replace(/^\[[^\]]+\]\s*/, "").replace(/^(câu hỏi|q|hỏi|question)\s*[:\-–]\s*/i, "");
    if (!question.includes("?")) continue;
    const timestampMatch = line.match(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/);
    questions.push({
      text: question,
      evidenceTimestamp: timestampMatch?.[1] ?? null,
      flags: patterns.filter((p) => p.regex.test(question)).map((p) => ({ key: p.key, label: p.label, evidence: question })),
    });
  }
  return {
    model: "pd-interview-analysis-1", provider: "local", requiresReview: true,
    questions,
    metrics: { questionCount: questions.length, flaggedQuestionCount: questions.filter((q) => q.flags.length).length,
      timestampCoverage: questions.length ? Math.round(questions.filter((q) => q.evidenceTimestamp).length * 100 / questions.length) : null,
      unsupported: { audioQuality: "unknown", speakerIdentity: "unknown", interviewAuthenticity: "unknown", videoEvidence: "unknown" } },
    notice: "Phân tích quy tắc trên văn bản; dấu hiệu không phải kết luận. Chất lượng âm thanh/hình ảnh và danh tính người nói chưa được đánh giá.",
  };
}

export function assessInterviewFit({
  answers = "",
  topic = "",
  references = [],
} = {}) {
  const answerText = String(answers ?? "");
  const topicText = String(topic ?? "");
  const topicTokens = new Set(tokenize(topicText));
  const answerTokens = new Set(tokenize(answerText));
  let shared = 0;
  for (const token of answerTokens) if (topicTokens.has(token)) shared += 1;
  const topicSize = topicTokens.size || 1;
  const answerSize = answerTokens.size || 1;
  // Tỉ lệ từ chung của câu trả lời so với đề tài: phản ánh mức độ bám đề tài.
  const topicCoverage = Math.round((shared / topicSize) * 100);
  const answerCoverage = Math.round((shared / answerSize) * 100);
  const fitScore = Math.round((topicCoverage + answerCoverage) / 2);
  const similar = similarity(answerText, references);
  const state =
    fitScore >= 60 ? "aligned" : fitScore >= 35 ? "partial" : "weak";
  const directions = [];
  if (state === "weak")
    directions.push({
      key: "align-topic",
      title: "Bám lại đề tài trong câu trả lời",
      detail:
        "Câu trả lời hiện nói nhiều nội dung chung. Thử lại từng ý bằng cách mở đầu bằng tên tính năng hoặc vấn đề cụ thể của đề tài.",
    });
  if (topicCoverage < 50)
    directions.push({
      key: "name-features",
      title: "Nêu đích danh tính năng của đề tài",
      detail:
        "Mỗi câu trả lời nên chỉ rõ tính năng, màn hình hoặc quy trình nào của hệ thống đang được nói đến.",
    });
  if (answerTokens.size < 40)
    directions.push({
      key: "expand-answer",
      title: "Mở rộng câu trả lời",
      detail:
        "Câu trả lời còn ngắn so với mức độ cần có của buổi phỏng vấn. Bổ sung ví dụ thực tế, số liệu và trải nghiệm gặp phải.",
    });
  if (similar.score >= 30 && similar.reference)
    directions.push({
      key: "differentiate",
      title: `Làm rõ khác biệt với “${similar.reference.title}”`,
      detail:
        "Nội dung này gần với một nội dung đã có trong hệ thống. Nêu rõ điểm khác biệt và lý do nhóm thực hiện theo hướng đó.",
    });
  if (!directions.length)
    directions.push({
      key: "keep",
      title: "Nội dung phỏng vấn đã khá khớp đề tài",
      detail:
        "Có thể bổ sung minh chứng trực quan và số liệu cụ thể để phần trình bày thuyết phục hơn.",
    });
  return {
    model: "pd-interview-fit-1",
    provider: "local",
    fitScore,
    state,
    topicCoverage,
    answerCoverage,
    similar,
    directions: directions.slice(0, 4),
    summary:
      state === "aligned"
        ? "Nội dung phỏng vấn khớp với đề tài đã đăng ký."
        : state === "partial"
          ? "Nội dung phỏng vấn mới khớp một phần với đề tài."
          : "Nội dung phỏng vấn hiện chưa bám sát đề tài.",
    requiresReview: true,
    notice:
      "Mức độ phù hợp do máy chủ tự so khớp từ khoá, cần người dùng đọc lại trước khi dùng.",
  };
}

/**
 * Tập lưu ý ghim từ kết quả kiểm định đã có.
 *
 * Chỉ chuyển các phát hiện thật (chỉ số đo được, cờ câu hỏi phát hiện bằng quy
 * tắc) thành lưu ý; không tạo lưu ý từ dữ liệu chưa đo. Mỗi mục là đề xuất cần
 * người dùng tự kiểm tra, không phải kết luận.
 */
export function collectInterviewAlerts({ quality = null, analysis = null, fit = null } = {}) {
  const alerts = [];
  const push = (entry) => alerts.push({ status: "UNRESOLVED", ...entry });
  if (quality) {
    for (const issue of quality.issues ?? []) {
      push({
        sourceType: "TIER1_META",
        severity: issue.level === "high" ? "CRITICAL" : "WARN",
        title: issue.message,
        description: "Phát hiện từ chỉ số ghi hình do trình duyệt đo và máy chủ so ngưỡng.",
        suggestion: "Xem lại đoạn ghi hình tương ứng, kiểm tra thiết bị rồi tải lại nếu cần.",
      });
    }
    if (quality.realness?.state === "unlikely")
      push({
        sourceType: "TIER3_TOPIC",
        severity: "WARN",
        title: "Chưa thấy dấu hiệu rõ của buổi phỏng vấn thực",
        description: quality.realness.label,
        suggestion: "Kiểm tra lại tệp đã tải lên; đảm bảo có lời thoại, chuyển động và đổi người nói.",
      });
  }
  for (const question of analysis?.questions ?? []) {
    for (const flag of question.flags ?? [])
      push({
        sourceType: "BIAS_DETECTOR",
        severity: "WARN",
        title: flag.label,
        description: question.text.slice(0, 500),
        suggestion: "Cân nhắc hỏi lại bằng câu hỏi mở, trung lập và không gộp nhiều ý.",
        timestampSec: question.evidenceTimestamp ? timestampSeconds(question.evidenceTimestamp) : null,
      });
  }
  if (fit && fit.state === "weak")
    push({
      sourceType: "TIER3_TOPIC",
      severity: "WARN",
      title: "Nội dung phỏng vấn chưa bám sát đề tài",
      description: fit.summary,
      suggestion: "Bổ sung câu trả lời nêu đích danh tính năng và quy trình của đề tài.",
    });
  return alerts;
}

/** Đổi mốc [MM:SS] hoặc [HH:MM:SS] sang số giây; trả null khi không đọc được. */
export function timestampSeconds(stamp) {
  const text = String(stamp ?? "").trim();
  if (!/^\d{1,2}(:\d{1,2}){1,2}$/.test(text)) return null;
  return text
    .split(":")
    .map(Number)
    .reduce((total, part) => total * 60 + part, 0);
}

/**
 * Đánh giá khả năng kịp hạn dựa trên tiến độ đã ghi nhận.
 * Dùng baseline tuyến tính của mốc tham chiếu, có giải thích; không là xác suất.
 */
export function assessDeadlineRisk({ progress, startsAt, dueAt, now = new Date() }) {
  const timestamp = now instanceof Date ? now.getTime() : Date.parse(now),
    start = startsAt ? new Date(startsAt).getTime() : NaN,
    due = dueAt ? new Date(dueAt).getTime() : NaN,
    actual = Number(progress);
  if (
    ![timestamp, start, due, actual].every(Number.isFinite) ||
    actual < 0 ||
    actual > 100 ||
    due <= start
  )
    return {
      model: "pd-deadline-risk-1",
      state: "insufficient",
      level: null,
      reason:
        "Cần ngày bắt đầu, hạn chót hợp lệ và tiến độ đã cập nhật để đối chiếu kế hoạch.",
      requiresReview: true,
    };
  if (timestamp >= due)
    return {
      model: "pd-deadline-risk-1",
      state: "overdue",
      level: "high",
      reason: "Đã tới hạn chót.",
      requiresReview: true,
    };
  const elapsed = Math.min(
    100,
    Math.max(0, ((timestamp - start) / (due - start)) * 100),
  ),
    gap = Math.max(0, elapsed - actual),
    remainingHours = Math.round(((due - timestamp) / 3600000) * 10) / 10;
  return {
    model: "pd-deadline-risk-1",
    state: gap >= 20 ? "behind" : "on-track",
    level: gap >= 40 ? "high" : gap >= 20 ? "warning" : null,
    expected: Math.round(elapsed * 10) / 10,
    actual,
    gap: Math.round(gap * 10) / 10,
    remainingHours,
    reason:
      gap >= 20
        ? `Tiến độ đã cập nhật ${actual}%, mốc tham chiếu hiện tại ${Math.round(elapsed)}%; thấp hơn ${Math.round(gap)} điểm phần trăm.`
        : "Tiến độ đã cập nhật chưa chênh lệch đáng kể so với mốc tham chiếu.",
    recommendation:
      gap >= 20
        ? "Rà soát phần việc còn lại, cập nhật tiến độ và trao đổi với trưởng nhóm để điều chỉnh."
        : "Tiếp tục cập nhật tiến độ khi hoàn thành phần việc.",
    requiresReview: true,
    notice:
      "Đây là so sánh với mốc tham chiếu tuyến tính, không phải xác suất dự đoán.",
  };
}
