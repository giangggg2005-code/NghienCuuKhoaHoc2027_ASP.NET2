// BT-AI-04 · Điều phối bình chọn & phân công: soạn bình chọn từ trao đổi, tách phân công sau bình chọn,
// checklist theo mốc. Mọi thao tác ghi đi qua API nghiệp vụ hiện có sau khi người dùng xác nhận.
import { useState } from "react";
import { Banner, Chip, SegmentedTabs } from "../../../ui";
import { Empty, useData } from "../../../workspace/shared";
import { AiBusy, type AiPanelProps } from "../components";
import type { CoordinatorContext } from "../poll-coordinator/api";
import { AssignTab } from "../poll-coordinator/AssignTab";
import { ChecklistTab } from "../poll-coordinator/ChecklistTab";
import { ComposeTab } from "../poll-coordinator/ComposeTab";
import "../../../styles/ai-poll-coordinator.css";

type Tab = "compose" | "assign" | "checklist";

export function PollCoordinatorPanel({ groupId, params, modelReady }: AiPanelProps) {
  const initialPoll = params.get("binh-chon");
  const initialTask = params.get("nhiem-vu");
  const [tab, setTab] = useState<Tab>(initialPoll ? "assign" : initialTask ? "checklist" : "compose");
  const context = useData<CoordinatorContext>(groupId ? "/ai/poll-coordinator/groups/" + groupId + "/context" : null);

  if (!groupId) return <Empty>Chọn nhóm để điều phối bình chọn và phân công.</Empty>;
  return (
    <div className="ai-poll">
      <header className="ai-poll__head">
        <h2>Điều phối bình chọn &amp; phân công</h2>
        <p className="section-note">
          Nhận diện nhóm cần bình chọn việc gì (bầu trưởng nhóm, phân công, chọn đề tài, biểu quyết chung) từ trao đổi,
          dự thảo câu hỏi và phương án; sau bình chọn tách người phụ trách – đầu việc và chia bước theo hạn mốc.
        </p>
      </header>
      {!modelReady && (
        <Banner tone="info" title="Mô hình chưa sẵn sàng">
          Vẫn dùng được bộ phân loại cục bộ và quy tắc tách phân công; câu hỏi/phương án sẽ ít sát nội dung hơn.
        </Banner>
      )}
      {context.loading && <AiBusy>Đang tải dữ liệu nhóm…</AiBusy>}
      {context.error &&
        (context.errorStatus === 404 || context.errorStatus === 403 ? (
          <Banner tone="info" title="Chỉ dành cho thành viên nhóm">
            Điều phối bình chọn đọc trao đổi nội bộ nên chỉ thành viên nhóm dùng được. Giảng viên xem tiến độ ở “Rủi ro
            tiến độ”.
          </Banner>
        ) : (
          <Banner tone="danger" title="Chưa tải được dữ liệu nhóm">
            {context.error}
          </Banner>
        ))}
      {context.data && (
        <>
          <div className="pd-row">
            <Chip tone={context.data.isLeader ? "success" : "neutral"}>
              {context.data.isLeader ? "Bạn là trưởng nhóm" : "Thành viên"}
            </Chip>
            {context.data.level && <Chip tone="info">{context.data.level}</Chip>}
            {context.data.status !== "Active" && <Chip tone="warning">Nhóm chưa hoạt động</Chip>}
            {context.data.transcriptTodos && (
              <Chip tone="info">{context.data.transcriptTodos.items.length} việc cần làm từ phỏng vấn chuyên gia</Chip>
            )}
          </div>
          <SegmentedTabs
            navigation
            label="Chức năng điều phối"
            value={tab}
            onChange={setTab}
            options={[
              { value: "compose", label: "Soạn bình chọn" },
              { value: "assign", label: "Giao việc từ bình chọn" },
              { value: "checklist", label: "Checklist theo mốc" },
            ]}
          />
          {tab === "compose" && <ComposeTab context={context.data} groupId={groupId} modelReady={modelReady} />}
          {tab === "assign" && (
            <AssignTab context={context.data} groupId={groupId} modelReady={modelReady} initialPoll={initialPoll} />
          )}
          {tab === "checklist" && (
            <ChecklistTab context={context.data} modelReady={modelReady} initialTask={initialTask} />
          )}
        </>
      )}
    </div>
  );
}
