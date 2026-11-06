import type { Tone } from "../domain/status";

export function Avatar({ initials, tone = "info", size = 38, label }: { initials: string; tone?: Tone; size?: number; label?: string }) {
  return (
    <span
      className={`pd-avatar pd-tone-${tone}`}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.32) }}
      title={label}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
    >
      {initials}
    </span>
  );
}

export function AvatarStack({ people, size = 44 }: { people: { initials: string; name: string; tone?: Tone }[]; size?: number }) {
  return (
    <div className="pd-avatar-stack" role="group" aria-label={`${people.length} thành viên`}>
      {people.map((p) => (
        <Avatar key={p.name} initials={p.initials} tone={p.tone} size={size} label={p.name} />
      ))}
    </div>
  );
}
