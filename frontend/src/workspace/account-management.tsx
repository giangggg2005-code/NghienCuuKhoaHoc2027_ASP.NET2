import { AdminPasswordReset } from "./account-security";
import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { api, query, type Page } from "../adapters/platform";
import {
  Avatar,
  Banner,
  Button,
  Card,
  Chip,
  KpiCard,
  LinkButton,
  PageHeader,
  SegmentedTabs,
} from "../ui";
import { ActionForm, Empty, Load, Pager, useData, when } from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import { useLiveUser } from "./session";
export const ROLE_NAMES: Record<string, string> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};
interface ManagedAccount {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roles: string[];
  version: string;
  createdAt: string;
  updatedAt: string;
  isLastActiveAdmin?: boolean;
  credentialVersion?: number;
  mustChangePassword?: boolean;
  isSample?: boolean;
}
interface Accounts extends Page<ManagedAccount> {
  summary: { active: number; locked: number };
  groupCounts: {
    allAccounts: number;
    student: number;
    academic: number;
    staff: number;
  };
}
const names = {
  all: "Tất cả",
  student: "Sinh viên",
  academic: "Giảng viên & Chuyên gia",
  staff: "Nhân sự",
};
const initials = (name: string) =>
  name
    .replace(/^Mẫu\s*[·:-]\s*/u, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0])
    .join("")
    .toUpperCase();
