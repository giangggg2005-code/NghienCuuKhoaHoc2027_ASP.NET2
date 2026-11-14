import { expireDue } from "../collaboration/service.js";
export function startScheduler(db, { intervalMs = 3000 } = {}) {
  let running = false,
    stopped = false;
  const tick = async () => {
    if (running || stopped) return;
    running = true;
    try {
      await expireDue(db);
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
