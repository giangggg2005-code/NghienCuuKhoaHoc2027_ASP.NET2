// BT-AI-02 · Thẩm định đề tài: trùng lặp (TF-IDF với kho đề tài các kỳ) + đánh giá khả thi của mô hình cục bộ.
// Bản nháp chỉ dùng để thẩm định, không lưu vào danh mục đề tài.
import { useEffect, useState } from "react";
import { Banner, Button, Chip, SegmentedTabs } from "../../../ui";
import { Empty, useData } from "../../../workspace/shared";
import {
  AiBusy,
  AiError,
  AiResultFrame,
  useAiAction,
  type AiPanelProps,
} from "../components";
import {
  latestTopicAdvice,
  runTopicAdvisor,
  type TopicAdvice,
  type TopicDraft,
} from "../topic-advisor/api";
import { TopicAdviceView } from "../topic-advisor/TopicAdviceView";
import "../../../styles/ai-topic-advisor.css";

interface CatalogTopic extends TopicDraft {
  id: string;
}

const EMPTY: TopicDraft = {
  name: "",
  goal: "",
  skills: "",
  problem: "",
  solution: "",
  technology: "",
};

const FIELDS: { key: keyof TopicDraft; label: string; long?: boolean; hint: string }[] = [
  { key: "name", label: "Tên đề tài", hint: "Nêu sản phẩm và đối tượng sử dụng." },
  { key: "problem", label: "Vấn đề thực tế", long: true, hint: "Ai gặp vấn đề, ở đâu, hậu quả ra sao." },
  { key: "solution", label: "Giải pháp đề xuất", long: true, hint: "Chức năng chính và cách giải quyết vấn đề." },
  { key: "goal", label: "Mục tiêu", long: true, hint: "Kết quả cụ thể, đo được." },
  { key: "skills", label: "Kỹ năng cần có", hint: "Ví dụ: phân tích nghiệp vụ, thiết kế UI/UX." },
  { key: "technology", label: "Công nghệ dự kiến", hint: "Ví dụ: React, Node.js, SQL Server." },
];

