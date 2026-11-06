import { createHttpAdapter } from "./http";
import { mockAdapter } from "./mock";
import type { DataAdapter } from "./types";

/**
 * Chọn nguồn dữ liệu: VITE_DATA_SOURCE=http để dùng backend thật, mặc định là mock (dữ liệu demo).
 * Màn hình chỉ import `adapter` từ đây — không import mock trực tiếp.
 */
export const adapter: DataAdapter =
  import.meta.env.VITE_DATA_SOURCE === "http" ? createHttpAdapter(import.meta.env.VITE_API_BASE ?? "/api/v1") : mockAdapter;

export { ApiError, type DataAdapter, type MutationResult } from "./types";
