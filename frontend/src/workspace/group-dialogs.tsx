/**
 * Các khung quản lý nhóm theo mẫu Zalo:
 *  - đổi tên nhóm (biểu tượng cây bút cạnh tên nhóm),
 *  - khung thông tin nhóm giữa màn hình khi bấm ảnh đại diện,
 *  - khung quản lý nhóm (trưởng nhóm mới được tick quyền thành viên),
 *  - thiết lập bảo mật, xoá lịch sử trò chuyện và rời nhóm.
 *
 * Quyền do server quyết định: giao diện chỉ ẩn/hiện theo `settings.isLeader`
 * và `settings.writable` đã trả về, mọi thao tác ghi vẫn được kiểm tra lại
 * trên máy chủ.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { api, fileUrl, type Group } from "../adapters/platform";
import { Avatar, Button, Chip, Icon } from "../ui";
import { ActionForm, Command, Field, checked } from "./shared";
import { ChatDialog, type ChatSettings } from "./chat-tools";
import { useLiveUser } from "./session";

/** Bảng tin nhóm: tin ghim, ghi chú và bình chọn đã ghim. */
export type GroupBoardTab = "pins" | "notes" | "polls";

/* -------------------------------------------------------------------------- */
/*  Đổi tên nhóm                                                             */
/* -------------------------------------------------------------------------- */

export function GroupRenameDialog({
  group,
  onClose,
  onRenamed,
}: {
  group: Group;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const [name, setName] = useState(group.name),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const next = name.trim();
    if (next.length < 2) {
      setError("Tên nhóm cần ít nhất 2 ký tự.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api("/groups/" + group.id + "/chat-name", "PATCH", {
        name: next,
        version: group.version,
      });
      onRenamed();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <ChatDialog title="Đổi tên nhóm" onClose={onClose}>
      <form className="zalo-rename-form" onSubmit={submit}>
        <p className="zalo-rename-hint">
          Bạn có thể chỉnh sửa tên nhóm. Khi xác nhận, tên nhóm mới sẽ hiển thị
          với tất cả thành viên.
        </p>
        <Field label="Tên nhóm">
          <input
            ref={inputRef}
            aria-label="Tên nhóm mới"
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        {error && (
          <p className="zalo-poll-error" role="alert">
            {error}
          </p>
        )}
        <div className="zalo-dialog-actions">
          <Button variant="secondary" onClick={onClose}>
            Huỷ
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Đang lưu…" : "Xác nhận"}
          </Button>
        </div>
      </form>
    </ChatDialog>
  );
}

/* -------------------------------------------------------------------------- */
/*  Quản lý nhóm: quyền thành viên + ghim cuộc trò chuyện                      */
/* -------------------------------------------------------------------------- */

const PERMISSIONS = [
  {
    key: "membersCanSend",
    label: "Gửi tin nhắn",
    hint: "Cho phép các thành viên trong nhóm gửi tin nhắn.",
  },
  {
    key: "membersCanPin",
    label: "Ghim tin nhắn, ghi chú, bình chọn lên đầu hội thoại",
    hint: "Chỉ trưởng nhóm được ghim khi tắt quyền này.",
  },
  {
    key: "membersCanNote",
    label: "Tạo mới ghi chú, nhắc hẹn",
    hint: "Chỉ trưởng nhóm được tạo ghi chú khi tắt quyền này.",
  },
  {
    key: "membersCanManagePolls",
    label: "Tạo mới bình chọn",
    hint: "Chỉ trưởng nhóm được tạo bình chọn khi tắt quyền này.",
  },
] as const;

