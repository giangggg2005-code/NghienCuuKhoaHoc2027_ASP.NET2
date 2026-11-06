import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { adapter, ApiError } from "../adapters";
import type { Viewer } from "../domain/types";

export type ViewerState =
  | { status: "loading"; viewer: null; error: null }
  | { status: "ready"; viewer: Viewer; error: null }
  | { status: "error"; viewer: null; error: ApiError };

const LOADING: ViewerState = { status: "loading", viewer: null, error: null };
const requests = new Map<string, Promise<Viewer>>();

/** Persona theo URL chỉ áp dụng cho dữ liệu demo; HTTP luôn lấy quyền từ /me. */
function viewerKey(pathname: string): string {
  if (!adapter.isDemo) return "authenticated";
  if (pathname.startsWith("/quan-tri")) return "demo:admin";
  if (pathname.startsWith("/giang-vien") || pathname.startsWith("/cham")) return "demo:lecturer";
  return "demo:student";
}

function getViewer(key: string): Promise<Viewer> {
  const cached = requests.get(key);
  if (cached) return cached;
  const request = adapter.getViewer().catch((error: unknown) => {
    requests.delete(key);
    throw error;
  });
  requests.set(key, request);
  return request;
}

/** Trạng thái đầy đủ cho route guard, không nhầm lỗi xác thực với đang tải. */
export function useViewerState(): ViewerState {
  const { pathname } = useLocation();
  const key = viewerKey(pathname);
  const [snapshot, setSnapshot] = useState<{ key: string; state: ViewerState }>({ key, state: LOADING });

  useEffect(() => {
    let alive = true;
    getViewer(key)
      .then((viewer) => {
        if (alive) setSnapshot({ key, state: { status: "ready", viewer, error: null } });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const safeError = error instanceof ApiError ? error : new ApiError("server", 500, "Không tải được người dùng.");
        setSnapshot({ key, state: { status: "error", viewer: null, error: safeError } });
      });
    return () => {
      alive = false;
    };
  }, [key]);

  return snapshot.key === key ? snapshot.state : LOADING;
}

/** API đơn giản cho màn hình; đổi khu vực demo không giữ nhầm persona cũ. */
export function useViewer(): Viewer | null {
  return useViewerState().viewer;
}
