/**
 * Hieu ung dong dung chung: dem so lien, hien thi theo thu tu va cham hoien.
 * Moi chuyen dong deu ton trong "prefers-reduced-motion" (khong co chuyen dong
 * khi nguoi dung yeu cau giam chuyen dong).
 */
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import {
  countUpValue,
  countdownText,
  formatCount,
  prefersReducedMotion,
  shouldAnimate,
  splitDuration,
} from "./motion-utils";

/** Theo doi trang thai "uong dung giam chuyen dong" cua trinh duyet. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * Dem so tu `from` len `to` bang requestAnimationFrame.
 * Tra ve gia tri hien thi (da lam tron theo locale) va bo qua chuyen dong
 * khi nguoi dung yeu cau giam chuyen dong.
 */
export function useCountUp(
  to: number,
  options: { duration?: number; from?: number; enabled?: boolean } = {},
): number {
  const { duration = 900, from = 0, enabled = true } = options,
    reduced = usePrefersReducedMotion(),
    [value, setValue] = useState(() =>
      shouldAnimate(reduced, duration) ? from : to,
    );
  const frame = useRef<number | null>(null);
  useEffect(() => {
    if (!Number.isFinite(to)) return;
    if (!enabled || !shouldAnimate(reduced, duration)) {
      setValue(to);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      setValue(countUpValue(from, to, progress));
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [to, from, duration, enabled, reduced]);
  return value;
}

/** Hien thi mot con so dem dong, co phan giai tach le cho so phan. */
export function CountUp({
  value,
  duration = 900,
  suffix = "",
  locale = "vi-VN",
}: {
  value: number;
  duration?: number;
  suffix?: string;
  locale?: string;
}) {
  const current = useCountUp(value, { duration });
  return (
    <>
      {formatCount(current, locale)}
      {suffix}
    </>
  );
}

/**
 * Lop chan: hien thi noi dung khi cua so nhin thay (IntersectionObserver).
 * Neu trinh duyet khong ho tro, noi dung van hien thi ngay.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
  as: As = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "section" | "li" | "article";
}) {
  const ref = useRef<HTMLElement | null>(null),
    [shown, setShown] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) {
      setShown(true);
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            setShown(true);
            observer.disconnect();
          }
      },
      { threshold: 0.08 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <As
      ref={ref as never}
      className={"pd-reveal" + (shown ? " pd-reveal--in" : "") + (className ? " " + className : "")}
      style={{ ["--pd-reveal-delay" as string]: delay + "ms" }}
    >
      {children}
    </As>
  );
}

/** Danh sach cac phan tu hien thi lech nhau theo thu tu (stagger). */
export function Stagger({
  children,
  step = 60,
  base = 0,
  className = "",
}: {
  children: ReactNode[];
  step?: number;
  base?: number;
  className?: string;
}) {
  return (
    <div className={"pd-stagger" + (className ? " " + className : "")}>
      {children.map((child, index) => (
        <Reveal key={index} delay={base + index * step}>
          {child}
        </Reveal>
      ))}
    </div>
  );
}

/** Phan tach thoi gian con lai thanh ngay / gio / phut. */
export { splitDuration } from "./motion-utils";

/**
 * Dem nguoc den han cua mot moc thoi gian. Tu kiem tra lai moi giay,
 * dung lai do khi tab an de khong ton thoi gian ngam.
 * Khong hien so lieu gia: chi lay tu moc thoi gian da co san.
 */
export function useCountdown(target: string | null | undefined) {
  const deadline = target ? new Date(target).getTime() : NaN,
    valid = Number.isFinite(deadline),
    [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!valid) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    const onVisible = () => setNow(Date.now());
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [valid]);
  if (!valid) return null;
  const diff = deadline - now;
  return {
    expired: diff <= 0,
    ...splitDuration(Math.abs(diff)),
  };
}

/**
 * Dong ho dem nguoc den han. Dung cho han nop bai va han phan hoi
 * (lay y tuong dong ho dem nguoc cua duan Shopping).
 */
export function Countdown({
  dueAt,
  prefix = "Còn",
  compact = false,
}: {
  dueAt: string | null | undefined;
  prefix?: string;
  compact?: boolean;
}) {
  const state = useCountdown(dueAt);
  if (!state) return null;
  const text = countdownText(state, { prefix, compact, expired: state.expired });
  return (
    <span
      className={"pd-countdown" + (state.expired ? " pd-countdown--late" : "")}
    >
      {text}
    </span>
  );
}

/** Hop chuyen dong dung chung cho phan tu, dung khi need dieu khien truc tiep. */
export function MotionStyle({
  children,
  style,
}: {
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div className="pd-motion" style={style}>
      {children}
    </div>
  );
}
