import { monitorMemory, cleanupUserLogs } from "../services/maintenance.service";
import { cleanupOldData, logErrorArabic } from "../services/db.service";
import { 
  fetchOfficialRates, 
  fetchAutomaticTelegramRates,
  getCblStatusInfo,
  clearLiveFeed 
} from "../services/scraper.service";
import { rates } from "../state";
import { backupAlertService } from "../services/backup-alert.service";
import { initializeTelegram, activeClient } from "../../telegramClient";
import { whatsappManager, hasSavedSession } from "../services/whatsapp.service";
import { addLog, sanitizeErrorMessage } from "../utils/logger";

export type JobStatus = 'idle' | 'running' | 'timed_out' | 'failed' | 'success';

export interface WorkerJob {
  id: string;
  name: string;
  status: JobStatus;
  lastRunStartTime: number | null;
  lastRunEndTime: number | null;
  lastRunDurationMs: number | null;
  lastSuccessTime: number | null;
  lastError: string | null;
  runCount: number;
  consecutiveFailures: number;
  isRunning: boolean;
  activeController?: AbortController | null;
}

export const jobRegistry = new Map<string, WorkerJob>();

function getOrCreateJob(id: string, name: string): WorkerJob {
  let job = jobRegistry.get(id);
  if (!job) {
    job = {
      id,
      name,
      status: 'idle',
      lastRunStartTime: null,
      lastRunEndTime: null,
      lastRunDurationMs: null,
      lastSuccessTime: null,
      lastError: null,
      runCount: 0,
      consecutiveFailures: 0,
      isRunning: false,
    };
    jobRegistry.set(id, job);
  }
  return job;
}

/**
 * Returns current status and metrics of all registered worker background jobs.
 */
export function getWorkerJobsStatus(): Omit<WorkerJob, 'activeController'>[] {
  // Plain copies: the live objects carry an AbortController and mutate
  // under the reader, so the dashboard could render a half-updated row.
  return Array.from(jobRegistry.values()).map(({ activeController, ...job }) => ({ ...job }));
}

// Jobs the dashboard lists before their first run, so an idle-but-scheduled
// job never looks missing. Names must match the runJobSafely call sites.
export const KNOWN_JOBS: ReadonlyArray<readonly [string, string]> = [
  ['connection_monitor', 'مراقبة وإعادة الاتصال بالتيليجرام والواتساب'],
  ['memory_watchdog', 'مراقبة استهلاك الذاكرة'],
  ['user_logs_cleanup', 'تنظيف سجلات المستخدمين المؤقتة'],
  ['database_cleanup', 'تنظيف البيانات القديمة وحفظ سجل الشهر'],
  ['health_monitor', 'مراقب الصحة والنسخ الاحتياطي'],
  ['rates_auto_refresh', 'تحديث أسعار العملات والمعادن ومزامنة Supabase'],
  ['weekly_harvest', 'حصاد الأسبوع'],
  ['local_db_cleanup', 'تنظيف قاعدة البيانات المحلية'],
  ['telegram_morning_open', 'فتح تلغرام الصباحي'],
];
export function registerKnownJobs(): void {
  for (const [id, name] of KNOWN_JOBS) getOrCreateJob(id, name);
}

/**
 * Checks if a specific worker job is actively running.
 */
export function isJobRunning(jobId: string): boolean {
  return jobRegistry.get(jobId)?.isRunning ?? false;
}

export let isSchedulerShuttingDown = false;

export type JobFn<T> = (signal: AbortSignal) => Promise<T>;

/**
 * Executes a job safely with:
 * - Mutex lock & underlying execution lock (Duplicate execution protection)
 * - AbortSignal/AbortController support for cancellation
 * - Timeout enforcement (Prevents hanging jobs without releasing lock prematurely)
 * - Clear job statuses: idle, running, timed_out, failed, success
 * - Error isolation (Never throws to caller)
 * - Metrics & Supabase persistence
 * - Exponential backoff delay on repeated failures
 */
