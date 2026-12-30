import { useRef, useState } from "react";
import teamTable800 from "../assets/studio/team-table-800.webp";
import teamTable1600 from "../assets/studio/team-table-1600.webp";
import brainstorm800 from "../assets/studio/brainstorm-800.webp";
import brainstorm1600 from "../assets/studio/brainstorm-1600.webp";
import discussion800 from "../assets/studio/discussion-800.webp";
import discussion1600 from "../assets/studio/discussion-1600.webp";

const IMAGES = {
  team: {
    small: teamTable800,
    large: teamTable1600,
    alt: "Sinh viên làm việc nhóm quanh bàn học cùng giảng viên trong lớp học",
  },
  brainstorm: {
    small: brainstorm800,
    large: brainstorm1600,
    alt: "Nhóm sinh viên trao đổi ý tưởng và cùng ghi chép trong buổi làm việc nhóm",
  },
  discussion: {
    small: discussion800,
    large: discussion1600,
    alt: "Ba sinh viên đang thảo luận trực tiếp trong buổi làm việc nhóm",
  },
} as const;

/**
 * Trang đăng nhập có lớp phủ/thẻ chú thích và parallax cục bộ theo con trỏ.
 * Ảnh tổng quan là ảnh tĩnh, không có nhãn nổi để dành trọng tâm cho số liệu.
 * Ảnh chỉ minh hoạ hoạt động học thuật, không gán danh tính người trong ảnh.
 */
export function StudioPhoto({
  image,
  variant = "login",
  caption,
  loading = "lazy",
}: {
  image: keyof typeof IMAGES;
  variant?: "login" | "overview" | "auth";
  caption: string;
  loading?: "eager" | "lazy";
}) {
  const [failed, setFailed] = useState(false);
  const frameRef = useRef(0);
  const data = IMAGES[image];
  // Parallax cục bộ bằng CSS custom properties + rAF, không setState khi di chuột.
  const onPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    const el = event.currentTarget;
    const x = event.clientX;
    const y = event.clientY;
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const nx = ((x - box.left) / box.width) * 2 - 1;
      const ny = ((y - box.top) / box.height) * 2 - 1;
      el.style.setProperty("--pd-depth-x", nx.toFixed(3));
      el.style.setProperty("--pd-depth-y", ny.toFixed(3));
    });
  };
  const onPointerLeave = (event: React.PointerEvent<HTMLElement>) => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    event.currentTarget.style.removeProperty("--pd-depth-x");
    event.currentTarget.style.removeProperty("--pd-depth-y");
  };
  return (
    <figure
      className={`studio-photo studio-photo--${variant}`}
      data-depth={variant === "login" ? "" : undefined}
      aria-label={caption}
      onPointerMove={variant === "login" ? onPointerMove : undefined}
      onPointerLeave={variant === "login" ? onPointerLeave : undefined}
    >
      {!failed && (
        <img
          className="studio-photo__img"
          data-depth-layer="back"
          src={data.small}
          srcSet={`${data.small} 800w, ${data.large} 1600w`}
          sizes={
            variant === "login"
              ? "(max-width: 760px) 100vw, 420px"
              : variant === "auth" ? "(max-width: 760px) 100vw, 480px" : "(max-width: 760px) 100vw, 300px"
          }
          alt={data.alt}
          width={800}
          height={598}
          loading={loading}
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      {variant === "login" && <>
      <span className="studio-photo__scrim" data-depth-layer="mid" aria-hidden="true" />
      <span className="studio-photo__chip studio-photo__chip--poster" data-depth-layer="front" aria-hidden="true">
        <i />
        <b>Ý tưởng dự án</b>
      </span>
      <span className="studio-photo__chip studio-photo__chip--note" data-depth-layer="front" aria-hidden="true">
        <i />
        <b>Ghi chú nhóm</b>
      </span>
      </>}
      <figcaption className={variant === "login" ? "studio-photo__badge" : "pd-sr-only"} data-depth-layer={variant === "login" ? "front" : undefined}>
        {caption}
      </figcaption>
    </figure>
  );
}
