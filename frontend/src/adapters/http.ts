/**
 * HTTP adapter — khung kết nối backend Node.js/Express. Endpoint dưới đây là PROPOSED,
 * phải đối chiếu docs/13_api_and_interface_contracts.md và code backend trước khi dùng.
 * Không log token, storage key hay stack trace. Lỗi được chuẩn hóa thành ApiError.
 */
import { ApiError, errorKindFromStatus, type DataAdapter, type MutationResult } from "./types";

async function request<T>(base: string, path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      ...init
    });
  } catch {
    throw new ApiError("network", 0, "Không kết nối được máy chủ.");
  }
  if (!res.ok) {
    let message = "Yêu cầu không thành công.";
    let requestId: string | undefined;
    try {
      const body = (await res.json()) as { message?: string; request_id?: string };
      if (body.message) message = body.message;
      requestId = body.request_id;
    } catch {
      /* body không phải JSON — giữ thông điệp chung */
    }
    throw new ApiError(errorKindFromStatus(res.status), res.status, message, requestId);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

const post = (base: string, path: string, body: unknown): Promise<MutationResult> =>
  request<unknown>(base, path, { method: "POST", body: JSON.stringify(body) }).then(() => ({ ok: true as const, mock: false }));

export function createHttpAdapter(base = "/api/v1"): DataAdapter {
  return {
    isDemo: false,
    today: () => new Date().toISOString().slice(0, 10),
    getViewer: () => request(base, "/me"),
    getStudentDashboard: () => request(base, "/me/dashboard"),
    getLecturerDashboard: () => request(base, "/lecturer/dashboard"),
    getAdminDashboard: () => request(base, "/admin/dashboard"),
    getGroupWorkspace: () => request(base, "/me/group"),
    submitRegistration: (i) => post(base, `/groups/${i.groupId}/registration`, { topic_id: i.topicId }),
    requestTopicChange: (i) => post(base, `/groups/${i.groupId}/topic-change-requests`, { topic_id: i.topicId, reason: i.reason }),
    getPlan: () => request(base, "/me/group/plan"),
    getTasks: () => request(base, "/me/group/tasks"),
    transitionTask: (i) => post(base, `/tasks/${i.taskId}/transitions`, { to: i.to, reason: i.reason }),
    getReports: () => request(base, "/me/group/reports"),
    getEvidence: () => request(base, "/me/group/evidence"),
    submitReport: (i) => post(base, `/reports/${i.reportId}/versions`, { version: i.version, content: i.content, evidence_ids: i.evidenceIds }),
    getSurvey: () => request(base, "/me/surveys/current"),
    submitSurvey: (i) => post(base, `/surveys/${i.surveyId}/responses`, { answers: i.answers }),
    getReviewQueue: () => request(base, "/lecturer/review-queue"),
    decideRegistration: (i) => post(base, `/groups/${i.groupId}/registration/decision`, { decision: i.decision, comment: i.comment }),
    decideTopicChange: (i) => post(base, `/groups/${i.groupId}/topic-change-requests/decision`, { decision: i.decision, comment: i.comment }),
    getEvaluation: () => request(base, "/evaluator/assignments"),
    submitEvaluation: (i) => post(base, `/evaluations/${i.groupId}`, { levels: i.levels, comments: i.comments }),
    getResults: () => request(base, "/lecturer/results"),
    setResultStatus: (i) => post(base, `/results/${i.groupId}/transitions`, { to: i.to, reason: i.reason })
  };
}
