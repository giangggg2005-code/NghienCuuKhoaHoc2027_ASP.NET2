import { useEffect, useState } from "react";

/**
 * Theo dõi trạng thái kết nối mạng của trình duyệt.
 *
 * Dùng để hiện cảnh báo "Mất kết nối" thay vì để lỗi tải dữ liệu hiện
 * chung chung. Không gửi đi dữ liệu nào ra ngoài.
 */
export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine !== false,
  );
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);
  return online;
}