export async function runJobSafely<T>(
  jobId: string,
  jobName: string,
  fn: JobFn<T>,
  options: { timeoutMs?: number; maxConsecutiveFailures?: number } = {}
): Promise<T | null> {
  // 0. Shutdown Check (Stop new jobs during shutdown)
  if (isSchedulerShuttingDown) {
    console.log(`[WorkerJob] 🛑 System is shutting down. Rejecting job '${jobName}' (${jobId}).`);
    return null;
  }

  const timeoutMs = options.timeoutMs || 45000; // 45 seconds default
  const job = getOrCreateJob(jobId, jobName);

  // 1. Overlap / Duplicate Execution Protection
  if (job.isRunning) {
    console.warn(`[WorkerJob] ⏳ Job '${jobName}' (${jobId}) is already running (status: ${job.status}). Skipping overlapping run.`);
    return null;
  }

  // 2. Exponential Backoff Check if Job is in severe failure state
  if (job.consecutiveFailures >= 5) {
    const backoffSeconds = Math.min(300, Math.pow(2, job.consecutiveFailures - 4) * 10);
    const lastAttemptTime = job.lastRunEndTime || 0;
    if (Date.now() - lastAttemptTime < backoffSeconds * 1000) {
      console.warn(`[WorkerJob] ⚠️ Job '${jobName}' in backoff mode (${job.consecutiveFailures} consecutive failures). Next retry in ${Math.round((backoffSeconds * 1000 - (Date.now() - lastAttemptTime)) / 1000)}s.`);
      return null;
    }
  }

  const controller = new AbortController();
  job.activeController = controller;
  job.isRunning = true;
  job.status = 'running';
  job.lastRunStartTime = Date.now();
  job.runCount++;

  console.log(`[WorkerJob] ▶️ Starting job: '${jobName}' (#${job.runCount})`);
  addLog("info", "المهام المجدولة", `بدء تنفيذ المهمة: [${jobName}] (تشغيل #${job.runCount})`);

  let timeoutHandle: NodeJS.Timeout | null = null;
  let isTimedOut = false;

  // Background tracker: Releases job.isRunning ONLY when the underlying fn() actually resolves or rejects!
  const executionPromise = (async () => {
    try {
      return await fn(controller.signal);
    } finally {
      job.isRunning = false;
      if (job.activeController === controller) {
        job.activeController = null;
      }
    }
  })();

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutHandle = setTimeout(() => {
      isTimedOut = true;
      const timeoutErr = new Error(`Job '${jobName}' exceeded maximum timeout of ${timeoutMs}ms`);
      try {
        controller.abort(timeoutErr);
      } catch (e) {}
      reject(timeoutErr);
    }, timeoutMs);
  });

  try {
    const result = await Promise.race([executionPromise, timeoutPromise]);

    // Record Success
    const endTime = Date.now();
    job.status = 'success';
    job.lastRunEndTime = endTime;
    job.lastRunDurationMs = endTime - (job.lastRunStartTime || endTime);
    job.lastSuccessTime = endTime;
    job.lastError = null;
    job.consecutiveFailures = 0;

    console.log(`[WorkerJob] ✅ Completed job: '${jobName}' in ${job.lastRunDurationMs}ms`);
    addLog("success", "المهام المجدولة", `اكتملت المهمة بنجاح: [${jobName}] خلال ${job.lastRunDurationMs}ms`);
    return result;
  } catch (error: any) {
    const endTime = Date.now();
    const errorMsg = sanitizeErrorMessage(error) || 'Unknown job error';

    if (isTimedOut || controller.signal.aborted) {
      job.status = 'timed_out';
      job.lastRunEndTime = endTime;
      job.lastRunDurationMs = endTime - (job.lastRunStartTime || endTime);
      job.lastError = errorMsg;
      job.consecutiveFailures++;

      console.error(`[WorkerJob] ⏱️ Job timed out: '${jobName}' after ${job.lastRunDurationMs}ms (Attempt failure #${job.consecutiveFailures}): ${errorMsg}`);
    } else {
      job.status = 'failed';
      job.lastRunEndTime = endTime;
      job.lastRunDurationMs = endTime - (job.lastRunStartTime || endTime);
      job.lastError = errorMsg;
      job.consecutiveFailures++;

      console.error(`[WorkerJob] ❌ Job failed: '${jobName}' (Attempt failure #${job.consecutiveFailures}):`, errorMsg);
    }

    await logErrorArabic(`فشل المهمة الخلفية [${jobName}]: ${errorMsg}`, "WorkerJob", error?.stack);
    return null;
  } finally {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle);
    }
  }
}

