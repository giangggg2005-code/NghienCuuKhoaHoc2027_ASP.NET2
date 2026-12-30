import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { query, type MyTask } from "../adapters/platform";
import { Button, Card, SegmentedTabs } from "../ui";
import { Empty, Field, Load, State, useData, when } from "./shared";
import {
  addDays,
  calendarDays,
  calendarRange,
  dateKey,
  buildCalendarTimeline,
  calendarPosition,
  EVENT_HEIGHT,
  HOUR_HEIGHT,
  layoutDay,
} from "./task-calendar-utils";
import "../styles/task-calendar.css";

const weekday = new Intl.DateTimeFormat("vi-VN", { weekday: "long" });
const shortDate = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const time = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function TaskCalendar({ now }: { now: Date }) {
  const [selected, setSelected] = useState(() => addDays(new Date(), 0));
  const [compact, setCompact] = useState(true);
  const [view, setView] = useState<"week" | "day">("week");
  const [expanded, setExpanded] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);
  const compactBeforeExpand = useRef(true);
  const days = calendarDays(selected, view);
  const range = calendarRange(selected, view);
  const state = useData<{ items: MyTask[] }>(
    "/my-tasks/calendar" + query(range),
  );
  const closeExpanded = () => {
    setExpanded(false);
    setCompact(compactBeforeExpand.current);
    window.requestAnimationFrame(() => expandButton.current?.focus());
  };
  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => {
      if (
        event.key !== "Escape" ||
        event.defaultPrevented ||
        document.querySelector("dialog[open]")
      )
        return;
      event.preventDefault();
      closeExpanded();
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded]);
  return (
    <Card
      icon="calendar"
      className={
        "task-calendar-card" + (expanded ? " task-calendar-card--expanded" : "")
      }
      title={
        view === "week"
          ? "Lịch nhiệm vụ trong tuần"
          : "Lịch nhiệm vụ trong ngày"
      }
      titleId="task-calendar-title"
      action={
        <div className="task-calendar-actions">
          <Button variant="secondary" icon="refresh" onClick={state.reload}>
            Làm mới lịch
          </Button>
          <Button
            ref={expandButton}
            variant="secondary"
            icon={expanded ? "minimize" : "maximize"}
            aria-pressed={expanded}
            title={
              expanded ? "Thu nhỏ lịch nhiệm vụ" : "Phóng to lịch nhiệm vụ"
            }
            onClick={() => {
              if (expanded) closeExpanded();
              else {
                compactBeforeExpand.current = compact;
                setCompact(true);
                setExpanded(true);
              }
            }}
          >
            {expanded ? "Thu nhỏ" : "Phóng to lịch"}
          </Button>
        </div>
      }
    >
      <div className="task-calendar-toolbar">
        <SegmentedTabs
          label="Chế độ xem lịch"
          value={view}
          onChange={setView}
          options={[
            { value: "week", label: "Tuần" },
            { value: "day", label: "Ngày" },
          ]}
        />
        <div
          className="task-calendar-navigation"
          role="group"
          aria-label="Chuyển thời gian lịch"
        >
          <Button
            variant="secondary"
            onClick={() =>
              setSelected(addDays(selected, view === "week" ? -7 : -1))
            }
          >
            {view === "week" ? "Tuần trước" : "Ngày trước"}
          </Button>
          <Button variant="soft" onClick={() => setSelected(addDays(now, 0))}>
            {view === "week" ? "Tuần này" : "Hôm nay"}
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              setSelected(addDays(selected, view === "week" ? 7 : 1))
            }
          >
            {view === "week" ? "Tuần sau" : "Ngày sau"}
          </Button>
        </div>
        <Field label="Chọn ngày xem lịch">
          <input
            aria-label="Chọn ngày xem lịch"
            type="date"
            value={dateKey(selected)}
            min="1900-01-01"
            max="9998-12-31"
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid)
                setSelected(new Date(e.target.value + "T00:00:00"));
            }}
          />
        </Field>
      </div>
      <div className="task-calendar-caption">
        <Button
          variant="ghost"
          size="sm"
          icon="clock"
          onClick={() => setCompact((v) => !v)}
        >
          {compact ? "Hiện đủ 24 giờ" : "Thu gọn giờ trống"}
        </Button>
        <p className="task-calendar-range" aria-live="polite">
          {view === "week"
            ? shortDate.format(days[0]) + " – " + shortDate.format(days[6])
            : weekday.format(days[0]) + ", " + shortDate.format(days[0])}
        </p>
      </div>
      <Load state={state}>
        {(data) => (
          <CalendarGrid
            key={range.start + view}
            days={days}
            selected={selected}
            compact={compact}
            expanded={expanded}
            items={data.items}
            now={now}
          />
        )}
      </Load>
      <p className="pd-muted pd-small task-calendar-hint">
        Nhiệm vụ nằm tại giờ hạn chót theo múi giờ{" "}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}.{" "}
        {compact
          ? "Các khoảng giờ không có nhiệm vụ đang được thu gọn."
          : "Đang hiển thị đủ 24 giờ."}
      </p>
    </Card>
  );
}

