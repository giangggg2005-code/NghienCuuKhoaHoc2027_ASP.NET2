import type { MyTask } from "../adapters/platform";

export const HOUR_HEIGHT = 88;
export const EVENT_HEIGHT = 124;
export const DAY_HEIGHT = 24 * HOUR_HEIGHT;
export function dateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}
export function calendarDays(selected: Date, view: "week" | "day") {
  const first =
    view === "week"
      ? addDays(selected, -((selected.getDay() + 6) % 7))
      : addDays(selected, 0);
  return Array.from({ length: view === "week" ? 7 : 1 }, (_, i) =>
    addDays(first, i),
  );
}
export function calendarRange(selected: Date, view: "week" | "day") {
  const days = calendarDays(selected, view);
  return {
    start: days[0].toISOString(),
    end: addDays(days[days.length - 1], 1).toISOString(),
  };
}
export function layoutDay(
  items: MyTask[],
  day: Date,
  timeline?: CalendarTimeline,
  eventHeight = EVENT_HEIGHT,
) {
  const laneEnds: number[] = [];
  const events = items
    .filter((t) => dateKey(new Date(t.dueAt)) === dateKey(day))
    .sort(
      (a, b) =>
        Date.parse(a.dueAt) - Date.parse(b.dueAt) || a.id.localeCompare(b.id),
    )
    .map((task) => {
      const due = new Date(task.dueAt);
      const top = timeline
        ? (calendarPosition(due, timeline) ?? 0)
        : ((due.getHours() * 60 + due.getMinutes() + due.getSeconds() / 60) *
            HOUR_HEIGHT) /
          60;
      let lane = laneEnds.findIndex((end) => end <= top);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = top + eventHeight + 8;
      return { task, top, lane };
    });
  return { events, lanes: Math.max(1, laneEnds.length) };
}

export interface CalendarBand {
  kind: "hour" | "gap" | "padding";
  top: number;
  height: number;
  hour?: number;
  endHour?: number;
}
export interface CalendarTimeline {
  bands: CalendarBand[];
  height: number;
  hiddenHours: number;
}
export function buildCalendarTimeline(
  items: MyTask[],
  days: Date[],
  compact: boolean,
  eventHeight = EVENT_HEIGHT,
): CalendarTimeline {
  const keys = new Set(days.map(dateKey));
  const visible = items.filter((t) => keys.has(dateKey(new Date(t.dueAt))));
  if (!compact)
    return {
      bands: Array.from({ length: 24 }, (_, hour) => ({
        kind: "hour" as const,
        hour,
        top: hour * HOUR_HEIGHT,
        height: HOUR_HEIGHT,
      })),
      height: DAY_HEIGHT + eventHeight + 8,
      hiddenHours: 0,
    };
  const occupied = new Set(visible.map((t) => new Date(t.dueAt).getHours()));
  if (!occupied.size) return { bands: [], height: 64, hiddenHours: 24 };
  const bands: CalendarBand[] = [];
  let top = 0,
    hour = 0;
  while (hour < 24) {
    if (!occupied.has(hour)) {
      const start = hour;
      while (hour < 24 && !occupied.has(hour)) hour++;
      bands.push({ kind: "gap", hour: start, endHour: hour, top, height: 28 });
      top += 28;
    } else {
      const start = hour,
        rangeTop = top;
      while (hour < 24 && occupied.has(hour)) {
        bands.push({ kind: "hour", hour, top, height: HOUR_HEIGHT });
        top += HOUR_HEIGHT;
        hour++;
      }
      const ends = visible
        .filter((t) => {
          const h = new Date(t.dueAt).getHours();
          return h >= start && h < hour;
        })
        .map((t) => {
          const d = new Date(t.dueAt);
          return (
            rangeTop +
            (((d.getHours() - start) * 60 +
              d.getMinutes() +
              d.getSeconds() / 60) *
              HOUR_HEIGHT) /
              60 +
            eventHeight
          );
        });
      const padding = Math.max(0, ...ends.map((end) => end - top)) + 8;
      bands.push({ kind: "padding", top, height: padding });
      top += padding;
    }
  }
  return { bands, height: top, hiddenHours: 24 - occupied.size };
}
export function calendarPosition(date: Date, timeline: CalendarTimeline) {
  const band = timeline.bands.find(
    (b) => b.kind === "hour" && b.hour === date.getHours(),
  );
  return band
    ? band.top +
        ((date.getMinutes() + date.getSeconds() / 60) * HOUR_HEIGHT) / 60
    : null;
}
