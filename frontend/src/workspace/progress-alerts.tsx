import { useState } from "react";
import { Link } from "react-router-dom";
import { query, type ProgressInsight } from "../adapters/platform";
import {
  Button,
  Card,
  Chip,
  Icon,
  KpiCard,
  LinkButton,
  PageHeader,
} from "../ui";
import { Load, Empty, Pager, ToolsPanel, useData, when } from "./shared";
import { FilterPanel, type FilterField } from "./filters";
import { listingQuery, type FilterValues } from "./filter-utils";
import { aiFeaturePath } from "../features/ai";
interface AlertRow {
  id: string;
  title: string;
  groupId: string;
  groupName: string;
  courseName: string;
  assigneeId: string;
  assigneeName: string;
  dueAt: string;
  updatedAt: string | null;
  insight: ProgressInsight;
}
interface AlertData {
  policy: { minimumElapsed: number; warningGap: number; highGap: number };
  asOf: string;
  total: number;
  page: number;
  pageSize: number;
  summary: {
    assessed: number;
    warning: number;
    high: number;
    insufficient: number;
  };
  items: AlertRow[];
}
export function ProgressInsightCard({
  insight,
  compact = false,
}: {
  insight: ProgressInsight;
  compact?: boolean;
}) {
  if (!insight.level)
    return insight.state === "insufficient" && !compact ? (
      <p className="section-note">{insight.reason}</p>
    ) : null;
  return (
    <div className={"progress-insight progress-insight--" + insight.level}>
      <div className="pd-row">
        <Icon name="bulb" size={18} />
        <strong>
          {insight.level === "high" ? "Ưu tiên rà soát" : "Cần chú ý tiến độ"}
        </strong>
        <Chip tone={insight.level === "high" ? "danger" : "warning"}>
          Chưa tới hạn
        </Chip>
      </div>
      <p>{insight.reason}</p>
      {!compact && (
        <>
          <div className="progress-comparison">
            <div>
              <span>Mốc kế hoạch tham chiếu</span>
              <strong>{insight.expected}%</strong>
              <div
                className="progress-track"
                role="meter"
                aria-label="Tiến độ tham chiếu"
                aria-valuenow={insight.expected}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i style={{ width: insight.expected + "%" }} />
              </div>
            </div>
            <div>
              <span>Tiến độ đã cập nhật</span>
              <strong>{insight.actual}%</strong>
              <div
                className="progress-track progress-track--actual"
                role="meter"
                aria-label="Tiến độ đã cập nhật"
                aria-valuenow={insight.actual}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <i style={{ width: insight.actual + "%" }} />
              </div>
            </div>
          </div>
          <p>{insight.recommendation}</p>
        </>
      )}
    </div>
  );
}
export function ProgressAlerts() {
  const [filter, setFilter] = useState<FilterValues>({}),
    [page, setPage] = useState(1),
    state = useData<AlertData>(
      "/progress-alerts" + query({ ...listingQuery(filter), page }),
    );
  const fields: FilterField[] = [
    {
      key: "search",
      label: "Nhiệm vụ, nhóm hoặc người thực hiện",
      type: "search",
    },
    {
      key: "level",
      label: "Mức cần chú ý",
      type: "select",
      options: [
        { value: "", label: "Tất cả" },
        { value: "warning", label: "Cần chú ý" },
        { value: "high", label: "Ưu tiên rà soát" },
      ],
    },
  ];
  return (
    <>
      <PageHeader
        title="Cảnh báo tiến độ"
        subtitle="Phát hiện phần việc chưa tới hạn nhưng tiến độ đang thấp hơn kế hoạch."
        actions={
          <Button variant="secondary" icon="refresh" onClick={state.reload}>
            Cập nhật phân tích
          </Button>
        }
      />
      <ToolsPanel label="Cách đối chiếu tiến độ">
        <p>
          Trợ lý lấy ngày bắt đầu và hạn chót đã lập để xác định mốc tiến độ
          tham chiếu theo thời gian, rồi so với tiến độ người thực hiện cập
          nhật. Chưa có ngày bắt đầu thì chưa đủ cơ sở phân tích.
        </p>
        <p>
          Bắt đầu theo dõi khi đã qua {state.data?.policy.minimumElapsed ?? "…"}
          % thời gian kế hoạch; chênh lệch từ{" "}
          {state.data?.policy.warningGap ?? "…"}
          điểm phần trăm cần chú ý, từ {state.data?.policy.highGap ?? "…"} điểm
          cần ưu tiên rà soát. Công việc thực tế có thể không phân bổ đều; hãy
          xác minh với nhóm trước khi thay đổi kế hoạch. Phân tích không tự
          chỉnh nhiệm vụ hoặc điểm.
        </p>
        <p>
          Thông báo được gửi tới người thực hiện, trưởng nhóm và giảng viên phụ
          trách; cùng mức cảnh báo tối đa một lần mỗi ngày UTC.
        </p>
      </ToolsPanel>
      <Load state={state}>
        {(d) => (
          <>
            <div className="live-grid">
              <KpiCard
                label="Phần việc đang đối chiếu"
                value={d.summary.assessed}
                icon="chart"
              />
              <KpiCard
                label="Cần chú ý"
                value={d.summary.warning}
                icon="warn"
              />
              <KpiCard
                label="Ưu tiên rà soát"
                value={d.summary.high}
                icon="flag"
              />
              <KpiCard
                label="Chưa đủ kế hoạch thời gian"
                value={d.summary.insufficient}
                icon="calendar"
              />
            </div>
            <Card
              title="Phần việc cần theo dõi"
              meta={"Đối chiếu lúc " + when(d.asOf)}
            >
              <FilterPanel
                fields={fields}
                value={filter}
                resultCount={d.total}
                onApply={(v) => {
                  setFilter(v);
                  setPage(1);
                }}
              />
              {d.items.length ? (
                <ul className="live-list progress-alert-list">
                  {d.items.map((row) => (
                    <li key={row.id + row.assigneeId}>
                      <div className="progress-alert-heading">
                        <div>
                          <Link to={"/lam-viec/nhiem-vu/" + row.id}>
                            {row.title}
                          </Link>
                          <p>
                            {row.assigneeName} · {row.groupName}
                          </p>
                          <small>
                            {row.courseName} · Hạn {when(row.dueAt)}
                          </small>
                        </div>
                        <div className="pd-row">
                          <LinkButton
                            variant="secondary"
                            to={"/lam-viec/nhiem-vu/" + row.id}
                          >
                            Mở nhiệm vụ
                          </LinkButton>
                          {row.groupId && (
                            <LinkButton
                              variant="ghost"
                              icon="bulb"
                              to={aiFeaturePath("progress-risk", {
                                nhom: row.groupId,
                              })}
                            >
                              Chẩn đoán bằng AI
                            </LinkButton>
                          )}
                        </div>
                      </div>
                      <ProgressInsightCard insight={row.insight} />
                      <small className="section-note">
                        {row.updatedAt
                          ? "Tiến độ cập nhật lúc " + when(row.updatedAt)
                          : "Chưa ghi nhận lần cập nhật tiến độ; cần xác nhận tình hình thực hiện với thành viên."}
                      </small>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>
                  Không có phần việc chậm hơn mốc tham chiếu trong phạm vi và bộ
                  lọc hiện tại.
                </Empty>
              )}
              <Pager
                page={page}
                total={d.total}
                pageSize={d.pageSize}
                onChange={setPage}
              />
            </Card>
          </>
        )}
      </Load>
    </>
  );
}
export function ProgressAlertSummary() {
  const state = useData<AlertData>("/progress-alerts?pageSize=3");
  return (
    <Card
      title="Trợ lý theo dõi tiến độ"
      meta="Nhận biết phần việc cần hỗ trợ trước hạn chót."
      action={
        <LinkButton variant="ghost" to="/lam-viec/canh-bao-tien-do">
          Xem phân tích
        </LinkButton>
      }
    >
      <Load state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <>
                <p>
                  <strong>{d.summary.warning + d.summary.high}</strong> phần
                  việc cần rà soát, trong đó <strong>{d.summary.high}</strong>{" "}
                  cần ưu tiên.
                </p>
                <ul className="live-list">
                  {d.items.map((row) => (
                    <li key={row.id + row.assigneeId}>
                      <Link to={"/lam-viec/nhiem-vu/" + row.id}>
                        {row.title}
                      </Link>
                      <small>
                        {row.assigneeName} · {row.insight.actual}% / mốc{" "}
                        {row.insight.expected}%
                      </small>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="section-note">
                Chưa có phần việc cần cảnh báo sớm.
                {d.summary.insufficient > 0
                  ? " Có " +
                    d.summary.insufficient +
                    " phần việc cần bổ sung kế hoạch thời gian."
                  : ""}
              </p>
            )}
          </>
        )}
      </Load>
    </Card>
  );
}
