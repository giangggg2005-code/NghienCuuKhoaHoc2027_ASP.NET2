import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { prefersReducedMotion } from "./motion-utils";

/**
 * Nút "lên đầu trang" xuất hiện sau khi cuộn (ý tưởng từ dự án Shopping).
 * Chỉ hiện khi nội dung thực sự cuộn được, không che nội dung quan trọng.
 */
export function BackToTop({ offset = 420 }: { offset?: number }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > offset);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [offset]);
  if (!visible) return null;
  return (
    <button
      type="button"
      className="pd-back-to-top"
      aria-label="Về đầu trang"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        })
      }
    >
      <Icon name="arrowUp" size={18} />
    </button>
  );
}