function CalendarGrid({
  days,
  items,
  now,
  selected,
  compact,
  expanded,
}: {
  compact: boolean;
  expanded: boolean;
  selected: Date;
  days: Date[];
  items: MyTask[];
  now: Date;
}) {
  const scroll = useRef<HTMLDivElement>(null);
  const eventHeight = expanded ? 84 : EVENT_HEIGHT;
  const timeline = buildCalendarTimeline(items, days, compact, eventHeight);
  const layouts = days.map((day) =>
    layoutDay(items, day, timeline, eventHeight),
  );
  const selectedKey = dateKey(selected);
  useEffect(() => {
    const node = scroll.current;
    if (!node) return;
    const selectedLayout =
      layouts[days.findIndex((day) => dateKey(day) === selectedKey)];
    const positions = (
      selectedLayout?.events.length
        ? selectedLayout.events
        : layouts.flatMap((d) => d.events)
    ).map((e) => e.top);
    const firstTop =
      selectedKey === dateKey(now)
        ? (now.getHours() + now.getMinutes() / 60) * HOUR_HEIGHT
        : positions.length
          ? Math.min(...positions)
          : 8 * HOUR_HEIGHT;
    node.scrollTop = compact ? 0 : Math.max(0, firstTop - HOUR_HEIGHT);
    const index = days.findIndex((day) => dateKey(day) === selectedKey);
    const columns = Array.from(
      node.querySelectorAll<HTMLElement>(".task-calendar-day"),
    );
    const column = columns[index];
    if (column) {
      const desired = Math.min(
        node.scrollWidth - node.clientWidth,
        Math.max(0, column.offsetLeft - 60),
      );
      const positions = columns
        .map((c) => Math.max(0, c.offsetLeft - 60))
        .filter((x) => x <= desired);
      node.scrollLeft = Math.max(0, ...positions);
    }
  }, [items, selectedKey, compact]);
  return (
    <>
      {!items.length && (
        <Empty icon="calendar" title="Khoảng thời gian trống">
          Không có nhiệm vụ đến hạn trong {days.length === 7 ? "tuần" : "ngày"}{" "}
          này. Chọn Tuần trước/Sau hoặc một ngày khác để xem lịch.
        </Empty>
      )}
      <div
        id="lich-cong-viec"
        className={
          "task-calendar-scroll" +
          (expanded ? " task-calendar-scroll--expanded" : "")
        }
        ref={scroll}
        tabIndex={0}
        role="region"
        aria-labelledby="task-calendar-title"
      >
        <div
          className="task-calendar-grid"
          style={{
            gridTemplateColumns: expanded
              ? "48px repeat(" + days.length + ", minmax(0, 1fr))"
              : "60px " +
                layouts
                  .map(
                    (d) => "minmax(" + d.lanes * 144 + "px, " + d.lanes + "fr)",
                  )
                  .join(" "),
          }}
        >
          <div className="task-calendar-corner">Giờ</div>
          {days.map((day, i) => (
            <div
              key={dateKey(day)}
              className={
                "task-calendar-day-head" +
                (dateKey(day) === dateKey(now) ? " is-today" : "")
              }
              aria-current={dateKey(day) === dateKey(now) ? "date" : undefined}
            >
              <strong>{weekday.format(day)}</strong>
              <span>{shortDate.format(day)}</span>
              <small>
                {dateKey(day) === dateKey(now) ? "Hôm nay · " : ""}
                {layouts[i].events.length} nhiệm vụ
              </small>
            </div>
          ))}
          <div
            className="task-calendar-axis"
            style={{ height: timeline.height }}
          >
            {timeline.bands
              .filter((b) => b.kind !== "padding")
              .map((band, i) => (
                <span
                  key={i}
                  className={
                    band.kind === "gap" ? "task-calendar-axis-gap" : undefined
                  }
                  style={{ top: band.top }}
                  title={
                    band.kind === "gap"
                      ? "Ẩn " + band.hour + ":00–" + band.endHour + ":00"
                      : undefined
                  }
                >
                  {band.kind === "hour"
                    ? String(band.hour).padStart(2, "0") + ":00"
                    : "···"}
                </span>
              ))}
          </div>
          {days.map((day, i) => (
            <div
              key={dateKey(day)}
              className={
                "task-calendar-day" +
                (dateKey(day) === dateKey(now) ? " is-today" : "")
              }
              style={{ height: timeline.height }}
              aria-label={weekday.format(day) + " " + shortDate.format(day)}
            >
              {timeline.bands
                .filter((b) => b.kind !== "padding")
                .map((band, k) => (
                  <div
                    key={k}
                    className={
                      band.kind === "gap"
                        ? "task-calendar-gap"
                        : "task-calendar-hour"
                    }
                    aria-hidden="true"
                    style={{ top: band.top, height: band.height }}
                  />
                ))}
              {dateKey(day) === dateKey(now) &&
                calendarPosition(now, timeline) !== null && (
                  <div
                    className="task-calendar-now"
                    style={{ top: calendarPosition(now, timeline)! }}
                    aria-label={"Hiện tại " + time.format(now)}
                  />
                )}
              {layouts[i].events.map(({ task, top, lane }) => {
                const overdue =
                  Date.parse(task.dueAt) < now.getTime() &&
                  !["Completed", "Cancelled"].includes(task.status);
                return (
                  <Link
                    key={task.id}
                    to={"/lam-viec/nhiem-vu/" + task.id}
                    className={
                      "task-calendar-event" +
                      (overdue ? " is-overdue" : "") +
                      (task.status === "Completed" ? " is-completed" : "")
                    }
                    style={{
                      top,
                      left:
                        "calc(" + (lane * 100) / layouts[i].lanes + "% + 4px)",
                      width: "calc(" + 100 / layouts[i].lanes + "% - 8px)",
                      height: eventHeight,
                    }}
                    aria-label={
                      task.title +
                      ", " +
                      task.groupName +
                      ", hạn " +
                      when(task.dueAt)
                    }
                    title={
                      task.title +
                      " · " +
                      task.groupName +
                      " · Hạn " +
                      when(task.dueAt)
                    }
                  >
                    <time dateTime={task.dueAt}>
                      Hạn {time.format(new Date(task.dueAt))}
                      {overdue ? " · Quá hạn" : ""}
                    </time>
                    <strong className="task-calendar-event-title">
                      {task.title}
                    </strong>
                    <span className="task-calendar-event-group">
                      {task.groupName}
                    </span>
                    <span className="task-calendar-event-status">
                      <State value={task.status} />
                    </span>
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