export function AccountManagement() {
  const [params, setParams] = useSearchParams();
  const group = (
    ["all", "student", "academic", "staff"].includes(params.get("group") ?? "")
      ? params.get("group")
      : "student"
  ) as keyof typeof names;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const fields: FilterField[] = [
    { key: "search", label: "Tên hoặc email tài khoản", type: "search" },
    {
      key: "status",
      label: "Trạng thái tài khoản",
      type: "select",
      options: [
        { value: "", label: "Tất cả trạng thái" },
        { value: "active", label: "Hoạt động" },
        { value: "locked", label: "Tạm khóa" },
      ],
    },
    {
      key: "role",
      label: "Vai trò hệ thống",
      type: "select",
      options: [
        { value: "", label: "Tất cả vai trò trong nhóm" },
        ...Object.entries(ROLE_NAMES)
          .filter(
            ([key]) =>
              group === "all" ||
              (group === "academic" && ["lecturer", "expert"].includes(key)) ||
              (group === "student" && key === "student") ||
              (group === "staff" && key === "admin"),
          )
          .map(([value, label]) => ({ value, label })),
      ],
    },
    { key: "from", advanced: true, label: "Ngày tạo từ", type: "date" },
    { key: "to", advanced: true, label: "Ngày tạo đến", type: "date" },
    {
      key: "sort",
      label: "Sắp xếp tài khoản",
      type: "select",
      defaultValue: "newest",
      options: [
        { value: "newest", label: "Tạo mới nhất" },
        { value: "oldest", label: "Tạo cũ nhất" },
        { value: "name-asc", label: "Tên A → Z" },
        { value: "name-desc", label: "Tên Z → A" },
      ],
    },
  ];
  const filter: FilterValues = Object.fromEntries(
    fields.map((f) => [f.key, params.get(f.key) ?? f.defaultValue ?? ""]),
  );
  const state = useData<Accounts>(
    "/admin/users" + query({ ...listingQuery(filter), group, page }),
  );
  const change = (f: FilterValues, p = 1, g = group) =>
    setParams(
      Object.fromEntries(
        Object.entries({ ...f, group: g, page: String(p) }).filter(
          ([, v]) => v,
        ),
      ),
    );
  return (
    <>
      <SegmentedTabs
        navigation
        label="Nhóm tài khoản quản lý"
        value={group}
        onChange={(g) => change({ ...filter, role: "" }, 1, g)}
        options={(Object.keys(names) as (keyof typeof names)[]).map((g) => ({
          value: g,
          label: names[g],
          count: state.data?.groupCounts[g === "all" ? "allAccounts" : g],
        }))}
      />
      <p className="section-note">
        Nhân sự là tài khoản quản trị. Tài khoản có nhiều vai trò có thể xuất
        hiện ở nhiều nhóm quản lý.
      </p>
      {state.data && (
        <div className="live-grid">
          <KpiCard
            icon="users"
            label="Tài khoản phù hợp"
            value={state.data.total}
          />
          <KpiCard
            icon="shieldCheck"
            label="Đang hoạt động"
            value={state.data.summary.active}
          />
          <KpiCard
            icon="lock"
            label="Đang tạm khóa"
            value={state.data.summary.locked}
          />
        </div>
      )}
      <Card
        title={"Quản lý tài khoản · " + names[group]}
        meta="Chọn tài khoản để xem thông tin, cấp quyền hoặc thay đổi trạng thái."
      >
        <FilterPanel
          label="Tìm & lọc tài khoản"
          fields={fields}
          value={filter}
          onApply={change}
          resultCount={state.data?.total}
          dates
        />
        <Load state={state}>
          {(d) =>
            d.items.length ? (
              <>
                <div
                  className="account-table-wrap"
                  role="region"
                  aria-label="Danh sách tài khoản"
                  tabIndex={0}
                >
                  <table className="account-table">
                    <thead>
                      <tr>
                        <th scope="col">Tài khoản</th>
                        <th scope="col">Vai trò</th>
                        <th scope="col">Ngày tạo</th>
                        <th scope="col">Trạng thái</th>
                        <th scope="col">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.items.map((u) => (
                        <tr key={u.id}>
                          <td>
                            <div className="account-identity">
                              <Avatar initials={initials(u.name)} />
                              <div>
                                <Link
                                  to={
                                    "/lam-viec/quan-tri/tai-khoan/" +
                                    u.id +
                                    "?" +
                                    params.toString()
                                  }
                                >
                                  {u.name}
                                </Link>
                                <small>{u.email}</small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="account-roles">
                              {u.roles.map((r) => (
                                <Chip key={r} tone="info">
                                  {ROLE_NAMES[r]}
                                </Chip>
                              ))}
                            </div>
                          </td>
                          <td className="pd-small">{when(u.createdAt)}</td>
                          <td>
                            <Chip tone={u.active ? "success" : "danger"}>
                              {u.active ? "Hoạt động" : "Tạm khóa"}
                            </Chip>
                          </td>
                          <td>
                            <LinkButton
                              size="sm"
                              variant="secondary"
                              to={
                                "/lam-viec/quan-tri/tai-khoan/" +
                                u.id +
                                "?" +
                                params.toString()
                              }
                            >
                              Xem chi tiết
                            </LinkButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pager
                  page={page}
                  total={d.total}
                  onChange={(p) => change(filter, p)}
                />
              </>
            ) : (
              <Empty>
                Không có tài khoản phù hợp. Hãy đổi nhóm hoặc xóa bộ lọc.
              </Empty>
            )
          }
        </Load>
        {state.data && page > 1 && state.data.items.length === 0 && (
          <Button variant="secondary" onClick={() => change(filter)}>
            Về trang đầu
          </Button>
        )}
      </Card>
    </>
  );
}
export function AccountDetails() {
  const { id } = useParams(),
    [params] = useSearchParams(),
    state = useData<ManagedAccount>(id ? "/admin/users/" + id : null);
  return (
    <>
      <PageHeader
        title="Chi tiết tài khoản"
        subtitle="Tài khoản và quyền truy cập."
        actions={
          <LinkButton
            variant="secondary"
            to={"/lam-viec/quan-tri?" + params.toString()}
          >
            Về danh sách tài khoản
          </LinkButton>
        }
      />
      <Load state={state}>
        {(d) => (
          <div className="account-detail-grid">
            <Card title="Thông tin tài khoản">
              <div className="account-detail-heading">
                <Avatar initials={initials(d.name)} size={62} />
                <div>
                  <h3>{d.name}</h3>
                  <p>{d.email}</p>
                </div>
              </div>
              <dl className="account-facts">
                <div>
                  <dt>Trạng thái</dt>
                  <dd>
                    <Chip tone={d.active ? "success" : "danger"}>
                      {d.active ? "Hoạt động" : "Tạm khóa"}
                    </Chip>
                  </dd>
                </div>
                <div>
                  <dt>Ngày tạo</dt>
                  <dd>{when(d.createdAt)}</dd>
                </div>
                <div>
                  <dt>Cập nhật gần nhất</dt>
                  <dd>{when(d.updatedAt)}</dd>
                </div>
                <div>
                  <dt>Bảo mật</dt>
                  <dd>
                    {d.mustChangePassword ? (
                      <Chip tone="warning">Cần đổi mật khẩu tạm thời</Chip>
                    ) : (
                      "Đang dùng mật khẩu cá nhân"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Vai trò hiện tại</dt>
                  <dd>{d.roles.map((r) => ROLE_NAMES[r]).join(", ")}</dd>
                </div>
              </dl>
              <p className="section-note">
                Email và hồ sơ liên hệ riêng không được sửa trong mục phân
                quyền.
              </p>
            </Card>
            <Card
              title="Vai trò & trạng thái"
              action={
                <Button
                  variant="ghost"
                  icon="refresh"
                  size="sm"
                  onClick={state.reload}
                >
                  Tải lại chi tiết
                </Button>
              }
            >
              <PermissionEditor
                key={d.version}
                account={d}
                onDone={state.reload}
              />
            </Card>
            <div className="account-security-panel">
              <AdminPasswordReset account={d} onDone={state.reload} />
            </div>
          </div>
        )}
      </Load>
    </>
  );
}
function PermissionEditor({
  account: u,
  onDone,
}: {
  account: ManagedAccount;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState(u.roles),
    [active, setActive] = useState(u.active),
    me = useLiveUser(),
    navigate = useNavigate();
  const self = u.id === me.id,
    leaving = self && (!active || !selected.includes("admin"));
  return (
    <>
      {u.isLastActiveAdmin && (
        <Banner tone="info" title="Quản trị viên hoạt động cuối cùng">
          Hãy cấp quyền quản trị cho một tài khoản hoạt động khác trước khi khóa
          hoặc thu hồi vai trò này.
        </Banner>
      )}
      {leaving && (
        <Banner tone="warning" title="Bạn đang thay đổi quyền của chính mình">
          Sau khi lưu, hệ thống sẽ kiểm tra lại phiên và đưa bạn về khu vực phù
          hợp.
        </Banner>
      )}
      <ActionForm
        submit="Lưu quyền tài khoản"
        confirm={
          "Cập nhật " +
          u.name +
          " (" +
          u.email +
          "): " +
          (selected.map((r) => ROLE_NAMES[r]).join(", ") ||
            "chưa chọn vai trò") +
          ". Trạng thái: " +
          (active ? "hoạt động" : "tạm khóa") +
          "."
        }
        onSubmit={async () => {
          if (!selected.length)
            throw Error("Tài khoản phải có ít nhất một vai trò.");
          await api("/admin/users/" + u.id, "PATCH", {
            roles: selected,
            active,
            version: u.version,
          });
        }}
        onDone={() => {
          if (self) {
            window.dispatchEvent(new Event("account:updated"));
            navigate("/lam-viec");
          } else onDone();
        }}
      >
        <div className="account-role-options">
          {Object.entries(ROLE_NAMES).map(([r, name]) => (
            <label className="account-role-option" key={r}>
              <input
                type="checkbox"
                name="roles"
                value={r}
                checked={selected.includes(r)}
                disabled={u.isLastActiveAdmin && r === "admin"}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, r]
                      : selected.filter((x) => x !== r),
                  )
                }
              />
              <span>
                <strong>{name}</strong>
                <small>
                  {
                    {
                      student: "Lớp học phần, nhiệm vụ và cộng tác nhóm",
                      lecturer:
                        "Lớp học phần được ghi danh và đánh giá học thuật",
                      expert: "Hồ sơ chuyên môn và yêu cầu được giao",
                      admin:
                        "Quản lý hệ thống; không tự có quyền đọc nội dung riêng",
                    }[r]
                  }
                </small>
              </span>
            </label>
          ))}
        </div>
        <label className="live-check">
          <input
            type="checkbox"
            name="active"
            checked={active}
            disabled={u.isLastActiveAdmin}
            onChange={(e) => setActive(e.target.checked)}
          />
          Tài khoản hoạt động
        </label>
        <p className="section-note">
          Khóa tài khoản chặn đăng nhập và truy cập hiện tại. Hệ thống luôn giữ
          ít nhất một quản trị viên hoạt động.
        </p>
      </ActionForm>
    </>
  );
}
