import "../styles/workspace.css";
import "../styles/workspace-modules.css";
import {
  PRIVACY_SECTIONS,
  PRIVACY_TITLE,
  PRIVACY_VERSION,
} from "../../../shared/privacy-policy.js";
import { Link } from "react-router-dom";
import { Card, PageHeader, LinkButton } from "../ui";
export function PrivacyPage() {
  return (
    <main className="privacy-page live-stack">
      <PageHeader
        title={PRIVACY_TITLE}
        subtitle={"Project Design UEF · Phiên bản " + PRIVACY_VERSION}
        actions={
          <LinkButton to="/lam-viec" variant="secondary">
            Về hệ thống
          </LinkButton>
        }
      />
      <Card title="Nội dung chính">
        <nav aria-label="Mục lục chính sách" className="privacy-toc">
          {PRIVACY_SECTIONS.map((s) => (
            <a key={s.id} href={"#" + s.id}>
              {s.title}
            </a>
          ))}
        </nav>
      </Card>
      {PRIVACY_SECTIONS.map((s) => (
        <section id={s.id} key={s.id} className="privacy-section">
          <Card title={s.title}>
            {s.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </Card>
        </section>
      ))}
      <p className="section-note">
        Căn cứ tham khảo:{" "}
        <a
          href="https://vanban.chinhphu.vn/?pageid=27160&docid=214590"
          target="_blank"
          rel="noreferrer"
        >
          Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15
        </a>
        . Phạm vi vận hành chính thức cần được đơn vị phụ trách xác định.{" "}
        <Link to="/lam-viec">Về hệ thống</Link>.
      </p>
    </main>
  );
}
