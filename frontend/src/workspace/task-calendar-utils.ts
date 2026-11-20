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
export function layoutDay(items: MyTask[], day: Date) {
  const laneEnds: number[] = [];
  const events = items
    .filter((t) => dateKey(new Date(t.dueAt)) === dateKey(day))
    .sort(
      (a, b) =>
        Date.parse(a.dueAt) - Date.parse(b.dueAt) || a.id.localeCompare(b.id),
    )
    .map((task) => {
      const due = new Date(task.dueAt);
      const top =
        ((due.getHours() * 60 + due.getMinutes() + due.getSeconds() / 60) *
          HOUR_HEIGHT) /
        60;
      let lane = laneEnds.findIndex((end) => end <= top);
      if (lane < 0) lane = laneEnds.length;
      laneEnds[lane] = top + EVENT_HEIGHT + 8;
      return { task, top, lane };
    });
  return { events, lanes: Math.max(1, laneEnds.length) };
}
