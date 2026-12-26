// Kho tài liệu học phần (BT-AI-03): giảng viên phụ trách lớp thêm/sửa/xóa mềm/công bố; sinh viên chỉ đọc mục
// đã công bố. Kèm cấu hình lớp (cấp độ PD + bật/tắt AI) qua API /ai/courses/{id}/settings sẵn có.
import { useEffect, useId, useState, type FormEvent } from "react";
import { upload } from "../../../adapters/platform";
import { Banner, Button, Chip, ConfirmDialog, Icon } from "../../../ui";
import { Empty, Load, useData } from "../../../workspace/shared";
import {
  aiErrorText,
  saveAiCourseSettings,
  type AiCourseSettings,
} from "../api";
import {
  KNOWLEDGE_KINDS,
  createKnowledge,
  deleteKnowledge,
  knowledgeItem,
  updateKnowledge,
  type KnowledgeInput,
  type KnowledgeItem,
  type KnowledgeKind,
  type PdLevel,
} from "./api";

const kindLabel = (kind: KnowledgeKind) =>
  KNOWLEDGE_KINDS.find((k) => k.value === kind)?.label ?? kind;

export function KnowledgeManager({ courseId }: { courseId: string }) {
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [applied, setApplied] = useState("");
  const params = new URLSearchParams();
  if (kind) params.set("kind", kind);
  if (applied) params.set("search", applied);
  const list = useData<{ canEdit: boolean; items: KnowledgeItem[] }>(
    "/ai/courses/" + encodeURIComponent(courseId) + "/knowledge" + (params.toString() ? "?" + params : ""),
  );
  const [editing, setEditing] = useState<KnowledgeItem | "new" | null>(null);
  const [viewing, setViewing] = useState<KnowledgeItem | null>(null);
  const [removing, setRemoving] = useState<KnowledgeItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function openItem(item: KnowledgeItem, edit: boolean) {
    setError("");
    try {
      const full = await knowledgeItem(item.id);
      if (edit) setEditing(full);
      else setViewing(full);
    } catch (e) {
      setError(aiErrorText(e));
    }
  }
  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      await deleteKnowledge(removing.id, removing.version);
      setRemoving(null);
      list.reload();
    } catch (e) {
      setError(aiErrorText(e));
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="ai-kb" aria-label="Kho tài liệu học phần">
      <header className="ai-kb__head">
        <div>
          <h3>Kho tài liệu học phần</h3>
          <p className="section-note">
            Trợ lý chỉ tra cứu mục đã công bố của lớp (và của học phần do quản trị chuẩn bị). Không đưa bài của nhóm
            khác vào kho nếu chưa được phép dùng làm mẫu.
          </p>
        </div>
        {list.data?.canEdit && !editing && (
          <Button size="sm" icon="plus" onClick={() => setEditing("new")}>
            Thêm tài liệu
          </Button>
        )}
      </header>
      <form
        className="ai-kb__filters"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(search.trim());
        }}
      >
        <label>
          <span>Loại</span>
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">Tất cả</option>
            {KNOWLEDGE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Từ khóa</span>
          <input value={search} maxLength={120} onChange={(e) => setSearch(e.target.value)} placeholder="Tiêu đề, mô tả, thẻ" />
        </label>
        <Button type="submit" size="sm" variant="secondary" icon="search">
          Lọc
        </Button>
      </form>
      {error && (
        <Banner tone="danger" title="Chưa thực hiện được">
          {error}
        </Banner>
      )}
      {editing && (
        <KnowledgeForm
          courseId={courseId}
          item={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            list.reload();
          }}
        />
      )}
      {viewing && (
        <article className="ai-kb__view">
          <header>
            <h4>{viewing.title}</h4>
            <Button size="sm" variant="ghost" icon="x" onClick={() => setViewing(null)}>
              Đóng
            </Button>
          </header>
          {viewing.description && <p>{viewing.description}</p>}
          {viewing.url && (
            <p>
              <a href={viewing.url} target="_blank" rel="noopener noreferrer">
                Mở tài liệu gốc
              </a>
            </p>
          )}
          <pre className="ai-kb__body">{viewing.body || "Mục này chưa có nội dung văn bản."}</pre>
        </article>
      )}
      <Load state={list}>
        {(data) =>
          data.items.length === 0 ? (
            <Empty>
              {data.canEdit
                ? "Lớp chưa có tài liệu. Thêm hướng dẫn, biểu mẫu, tiêu chí chấm để trợ lý trả lời có nguồn."
                : "Giảng viên chưa công bố tài liệu nào cho lớp này."}
            </Empty>
          ) : (
            <ul className="ai-kb__list">
              {data.items.map((item) => (
                <li key={item.id} className="ai-kb__item">
                  <div className="ai-kb__meta">
                    <Chip tone="info">{kindLabel(item.kind)}</Chip>
                    {item.level && <Chip tone="neutral">{item.level}</Chip>}
                    {item.scope === "subject" && <Chip tone="outline">Cấp học phần</Chip>}
                    {!item.published && <Chip tone="warning">Chưa công bố</Chip>}
                  </div>
                  <strong>{item.title}</strong>
                  {item.description && <p>{item.description}</p>}
                  <small>
                    {item.tags.length > 0 && "Thẻ: " + item.tags.join(", ") + " · "}
                    {item.attachmentName ? "Tệp: " + item.attachmentName + " · " : ""}
                    {(item.bodyLength ?? 0).toLocaleString("vi-VN")} ký tự · cập nhật{" "}
                    {new Date(item.updatedAt).toLocaleDateString("vi-VN")}
                  </small>
                  <div className="ai-kb__actions">
                    <Button size="sm" variant="ghost" icon="eye" onClick={() => void openItem(item, false)}>
                      Xem
                    </Button>
                    {item.canEdit && (
                      <>
                        <Button size="sm" variant="ghost" icon="edit" onClick={() => void openItem(item, true)}>
                          Sửa
                        </Button>
                        <Button size="sm" variant="ghost" icon="x" onClick={() => setRemoving(item)}>
                          Xóa
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </Load>
      <ConfirmDialog
        open={!!removing}
        title="Xóa tài liệu khỏi kho?"
        confirmLabel="Xóa"
        confirmVariant="danger"
        busy={busy}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      >
        Trợ lý sẽ không tra cứu “{removing?.title}” nữa. Lịch sử được giữ (xóa mềm).
      </ConfirmDialog>
    </section>
  );
}

function KnowledgeForm({
  courseId,
  item,
  onCancel,
  onSaved,
}: {
  courseId: string;
  item: KnowledgeItem | null;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [value, setValue] = useState<KnowledgeInput>({
    title: item?.title ?? "",
    kind: item?.kind ?? "Guide",
    level: item?.level ?? null,
    description: item?.description ?? "",
    body: item?.body ?? "",
    tags: item?.tags ?? [],
    attachmentId: item?.attachmentId ?? null,
    url: item?.url ?? "",
    published: item?.published ?? true,
  });
  const [tags, setTags] = useState((item?.tags ?? []).join(", "));
  const [fileName, setFileName] = useState(item?.attachmentName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof KnowledgeInput>(key: K, v: KnowledgeInput[K]) =>
    setValue((current) => ({ ...current, [key]: v }));

  async function attach(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const saved = await upload(file);
      set("attachmentId", saved.id);
      setFileName(saved.name);
    } catch (e) {
      setError(aiErrorText(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body: KnowledgeInput = {
      ...value,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 12),
    };
    try {
      if (item) await updateKnowledge(item.id, { ...body, version: item.version });
      else await createKnowledge(courseId, body);
      onSaved();
    } catch (err) {
      setError(aiErrorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="ai-kb__form" onSubmit={submit} aria-labelledby={id + "-title"}>
      <h4 id={id + "-title"}>{item ? "Sửa tài liệu" : "Thêm tài liệu"}</h4>
      <div className="ai-kb__grid">
        <label>
          <span>Tiêu đề *</span>
          <input required minLength={2} maxLength={200} value={value.title} onChange={(e) => set("title", e.target.value)} />
        </label>
        <label>
          <span>Loại</span>
          <select value={value.kind} onChange={(e) => set("kind", e.target.value as KnowledgeKind)}>
            {KNOWLEDGE_KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Cấp độ PD</span>
          <select
            value={value.level ?? ""}
            onChange={(e) => set("level", (e.target.value || null) as PdLevel | null)}
          >
            <option value="">Mọi cấp độ</option>
            <option value="PD1">PD1</option>
            <option value="PD2">PD2</option>
            <option value="PD3">PD3</option>
          </select>
        </label>
        <label>
          <span>Thẻ (cách nhau bằng dấu phẩy)</span>
          <input value={tags} maxLength={500} onChange={(e) => setTags(e.target.value)} />
        </label>
      </div>
      <label>
        <span>Mô tả ngắn</span>
        <textarea rows={2} maxLength={4000} value={value.description} onChange={(e) => set("description", e.target.value)} />
      </label>
      <label>
        <span>Nội dung văn bản (trợ lý tra cứu phần này)</span>
        <textarea rows={8} value={value.body} onChange={(e) => set("body", e.target.value)} />
      </label>
      <div className="ai-kb__grid">
        <label>
          <span>Tệp PDF/DOCX/PPTX đính kèm (trích văn bản vào nội dung để tra cứu)</span>
          <input
            type="file"
            accept=".pdf,application/pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            disabled={busy}
            onChange={(e) => void attach(e.target.files?.[0])}
          />
          {fileName && (
            <small>
              <Icon name="paperclip" size={12} /> {fileName}{" "}
              <button type="button" className="ai-link" onClick={() => { set("attachmentId", null); setFileName(""); }}>
                Bỏ tệp
              </button>
            </small>
          )}
        </label>
        <label>
          <span>Hoặc đường dẫn tài liệu (https://…)</span>
          <input type="url" maxLength={2000} value={value.url} onChange={(e) => set("url", e.target.value)} />
        </label>
      </div>
      <label className="ai-kb__check">
        <input type="checkbox" checked={value.published} onChange={(e) => set("published", e.target.checked)} />
        <span>Công bố cho sinh viên lớp (trợ lý chỉ dùng mục đã công bố)</span>
      </label>
      <p className="section-note">
        Tệp phải qua kiểm tra an toàn (Clean) trước khi trích văn bản. Nếu tệp vừa tải lên còn đang kiểm tra, hãy lưu lại
        sau ít phút.
      </p>
      {error && (
        <Banner tone="danger" title="Chưa lưu được">
          {error}
        </Banner>
      )}
      <div className="pd-row">
        <Button type="submit" icon="check" disabled={busy}>
          {item ? "Lưu thay đổi" : "Thêm vào kho"}
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Hủy
        </Button>
      </div>
    </form>
  );
}

export function CourseAiSettings({ courseId }: { courseId: string }) {
  const state = useData<AiCourseSettings>("/ai/courses/" + encodeURIComponent(courseId) + "/settings");
  return (
    <section className="ai-kb" aria-label="Cấu hình AI của lớp">
      <header className="ai-kb__head">
        <div>
          <h3>Cấu hình AI của lớp</h3>
          <p className="section-note">Cấp độ Project Design dùng để điều chỉnh gợi ý; tắt AI sẽ chặn mọi chức năng AI của lớp.</p>
        </div>
      </header>
      <Load state={state}>{(s) => <SettingsForm courseId={courseId} settings={s} onSaved={state.reload} />}</Load>
    </section>
  );
}

function SettingsForm({
  courseId,
  settings,
  onSaved,
}: {
  courseId: string;
  settings: AiCourseSettings;
  onSaved: () => void;
}) {
  const [level, setLevel] = useState<PdLevel | "">(settings.level ?? "");
  const [enabled, setEnabled] = useState(settings.aiEnabled);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    setLevel(settings.level ?? "");
    setEnabled(settings.aiEnabled);
  }, [settings]);
  if (!settings.canEdit)
    return (
      <p>
        Cấp độ: <strong>{settings.level ?? "chưa xác định"}</strong> · AI {settings.aiEnabled ? "đang bật" : "đang tắt"}
      </p>
    );
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await saveAiCourseSettings(courseId, { level: level || null, aiEnabled: enabled });
      setMessage("Đã lưu cấu hình lớp.");
      onSaved();
    } catch (err) {
      setMessage(aiErrorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="ai-kb__settings" onSubmit={save}>
      <label>
        <span>Cấp độ Project Design</span>
        <select value={level} onChange={(e) => setLevel(e.target.value as PdLevel | "")}>
          <option value="">Tự suy từ mã/tên học phần{settings.levelSource === "inferred" && settings.level ? " (" + settings.level + ")" : ""}</option>
          <option value="PD1">PD1</option>
          <option value="PD2">PD2</option>
          <option value="PD3">PD3</option>
        </select>
      </label>
      <label className="ai-kb__check">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span>Bật trợ lý AI cho lớp</span>
      </label>
      <Button type="submit" size="sm" icon="check" disabled={busy}>
        Lưu cấu hình
      </Button>
      {message && (
        <p className="section-note" role="status">
          {message}
        </p>
      )}
    </form>
  );
}