export function TopicAdvisorPanel({ role, groupId, courseId, params, modelReady }: AiPanelProps) {
  const linkedTopic = params.get("topic");
  const [mode, setMode] = useState<"topic" | "draft">("topic");
  const [topicId, setTopicId] = useState(linkedTopic ?? "");
  const [draft, setDraft] = useState<TopicDraft>(EMPTY);
  const catalog = useData<{ items: CatalogTopic[] }>(
    courseId ? "/academic/classes/" + courseId + "/topics" : null,
  );
  const selection = useData<{ selection: { topic_id: string; name: string; status: string } | null }>(
    groupId ? "/academic/groups/" + groupId + "/topic" : null,
  );
  const action = useAiAction<TopicAdvice>();
  const { setRun, setError } = action;
  const [loadingLatest, setLoadingLatest] = useState(false);

  const chosen = selection.data?.selection?.topic_id ?? "";
  useEffect(() => {
    if (!topicId && chosen) setTopicId(chosen);
  }, [chosen, topicId]);

  // Kết quả đã lưu gần nhất của chính người dùng cho đề tài/bản nháp đang chọn.
  useEffect(() => {
    let alive = true;
    setRun(null);
    setError("");
    if (mode === "topic" && !topicId) return;
    setLoadingLatest(true);
    latestTopicAdvice(mode === "topic" ? topicId : null)
      .then((r) => {
        if (!alive) return;
        setRun(r.run);
        if (mode === "draft" && r.run?.result) {
          const t = r.run.result.topic;
          setDraft((current) =>
            Object.values(current).some((v) => v.trim())
              ? current
              : { name: t.name, goal: t.goal, skills: t.skills, problem: t.problem, solution: t.solution, technology: t.technology },
          );
        }
      })
      .catch(() => undefined)
      .finally(() => alive && setLoadingLatest(false));
    return () => {
      alive = false;
    };
  }, [mode, topicId, setRun, setError]);

  const items = catalog.data?.items ?? [];
  const current = items.find((t) => t.id === topicId);

  function analyse(refresh = false) {
    if (mode === "topic") {
      if (!topicId) return;
      void action.execute(() =>
        runTopicAdvisor({ topicId, groupId: groupId ?? undefined, refresh }),
      );
    } else {
      void action.execute(() =>
        runTopicAdvisor({
          draft,
          ...(groupId ? { groupId } : courseId ? { courseId } : {}),
          refresh,
        }),
      );
    }
  }

  function toDraft() {
    if (!current) return;
    setDraft({
      name: current.name,
      goal: current.goal ?? "",
      skills: current.skills ?? "",
      problem: current.problem ?? "",
      solution: current.solution ?? "",
      technology: current.technology ?? "",
    });
    setMode("draft");
  }

  const draftReady = draft.name.trim().length >= 2;
  return (
    <div className="ai-topic">
      <header className="ai-topic__head">
        <h2>Thẩm định đề tài</h2>
        <p className="section-note">
          So khớp với kho đề tài các học kỳ để đo mức trùng lặp; mô hình cục bộ đánh giá độ khó, tính thực tế, khả
          năng sinh lợi và mức phù hợp của giải pháp.
          {role === "student" && " Đề tài cũ chỉ hiển thị tên, mục tiêu và vấn đề."}
        </p>
      </header>
      {!modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Vẫn kiểm tra được mức trùng lặp và độ đầy đủ của đề xuất; phần đánh giá khả thi cần Ollama.
        </Banner>
      )}
      <SegmentedTabs
        navigation
        label="Nguồn đề tài"
        value={mode}
        onChange={setMode}
        options={[
          { value: "topic", label: "Đề tài có sẵn" },
          { value: "draft", label: "Bản nháp" },
        ]}
      />
      {mode === "topic" ? (
        <div className="ai-topic__pick">
          {!courseId ? (
            <Empty>Chọn nhóm làm ngữ cảnh để xem danh mục đề tài của lớp.</Empty>
          ) : (
            <label className="ai-topic__field">
              <span>Đề tài trong lớp học phần</span>
              <select value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={catalog.loading}>
                <option value="">— Chọn đề tài —</option>
                {linkedTopic && !items.some((t) => t.id === linkedTopic) && (
                  <option value={linkedTopic}>Đề tài được mở từ màn trước</option>
                )}
                {items.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.id === chosen ? " · đề tài của nhóm" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {current && (
            <dl className="ai-topic__summary">
              {FIELDS.slice(1).map((f) => (
                <div key={f.key}>
                  <dt>{f.label}</dt>
                  <dd>{current[f.key] || <em>Chưa ghi</em>}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="pd-row">
            <Button icon="bulb" disabled={!topicId || action.busy} onClick={() => analyse(false)}>
              Thẩm định đề tài
            </Button>
            {current && (
              <Button variant="ghost" icon="edit" onClick={toDraft}>
                Sửa thử thành bản nháp
              </Button>
            )}
          </div>
        </div>
      ) : (
        <form
          className="ai-topic__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (draftReady) analyse(false);
          }}
        >
          <p className="section-note">
            Bản nháp chỉ dùng để thẩm định và được lưu cùng kết quả gợi ý; không thêm vào danh mục đề tài của lớp.
          </p>
          <div className="ai-topic__grid">
            {FIELDS.map((f) => (
              <label key={f.key} className={"ai-topic__field" + (f.long ? " is-long" : "")}>
                <span>{f.label}</span>
                {f.long ? (
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={draft[f.key]}
                    placeholder={f.hint}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  />
                ) : (
                  <input
                    maxLength={f.key === "name" ? 200 : 2000}
                    value={draft[f.key]}
                    placeholder={f.hint}
                    onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
                  />
                )}
              </label>
            ))}
          </div>
          <div className="pd-row">
            <Button type="submit" icon="bulb" disabled={!draftReady || action.busy || (!groupId && !courseId)}>
              Thẩm định bản nháp
            </Button>
            <Button type="button" variant="ghost" onClick={() => setDraft(EMPTY)}>
              Xóa nội dung
            </Button>
          </div>
        </form>
      )}
      {action.busy && <AiBusy>AI đang so khớp kho đề tài và đánh giá khả thi…</AiBusy>}
      {loadingLatest && !action.busy && <AiBusy>Đang tải kết quả đã lưu…</AiBusy>}
      <AiError message={action.error} />
      {action.run?.result && (
        <AiResultFrame
          run={action.run}
          title={"Thẩm định: " + action.run.result.topic.name}
          onChange={action.setRun}
        >
          <div className="pd-row pd-row--between">
            <Chip tone={action.run.engine === "rules" ? "neutral" : "info"}>
              {action.run.engine === "rules" ? "Chỉ quy tắc (chưa có đánh giá của mô hình)" : "Có đánh giá của mô hình"}
            </Chip>
            <Button size="sm" variant="ghost" icon="refresh" disabled={action.busy} onClick={() => analyse(true)}>
              Phân tích lại
            </Button>
          </div>
          <TopicAdviceView advice={action.run.result} />
        </AiResultFrame>
      )}
    </div>
  );
}
