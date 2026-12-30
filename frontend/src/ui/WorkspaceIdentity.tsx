import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "./Icon";
import institutionalMark from "../assets/institutional-mark.png";

/** Hình nhận diện trường UEF (ảnh do chủ dự án cung cấp), đặt tại frontend/src/assets/institutional-mark.png. */
export function UniversityLogo({ height = 38 }: { height?: number }) {
  return (
    <img
      className="pd-university-logo"
      src={institutionalMark}
      alt="UEF — Đại học Kinh tế Tài chính"
      height={height}
      style={{ height }}
    />
  );
}

export function HeaderClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return <time className="pd-header-clock" dateTime={now.toISOString()} title="Giờ Việt Nam · UTC+7">
    <Icon name="clock" size={16} />
    <span><strong>{now.toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</strong>
    <small>{now.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" })}</small></span>
  </time>;
}

export function WorkspaceFooter() {
  return <footer className="pd-workspace-footer">
    <div><strong>Project Design <span>x UEF</span></strong><p>Kết nối ý tưởng · Đồng hành cùng dự án</p></div>
    <nav aria-label="Thông tin hệ thống">
      <a href="https://www.uef.edu.vn/" target="_blank" rel="noreferrer"><span>Website UEF</span><Icon name="arrowRight" size={14} /></a>
      <Link to="/chinh-sach-bao-mat">Chính sách bảo mật</Link>
    </nav>
    <small>© {new Date().getFullYear()} Project Design · Hỗ trợ quản lý và đánh giá dự án học tập</small>
  </footer>;
}
