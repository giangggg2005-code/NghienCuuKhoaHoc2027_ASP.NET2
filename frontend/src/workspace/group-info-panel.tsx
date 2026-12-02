/**
 * Khung thông tin nhóm kiểu Zalo, mở từ biểu tượng người ở đầu hội thoại.
 *
 * Bố cục theo ảnh tham khảo: tên nhóm kèm biểu tượng cây bút đổi tên, ảnh
 * đại diện bấm được để mở khung thông tin nhóm giữa màn hình, hàng nút nhanh
 * (Ghim hội thoại, Bảng tin nhóm, Thêm thành viên, Quản lý nhóm), rồi đến
 * các mục thành viên, bảng tin, ảnh/tệp/liên kết và cuối cùng là thiết lập
 * bảo mật, xoá lịch sử trò chuyện, rời nhóm.
 *
 * Không dùng quyền giả: các mục quản lý chỉ hiện khi server báo trưởng
 * nhóm/writable.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  api,
  fileUrl,
  query,
  type Group,
  type Message,
  type Page,
} from "../adapters/platform";
import { Avatar, Button, Chip, Icon } from "../ui";
import { Empty, Load, Pager, useData, when } from "./shared";
import { MessageText, type ChatSettings } from "./chat-tools";

export function GroupInfoPanel({
  group,
  settings,
  onClose,
  onOpenBoard,
  onSettingsChange,
  onRename,
  onManage,
  onSecurity,
  onOpenProfile,
}: {
  group: Group;
  settings: ChatSettings | null;
  onClose: () => void;
  onOpenBoard: (tab: "overview" | "polls" | "pins") => void;
  onSettingsChange: () => void;
  onRename: () => void;
  onManage: () => void;
  onSecurity: () => void;
  onOpenProfile: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const [resource, setResource] = useState<"media" | "files" | "links">("media");
  const [page, setPage] = useState(1);
  const resources = useData<Page<Message>>(
    "/groups/" + group.id + "/chat-resources" + query({ kind: resource, page }),
  );
  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  const canEdit = Boolean(settings?.isLeader && settings.writable);
  return (
    <aside
      ref={panelRef}
      className="chat-search-panel zalo-group-info"
      aria-label="Thông tin nhóm"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div className="chat-panel-head">
        <h3>Thông tin nhóm</h3>
        <Button
          variant="ghost"
          size="sm"
          icon="x"
          aria-label="Đóng thông tin nhóm"
          onClick={onClose}
        />
      </div>
      <div className="zalo-info-hero">
        <button
          type="button"
          className="zalo-info-avatars"
          onClick={onOpenProfile}
          aria-label="Mở thông tin nhóm"
          title="Mở thông tin nhóm"
        >
          <Avatar
            initials={group.name.slice(0, 1)}
            size={62}
            src={group.avatarId ? fileUrl(group.avatarId, true) : undefined}
          />
          {group.members[0] && (
            <Avatar
              initials={group.members[0].name.slice(0, 1)}
              size={46}
              src={
                group.members[0].avatarId
                  ? fileUrl(group.members[0].avatarId, true)
                  : undefined
              }
            />
          )}
        </button>
        <h2 className="zalo-info-name">
          {group.name}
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
        </h2>
        <p>
          {group.members.length} thành viên ·{" "}
          {group.courseCode || "Project Design"}
        </p>
        <div className="zalo-info-shortcuts">
          <button
            type="button"
            onClick={() =>
              void api("/groups/" + group.id + "/chat-preferences", "PATCH", {
                pinned: !settings?.preference.pinned,
                muted: settings?.preference.muted ?? false,
              })
                .then(onSettingsChange)
                .catch(() => {})
            }
            aria-pressed={Boolean(settings?.preference.pinned)}
          >
            <Icon name="pin" size={18} />
            {settings?.preference.pinned ? "Bỏ ghim hội thoại" : "Ghim hội thoại"}
          </button>
          <button type="button" onClick={() => onOpenBoard("pins")}>
            <Icon name="book" size={18} /> Bảng tin nhóm
          </button>
          <Link to={"/lam-viec/nhom/" + group.id}>
            <Icon name="users" size={18} /> Thêm thành viên
          </Link>
          {canEdit && (
            <button type="button" onClick={onManage}>
              <Icon name="settings" size={18} /> Quản lý nhóm
            </button>
          )}
        </div>
      </div>
      <details className="zalo-info-section" open>
        <summary>
          <Icon name="users" size={16} /> Thành viên nhóm ({group.members.length})
          <Icon name="chevronDown" size={14} />
        </summary>
        <ul className="zalo-info-members">
          {group.members.map((m) => (
            <li key={m.id}>
              <Avatar
                initials={m.name.slice(0, 1)}
                size={34}
                src={m.avatarId ? fileUrl(m.avatarId, true) : undefined}
              />
              <span>
                {m.name}
                {m.isLeader && <Chip tone="info">Trưởng nhóm</Chip>}
              </span>
            </li>
          ))}
        </ul>
      </details>
      <details className="zalo-info-section">
        <summary>
          <Icon name="message" size={16} /> Bảng tin nhóm
          <Icon name="chevronDown" size={14} />
        </summary>
        <button
          type="button"
          className="zalo-info-row"
          onClick={() => onOpenBoard("pins")}
        >
          <Icon name="book" size={18} /> Ghi chú, ghim, bình chọn
        </button>
      </details>
      <details className="zalo-info-section">
        <summary>
          <Icon name="file" size={16} /> Ảnh / Tệp / Liên kết
          <Icon name="chevronDown" size={14} />
        </summary>
        <div className="zalo-info-resource-tabs" role="tablist">
          {(["media", "files", "links"] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              role="tab"
              aria-selected={resource === kind}
              onClick={() => {
                setResource(kind);
                setPage(1);
              }}
            >
              {kind === "media" ? "Ảnh" : kind === "files" ? "Tệp" : "Liên kết"}
            </button>
          ))}
        </div>
        <Load state={resources}>
          {(d) =>
            d.items.length ? (
              <>
                <ul className="zalo-info-resources">
                  {d.items.map((m) => (
                    <li key={m.id}>
                      {resource === "links" ? (
                        <p>
                          <MessageText body={m.body} />
                        </p>
                      ) : (
                        <span>{m.fileName || "Tệp đính kèm"}</span>
                      )}
                      <small>{when(m.createdAt)}</small>
                    </li>
                  ))}
                </ul>
                <Pager page={page} total={d.total} onChange={setPage} />
              </>
            ) : (
              <Empty>Chưa có nội dung được chia sẻ trong nhóm này.</Empty>
            )
          }
        </Load>
      </details>
      <details className="zalo-info-section">
        <summary>
          <Icon name="shield" size={16} /> Thiết lập bảo mật
          <Icon name="chevronDown" size={14} />
        </summary>
        <div className="zalo-info-manage">
          <p className="pd-small pd-muted">
            Tin nhắn từ xoá, chặn chia sẻ và báo xấu do trưởng nhóm quản lý
            trong thời gian học phần còn mở.
          </p>
          <button type="button" onClick={onSecurity}>
            <Icon name="shieldCheck" size={16} /> Mở thiết lập bảo mật
          </button>
        </div>
      </details>
      <div className="zalo-info-danger">
        {canEdit && (
          <button
            type="button"
            className="zalo-info-danger__item"
            onClick={onSecurity}
          >
            <Icon name="truncate" size={18} /> Xoá lịch sử trò chuyện
          </button>
        )}
        <button
          type="button"
          className="zalo-info-danger__item"
          onClick={onSecurity}
        >
          <Icon name="logout" size={18} /> Rời nhóm
        </button>
      </div>
    </aside>
  );
}
