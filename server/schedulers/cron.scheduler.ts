import cron, { ScheduledTask } from "node-cron";
import { broadcastWeeklyReport } from "../services/reporting.service";
import { cleanupLocalDatabase } from "../services/maintenance.service";
import { delay } from "../utils/helpers";
import { fetchAutomaticTelegramRates } from "../services/scraper.service";
import { registerKnownJobs, runJobSafely } from "./tasks.scheduler";

let isCronInitialized = false;
const activeCronTasks: ScheduledTask[] = [];

/**
 * Initialize all scheduled recurring cron jobs in Worker with idempotency.
 */
export function initCronSchedulers() {
  if (isCronInitialized) {
    console.log("[Cron] Schedulers already initialized, skipping duplicate registration.");
    return;
  }
  isCronInitialized = true;
  registerKnownJobs();

  console.log("[Cron] Registering scheduled recurring tasks...");

  // The completed weekly edition has its own delivery time, independent of price-post limits.
  const weeklyTask = cron.schedule('0 12 * * 6', async () => {
    // Registry entry only (no manual trigger: this publishes). The retry
    // loop is unchanged; the wrapper just records status/error honestly.
    await runJobSafely('weekly_harvest', 'حصاد الأسبوع', async () => {
      let lastError: unknown = null;
      for (let attempt = 1; attempt <= 3 && isCronInitialized; attempt++) {
        try {
          console.log(`[Cron] Preparing and sending Weekly Harvest (attempt ${attempt}/3)...`);
          await broadcastWeeklyReport();
          return true;
        } catch (err) {
          lastError = err;
          console.error(`[Cron] Weekly Harvest preparation failed (${attempt}/3):`, err);
          if (attempt < 3) await delay(attempt * 15000);
        }
      }
      throw lastError instanceof Error ? lastError : new Error('Weekly Harvest failed');
    }, { timeoutMs: 10 * 60 * 1000 });
  }, {
    timezone: "Africa/Tripoli"
  });
  activeCronTasks.push(weeklyTask);

  // 2. Local Database Maintenance (Auto-Vacuum & Log Pruning) (Every Day 03:00 Libya Time)
  const cleanupTask = cron.schedule('0 3 * * *', async () => {
    await runJobSafely('local_db_cleanup', 'تنظيف قاعدة البيانات المحلية', async () => {
      console.log("[Cron] Triggering daily local database cleanup & vacuum...");
      cleanupLocalDatabase();
      return true;
    }, { timeoutMs: 120000 });
  }, {
    timezone: "Africa/Tripoli"
  });
  activeCronTasks.push(cleanupTask);

  const telegramOpeningTask = cron.schedule('0 9 * * *', async () => {
    if (!isCronInitialized) return;
    await runJobSafely('telegram_morning_open', 'فتح تلغرام الصباحي',
      async () => fetchAutomaticTelegramRates(), { timeoutMs: 90000 });
  }, { timezone: 'Africa/Tripoli' });
  activeCronTasks.push(telegramOpeningTask);

  console.log(`[Cron] Successfully registered ${activeCronTasks.length} recurring cron jobs.`);
}

/**
 * Stop and destroy all active cron tasks on Worker shutdown.
 */
export function stopCronSchedulers() {
  console.log(`[Cron] Stopping ${activeCronTasks.length} cron tasks...`);
  for (const task of activeCronTasks) {
    try {
      task.stop();
      if ((task as any).destroy) (task as any).destroy();
    } catch (e) {
      console.warn("[Cron] Error stopping task:", e);
    }
  }
  activeCronTasks.length = 0;
  isCronInitialized = false;
  console.log("[Cron] All cron tasks stopped cleanly.");
}
