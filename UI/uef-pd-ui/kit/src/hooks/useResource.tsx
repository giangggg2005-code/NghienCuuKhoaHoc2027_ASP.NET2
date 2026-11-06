import { useCallback, useEffect, useState, type ReactNode } from "react";
import { ApiError } from "../adapters";
import { ErrorState, Skeleton } from "../ui";

type State<T> = { status: "loading" } | { status: "error"; error: ApiError } | { status: "ready"; data: T };

/** Tải dữ liệu qua adapter với trạng thái loading / error / ready và hàm tải lại. */
export function useResource<T>(load: () => Promise<T>) {
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    load()
      .then((data) => alive && setState({ status: "ready", data }))
      .catch((e: unknown) => {
        if (!alive) return;
        const error = e instanceof ApiError ? e : new ApiError("server", 500, "Lỗi không xác định");
        setState({ status: "error", error });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  return { state, reload };
}

/** Hiển thị khung tải / lỗi chuẩn, chỉ render children khi có dữ liệu. */
export function Resource<T>({ load, children, skeletonLines = 4 }: { load: () => Promise<T>; children: (data: T, reload: () => void) => ReactNode; skeletonLines?: number }) {
  const { state, reload } = useResource(load);
  if (state.status === "loading") return <Skeleton lines={skeletonLines} />;
  if (state.status === "error") return <ErrorState kind={state.error.kind} requestId={state.error.requestId} onAction={reload} />;
  return <>{children(state.data, reload)}</>;
}
