import { notifyDeadlines } from "../notifications/deadlines.js";
import { expireDue } from "../collaboration/service.js";
export function startScheduler(
  db,
  { intervalMs = 3000, onPollClosed = () => {} } = {},
) {
  let lastAlerts = 0;
  let running = false,
    stopped = false;
  const tick = async () => {
    if (running || stopped) return;
    running = true;
    try {
      await expireDue(db, onPollClosed);
      if (Date.now() - lastAlerts > 60000) {
        await notifyDeadlines(db);
        lastAlerts = Date.now();
      }
    } catch (error) {
      console.error(
        JSON.stringify({
          event: "scheduler_failed",
          code: error.code || "INTERNAL",
        }),
      );
    } finally {
      running = false;
    }
  };
  const ready = tick(),
    timer = setInterval(tick, intervalMs);
  timer.unref();
  return {
    ready,
    stop: () => {
      stopped = true;
      clearInterval(timer);
    },
    tick,
  };
}