// ─── Worker Timers Registry ───
const activeIntervals: NodeJS.Timeout[] = [];
let isTasksInitialized = false;
let isMonitoringInitialized = false;

/** One connection-monitor pass; shared by the interval and the dashboard. */
export function runConnectionMonitorJob(): Promise<true | null> {
  return runJobSafely('connection_monitor', 'مراقبة وإعادة الاتصال بالتيليجرام والواتساب', async () => {
    if (!activeClient || !activeClient.connected) {
      console.log("[Reconnector] Telegram disconnected or not initialized, attempting reconnect...");
      await initializeTelegram();
    }
    if (hasSavedSession()) await whatsappManager.reconnectSavedSession();
    return true as const;
  }, { timeoutMs: 30000 });
}

/** One rates auto-refresh pass; shared by the interval and the dashboard. */
export function runRatesAutoRefreshJob(): Promise<boolean | null> {
  return runJobSafely('rates_auto_refresh', 'تحديث أسعار العملات والمعادن ومزامنة Supabase', async () => {
    const parallelChanged = await fetchAutomaticTelegramRates();
    const cblInfo = typeof getCblStatusInfo === 'function' ? getCblStatusInfo() : null;
    const shouldCheckCbl = !cblInfo || (cblInfo.enabled && cblInfo.isInActiveWindow && !cblInfo.isTodayFetched);
    const officialChanged = shouldCheckCbl ? await fetchOfficialRates() : false;
    if (parallelChanged || officialChanged) console.log("[Auto-Refresh] Sources saved the updated rates.");
    return Boolean(parallelChanged || officialChanged);
  }, { timeoutMs: 90000 });
}

/**
 * Global connection reconnector monitoring for Telegram & WhatsApp
 */
export function startMonitoring() {
  if (isMonitoringInitialized) {
    console.log("[Reconnector] Connection monitor already running, skipping duplicate initialization.");
    return;
  }
  isMonitoringInitialized = true;

  const interval = setInterval(() => { void runConnectionMonitorJob(); },
    60 * 1000); // Memory-only checks while healthy; no price/database polling.

  activeIntervals.push(interval);
}

/**
 * Initialize all background worker tasks with concurrency protection and lifecycle control
 */
