// Trang Trợ lý AI hợp nhất (/lam-viec/tro-ly-ai): một route, hai chế độ, giữ nguyên tham số URL của cả hai bản.
// - "Chức năng theo nhóm" (BT-AI-01..11, features/ai): cửa chính của sinh viên/giảng viên; tham số `chuc-nang`, `nhom`, ...
// - "Trợ lý tổng hợp" (báo cáo/phỏng vấn/nhiệm vụ/khối lượng, workspace/ai-workspace): chọn khi URL có tham số
//   `workspace`, `tab=phong-van`, `session`/`requestId`, `reportId`, `taskId`, `groupId`; chuyên gia luôn ở chế độ này
//   vì danh mục BT-AI chỉ dành cho sinh viên/giảng viên.
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { AiWorkspace as GroupAiFeatures } from "../features/ai";
import { AiWorkspace as CombinedAiWorkspace } from "./ai-workspace";
import { useLiveUser } from "./session";

/** Tham số do bản "Trợ lý tổng hợp" đọc; có bất kỳ tham số nào thì mở chế độ tổng hợp. */
const COMBINED_PARAMS = ["workspace", "session", "requestId", "reportId", "taskId", "groupId"];

export function isCombinedAiWorkspace(search: string | URLSearchParams, role: string | null | undefined) {
  if (role !== "student" && role !== "lecturer") return true;
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  if (params.has("chuc-nang")) return false;
  return params.get("tab") === "phong-van" || COMBINED_PARAMS.some((key) => params.has(key));
}

export function AiAssistantHub() {
  const user = useLiveUser();
  const [params] = useSearchParams();
  const role = user.roles[0];
  const combined = isCombinedAiWorkspace(params, role);
  if (role !== "student" && role !== "lecturer") return <CombinedAiWorkspace />;
  const switcher = <AiModeSwitch combined={combined} params={params} />;
  return combined ? (
    <CombinedAiWorkspace headerActions={switcher} />
  ) : (
    <GroupAiFeatures headerActions={switcher} />
  );
}

/** Công tắc giữa hai chế độ; mang theo nhóm đang chọn (`nhom` ↔ `groupId`) để không mất ngữ cảnh. */
function AiModeSwitch({ combined, params }: { combined: boolean; params: URLSearchParams }) {
  const { pathname } = useLocation();
  const group = combined ? params.get("groupId") : params.get("nhom");
  const toGroup = new URLSearchParams();
  if (group) toGroup.set("nhom", group);
  const toCombined = new URLSearchParams({ workspace: "report" });
  if (group) toCombined.set("groupId", group);
  const items = [
    { key: "group", label: "Chức năng theo nhóm", to: toGroup, active: !combined },
    { key: "combined", label: "Trợ lý tổng hợp", to: toCombined, active: combined },
  ];
  return (
    <nav className="pd-segmented ai-mode-switch" aria-label="Chế độ Trợ lý AI">
      {items.map((item) => (
        <Link
          key={item.key}
          className="pd-segmented__btn"
          to={pathname + (item.to.toString() ? "?" + item.to.toString() : "")}
          aria-current={item.active ? "page" : undefined}
          title={
            item.key === "combined"
              ? "Báo cáo, phỏng vấn, nhiệm vụ và khối lượng công việc trong khung hai cột"
              : "Các chức năng AI BT-AI-01..11 theo nhóm làm ngữ cảnh"
          }
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
