import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ROLE_LABELS,
  roleHome,
  type WebRole,
} from "../../../shared/navigation.js";
import { Chip, ConfirmDialog } from "../ui";
export function RoleSwitcher({
  roles,
  active,
}: {
  roles: WebRole[];
  active: WebRole;
}) {
  const [next, setNext] = useState<WebRole | null>(null),
    navigate = useNavigate();
  return (
    <div className="workspace-role-bar">
      <span>
        Không gian làm việc · <strong>{ROLE_LABELS[active]}</strong>
      </span>
      {roles.length > 1 ? (
        <label className="workspace-role-select">
          <span>Chuyển vai trò</span>
          <select
            aria-label="Chuyển vai trò làm việc"
            value={active}
            onChange={(event) => {
              const role = event.target.value as WebRole;
              if (role !== active) setNext(role);
            }}
          >
            {roles.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <Chip tone="info">{ROLE_LABELS[active]}</Chip>
      )}
      <ConfirmDialog
        open={!!next}
        title="Chuyển không gian làm việc?"
        confirmLabel="Chuyển vai trò"
        onCancel={() => setNext(null)}
        onConfirm={() => {
          if (next) navigate(roleHome(next));
          setNext(null);
        }}
      >
        <p>
          Chuyển sang {next ? ROLE_LABELS[next] : ""}? Nội dung chưa lưu ở màn
          hiện tại cần được lưu trước khi chuyển.
        </p>
      </ConfirmDialog>
    </div>
  );
}