export function initBackgroundTasks(port: number) {
  if (isTasksInitialized) {
    console.log("[WorkerTasks] Tasks already initialized, skipping duplicate registration.");
    return;
  }
  isTasksInitialized = true;
  registerKnownJobs();

  console.log("[WorkerTasks] Registering core background jobs & intervals...");

  // 1. Memory Watchdog (Every 15 mins)
  const memoryInterval = setInterval(() => {
    runJobSafely('memory_watchdog', 'مراقبة استهلاك الذاكرة', async () => {
      monitorMemory();
    }, { timeoutMs: 15000 });
  }, 15 * 60 * 1000);
  activeIntervals.push(memoryInterval);

  // 2. User Logs Cleanup (Every 15 mins)
  const userLogsInterval = setInterval(() => {
    runJobSafely('user_logs_cleanup', 'تنظيف سجلات المستخدمين المؤقتة', async () => {
      cleanupUserLogs();
    }, { timeoutMs: 15000 });
  }, 15 * 60 * 1000);
  activeIntervals.push(userLogsInterval);

  // 3. Price history retention (initial run + every 24 hours)
  runJobSafely('database_cleanup', 'تنظيف البيانات القديمة وحفظ سجل الشهر', async () => {
    await cleanupOldData(cleanupUserLogs);
  }, { timeoutMs: 120000 });

  const dbCleanupInterval = setInterval(() => {
    runJobSafely('database_cleanup', 'تنظيف البيانات القديمة وحفظ سجل الشهر', async () => {
      await cleanupOldData(cleanupUserLogs);
    }, { timeoutMs: 120000 });
  }, 24 * 60 * 60 * 1000);
  activeIntervals.push(dbCleanupInterval);

  // 4. Health monitor + daily backup: one cheap check every 15 minutes
  // (96 Supabase reads/day). Alerts are deduplicated in the service.
  const healthMonitorInterval = setInterval(async () => {
    await runJobSafely('health_monitor', 'مراقب الصحة والنسخ الاحتياطي', async () => {
      await backupAlertService.checkHealth();
    }, { timeoutMs: 120000 });
  }, 15 * 60 * 1000);
  activeIntervals.push(healthMonitorInterval);
  // First check shortly after boot so a missed 03:15 backup catches up and
  // the dashboard shows a real last-check time, without delaying startup.
  const firstHealthCheck = setTimeout(() => {
    runJobSafely('health_monitor', 'مراقب الصحة والنسخ الاحتياطي', async () => {
      await backupAlertService.checkHealth();
    }, { timeoutMs: 120000 });
  }, 2 * 60 * 1000);
  if (typeof (firstHealthCheck as any).unref === 'function') (firstHealthCheck as any).unref();

  // 5. Memory Heap GC Trigger (Every 1 min if heap > 500MB)
  const MEMORY_THRESHOLD = 420 * 1024 * 1024; // 420MB for Render 512MB tier
  const heapInterval = setInterval(() => {
    const mem = process.memoryUsage();
    if (mem.heapUsed > MEMORY_THRESHOLD) {
      console.warn(`[MemoryMonitor] High memory usage: ${Math.round(mem.heapUsed / 1024 / 1024)}MB. Cleaning live feed and invoking GC...`);
      clearLiveFeed();
      if ((global as any).gc) {
        try {
          (global as any).gc();
        } catch (e) {}
      }
    }
  }, 60000);
  activeIntervals.push(heapInterval);

  // 6. Core Currency Rates Auto-Refresh (Every 10 mins)
  const ratesAutoRefreshInterval = setInterval(() => { void runRatesAutoRefreshJob(); },
    10 * 60 * 1000);
  activeIntervals.push(ratesAutoRefreshInterval);

  // 7. Start global reconnection monitoring
  startMonitoring();

  console.log(`[WorkerTasks] Successfully initialized ${activeIntervals.length} background intervals.`);
}

/**
 * Cleanly stops and clears all background task intervals for graceful shutdown.
 */
export function stopBackgroundTasks() {
  isSchedulerShuttingDown = true;
  console.log(`[WorkerTasks] Stopping ${activeIntervals.length} background task intervals...`);
  for (const interval of activeIntervals) {
    try {
      clearInterval(interval);
    } catch (e) {}
  }
  activeIntervals.length = 0;

  // Abort all active running job controllers
  for (const job of jobRegistry.values()) {
    if (job.isRunning && job.activeController) {
      try {
        console.log(`[WorkerTasks] Aborting active job '${job.name}' (${job.id}) due to system shutdown.`);
        job.activeController.abort(new Error('System shutting down'));
      } catch (e) {}
    }
  }

  isTasksInitialized = false;
  isMonitoringInitialized = false;
  console.log("[WorkerTasks] All background task intervals cleared.");
}

/**
 * Reset scheduler state for testing
 */
export function resetSchedulerForTesting() {
  stopBackgroundTasks();
  isSchedulerShuttingDown = false;
  jobRegistry.clear();
}