export function GroupManageDialog({
  group,
  settings,
  onClose,
  onChanged,
}: {
  group: Group;
  settings: ChatSettings;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState("");
  const canManage = settings.isLeader && settings.writable;
  return (
    <ChatDialog title="Quản lý nhóm" onClose={onClose}>
      <div className="zalo-manage">
        <p className="zalo-manage__notice">
          <Icon name="lock" size={16} /> Tính năng chỉ dành cho quản trị viên
          nhóm.
        </p>
        <section className="zalo-manage__block">
          <h4>Cho phép các thành viên trong nhóm:</h4>
          {canManage ? (
            <ActionForm
              submit="Lưu quyền trò chuyện"
              key={settings.version}
              onSubmit={(f) =>
                api("/groups/" + group.id + "/chat-settings", "PATCH", {
                  membersCanSend: checked(f, "membersCanSend"),
                  membersCanPin: checked(f, "membersCanPin"),
                  membersCanNote: checked(f, "membersCanNote"),
                  membersCanManagePolls: checked(f, "membersCanManagePolls"),
                  membersCanEditInfo: checked(f, "membersCanEditInfo"),
                  version: settings.version,
                })
              }
              onDone={() => {
                onChanged();
                onClose();
              }}
            >
              {PERMISSIONS.map((p) => (
                <label key={p.key} className="zalo-manage__toggle">
                  <input
                    type="checkbox"
                    name={p.key}
                    defaultChecked={settings[p.key]}
                  />
                  <span>
                    <strong>{p.label}</strong>
                    <small>{p.hint}</small>
                  </span>
                </label>
              ))}
              <label className="zalo-manage__toggle">
                <input
                  type="checkbox"
                  name="membersCanEditInfo"
                  defaultChecked={settings.membersCanEditInfo}
                />
                <span>
                  <strong>Thay đổi tên &amp; ảnh đại diện của nhóm</strong>
                  <small>
                    Thành viên được đổi thông tin nhóm khi bật quyền này.
                  </small>
                </span>
              </label>
            </ActionForm>
          ) : (
            <p className="pd-small pd-muted">
              Chỉ trưởng nhóm mới đổi được quyền trò chuyện của nhóm trong
              thời gian học phần còn mở.
            </p>
          )}
        </section>
        <section className="zalo-manage__block">
          <h4>Ghim cuộc trò chuyện</h4>
          <p className="pd-small pd-muted">
            Ghim giúp nhóm này luôn nằm ở đầu danh sách tin nhắn của bạn.
          </p>
          <label className="zalo-manage__toggle">
            <input
              type="checkbox"
              checked={settings.preference.pinned}
              onChange={(e) => {
                setError("");
                void api("/groups/" + group.id + "/chat-preferences", "PATCH", {
                  pinned: e.target.checked,
                  muted: settings.preference.muted,
                })
                  .then(() => {
                    onChanged();
                    onClose();
                  })
                  .catch((err: Error) => setError(err.message));
              }}
            />
            <span>
              <strong>Ghim hội thoại lên đầu danh sách</strong>
              <small>Chỉ ảnh hưởng tài khoản của bạn.</small>
            </span>
          </label>
        </section>
        {error && (
          <p className="zalo-poll-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </ChatDialog>
  );
}

/* -------------------------------------------------------------------------- */
/*  Thiết lập bảo mật / xoá lịch sử / rời nhóm                                 */
/* -------------------------------------------------------------------------- */

export function GroupSecurityDialog({
  group,
  settings,
  onClose,
  onChanged,
  onLeft,
}: {
  group: Group;
  settings: ChatSettings | null;
  onClose: () => void;
  onChanged: () => void;
  onLeft: () => void;
}) {
  const user = useLiveUser(),
    isLeader = Boolean(settings?.isLeader),
    isSelfLeader = group.members.some(
      (m) => m.id === user.id && m.isLeader,
    );
  return (
    <ChatDialog title="Thiết lập bảo mật" onClose={onClose}>
      <div className="zalo-security">
        <section className="zalo-manage__block">
          <h4>Quyền riêng tư của nhóm</h4>
          <ul className="zalo-security__list">
            <li>
              <Icon name="eyeOff" size={18} />
              <span>
                <strong>Tin nhắn từ xóa</strong>
                <small>Chỉ dành cho trưởng nhóm</small>
              </span>
            </li>
            <li>
              <Icon name="eye" size={18} />
              <span>
                <strong>Chặn chia sẻ</strong>
                <small>Chỉ dành cho trưởng nhóm</small>
              </span>
            </li>
            <li>
              <Icon name="key" size={18} />
              <span>
                <strong>Ẩn trò chuyện</strong>
                <small>Chỉ ẩn với tài khoản của bạn</small>
              </span>
            </li>
            <li>
              <Icon name="warn" size={18} />
              <span>
                <strong>Báo xấu</strong>
                <small>Báo nội dung không phù hợp cho giảng viên</small>
              </span>
            </li>
          </ul>
        </section>
        <section className="zalo-manage__block zalo-danger-zone">
          {isLeader && settings?.writable ? (
            <Command
              label="Xoá lịch sử trò chuyện"
              variant="danger"
              confirm="Xoá toàn bộ lịch sử trò chuyện của nhóm? Tin nhắn cũ sẽ không còn hiện với thành viên."
              run={() =>
                api("/groups/" + group.id + "/chat-history/clear", "POST", {})
              }
              onDone={() => {
                onChanged();
                onClose();
              }}
            />
          ) : (
            <p className="pd-small pd-muted">
              Chỉ trưởng nhóm mới xoá được lịch sử trò chuyện.
            </p>
          )}
          {isSelfLeader ? (
            <p className="pd-small pd-muted">
              Bạn là trưởng nhóm. Cần chuyển trưởng nhóm trước khi rời nhóm.
            </p>
          ) : (
            <Command
              label="Rời nhóm"
              variant="danger"
              confirm="Rời khỏi nhóm này? Bạn sẽ không xem được tin nhắn của nhóm nữa."
              run={() =>
                api(
                  "/groups/" + group.id + "/members/" + user.id,
                  "DELETE",
                )
              }
              onDone={() => {
                onChanged();
                onLeft();
                onClose();
              }}
            />
          )}
        </section>
      </div>
    </ChatDialog>
  );
}

/* -------------------------------------------------------------------------- */
/*  Khung thông tin nhóm giữa màn hình (bấm ảnh đại diện)                      */
/* -------------------------------------------------------------------------- */

export function GroupProfileModal({
  group,
  settings,
  media,
  onClose,
  onRename,
  onManage,
  onSecurity,
  onChanged,
}: {
  group: Group;
  settings: ChatSettings | null;
  media: { id: string; name: string }[];
  onClose: () => void;
  onRename: () => void;
  onManage: () => void;
  onSecurity: () => void;
  onChanged: () => void;
}) {
  const user = useLiveUser(),
    canEdit = Boolean(settings?.isLeader && settings.writable),
    isSelfLeader = group.members.some((m) => m.id === user.id && m.isLeader);
  const [avatarError, setAvatarError] = useState(""),
    [uploading, setUploading] = useState(false);
  async function pickAvatar(file: File) {
    setAvatarError("");
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const uploaded = await api<{ id: string }>("/attachments", "POST", form);
      await api("/groups/" + group.id + "/chat-avatar", "PUT", {
        avatarId: uploaded.id,
      });
      onChanged();
    } catch (e) {
      setAvatarError((e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  return (
    <ChatDialog title="Thông tin nhóm" onClose={onClose}>
      <div className="zalo-profile-modal">
        <div className="zalo-profile-modal__hero">
          <div className="zalo-profile-modal__avatar">
            <Avatar
              initials={group.name.slice(0, 1)}
              size={72}
              src={group.avatarId ? fileUrl(group.avatarId, true) : undefined}
            />
            {canEdit && (
              <label className="zalo-profile-modal__camera">
                <Icon name="upload" size={14} />
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  aria-label="Đổi ảnh đại diện nhóm"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    e.currentTarget.value = "";
                    if (file) void pickAvatar(file);
                  }}
                />
              </label>
            )}
          </div>
          <div className="zalo-profile-modal__name">
            <h3>{group.name}</h3>
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                icon="edit"
                aria-label="Đổi tên nhóm"
                title="Đổi tên nhóm"
                onClick={onRename}
              />
            )}
          </div>
          {avatarError && (
            <p className="zalo-poll-error" role="alert">
              {avatarError}
            </p>
          )}
          {uploading && (
            <p className="pd-small pd-muted" role="status">
              Đang tải và quét ảnh…
            </p>
          )}
        </div>
        <section className="zalo-profile-modal__section">
          <h4>Thành viên ({group.members.length})</h4>
          <ul className="zalo-profile-modal__members">
            {group.members.slice(0, 6).map((m) => (
              <li key={m.id}>
                <Avatar
                  initials={m.name.slice(0, 1)}
                  size={36}
                  src={m.avatarId ? fileUrl(m.avatarId, true) : undefined}
                />
                <span>
                  {m.name}
                  {m.isLeader && <Chip tone="info">Trưởng</Chip>}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="zalo-profile-modal__section">
          <h4>Ảnh/Video</h4>
          {media.length ? (
            <ul className="zalo-profile-modal__media">
              {media.slice(0, 4).map((m) => (
                <li key={m.id}>
                  <img
                    src={fileUrl(m.id, true)}
                    alt={m.name}
                    loading="lazy"
                  />
                </li>
              ))}
              {media.length > 4 && (
                <li className="zalo-profile-modal__more">
                  <Icon name="arrowRight" size={22} />
                </li>
              )}
            </ul>
          ) : (
            <p className="pd-small pd-muted">
              Nhóm chưa có ảnh hoặc video được chia sẻ.
            </p>
          )}
        </section>
        <section className="zalo-profile-modal__actions">
          {canEdit && (
            <button type="button" onClick={onManage}>
              <Icon name="settings" size={18} /> Quản lý nhóm
            </button>
          )}
          <button type="button" onClick={onSecurity}>
            <Icon name="shield" size={18} /> Thiết lập bảo mật
          </button>
          {!isSelfLeader && (
            <button
              type="button"
              className="zalo-profile-modal__leave"
              onClick={onSecurity}
            >
              <Icon name="logout" size={18} /> Rời nhóm
            </button>
          )}
          <Link to={"/lam-viec/nhom/" + group.id}>
            <Icon name="users" size={18} /> Thành viên và lời mời
          </Link>
        </section>
      </div>
    </ChatDialog>
  );
}
