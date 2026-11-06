/** Bộ trạng thái dùng chung: đang tải, trống, thành công, và các lỗi 401/403/404/409/500. */
import { Banner, Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, type ErrorKind } from "../ui";

const ERRORS: ErrorKind[] = ["forbidden", "conflict", "unauthenticated", "not-found", "server"];

export function StatesGallery() {
  return (
    <main className="pd-content" style={{ margin: "0 auto" }}>
      <PageHeader title="Trạng thái dùng chung" subtitle="Mỗi màn hình chính dùng đúng bộ trạng thái này." />
      <div className="pd-grid" style={{ ["--pd-min" as string]: "280px" }}>
        <Card title="Đang tải">
          <Skeleton lines={3} />
        </Card>
        <Card title="Trống">
          <EmptyState title="Chưa có báo cáo nào" action={<Button>Tạo bản nháp</Button>}>
            Bắt đầu bằng một bản nháp.
          </EmptyState>
        </Card>
        <Card title="Thành công">
          <Banner tone="success" title="Đã gửi đăng ký">Đang chờ giảng viên duyệt.</Banner>
        </Card>
        {ERRORS.map((k) => (
          <Card key={k}>
            <ErrorState kind={k} requestId={k === "forbidden" || k === "server" ? "req-demo-7f3a" : undefined} onAction={() => undefined} />
          </Card>
        ))}
      </div>
    </main>
  );
}
