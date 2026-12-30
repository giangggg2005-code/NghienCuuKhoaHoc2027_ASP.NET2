export type CompanionRole = "student" | "lecturer" | "expert" | "admin";
export type CompanionReactionKind = "greeting" | "success" | "headpat";
export interface CompanionReaction { id: number; kind: CompanionReactionKind; }
export interface CompanionSpeech { id: number; kind: "greeting" | "success" | "unread" | "hint" | "headpat"; title: string; text: string; until: number; }
export const COMPANION_SLEEP_MS = 180000;
export const COMPANION_GREETING_MS = 5000;
export const COMPANION_CLICK_MS = 320;

export function companionGreeting(name: string, role: CompanionRole, hour: number) {
  const displayName = name.trim().slice(0, 80) || "bạn";
  const late = hour >= 22 || hour < 5;
  const title = late ? `Chào ${displayName}, đã khuya rồi!`
    : hour < 12 ? `Chào buổi sáng, ${displayName}!`
    : hour < 18 ? `Chào buổi chiều, ${displayName}!` : `Chào buổi tối, ${displayName}!`;
  const text = {
    student: "Chúc bạn học tập hiệu quả và có thêm ý tưởng hay cho Project Design.",
    lecturer: "Chúc thầy/cô một buổi hướng dẫn và theo dõi các nhóm thuận lợi.",
    expert: "Chúc bạn có một buổi trao đổi và góp ý dự án hữu ích.",
    admin: "Chúc bạn một buổi quản lý và vận hành hệ thống thuận lợi.",
  }[role];
  return { title, text: late ? text + " Nếu làm việc muộn, bạn nhớ nghỉ ngơi nhé." : text };
}

export function companionRouteHint(path: string) {
  path = path.split("?")[0];
  if (/lich|nhiem-vu/.test(path)) return "Bạn có thể kiểm tra lịch, hạn nộp và việc cần làm tại đây.";
  if (/bao-cao|ho-so-du-an|bai-nop/.test(path)) return "Kiểm tra đúng nhóm, mốc và phiên bản trước khi nộp hoặc xem báo cáo nhé.";
  if (/de-tai/.test(path)) return "Bạn có thể xem mục tiêu, phạm vi và trạng thái đề tài tại đây.";
  if (/nhom/.test(path)) return "Tên nhóm và danh sách thành viên giúp bạn kiểm tra đúng không gian cộng tác.";
  if (/khao-sat/.test(path)) return "Hãy xem phạm vi và thời hạn của khảo sát trước khi thao tác nhé.";
  if (/quan-tri|tai-khoan|ghi-danh/.test(path)) return "Kiểm tra tài khoản, vai trò và phạm vi trước khi xác nhận thay đổi nhé.";
  if (/tro-ly-ai/.test(path)) return "Bạn có thể tiếp tục cùng hội thoại AI từ nhân vật hoặc trang này.";
  return "Mình ở đây khi bạn cần. Bấm một lần để mở trợ lý; chạm nhanh ba lần để xoa đầu cáo.";
}

export function claimCompanionGreeting(userId: string, storage: Pick<Storage, "getItem" | "setItem">) {
  const key = "pd.ai.greeted." + userId;
  if (storage.getItem(key)) return false;
  storage.setItem(key, "1");
  return true;
}
