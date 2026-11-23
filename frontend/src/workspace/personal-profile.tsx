import { PersonalSecurity } from "./account-security";
import { useRef, useState } from "react";
import {
  api,
  fileUrl,
  upload,
  type PersonalProfileRecord,
} from "../adapters/platform";
import { Avatar, Banner, Button, Card, Chip, Icon, PageHeader } from "../ui";
import { ActionForm, Field, Load, text, useData } from "./shared";
import { Input, Area } from "./academic-fields";
const roleNames: Record<string, string> = {
  student: "Sinh viên",
  lecturer: "Giảng viên",
  expert: "Chuyên gia",
  admin: "Quản trị viên",
};
export function PersonalProfile() {
  const state = useData<PersonalProfileRecord>("/auth/profile");
  const [saved, setSaved] = useState(false);
  return (
    <>
      <PageHeader
        title="Hồ sơ cá nhân"
        subtitle="Quản lý thông tin cá nhân, học tập và liên hệ của bạn."
      />
      {saved && (
        <Banner tone="success" title="Đã cập nhật hồ sơ">
          Thông tin mới đã được lưu.
        </Banner>
      )}
      <Load state={state}>
        {(d) => (
          <ProfileEditor
            key={d.version}
            profile={d}
            onSave={(next) => {
              state.replaceData(next);
              setSaved(true);
              window.dispatchEvent(new Event("profile:updated"));
            }}
          />
        )}
      </Load>
      <section id="bao-mat-tai-khoan">
        <PersonalSecurity />
      </section>
    </>
  );
}
function ProfileEditor({
  profile: d,
  onSave,
}: {
  profile: PersonalProfileRecord;
  onSave: (d: PersonalProfileRecord) => void;
}) {
  const photoInput = useRef<HTMLInputElement>(null);
  const [avatarId, setAvatarId] = useState(d.avatarId);
  const [uploading, setUploading] = useState(false),
    [error, setError] = useState("");
  return (
    <div className="profile-layout">
      <aside className="profile-summary" aria-label="Ảnh và tài khoản">
        <Card>
          <Avatar
            initials={d.initials}
            size={112}
            label={d.name}
            src={avatarId ? fileUrl(avatarId, true) : undefined}
          />
          <div>
            <h2>{d.name}</h2>
            <span className="profile-email">{d.email}</span>
          </div>
          <div className="profile-role-chips">
            {d.roles.map((r) => (
              <Chip key={r} tone="info">
                {roleNames[r] ?? r}
              </Chip>
            ))}
          </div>
          <Button
            variant="secondary"
            icon="upload"
            disabled={uploading}
            onClick={() => photoInput.current?.click()}
          >
            Thay ảnh đại diện
          </Button>
          <Field
            label="Chọn ảnh đại diện"
            hint="Ảnh PNG hoặc JPEG, tối đa 5 MB."
          >
            <input
              ref={photoInput}
              className="profile-file-input"
              aria-label="Chọn ảnh đại diện"
              type="file"
              accept="image/png,image/jpeg"
              disabled={uploading}
              onChange={async (e) => {
                const input = e.currentTarget,
                  f = input.files?.[0];
                if (!f) return;
                setError("");
                if (
                  !["image/png", "image/jpeg"].includes(f.type) ||
                  f.size > 5000000
                ) {
                  setError("Chọn ảnh PNG/JPEG không quá 5 MB.");
                  input.value = "";
                  return;
                }
                setUploading(true);
                try {
                  const result = await upload(f);
                  setAvatarId(result.id);
                } catch (err) {
                  setError((err as Error).message);
                } finally {
                  setUploading(false);
                  input.value = "";
                }
              }}
            />
          </Field>
          {uploading && <p role="status">Đang tải và quét ảnh…</p>}
          {error && (
            <p role="alert" className="live-error">
              {error}
            </p>
          )}
          {avatarId && (
            <Button
              variant="ghost"
              size="sm"
              icon="x"
              onClick={() => setAvatarId(null)}
            >
              Gỡ ảnh đại diện
            </Button>
          )}
          {avatarId !== d.avatarId && (
            <p className="profile-note">Bấm Lưu hồ sơ để áp dụng ảnh mới.</p>
          )}
          <p className="profile-note">
            Email đăng nhập và quyền tài khoản được quản lý riêng. Thông tin
            liên hệ chỉ hiển thị trong hồ sơ của bạn.
          </p>
        </Card>
      </aside>
      <ActionForm
        className="profile-form"
        submit="Lưu hồ sơ"
        successMessage="Đã lưu hồ sơ."
        disabled={uploading}
        onSubmit={async (f) => {
          const payload = {
            name: text(f, "name"),
            phone: text(f, "phone"),
            birthDate: text(f, "birthDate") || null,
            gender: text(f, "gender"),
            institutionCode: text(f, "institutionCode"),
            faculty: text(f, "faculty"),
            major: text(f, "major"),
            cohort: text(f, "cohort"),
            className: text(f, "className"),
            organization: text(f, "organization"),
            jobTitle: text(f, "jobTitle"),
            contactAddress: text(f, "contactAddress"),
            biography: text(f, "biography"),
            avatarId: avatarId ?? null,
            version: d.version,
          };
          onSave(
            await api<PersonalProfileRecord>("/auth/profile", "PATCH", payload),
          );
        }}
      >
        <Card title="Thông tin cơ bản" meta="Họ tên và thông tin cá nhân">
          <div className="live-grid">
            <Field label="Họ và tên">
              <input
                aria-label="Họ và tên"
                name="name"
                required
                minLength={2}
                maxLength={120}
                defaultValue={d.name}
                autoComplete="name"
              />
            </Field>
            <Field label="Số điện thoại">
              <input
                aria-label="Số điện thoại"
                name="phone"
                type="tel"
                maxLength={32}
                defaultValue={d.phone}
                autoComplete="tel"
              />
            </Field>
            <Field label="Ngày sinh">
              <input
                aria-label="Ngày sinh"
                type="date"
                name="birthDate"
                min="1900-01-01"
                max={new Date().toLocaleDateString("en-CA")}
                defaultValue={d.birthDate ?? ""}
                autoComplete="bday"
              />
            </Field>
            <Field label="Giới tính">
              <select
                aria-label="Giới tính"
                name="gender"
                defaultValue={d.gender}
              >
                <option value="Unspecified">Không chia sẻ</option>
                <option value="Male">Nam</option>
                <option value="Female">Nữ</option>
                <option value="Other">Khác</option>
              </select>
            </Field>
          </div>
        </Card>
        <Card
          title="Học tập & công tác"
          meta="Các thông tin phù hợp với vai trò của bạn"
        >
          <div className="live-grid">
            <Input
              name="institutionCode"
              label="Mã sinh viên / nhân sự"
              initial={d.institutionCode}
            />
            <Input
              name="faculty"
              label="Khoa / phòng ban"
              initial={d.faculty}
            />
            <Input name="major" label="Ngành / chuyên môn" initial={d.major} />
            <Input name="className" label="Lớp" initial={d.className} />
            <Input name="cohort" label="Niên khóa" initial={d.cohort} />
            <Input
              name="organization"
              label="Trường / đơn vị công tác"
              initial={d.organization}
            />
            <Input
              name="jobTitle"
              label="Chức danh / công việc"
              initial={d.jobTitle}
            />
          </div>
        </Card>
        <Card title="Liên hệ & giới thiệu">
          <Input
            name="contactAddress"
            label="Địa chỉ liên hệ"
            initial={d.contactAddress}
          />
          <Area
            name="biography"
            label="Giới thiệu bản thân"
            initial={d.biography}
          />
        </Card>
        <div className="profile-save-note">
          <Icon name="shieldCheck" size={19} />
          <span>Kiểm tra thông tin rồi bấm Lưu hồ sơ để cập nhật.</span>
        </div>
      </ActionForm>
    </div>
  );
}
