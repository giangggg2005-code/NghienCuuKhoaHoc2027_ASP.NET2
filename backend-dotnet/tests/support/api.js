// Các hàm mà kiểm thử tích hợp gọi trực tiếp, chạy bằng bản .NET qua cầu kiểm thử.
// Tham số db/tx của Node bị bỏ qua: máy chủ .NET dùng kết nối và transaction của chính nó
// (mỗi lời gọi notify trong kiểm thử là thao tác duy nhất trong transaction của nó).
import { invoke } from "./bridge.js";

// Công việc định kỳ và thông báo
export const expireDue = (_db, onPollClosed) => invoke("expireDue", onPollClosed ? [onPollClosed] : []);
export const dueChatReminders = (_db) => invoke("dueChatReminders", []);
export const notifyProgressAlerts = (_db, options = {}) => invoke("notifyProgressAlerts", [options]);
export const academicDue = (_db) => invoke("academicDue", []);
export const notify = (_db, _tx, userId, kind, title, path, roleHint) =>
  invoke("notify", [userId, kind, title, path, roleHint]);
export const getUser = (_db, id) => invoke("getUser", [id]);

// Tệp và thư
export const attachmentAccess = (_db, user, id) => invoke("attachmentAccess", [user, id]);
export const claimNextEmail = (isolated) => invoke("claimNextEmail", [isolated]);
export const deliverClaimedEmail = (_db, next, config, client) =>
  invoke("deliverClaimedEmail", [next, config, client]);
export const resolveMailConfig = (_db, fallback) =>
  invoke("resolveMailConfig", fallback === undefined ? [] : [fallback]);
export const openMailPassword = (value, secret) => invoke("openMailPassword", [value, secret]);

// Tài khoản và mật khẩu
export const hashPassword = (password) => invoke("hashPassword", [password]);
export const verifyPassword = (password, encoded) => invoke("verifyPassword", [password, encoded]);
export const requestRecovery = (_db, email, secret, options = {}) =>
  invoke("requestRecovery", [email, secret, options]);
export const notificationUrl = (_db, userId, path, kind = "", _tx, roles, roleHint) =>
  invoke("notificationUrl", [userId, path, kind, roles, roleHint]);
export const openRecovery = (value, secret) => invoke("openRecovery", [value, secret]);
export const passwordInput = { parse: (value) => invoke("passwordInput", [value]) };

// Học vụ, khảo sát, nhóm, lịch
export const decimal = (value) => invoke("decimal", [value]);
export const decimalText = (value) => invoke("decimalText", [value]);
export const rubricScore = (criteria, scores) => invoke("rubricScore", [criteria, scores]);
export const normalizeAnswers = (questions, answers) => invoke("normalizeAnswers", [questions, answers]);
export const endOfLocalDay = (now, timeZone) => invoke("endOfLocalDay", [now, timeZone]);
export const defaults = (_type) => invoke("groupDefaults", []);

// Dữ liệu mẫu (CLI demo:seed / demo:accounts của .NET)
export const seedDemo = (_db, options) => invoke("seedDemo", [options]);
export const importStandardAccounts = (_db, options) => invoke("importStandardAccounts", [options]);
export const standardAccounts = () => invoke("standardAccounts", []);
export const buildDemoData = (now, namespace) => invoke("buildDemoData", [now, namespace]);
export const demoId = (key, namespace) => invoke("demoId", namespace === undefined ? [key] : [key, namespace]);
