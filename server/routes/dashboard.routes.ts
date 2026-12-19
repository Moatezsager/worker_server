import crypto from "crypto";
import express, { Router, Request, Response } from "express";
import { rates } from "../state";
import { appConfig, saveConfigToSupabase, loadConfigFromSupabase } from "../config";
import { db } from "../db";
import { serverStartTime, getAppBuildSignature } from "../utils/version";
import { getWorkerJobsStatus, runJobSafely, runConnectionMonitorJob, runRatesAutoRefreshJob } from "../schedulers/tasks.scheduler";
import { 
  fetchOfficialRates, fetchParallelRatesFromTelegram, getCblStatusInfo,
  isCblFetchEnabled, setCblFetchEnabled,
  isTelegramFetchEnabled, setTelegramFetchEnabled, 
  isWhatsAppFetchEnabled, setWhatsAppFetchEnabled, sourceHealth, testExtractionTerm
} from "../services/scraper.service";
import { cleanupOldData, commitParallelRates, pipelineStatus, getRejectedRates, getRecentPersistedErrors } from "../services/db.service";
import { cleanupUserLogs, monitorMemory, getMemoryHealth } from "../services/maintenance.service";
import { extractRatesWithAI } from "../services/ai.service";
import { 
  broadcastToSocialMedia, 
  telegramBroadcastStatus, facebookBroadcastStatus,
  broadcastRateChanges,
  broadcastOfficialRates,
  getBroadcastDisplayRank,
  getBroadcastQueueStatus,
  getFacebookReelStatus,
  startFacebookReel,
  startFacebookReelPreview,
  flushBroadcastQueueImmediately, 
  clearBroadcastQueue,
  resetBroadcastCooldown,
  removeQueueItem,
  getBroadcastQueuePreview,
  isQuietHoursActive,
  getRetryQueueCount
} from "../services/social.service";

import { activeClient, initializeTelegram, disconnectTelegram } from "../../telegramClient";
import { whatsappManager, isAutomaticWhatsAppSource, hasSavedSession } from "../services/whatsapp.service";
import { requestFacebookMarketCard } from "../services/facebook-card.service";
import { getTelegramCredentials, saveTelegramSession } from '../services/telegramSession.service';
import { addLog, getRecentLogs, clearLogs, getLogSummary, sanitizeErrorMessage } from "../utils/logger";
import { renderDashboardHtml, renderLoginHtml } from "../views/dashboard.html";
import { getRecentIngestedRecords } from "../services/ingestion.service";
import { loginLimiter } from "../middleware/security";
import { webAdminProxyHandler } from "./web-admin-proxy";
import { findSuspiciousManualPrices, suspiciousManualPricesMessage } from "../utils/price-sanity";
import { normalizeQuietHours } from "../utils/helpers";
import { backupAlertService } from "../services/backup-alert.service";
import { createDeviceToken, listDevices, parseDeviceToken, revokeDevice, verifyDeviceToken } from "../services/device-token.service";
import { getBroadcastLogPage, getBroadcastLogSummary } from "../services/broadcastLog.service";
import {
  requireAdmin,
  validateAdminPassword,
  getIpLockoutStatus,
  recordFailedLogin,
  clearFailedLogins,
  createAdminSession,
  revokeAdminSession,
  extractAdminToken,
  verifyAdminSessionFromReq,
  verifyAdminSession
} from "../middleware/auth";

const dashboardRouter = Router();

// Dashboard/login HTML embeds the current initial state, so it must never be
// served stale: private + no-cache forces revalidation on every load, and
// the ETag (over the meaningful state, excluding volatile timestamps,
// uptime, memory readings and countdowns that the page refreshes via the
// stats poll immediately on load) lets an unchanged page answer 304 instead
// of re-sending ~365KB. Authentication is checked before any 304, so a
// logged-out request can never reuse the cached dashboard.
const VOLATILE_ETAG_KEYS = new Set([
  'timestamp', 'uptimeSeconds', 'cooldownRemainingMs', 'cooldownRemainingSeconds',
  'cooldownRemainingMinutes', 'aggregationRemainingSeconds', 'nextBroadcastWaitSeconds', 'ageSeconds'
]);
function sendHtmlWithEtag(req: Request, res: Response, etagSource: unknown, render: () => string) {
  const fingerprint = JSON.stringify(etagSource, (key, value) => VOLATILE_ETAG_KEYS.has(key) ? undefined : value);
  const etag = `W/"${crypto.createHash('sha1').update(fingerprint).digest('base64url')}"`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "private, no-cache");
  res.setHeader("ETag", etag);
  res.setHeader("Vary", "Cookie, Authorization");
  const ifNoneMatch = req.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch.split(',').map(value => value.trim()).includes(etag)) {
    return res.status(304).end();
  }
  return res.send(render());
}

function safeErrorText(err: unknown): string {
  const msg = typeof sanitizeErrorMessage === 'function'
    ? sanitizeErrorMessage(err)
    : ((err as any)?.message || String(err || ''));
  return msg || 'حدث خطأ داخلي غير متوقع';
}

// Settings edits are applied to a candidate copy and only committed to the
// live config after persistence succeeds. Mutating appConfig first meant a
// failed save still took effect in RAM and was silently persisted by the
// next unrelated save (the remote patch is diffed against the last save).
async function saveConfigCandidate(mutate: (candidate: typeof appConfig) => void): Promise<boolean> {
  const candidate = structuredClone(appConfig);
  mutate(candidate);
  if (!await saveConfigToSupabase(candidate)) return false;
  Object.assign(appConfig, candidate);
  return true;
}

function normalizeTelegramUsername(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let value = raw.trim();
  if (value.includes('t.me/')) value = value.split('t.me/')[1].split('/')[0].split('?')[0];
  value = value.replace(/^@/, '').trim();
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value) ? value : null;
}

function buildDashboardTelemetryMeta(queueStatus: any, waStatus: any, tgConnected: boolean) {
  const memory = typeof getMemoryHealth === 'function'
    ? getMemoryHealth()
    : (() => {
        const mem = process.memoryUsage();
        const heapUsedMb = Math.round(mem.heapUsed / (1024 * 1024));
        const heapTotalMb = Math.round(mem.heapTotal / (1024 * 1024));
        const rssMb = Math.round(mem.rss / (1024 * 1024));
        const pressure: 'normal' | 'elevated' | 'critical' =
          rssMb >= 420 || heapUsedMb >= 360 ? 'critical'
            : rssMb >= 340 || heapUsedMb >= 280 ? 'elevated'
            : 'normal';
        return { heapUsedMb, heapTotalMb, rssMb, pressure };
      })();

  const logSummary = typeof getLogSummary === 'function'
    ? getLogSummary()
    : { bufferedErrors: 0, bufferedWarnings: 0, totalBuffered: 0, totalErrorsSinceBoot: 0, totalWarningsSinceBoot: 0, lastError: null };

  const alerts: Array<{ level: 'critical' | 'error' | 'warn'; code: string; title: string; detail: string }> = [];
  if (memory.pressure === 'critical') {
    alerts.push({
      level: 'critical',
      code: 'high_memory',
      title: 'استهلاك الذاكرة حرج على Render',
      detail: `RSS ${memory.rssMb}MB / Heap ${memory.heapUsedMb}MB (حد الحاوية 512MB)`
    });
  } else if (memory.pressure === 'elevated') {
    alerts.push({
      level: 'warn',
      code: 'elevated_memory',
      title: 'ارتفاع ملحوظ في استهلاك الذاكرة',
      detail: `RSS ${memory.rssMb}MB / Heap ${memory.heapUsedMb}MB`
    });
  }

  if (pipelineStatus?.lastWebSyncError) {
    alerts.push({
      level: 'error',
      code: 'web_sync_failed',
      title: 'تعذر تأكيد مزامنة Web',
      detail: pipelineStatus.lastWebSyncError
    });
  }

  const hasTgCreds = !!(process.env.TELEGRAM_SESSION || appConfig.telegramSessionString);
  if (hasTgCreds && !tgConnected) {
    alerts.push({
      level: 'warn',
      code: 'telegram_disconnected',
      title: 'جلسة تيليجرام غير متصلة',
      detail: 'تحقق من حالة الاتصال أو صلاحية الجلسة في تبويبة الحسابات'
    });
  }

  if (waStatus?.status === 'error' || waStatus?.status === 'scan_qr' || waStatus?.lastError) {
    alerts.push({
      level: 'warn',
      code: 'whatsapp_issue',
      title: waStatus?.status === 'scan_qr' ? 'واتساب بانتظار مسح رمز QR' : 'تنبيه اتصال واتساب',
      detail: waStatus?.lastError || 'يرجى مراجعة حالة واتساب في تبويبة الحسابات'
    });
  }

  const needsQueueReview = Array.isArray(queueStatus?.items) && queueStatus.items.some((item: any) =>
    item?.lastError || Object.values(item?.attempts || {}).some((a: any) => Number(a) >= 4)
  );
  if (needsQueueReview || queueStatus?.facebookSchedule?.lastError) {
    alerts.push({
      level: 'warn',
      code: 'broadcast_review',
      title: 'نشر في الطابور يحتاج مراجعة',
      detail: queueStatus?.facebookSchedule?.lastError || 'توجد عناصر تعذر إرسالها تلقائياً في تبويبة البث والنشر'
    });
  }

  return { memory, logSummary, alerts };
}

// ─── 0. Public Authentication Endpoints (Rate Limited & Anti-Brute-Force) ───

dashboardRouter.post("/api/auth/login", loginLimiter, async (req: Request, res: Response) => {
  const ip = req.ip || req.socket.remoteAddress || '';
  const userAgent = (req.headers['user-agent'] || '') as string;
  const { password } = req.body || {};

  const lockout = getIpLockoutStatus(ip);
  if (lockout.isLocked) {
    console.warn(`[AuthShield] 🛑 رفض محاولة دخول من IP محظور: ${ip} (متبقي ${lockout.remainingSeconds} ثانية)`);
    return res.status(429).json({
      success: false,
      isLocked: true,
      remainingSeconds: lockout.remainingSeconds,
      error: `تم حظر عنوان IP مؤقتاً بسبب تكرار المحاولات الخاطئة. يرجى الانتظار ${lockout.remainingSeconds} ثانية.`
    });
  }

  // Enforce anti-timing and anti-bot artificial delay (approx 600ms)
  await new Promise(r => setTimeout(r, 600));

  if (!password || typeof password !== 'string' || !validateAdminPassword(password)) {
    const updatedLockout = recordFailedLogin(ip);
    console.warn(`[AuthShield] ⚠️ محاولة دخول فاشلة من IP: ${ip} | متبقي ${updatedLockout.attemptsLeft} محاولة`);
    
    return res.status(401).json({
      success: false,
      isLocked: updatedLockout.isLocked,
      remainingSeconds: updatedLockout.remainingSeconds,
      attemptsLeft: updatedLockout.attemptsLeft,
      error: "كلمة المرور غير صحيحة"
    });
  }

  // Successful login
  clearFailedLogins(ip);
  const session = createAdminSession(ip, userAgent);
  console.log(`[AuthShield] ✅ تسجيل دخول ناجح للمدير من IP: ${ip}`);

  // Set secure cookie
  res.setHeader(
    'Set-Cookie',
    `lyd_admin_token=${encodeURIComponent(session.token)}; Path=/; Max-Age=43200; SameSite=Lax; HttpOnly${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`
  );

  return res.json({
    success: true,
    expiresAt: session.expiresAt,
    message: "تم تسجيل الدخول بنجاح"
  });
});

// Android admin app: exchange the password once for a revocable device
// token (180 days), so the phone never stores or resends the password.
dashboardRouter.post("/api/auth/device-login", loginLimiter, async (req: Request, res: Response) => {
  const ip = req.ip || req.socket.remoteAddress || '';
  const { password, deviceName } = req.body || {};
  const lockout = getIpLockoutStatus(ip);
  if (lockout.isLocked) {
    return res.status(429).json({ success: false, isLocked: true, remainingSeconds: lockout.remainingSeconds,
      error: `تم حظر عنوان IP مؤقتاً بسبب تكرار المحاولات الخاطئة. يرجى الانتظار ${lockout.remainingSeconds} ثانية.` });
  }
  await new Promise(r => setTimeout(r, 600));
  if (!password || typeof password !== 'string' || !validateAdminPassword(password)) {
    const updatedLockout = recordFailedLogin(ip);
    return res.status(401).json({ success: false, isLocked: updatedLockout.isLocked,
      remainingSeconds: updatedLockout.remainingSeconds, attemptsLeft: updatedLockout.attemptsLeft,
      error: "كلمة المرور غير صحيحة" });
  }
  clearFailedLogins(ip);
  const created = await createDeviceToken(typeof deviceName === 'string' ? deviceName : 'هاتف أندرويد');
  if (!created) {
    return res.status(503).json({ success: false,
      error: "تعذر إنشاء توكن الجهاز. تأكد من ضبط سر داخلي في Worker ثم أعد المحاولة." });
  }
  console.log(`[AuthShield] 📱 تسجيل جهاز إدارة جديد من IP: ${ip}`);
  return res.json({ success: true, token: created.token, deviceId: created.deviceId,
    expiresAt: created.expiresAt, message: "تم تسجيل الجهاز بنجاح" });
});

dashboardRouter.post("/api/auth/logout", async (req: Request, res: Response) => {
  const token = extractAdminToken(req);
  if (token) {
    revokeAdminSession(token);
    // A device token is not a browser session: logging out with one must
    // revoke it, otherwise the "logged out" phone keeps full access.
    const device = parseDeviceToken(token);
    if (device && !(await revokeDevice(device.deviceId))) {
      return res.status(503).json({ success: false, error: "تعذر إلغاء توكن الجهاز. أعد المحاولة." });
    }
  }
  res.setHeader(
    'Set-Cookie',
    `lyd_admin_token=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; HttpOnly`
  );
  return res.json({ success: true, message: "تم تسجيل الخروج بنجاح" });
});

dashboardRouter.get("/api/auth/verify", async (req: Request, res: Response) => {
  const token = extractAdminToken(req);
  const isAuthenticated = verifyAdminSession(token) || await verifyDeviceToken(token);
  return res.json({ success: true, authenticated: isAuthenticated });
});

dashboardRouter.get("/api/auth/status", (req: Request, res: Response) => {
  const ip = req.ip || req.socket.remoteAddress || '';
  const lockout = getIpLockoutStatus(ip);
  return res.json({ success: true, ...lockout });
});

// ─── 1. Serve Dashboard HTML Web Application / Secure Login Shield ───
dashboardRouter.get(["/", "/dashboard", "/admin"], (req: Request, res: Response) => {
  // If client prefers JSON (such as programmatic health probes), return basic status
  if (req.headers.accept && !req.headers.accept.includes("text/html") && req.headers.accept.includes("application/json")) {
    return res.json({
      status: "online",
      role: "worker_server",
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - serverStartTime.getTime()) / 1000)
    });
  }

  const clientIp = req.ip || req.socket.remoteAddress || '';
  const isAuthenticated = verifyAdminSessionFromReq(req);

  // If unauthenticated: render Ultra-Secure Login Shield Gateway (Zero state leakage)
  if (!isAuthenticated) {
    const lockout = getIpLockoutStatus(clientIp);
    return sendHtmlWithEtag(req, res,
      { login: true, lockout, clientIp, buildSignature: getAppBuildSignature() },
      () => renderLoginHtml({ ...lockout, clientIp }));
  }

  // If authenticated: render full administrative dashboard
  const tgConnected = !!(activeClient && activeClient.connected);
  const waStatusObj = whatsappManager.getStatus();
  const queueStatus = getBroadcastQueueStatus();
  const telemetryMeta = buildDashboardTelemetryMeta(queueStatus, waStatusObj, tgConnected);

  const uptimeSeconds = Math.floor((Date.now() - serverStartTime.getTime()) / 1000);
  const initialState = {
    status: "online",
    role: "worker_server",
    timestamp: new Date().toISOString(),
    uptimeSeconds,
    buildSignature: getAppBuildSignature(),
    memory: telemetryMeta.memory,
    logSummary: telemetryMeta.logSummary,
    alerts: telemetryMeta.alerts,
    telegramConnected: tgConnected,
    whatsappStatus: waStatusObj.status,
    rates: {
      parallel: rates.parallel,
      official: rates.official,
      lastUpdated: rates.lastUpdated,
    },
    activeJobs: getWorkerJobsStatus(),
    recentLogs: getRecentLogs(60),
    accounts: {
      telegram: {
        connected: tgConnected,
        channel: appConfig.telegramPostChannel || '',
        hasSession: !!(process.env.TELEGRAM_SESSION || appConfig.telegramSessionString),
        apiId: process.env.TELEGRAM_API_ID || appConfig.telegramApiId || '',
        hasApiHash: !!(process.env.TELEGRAM_API_HASH || appConfig.telegramApiHash)
      },
      whatsapp: waStatusObj,
      facebook: {
        pageId: appConfig.facebookPageId || '',
        hasToken: !!appConfig.facebookAccessToken,
        autoPost: !!appConfig.facebookAutoPost
      }
    },
    toggles: {
      cblFetchEnabled: isCblFetchEnabled,
      telegramFetchEnabled: isTelegramFetchEnabled,
      whatsappFetchEnabled: isWhatsAppFetchEnabled,
      telegramAutoPost: !!appConfig.telegramAutoPost,
      facebookAutoPost: !!appConfig.facebookAutoPost
    },
    broadcastConfig: {
      facebookReelsEnabled: appConfig.facebookReelsEnabled === true,
      facebookReel: getFacebookReelStatus(),
      facebookPostTimes: appConfig.facebookPostTimes || ['14:00', '18:00', '22:00'],
      minBroadcastIntervalMinutes: appConfig.minBroadcastIntervalMinutes ?? 20,
      minPriceChangeThreshold: appConfig.minPriceChangeThreshold ?? 0.015,
      aggregationWindowSeconds: appConfig.aggregationWindowSeconds ?? 45,
      smartConsolidatedPost: appConfig.smartConsolidatedPost ?? true,
      hourlyPostLimit: appConfig.hourlyPostLimit ?? 4,
      quietHoursEnabled: !!appConfig.quietHoursEnabled,
      quietHoursStart: normalizeQuietHours(appConfig.quietHoursStart, appConfig.quietHoursEnd).start,
      quietHoursEnd: normalizeQuietHours(appConfig.quietHoursStart, appConfig.quietHoursEnd).end,
      telegramAutoPost: !!appConfig.telegramAutoPost,
      facebookAutoPost: !!appConfig.facebookAutoPost
    },
    broadcastQueue: queueStatus,
    backupAlert: backupAlertService.status(),
    pipeline: { sources: sourceHealth, ...pipelineStatus, telegram: telegramBroadcastStatus, facebook: facebookBroadcastStatus },
    rejectedRates: getRejectedRates(),
    terms: appConfig.terms.filter(t => t && t.id !== 'OFFICIAL_USD'),
    ingestedMessages: getRecentIngestedRecords(30)
  };

  return sendHtmlWithEtag(req, res,
    { ...initialState, memory: { pressure: telemetryMeta.memory.pressure } },
    () => renderDashboardHtml(initialState));
});

// ─── Enforce requireAdmin on all /api/dashboard/* endpoints ───
dashboardRouter.use("/api/dashboard", requireAdmin);

// Visitor-data sections (messages, analytics, Push, broadcast log) live in Web;
// the dashboard reaches them through the allowlisted internal proxy.
dashboardRouter.use("/api/dashboard/web/weekly-harvest/send-telegram", express.json({ limit: "8mb" }));
dashboardRouter.all("/api/dashboard/web/*", webAdminProxyHandler);

// ─── 2. Dedicated Dashboard Live Telemetry API ───
dashboardRouter.get("/api/dashboard/stats", (req: Request, res: Response) => {
  delete rates.parallel.OFFICIAL_USD;
  delete (rates.parallel as any).official_usd;
  const tgConnected = !!(activeClient && activeClient.connected);
  const waStatusObj = whatsappManager.getStatus();
  const queueStatus = getBroadcastQueueStatus();
  const telemetryMeta = buildDashboardTelemetryMeta(queueStatus, waStatusObj, tgConnected);
  const uptimeSeconds = Math.floor((Date.now() - serverStartTime.getTime()) / 1000);
  const parallelRates = Object.fromEntries(Object.entries(rates.parallel).filter(([k]) => k !== 'OFFICIAL_USD'));
  const recentLogs = getRecentLogs(60);
  const activeJobs = getWorkerJobsStatus();
  const reelStatus = getFacebookReelStatus();
  const rejected = getRejectedRates();
  const terms = appConfig.terms.filter(t => t && t.id !== 'OFFICIAL_USD');
  const ingestedMessages = getRecentIngestedRecords(30);

  const staticPayload = {
    status: "online",
    role: "worker_server",
    buildSignature: getAppBuildSignature(),
    memory: telemetryMeta.memory,
    logSummary: telemetryMeta.logSummary,
    alerts: telemetryMeta.alerts,
    telegramConnected: tgConnected,
    whatsappStatus: waStatusObj.status,
    rates: {
      parallel: parallelRates,
      official: rates.official,
      lastUpdated: rates.lastUpdated,
    },
    activeJobs,
    recentLogs,
    accounts: {
      telegram: {
        connected: tgConnected,
        channel: appConfig.telegramPostChannel || '',
        hasSession: !!(process.env.TELEGRAM_SESSION || appConfig.telegramSessionString),
        apiId: process.env.TELEGRAM_API_ID || appConfig.telegramApiId || '',
        hasApiHash: !!(process.env.TELEGRAM_API_HASH || appConfig.telegramApiHash)
      },
      whatsapp: waStatusObj,
      facebook: {
        pageId: appConfig.facebookPageId || '',
        hasToken: !!appConfig.facebookAccessToken,
        autoPost: !!appConfig.facebookAutoPost
      }
    },
    toggles: {
      cblFetchEnabled: isCblFetchEnabled,
      telegramFetchEnabled: isTelegramFetchEnabled,
      whatsappFetchEnabled: isWhatsAppFetchEnabled,
      telegramAutoPost: !!appConfig.telegramAutoPost,
      facebookAutoPost: !!appConfig.facebookAutoPost
    },
    broadcastConfig: {
      facebookReelsEnabled: appConfig.facebookReelsEnabled === true,
      facebookReel: reelStatus,
      facebookPostTimes: appConfig.facebookPostTimes || ['14:00', '18:00', '22:00'],
      minBroadcastIntervalMinutes: appConfig.minBroadcastIntervalMinutes ?? 20,
      minPriceChangeThreshold: appConfig.minPriceChangeThreshold ?? 0.015,
      aggregationWindowSeconds: appConfig.aggregationWindowSeconds ?? 45,
      smartConsolidatedPost: appConfig.smartConsolidatedPost ?? true,
      hourlyPostLimit: appConfig.hourlyPostLimit ?? 4,
      quietHoursEnabled: !!appConfig.quietHoursEnabled,
      quietHoursStart: normalizeQuietHours(appConfig.quietHoursStart, appConfig.quietHoursEnd).start,
      quietHoursEnd: normalizeQuietHours(appConfig.quietHoursStart, appConfig.quietHoursEnd).end,
      telegramAutoPost: !!appConfig.telegramAutoPost,
      facebookAutoPost: !!appConfig.facebookAutoPost
    },
    broadcastQueue: queueStatus,
    backupAlert: backupAlertService.status(),
    pipeline: { sources: sourceHealth, ...pipelineStatus, telegram: telegramBroadcastStatus, facebook: facebookBroadcastStatus },
    rejectedRates: rejected,
    terms,
    ingestedMessages
  };

  // Fingerprint the whole payload (memory bucketed): a hand-picked subset
  // let settings/terms/account edits answer 304 and keep stale values on
  // screen until some unrelated field happened to change.
  const etagFingerprint = {
    ...staticPayload,
    memory: { pressure: telemetryMeta.memory.pressure,
      memBucketMb: Math.floor((telemetryMeta.memory.rssMb || 0) / 8) },
    broadcastQueue: { ...queueStatus,
      items: queueStatus.items.map(({ ageSeconds, ...item }: any) => item) }
  };
  const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(etagFingerprint)).digest('base64url')}"`;
  res.setHeader('Cache-Control', 'private, no-cache');
  res.setHeader('ETag', etag);
  if (req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }

  res.json({
    ...staticPayload,
    timestamp: new Date().toISOString(),
    uptimeSeconds
  });
});


// ─── Backup & health alerts ───
dashboardRouter.post("/api/dashboard/backup-now", async (_req: Request, res: Response) => {
  const result = await backupAlertService.runBackup('manual');
  if (!result.ok) return res.status(502).json({ success: false, error: result.error || 'فشلت النسخة الاحتياطية' });
  return res.json({ success: true, size: result.size, counts: result.counts, message: 'أُرسلت النسخة الاحتياطية إلى تلغرام.' });
});

dashboardRouter.post("/api/dashboard/alert-test", async (_req: Request, res: Response) => {
  const sent = await backupAlertService.sendTestAlert();
  if (!sent) return res.status(502).json({ success: false, error: 'تعذر إرسال التنبيه التجريبي. تحقق من إعدادات البوت ومعرف محادثة الإدارة.' });
  return res.json({ success: true, message: 'أُرسل تنبيه تجريبي إلى تلغرام.' });
});

// ─── Android device tokens ───
dashboardRouter.get("/api/dashboard/devices", async (_req: Request, res: Response) => {
  try {
    return res.json({ success: true, devices: await listDevices() });
  } catch {
    return res.status(503).json({ success: false, error: "تعذر قراءة سجل أجهزة الإدارة حالياً." });
  }
});

dashboardRouter.post("/api/dashboard/devices/revoke", async (req: Request, res: Response) => {
  const requested = typeof req.body?.deviceId === 'string' ? req.body.deviceId : '';
  const own = parseDeviceToken(extractAdminToken(req))?.deviceId || '';
  const deviceId = requested || own;
  if (!deviceId || !(await revokeDevice(deviceId))) {
    return res.status(404).json({ success: false, error: "الجهاز غير موجود أو تعذر إلغاؤه." });
  }
  return res.json({ success: true, message: "أُلغي توكن الجهاز. سيحتاج تسجيل دخول جديداً من التطبيق." });
});

// ─── Central bank (Worker-owned live state) ───
// The panel used to read Dollar's stale local copy through the proxy:
// its toggle wrote a shared key the running Worker never re-read, so
// "stop" did not stop collection. These read/write the live Worker state.
dashboardRouter.get("/api/dashboard/cbl-status", (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json({ success: true, status: getCblStatusInfo() });
});

dashboardRouter.post("/api/dashboard/cbl-toggle", (req: Request, res: Response) => {
  const enabled = req.body?.enabled;
  if (typeof enabled !== "boolean") {
    return res.status(400).json({ success: false, error: "أرسل enabled بقيمة true أو false." });
  }
  setCblFetchEnabled(enabled);
  addLog("info", "التحكم", `تم ${enabled ? 'تفعيل' : 'تعطيل'} الجلب من مصرف ليبيا المركزي`);
  return res.json({
    success: true,
    enabled,
    status: getCblStatusInfo(),
    message: enabled ? "فُعّل جلب المصرف المركزي في Worker." : "أُوقف جلب المصرف المركزي في Worker."
  });
});

// ─── Broadcast log (Worker-owned) ───
// Publishing runs here, so the log lives in this process's SQLite. The
// panel previously read Dollar's local copy, which stays empty/stale.
dashboardRouter.get("/api/dashboard/broadcast-log", (req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json(getBroadcastLogPage({
    platform: req.query.platform ? String(req.query.platform) : undefined,
    status: req.query.status ? String(req.query.status) : undefined,
    page: req.query.page ? String(req.query.page) : undefined,
    limit: req.query.limit ? String(req.query.limit) : undefined
  }));
});

dashboardRouter.get("/api/dashboard/broadcast-log/summary", (_req: Request, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  return res.json({ ...getBroadcastLogSummary(), activeRetryQueueCount: getRetryQueueCount() });
});

// ─── 3. Trigger Allowed Job on Demand ───
dashboardRouter.post("/api/dashboard/trigger", async (req: Request, res: Response) => {
  const { action } = req.body || {};

  addLog("info", "لوحة التحكم", `طلب المستخدم تنفيذ إجراء: [${action || "غير محدد"}]`);

  try {
    switch (action) {
      case "cbl": {
        const result = await runJobSafely(
          "official_rates_scraper",
          "جلب وتحديث أسعار مصرف ليبيا المركزي الرسمي (يدوي من اللوحة)",
          // fetchOfficialRates itself broadcasts once after a new save (or
          // when today's bulletin was saved but not yet broadcast). An
          // extra manual broadcast here duplicated the bulletin and ran
          // even when the window/daily guard fetched nothing.
          async () => fetchOfficialRates(true, true)
        );
        return res.json({
          success: result === true,
          message: result === true
            ? "جُلبت نشرة المصرف المركزي وحُفظت."
            : "لم يُجلب جديد: خارج نافذة 09:00–11:00 طرابلس، أو حُفظت نشرة اليوم، أو تعذر المصدر. راجع حالة CBL والسجل.",
          result
        });
      }

      case "broadcast_official":
      case "broadcast_cbl": {
        const result = await runJobSafely(
          "official_rates_broadcast",
          "نشر نشرة أسعار مصرف ليبيا المركزي الرسمية",
          async () => await broadcastOfficialRates(false, "all", true)
        );
        return res.status(result ? 200 : 503).json({
          success: !!result,
          message: result ? "تم نشر نشرة المصرف المركزي بنجاح على القنوات!" : "تعذر نشر النشرة الرسمية، يرجى مراجعة سجلات الاتصال بالمنصات",
          error: result ? undefined : "تعذر نشر النشرة الرسمية، يرجى مراجعة سجلات الاتصال بالمنصات",
          result
        });
      }

      case "telegram": {
        const result = await runJobSafely(
          "parallel_rates_scraper",
          "جلب وتحديث أسعار السوق الموازي وتيليجرام (يدوي من اللوحة)",
          async () => await fetchParallelRatesFromTelegram()
        );
        // null = skipped (busy, too recent, timed out or job backoff) and
        // false = ran but found no change / fetch disabled. Neither is a
        // successful manual fetch, so do not toast completion for them.
        if (result === null) return res.status(503).json({ success: false,
          message: "لم يُنفذ جلب تيليجرام: مهمة جارية أو محاولة قريبة أو مهلة منتهية. راجع حالة المهمة.", result });
        return res.json({ success: true,
          message: result ? "جُلبت أسعار تيليجرام وحُفظت التغييرات." : "اكتمل فحص تيليجرام دون تغيير محفوظ (أو الجلب متوقف).", result });
      }

      case "refresh": {
        const result = await runJobSafely(
          "periodic_supabase_sync",
          "تحديث شامل ومزامنة الأسعار مع سوبابيس (يدوي من اللوحة)",
          async () => {
            await fetchParallelRatesFromTelegram();
            await fetchOfficialRates(true, true);
            return true;
          }
        );
        if (result !== true) return res.status(503).json({ success: false,
          message: "لم تكتمل دورة التحديث الشاملة؛ راجع حالة المهمة وسجل العمليات.", result });
        return res.json({ success: true, message: "تم تنفيذ دورة التحديث الشاملة", result });
      }

      case "ai": {
        const result = await runJobSafely(
          "ai_rates_extraction",
          "استخراج وتحليل الأسعار بالذكاء الاصطناعي (يدوي من اللوحة)",
          async () => {
            const sampleText = "سعر الدولار اليوم في طرابلس 7.15 واليورو 7.65 وكسر الذهب 18 بـ 385";
            return await extractRatesWithAI(sampleText, "قناة_الاختبار");
          }
        );
        if (!Array.isArray(result)) return res.status(503).json({ success: false,
          message: "لم يكتمل تحليل الذكاء الاصطناعي؛ راجع حالة المهمة.", result });
        return res.json({ success: true,
          message: result.length ? `استخرج الذكاء الاصطناعي ${result.length} سعراً من نص الاختبار.` :
            "اكتمل الاختبار دون استخراج (المفتاح غائب أو الحصة متوقفة أو لا مطابقة).", result });
      }

      case "maintenance": {
        const result = await runJobSafely(
          "database_cleanup",
          "تنظيف البيانات القديمة وحفظ سجل الشهر (يدوي من اللوحة)",
          async () => {
            await cleanupOldData();
            await cleanupUserLogs();
            monitorMemory();
            return true;
          }
        );
        return res.status(result === true ? 200 : 503).json({ success: result === true,
          message: result === true ? "تم تنفيذ الصيانة مع الحفاظ على قراءات الشهر" : "لم يكتمل التنظيف؛ راجع حالة المهمة وسجل العمليات", result });
      }

      case "gc": {
        if (global.gc) {
          global.gc();
          addLog("success", "الذاكرة", "تم تشغيل Garbage Collection بنجاح وتحرير الذاكرة");
          return res.json({ success: true, message: "تم تحرير الذاكرة بنجاح" });
        } else {
          addLog("warn", "الذاكرة", "Garbage Collection غير متاح بدون راية --expose-gc");
          return res.status(503).json({ success: false, message: "تحرير الذاكرة اليدوي غير متاح في هذه العملية (بدون --expose-gc)؛ لم يُنفذ شيء." });
        }
      }

      case "telegram_reconnect": {
        addLog("info", "تيليجرام", "جاري إعادة الاتصال وتنشيط عميل تيليجرام...");
        await initializeTelegram(true);
        const connected = !!(activeClient && activeClient.connected);
        return res.status(connected ? 200 : 503).json({ success: connected,
          message: connected ? "اتصل تيليجرام بنجاح" : "أُعيدت المحاولة لكن تيليجرام ما يزال غير متصل؛ راجع الجلسة والسجل." });
      }

      case "whatsapp_reconnect": {
        if (req.body?.forceNew !== undefined && typeof req.body.forceNew !== 'boolean') {
          return res.status(400).json({ success: false, error: 'forceNew يجب أن تكون قيمة منطقية.' });
        }
        const forceNew = req.body?.forceNew === true;
        addLog("info", "واتساب", forceNew ? "قطع وحذف الجلسة القديمة وبدء اتصال واتساب جديد بباركود..." : "جاري إعادة تهيئة وتنشيط جلسة واتساب...");
        await whatsappManager.initClient({ forceNewSession: forceNew });
        const status = whatsappManager.getStatus();
        if (status.status === 'error') {
          return res.status(502).json({ success: false, status,
            message: status.lastError || 'تعذر بدء اتصال واتساب.' });
        }
        return res.json({ success: true, status,
          message: status.status === 'connected' ? "واتساب متصل" :
            status.status === 'scan_qr' ? "امسح رمز QR لربط واتساب" :
            forceNew ? "حُذفت الجلسة القديمة وبدأ توليد باركود جديد" : "بدأت إعادة تهيئة واتساب" });
      }

      case "broadcast_test": {
        addLog("info", "البث والنشر", "إرسال نشرة تجريبية إلى القنوات والمجموعات...");
        const usd = rates.parallel.USD || rates.parallel.usd;
        const eur = rates.parallel.EUR || rates.parallel.eur;
        if (!(usd > 0 && eur > 0)) throw new Error('لا توجد أسعار مؤكدة لاختبار النشرة');
        const sampleMsg = `📢 *تجربة بث مباشر من لوحة التحكم*\n\n💵 الدولار: ${Number(usd).toFixed(2)} د.ل\n💶 اليورو: ${Number(eur).toFixed(2)} د.ل\n🕒 التوقيت: ${new Date().toLocaleTimeString('ar-LY')}`;
        const broadcastResult = await broadcastToSocialMedia(sampleMsg, true, 'all', true);
        return res.json({ success: true, message: "تم إرسال النشرة التجريبية", broadcastResult });
      }

      // Exact manual runs for the scheduled jobs shown in the jobs tab, so
      // each row's button runs that job instead of a generic refresh.
      case "memory_watchdog":
      case "user_logs_cleanup":
      case "health_monitor":
      case "connection_monitor":
      case "rates_auto_refresh": {
        const runners: Record<string, () => Promise<unknown>> = {
          memory_watchdog: () => runJobSafely('memory_watchdog', 'مراقبة استهلاك الذاكرة',
            async () => { monitorMemory(); return true; }, { timeoutMs: 15000 }),
          user_logs_cleanup: () => runJobSafely('user_logs_cleanup', 'تنظيف سجلات المستخدمين المؤقتة',
            async () => { cleanupUserLogs(); return true; }, { timeoutMs: 15000 }),
          health_monitor: () => runJobSafely('health_monitor', 'مراقب الصحة والنسخ الاحتياطي',
            async () => { await backupAlertService.checkHealth(); return true; }, { timeoutMs: 120000 }),
          connection_monitor: () => runConnectionMonitorJob(),
          rates_auto_refresh: () => runRatesAutoRefreshJob()
        };
        const result = await runners[action]();
        if (result === null || result === undefined) return res.status(503).json({ success: false,
          message: "لم تُنفذ المهمة: جارية الآن أو في فترة انتظار بعد فشل متكرر أو انتهت مهلتها. راجع حالتها في القائمة." });
        return res.json({ success: true, message: "اكتملت المهمة.", result: result === true ? true : undefined });
      }

      default:
        return res.status(400).json({ success: false, error: `إجراء غير معروف: ${action}` });
    }
  } catch (err: any) {
    addLog("error", "لوحة التحكم", `خطأ أثناء تنفيذ الإجراء ${action}: ${err?.message || err}`);
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// ─── 4. Update or Override a Rate Manually ───
dashboardRouter.post("/api/dashboard/update-rate", async (req: Request, res: Response) => {
  const { code, rate } = req.body || {};
  const numRate = Number(rate);

  if (!code || !Number.isFinite(numRate) || numRate <= 0) {
    return res.status(400).json({ success: false, error: "كود العملة والقيمة مطلوبة ويجب أن تكون رقماً موجباً" });
  }

  const normalizedCode = String(code).trim().toUpperCase() === 'GOLD'
    ? 'GOLD_SCRAP_18' : String(code).trim().toUpperCase();
  const term = appConfig.terms.find(t => t.id === normalizedCode && t.id !== 'OFFICIAL_USD');
  if (!term || numRate < term.min || numRate > term.max) {
    return res.status(400).json({ success: false, error: "العملة أو السعر خارج النطاق المسموح" });
  }
  // Typo guard: a jump far from the stored price needs explicit
  // confirmation; it is never silently blocked or silently saved.
  const suspicious = findSuspiciousManualPrices(
    [{ code: normalizedCode, name: term.name, proposed: numRate }], rates.parallel);
  if (suspicious.length && req.body?.confirmSuspicious !== true) {
    return res.status(409).json({ success: false, requiresConfirmation: true,
      suspicious, error: suspiciousManualPricesMessage(suspicious) });
  }
  try {
    const changes = await commitParallelRates([{ code: normalizedCode, value: numRate, time: Date.now(), source: 'تعديل يدوي' }], true);
    if (changes.length) await broadcastRateChanges(changes, false, 'all', false);
    return res.json({ success: true, queued: changes.length > 0,
      message: changes.length ? "تم حفظ السعر ودمجه في طابور النشر التلقائي" : "تم حفظ السعر ومزامنته بنجاح",
      code: normalizedCode, rate: numRate, lastUpdated: rates.lastUpdated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: "تعذر حفظ السعر، لم يتم تغيير البيانات" });
  }
});

// ─── 4b. Manual Batch Price Entry & Auto Broadcast (Currencies or Metals) ───
dashboardRouter.post("/api/dashboard/manual-rates-batch", async (req: Request, res: Response) => {
  const { category = "currencies", items, autoBroadcast = true, broadcastTarget = "all" } = req.body || {};
  if (!['currencies', 'metals'].includes(category) || typeof autoBroadcast !== 'boolean' ||
      !['all', 'telegram', 'facebook'].includes(broadcastTarget)) {
    return res.status(400).json({ success: false, error: "خيارات التحديث أو النشر غير صحيحة" });
  }

  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return res.status(400).json({ success: false, error: "قائمة العناصر المدخلة فارغة" });
  }

  // Filter only items that are selected and have a valid positive rate
  const selectedItems = items.filter((item: any) => item && item.selected === true);

  if (selectedItems.length === 0) {
    return res.status(400).json({ success: false, error: "يرجى تحديد عنصر واحد على الأقل وإدخال سعر صحيح أكبر من الصفر" });
  }

  const isMetals = category === "metals";
  const catLabelAr = isMetals ? "الذهب والمعادن" : "العملات";

  addLog(
    "info",
    "تعديل يدوي جماعي",
    `بدء تحديث يدوي لـ ${selectedItems.length} صنف من أصناف [${catLabelAr}] مع الدمج في طابور النشر التلقائي`
  );

  const entries = selectedItems.map((item: any) => {
    const raw = String(item.code || '').trim().toUpperCase();
    return { code: raw === 'GOLD' ? 'GOLD_SCRAP_18' : raw,
      value: Number(item.newRate), time: Date.now(), source: 'تعديل يدوي جماعي' };
  });
  if (entries.some((entry: any) => {
    const term = appConfig.terms.find(t => t.id === entry.code && t.id !== 'OFFICIAL_USD');
    return !term || !Number.isFinite(entry.value) || entry.value < term.min || entry.value > term.max;
  }) || new Set(entries.map((entry: any) => entry.code)).size !== entries.length) {
    return res.status(400).json({ success: false, error: "تحقق من العملات والأسعار المحددة، دون تكرار" });
  }
  const suspicious = findSuspiciousManualPrices(entries.map((entry: any) => ({
    code: entry.code,
    name: appConfig.terms.find(t => t.id === entry.code)?.name || entry.code,
    proposed: entry.value
  })), rates.parallel);
  if (suspicious.length && req.body?.confirmSuspicious !== true) {
    return res.status(409).json({ success: false, requiresConfirmation: true,
      suspicious, error: suspiciousManualPricesMessage(suspicious) });
  }
  let broadcastUpdates: Array<{ id: string; name: string; oldVal: number; newVal: number; flag: string }>;
  try {
    const changes = await commitParallelRates(entries, true);
    broadcastUpdates = entries.map((entry: any) => {
      const change = changes.find(item => item.id === entry.code);
      const term = appConfig.terms.find(item => item.id === entry.code)!;
      return change || { id: entry.code, name: term.name, flag: term.flag || 'ly',
        oldVal: entry.value, newVal: entry.value };
    });
  } catch (err) {
    return res.status(500).json({ success: false, persisted: false, error: "تعذر حفظ الأسعار، لم يتم تغيير البيانات أو نشرها" });
  }
  const updatedCodes = entries.map((entry: any) => entry.code);
  const dbPersisted = true;

  // 3. Intelligent Professional Auto Broadcast
  let broadcastSuccess = false;
  let broadcastError: string | null = null;

  // Owner policy: manual saves always merge into the automatic queue,
  // respecting quiet hours/cooldown; never an immediate side publish.
  void autoBroadcast; void broadcastTarget;
  const changedUpdates = broadcastUpdates.filter(item => item.newVal !== item.oldVal);
  if (changedUpdates.length > 0) {
    try {
      changedUpdates.sort((a, b) => getBroadcastDisplayRank(a) - getBroadcastDisplayRank(b));
      await broadcastRateChanges(changedUpdates, false, 'all', false);
      broadcastSuccess = true;
      addLog("success", "طابور النشر", `دُمجت نشرة [${catLabelAr}] في طابور النشر التلقائي (${changedUpdates.length} صنف متغير)`);
    } catch (bcErr: any) {
      broadcastError = bcErr?.message || String(bcErr);
      addLog("error", "طابور النشر", `تعذر دمج نشرة [${catLabelAr}] في الطابور: ${broadcastError}`);
    }
  }

  addLog(
    "success",
    "تعديل يدوي جماعي",
    `تم تحديث ${updatedCodes.length} صنف في قاعدة البيانات [${catLabelAr}]`
  );

  return res.json({
    success: true,
    message: broadcastSuccess 
      ? `تم حفظ أسعار ${updatedCodes.length} صنف ودمج المتغير منها في طابور النشر التلقائي`
      : `تم حفظ أسعار ${updatedCodes.length} صنف بنجاح في قاعدة البيانات${broadcastError ? ` (تعذر الدمج في الطابور: ${broadcastError})` : ''}`,
    category,
    updatedCount: updatedCodes.length,
    updatedCodes,
    persisted: dbPersisted,
    broadcasted: false, queued: broadcastSuccess,
    broadcastError,
    lastUpdated: rates.lastUpdated,
    rates: rates.parallel
  });
});

// ─── 5. Custom Message Broadcast to Channels ───
dashboardRouter.post("/api/dashboard/broadcast-custom", async (req: Request, res: Response) => {
  const { message, target = "all", isTest = false } = req.body || {};
  if (!['all', 'telegram', 'facebook'].includes(target) || typeof isTest !== 'boolean' ||
      typeof message !== 'string' || message.length > 4000) {
    return res.status(400).json({ success: false, error: "تحقق من الرسالة ومنصة النشر" });
  }

  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ success: false, error: "نص الرسالة مطلوب" });
  }

  addLog("info", "البث والنشر", `إرسال رسالة مخصصة إلى (${target}) ${isTest ? '[تجريبي]' : '[نشر فعلي]'}`);

  try {
    const result = await broadcastToSocialMedia(message.trim(), Boolean(isTest), target as any, true);
    return res.json({ success: true, message: "تم إرسال الرسالة إلى قنوات النشر", result });
  } catch (err: any) {
    addLog("error", "البث والنشر", `فشل إرسال المنشور: ${err?.message || err}`);
    const sentTargets: string[] = Array.isArray(err?.sentTargets) ? err.sentTargets : [];
    return res.status(502).json({ success: false, sentTargets,
      error: safeErrorText(err) + (sentTargets.length ?
        ` — لكنه وصل فعلاً إلى ${sentTargets.join(' و')}؛ لا تعيد الإرسال للكل حتى لا يتكرر هناك.` : '') });
  }
});

dashboardRouter.get('/api/dashboard/broadcast/reel', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getFacebookReelStatus());
});

dashboardRouter.post('/api/dashboard/broadcast/reel', (_req, res) => {
  if (!startFacebookReel(true)) {
    return res.status(409).json({ success: false, error: 'تعذر بدء الريلز: تحقق من حالة النشر وإعدادات صفحة فيسبوك.', ...getFacebookReelStatus() });
  }
  return res.status(202).json({ success: true, ...getFacebookReelStatus() });
});

dashboardRouter.post('/api/dashboard/broadcast/reel/preview', (_req, res) => {
  if (!startFacebookReelPreview()) {
    return res.status(409).json({ success: false, error: 'تعذر بدء اختبار الريلز. تحقق من الحالة وانتظر خمس دقائق بين الاختبارات.' });
  }
  return res.status(202).json({ success: true, ...getFacebookReelStatus() });
});

// ─── 5b. Smart Broadcast Queue Telemetry & Management ───
dashboardRouter.get("/api/dashboard/broadcast/queue", (req: Request, res: Response) => {
  res.json({
    success: true,
    queue: getBroadcastQueueStatus()
  });
});

dashboardRouter.post("/api/dashboard/broadcast/queue/flush", async (req: Request, res: Response) => {
  const { target = "all" } = req.body || {};
  if (!['all', 'telegram', 'facebook'].includes(target)) {
    return res.status(400).json({ success: false, error: "منصة النشر غير صحيحة" });
  }
  addLog("info", "البث والنشر", "طلب المشرف تفريغ طابور التحديثات ونشره فوراً");
  try {
    const result = await flushBroadcastQueueImmediately(target as any, true);
    return res.json(result);
  } catch (err: any) {
    addLog("error", "البث والنشر", `فشل تفريغ طابور التحديثات: ${err?.message || err}`);
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

dashboardRouter.post("/api/dashboard/broadcast/queue/clear", (req: Request, res: Response) => {
  if (req.body?.resetTimer !== undefined && typeof req.body.resetTimer !== 'boolean') {
    return res.status(400).json({ success: false, error: 'resetTimer يجب أن تكون قيمة منطقية.' });
  }
  const resetTimer = req.body?.resetTimer !== false;
  const result = clearBroadcastQueue(resetTimer);
  const logMsg = resetTimer
    ? `تم مسح ${result.count} عنصر من طابور التحديثات وتصفير عداد وقت النشر للبدء من جديد`
    : `تم مسح ${result.count} عنصر من طابور التحديثات دون تصفير العداد`;
  addLog("info", "البث والنشر", logMsg);
  res.json({ 
    success: true, 
    count: result.count, 
    cooldownReset: result.cooldownReset,
    cooldownRemainingSeconds: result.cooldownRemainingSeconds,
    message: resetTimer 
      ? `تم مسح ${result.count} عنصر وتصفير عداد الوقت للبدء من جديد (${Math.round(result.cooldownRemainingSeconds / 60)} دقيقة)` 
      : `تم مسح ${result.count} عنصر من الطابور` 
  });
});

dashboardRouter.post("/api/dashboard/broadcast/cooldown/reset", (req: Request, res: Response) => {
  if (req.body?.toZero !== undefined && typeof req.body.toZero !== 'boolean') {
    return res.status(400).json({ success: false, error: 'toZero يجب أن تكون قيمة منطقية.' });
  }
  const toZero = req.body?.toZero === true;
  const result = resetBroadcastCooldown(toZero);
  const logMsg = toZero 
    ? "تم تصفير فترة الانتظار وإتاحة النشر فوراً" 
    : `تمت إعادة تشغيل عداد فترة الانتظار للبدء من جديد (${Math.round(result.cooldownRemainingSeconds / 60)} دقيقة)`;
  addLog("info", "البث والنشر", logMsg);
  res.json({
    success: true,
    toZero,
    cooldownRemainingSeconds: result.cooldownRemainingSeconds,
    message: logMsg
  });
});

// 👁️ معاينة شكل المنشور الموحد قبل النشر
dashboardRouter.get("/api/dashboard/broadcast/queue/preview", (req: Request, res: Response) => {
  try {
    const preview = getBroadcastQueuePreview();
    res.json({ success: true, ...preview });
  } catch (err: any) {
    res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// ❌ حذف عملة محددة من طابور التحديثات
dashboardRouter.post("/api/dashboard/broadcast/queue/remove-item", (req: Request, res: Response) => {
  const { id } = req.body || {};
  if (!id) return res.status(400).json({ success: false, error: "معرف العملة مطلوب" });

  const result = removeQueueItem(String(id));
  if (result.success) {
    addLog("info", "البث والنشر", `تم استبعاد [${result.removedName || id}] من طابور التحديثات`);
    return res.json({ 
      success: true, 
      message: `تم استبعاد ${result.removedName || id} من الطابور بنجاح`, 
      removedName: result.removedName,
      remainingCount: result.remainingCount 
    });
  } else {
    return res.status(404).json({ success: false, error: "العنصر غير موجود في الطابور أو تمت إزالته مسبقاً" });
  }
});

// 🖼️ معاينة بطاقة فيسبوك المولدة محلياً قبل النشر
dashboardRouter.get("/api/dashboard/broadcast/facebook-card-preview", async (req: Request, res: Response) => {
  try {
    const card = await requestFacebookMarketCard();
    return res.json({
      success: true,
      empty: card.empty,
      revision: card.revision,
      caption: card.caption,
      imageBase64: card.empty ? null : `data:image/png;base64,${card.image.toString("base64")}`
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

dashboardRouter.post("/api/dashboard/broadcast/settings/save", async (req: Request, res: Response) => {
  const { 
    minBroadcastIntervalMinutes, 
    minPriceChangeThreshold, 
    aggregationWindowSeconds, 
    hourlyPostLimit,
    smartConsolidatedPost,
    telegramAutoPost,
    facebookAutoPost,
    facebookReelsEnabled,
    quietHoursEnabled,
    quietHoursStart,
    quietHoursEnd,
    facebookPostTimes
  } = req.body || {};

  const numericSettings = { minBroadcastIntervalMinutes, minPriceChangeThreshold, aggregationWindowSeconds, hourlyPostLimit };
  const bounds = { minBroadcastIntervalMinutes: [1, 180], minPriceChangeThreshold: [0.001, 10000],
    aggregationWindowSeconds: [10, 300], hourlyPostLimit: [1, 20] };
  const candidate = { ...appConfig };
  if (facebookPostTimes !== undefined) {
    if (!Array.isArray(facebookPostTimes) || facebookPostTimes.length !== 3 || facebookPostTimes.some(time => typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
      return res.status(400).json({ success: false, error: 'حدد ثلاثة مواعيد صحيحة لنشرات فيسبوك.' });
    }
    const minutes = facebookPostTimes.map(time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))).sort((a, b) => a - b);
    if (minutes.some((minute, i) => minutes[(i + 1) % 3] + (i === 2 ? 1440 : 0) - minute < 120)) {
      return res.status(400).json({ success: false, error: 'اترك ساعتين على الأقل بين نشرات فيسبوك.' });
    }
    candidate.facebookPostTimes = [...facebookPostTimes].sort();
  }
  for (const [key, value] of Object.entries(numericSettings)) {
    if (value === undefined) continue;
    const [min, max] = bounds[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max ||
        (key !== 'minPriceChangeThreshold' && !Number.isInteger(value))) {
      return res.status(400).json({ success: false, error: 'قيم شروط النشر خارج النطاق المسموح.' });
    }
    candidate[key] = value;
  }
  for (const [key, value] of Object.entries({ smartConsolidatedPost, telegramAutoPost, facebookAutoPost, facebookReelsEnabled, quietHoursEnabled })) {
    if (value === undefined) continue;
    if (typeof value !== 'boolean') return res.status(400).json({ success: false, error: 'حالة التفعيل يجب أن تكون منطقية.' });
    candidate[key] = value;
  }
  for (const [key, value] of Object.entries({ quietHoursStart, quietHoursEnd })) {
    if (value === undefined) continue;
    if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      return res.status(400).json({ success: false, error: 'أدخل وقتًا صحيحًا بصيغة HH:mm.' });
    }
    candidate[key] = value;
  }
  const quiet = normalizeQuietHours(candidate.quietHoursStart, candidate.quietHoursEnd);
  candidate.quietHoursStart = quiet.start;
  candidate.quietHoursEnd = quiet.end;
  if (!await saveConfigToSupabase(candidate)) {
    return res.status(503).json({ success: false, error: 'تعذر حفظ إعدادات النشر. أعد المحاولة.' });
  }
  Object.assign(appConfig, candidate);

  const quietInfo = appConfig.quietHoursEnabled ? ` | صمت ليلي (${appConfig.quietHoursStart} - ${appConfig.quietHoursEnd})` : '';
  addLog("info", "إعدادات النشر", `تم تحديث شروط النشر التلقائي: فاصل ${appConfig.minBroadcastIntervalMinutes}د | فارق ${appConfig.minPriceChangeThreshold}د.ل | تجميع ${appConfig.aggregationWindowSeconds}ث${quietInfo}`);
  res.json({
    success: true,
    message: "تم حفظ إعدادات وشروط النشر التلقائي بنجاح",
    config: {
      facebookReelsEnabled: appConfig.facebookReelsEnabled === true,
      facebookPostTimes: appConfig.facebookPostTimes,
      minBroadcastIntervalMinutes: appConfig.minBroadcastIntervalMinutes,
      minPriceChangeThreshold: appConfig.minPriceChangeThreshold,
      aggregationWindowSeconds: appConfig.aggregationWindowSeconds,
      hourlyPostLimit: appConfig.hourlyPostLimit,
      smartConsolidatedPost: appConfig.smartConsolidatedPost,
      telegramAutoPost: appConfig.telegramAutoPost,
      facebookAutoPost: appConfig.facebookAutoPost,
      quietHoursEnabled: appConfig.quietHoursEnabled,
      quietHoursStart: appConfig.quietHoursStart,
      quietHoursEnd: appConfig.quietHoursEnd
    }
  });
});

// ─── 5c. Sources & Channels Management Endpoints ───
dashboardRouter.get("/api/dashboard/sources", async (req: Request, res: Response) => {
  try {
    const reachableChats = await whatsappManager.getReachableChats().catch(() => []);
    res.json({
      success: true,
      telegramChannels: appConfig.channels || [],
      whatsappSources: whatsappManager.getSources(),
      whatsappStatus: whatsappManager.getStatus().status,
      whatsappReachableChats: reachableChats
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

const SAVE_FAILED = 'تعذر حفظ الإعدادات في قاعدة البيانات. لم يتغير شيء؛ أعد المحاولة.';

dashboardRouter.post("/api/dashboard/sources/telegram/add", async (req: Request, res: Response) => {
  const cleanChannel = normalizeTelegramUsername(req.body?.channel);
  if (!cleanChannel) {
    return res.status(400).json({ success: false, error: "معرف القناة غير صالح: حروف وأرقام وشرطة سفلية، يبدأ بحرف (5–32 حرفاً)، أو رابط t.me." });
  }
  if ((appConfig.channels || []).some(c => c.toLowerCase() === cleanChannel.toLowerCase())) {
    return res.status(400).json({ success: false, error: "القناة موجودة بالفعل في قائمة المراقبة" });
  }
  if (!await saveConfigCandidate(c => { c.channels = [...(c.channels || []), cleanChannel]; })) {
    return res.status(503).json({ success: false, error: SAVE_FAILED });
  }
  addLog("info", "إدارة المصادر", `تم إضافة قناة تيليجرام جديدة: @${cleanChannel}`);
  res.json({ success: true, message: `تم إضافة القناة @${cleanChannel} بنجاح!`, channels: appConfig.channels });
});

dashboardRouter.post("/api/dashboard/sources/telegram/edit", async (req: Request, res: Response) => {
  const cleanOld = normalizeTelegramUsername(req.body?.oldChannel);
  const cleanNew = normalizeTelegramUsername(req.body?.newChannel);
  if (!cleanOld || !cleanNew) {
    return res.status(400).json({ success: false, error: "معرف القناة الجديد غير صالح: حروف وأرقام وشرطة سفلية، يبدأ بحرف (5–32 حرفاً)." });
  }
  const idx = (appConfig.channels || []).findIndex(c => c.toLowerCase() === cleanOld.toLowerCase());
  if (idx === -1) return res.status(404).json({ success: false, error: "القناة المراد تعديلها غير موجودة" });
  if (appConfig.channels.some((c, i) => i !== idx && c.toLowerCase() === cleanNew.toLowerCase())) {
    return res.status(400).json({ success: false, error: "القناة الجديدة موجودة بالفعل في قائمة المراقبة" });
  }
  if (!await saveConfigCandidate(c => { c.channels[idx] = cleanNew; })) {
    return res.status(503).json({ success: false, error: SAVE_FAILED });
  }
  addLog("info", "إدارة المصادر", `تم تعديل اسم قناة تيليجرام من @${cleanOld} إلى @${cleanNew}`);
  res.json({ success: true, message: "تم تعديل اسم القناة بنجاح", channels: appConfig.channels });
});

dashboardRouter.post("/api/dashboard/sources/telegram/delete", async (req: Request, res: Response) => {
  const cleanChannel = normalizeTelegramUsername(req.body?.channel);
  if (!cleanChannel) return res.status(400).json({ success: false, error: "لم يتم تحديد قناة صالحة للحذف" });
  const idx = (appConfig.channels || []).findIndex(c => c.toLowerCase() === cleanChannel.toLowerCase());
  if (idx === -1) return res.status(404).json({ success: false, error: "القناة غير موجودة في قائمة المراقبة" });
  if (!await saveConfigCandidate(c => { c.channels.splice(idx, 1); })) {
    return res.status(503).json({ success: false, error: SAVE_FAILED });
  }
  addLog("info", "إدارة المصادر", `تم حذف قناة تيليجرام: @${cleanChannel}`);
  res.json({ success: true, message: `تم حذف القناة @${cleanChannel} بنجاح`, channels: appConfig.channels });
});

dashboardRouter.post("/api/dashboard/sources/whatsapp/refresh", async (req: Request, res: Response) => {
  if (whatsappManager.getStatus().status !== 'connected') {
    return res.status(409).json({ success: false,
      error: 'واتساب غير متصل الآن؛ القائمة الظاهرة آخر ما عُرف سابقاً وليست مزامنة حية. اربط الحساب أولاً.' });
  }
  try {
    const chats = await whatsappManager.getReachableChats(true);
    const groups = chats.filter(c => c.type === 'group' || c.type === 'channel').length;
    res.json({
      success: true,
      message: `تمت مزامنة ${groups} مجموعة وقناة من حساب واتساب`,
      whatsappSources: whatsappManager.getSources(),
      chats
    });
  } catch (err: any) {
    res.status(502).json({ success: false, error: 'تعذرت مزامنة مجموعات واتساب: ' + safeErrorText(err) });
  }
});

dashboardRouter.post("/api/dashboard/sources/whatsapp/toggle", async (req: Request, res: Response) => {
  const { jid: rawJid, enabled } = req.body || {};
  const jid = typeof rawJid === 'string' ? rawJid.trim() : '';
  if (!jid || typeof enabled !== 'boolean') {
    return res.status(400).json({ success: false, error: 'معرف المصدر وحالة التفعيل غير صالحين.' });
  }
  if (isAutomaticWhatsAppSource(jid)) {
    if (!enabled) return res.status(409).json({ success: false, error: 'القنوات والمجموعات مفعّلة تلقائيًا. استخدم زر إيقاف استخراج واتساب لإيقاف المعالجة.' });
    const sources = whatsappManager.getSources();
    return res.json({ success: true, item: sources.find(source => source.jid === jid) || { jid, name: jid, enabled: true }, whatsappSources: sources });
  }
  if (!await saveConfigCandidate(c => {
    c.whatsappSources = c.whatsappSources || [];
    const item = c.whatsappSources.find(s => s.jid === jid);
    if (item) item.enabled = enabled;
    else c.whatsappSources.push({ jid, name: jid, enabled });
  })) return res.status(503).json({ success: false, error: SAVE_FAILED });
  const item = appConfig.whatsappSources?.find(s => s.jid === jid);
  addLog("info", "إدارة المصادر", `تم ${enabled ? 'تفعيل' : 'تعطيل'} استخراج الأسعار من مصدر واتساب: ${item?.name || jid}`);
  res.json({ success: true, item, whatsappSources: whatsappManager.getSources() });
});

dashboardRouter.post("/api/dashboard/sources/whatsapp/add", async (req: Request, res: Response) => {
  const jid = typeof req.body?.jid === 'string' ? req.body.jid.trim() : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  // A fabricated/manual JID can never receive messages, and a group/channel
  // JID added by hand becomes an undeletable automatic entry. Only a real
  // private-chat JID belongs in this manual list; groups and channels are
  // discovered from the account automatically.
  if (!/^\d{5,15}(@s\.whatsapp\.net|@lid)$/.test(jid) || !name || name.length > 120) {
    return res.status(400).json({ success: false,
      error: "أدخل اسماً ومعرف محادثة خاصة حقيقياً بصيغة الرقم@s.whatsapp.net. المجموعات والقنوات تظهر تلقائياً بعد الربط والمزامنة." });
  }
  if ((appConfig.whatsappSources || []).some(s => s.jid === jid)) {
    return res.status(400).json({ success: false, error: "المصدر موجود بالفعل" });
  }
  if (!await saveConfigCandidate(c => {
    c.whatsappSources = [...(c.whatsappSources || []), { jid, name, enabled: true, type: 'chat' as const }];
  })) return res.status(503).json({ success: false, error: SAVE_FAILED });
  addLog("info", "إدارة المصادر", `تم إضافة مصدر واتساب جديد يدوياً: ${name}`);
  res.json({ success: true, message: "تم إضافة مصدر واتساب بنجاح", whatsappSources: whatsappManager.getSources() });
});

dashboardRouter.post("/api/dashboard/sources/whatsapp/delete", async (req: Request, res: Response) => {
  const jid = typeof req.body?.jid === 'string' ? req.body.jid.trim() : '';
  if (!jid) return res.status(400).json({ success: false, error: "معرف المصدر مفقود" });
  if (isAutomaticWhatsAppSource(jid)) {
    return res.status(409).json({ success: false, error: 'مصادر القنوات والمجموعات تتبع حساب واتساب تلقائيًا ولا تتطلب قائمة يدوية.' });
  }
  if (!(appConfig.whatsappSources || []).some(s => s.jid === jid)) {
    return res.status(404).json({ success: false, error: "المصدر غير موجود في القائمة اليدوية" });
  }
  if (!await saveConfigCandidate(c => {
    c.whatsappSources = (c.whatsappSources || []).filter(s => s.jid !== jid);
  })) return res.status(503).json({ success: false, error: SAVE_FAILED });
  addLog("info", "إدارة المصادر", `تم حذف مصدر واتساب: ${jid}`);
  res.json({ success: true, message: "تم حذف المصدر بنجاح", whatsappSources: whatsappManager.getSources() });
});

// ─── 6. Clear In-Memory Live Logs & On-Demand Logs Endpoint ───
dashboardRouter.get("/api/dashboard/logs", async (req: Request, res: Response) => {
  const source = req.query.source === 'persisted' ? 'persisted' : 'live';
  const limit = Math.min(Math.max(1, Number(req.query.limit) || 60), 200);
  const level = typeof req.query.level === 'string' ? req.query.level : 'all';
  if (source === 'persisted') {
    const rows = typeof getRecentPersistedErrors === 'function' ? await getRecentPersistedErrors(Math.min(limit, 30)) : [];
    return res.json({ success: true, source: 'persisted', logs: rows });
  }
  const summary = typeof getLogSummary === 'function' ? getLogSummary() : undefined;
  return res.json({
    success: true,
    source: 'live',
    logs: typeof getRecentLogs === 'function' ? getRecentLogs(limit, level) : [],
    summary
  });
});

dashboardRouter.post("/api/dashboard/clear-logs", (req: Request, res: Response) => {
  clearLogs();
  addLog("info", "السجلات", "تم مسح السجلات الحية من الذاكرة");
  res.json({ success: true });
});

// ─── 7. Accounts Management Endpoints ───
dashboardRouter.get("/api/dashboard/accounts", (req: Request, res: Response) => {
  res.json({
    success: true,
    telegram: {
      connected: !!(activeClient && activeClient.connected),
      channel: appConfig.telegramPostChannel || '',
      hasSession: !!(process.env.TELEGRAM_SESSION || appConfig.telegramSessionString),
      hasBotToken: !!appConfig.telegramBotToken
    },
    whatsapp: whatsappManager.getStatus(),
    facebook: {
      pageId: appConfig.facebookPageId || '',
      hasToken: !!appConfig.facebookAccessToken,
      autoPost: !!appConfig.facebookAutoPost
    },
    toggles: {
      cblFetchEnabled: isCblFetchEnabled,
      telegramFetchEnabled: isTelegramFetchEnabled,
      whatsappFetchEnabled: isWhatsAppFetchEnabled,
      telegramAutoPost: !!appConfig.telegramAutoPost,
      facebookAutoPost: !!appConfig.facebookAutoPost
    }
  });
});

import { 
  sendTelegramLoginCode, 
  verifyTelegramLoginCode, 
  verifyTelegram2FAPassword
} from "../services/telegramAuth.service";

// Save Telegram Session or Token
dashboardRouter.post("/api/dashboard/accounts/telegram/save", async (req: Request, res: Response) => {
  const { sessionString, botToken, postChannel } = req.body || {};
  if ([sessionString, botToken, postChannel].some(value => value !== undefined && typeof value !== 'string')) {
    return res.status(400).json({ success: false, error: 'قيم إعدادات تيليجرام يجب أن تكون نصية.' });
  }
  const channel = postChannel === undefined || !postChannel.trim() ? undefined
    : normalizeTelegramUsername(postChannel);
  if (postChannel !== undefined && postChannel.trim() && !channel) {
    return res.status(400).json({ success: false, error: 'معرف قناة النشر غير صالح: حروف وأرقام وشرطة سفلية، يبدأ بحرف (5–32 حرفاً).' });
  }
  if (botToken !== undefined && botToken.trim() && !/^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(botToken.trim())) {
    return res.status(400).json({ success: false, error: 'صيغة توكن البوت غير صالحة.' });
  }
  let sessionSaved = false;
  try {
    if (sessionString?.trim()) {
      const { apiId, apiHash } = getTelegramCredentials();
      await saveTelegramSession(apiId, apiHash, sessionString);
      sessionSaved = true;
    }
    if (!await saveConfigCandidate(c => {
      if (botToken !== undefined) c.telegramBotToken = botToken.trim();
      if (postChannel !== undefined) c.telegramPostChannel = channel || '';
    })) {
      return res.status(503).json({ success: false,
        error: (sessionSaved ? 'حُفظت الجلسة الخاصة، لكن تعذر حفظ بقية إعدادات تيليجرام. ' : '') +
          'أعد المحاولة قبل إعادة تشغيل السيرفر.' });
    }
    addLog("info", "حسابات", "تم حفظ وتحديث إعدادات جلسة تيليجرام");
    await initializeTelegram(true);
    const connected = !!(activeClient && activeClient.connected);
    return res.json({
      success: true,
      message: connected ? "تم حفظ الإعدادات والاتصال بتيليجرام بنجاح"
        : "حُفظت الإعدادات، لكن تيليجرام غير متصل الآن. راجع حالة الحساب والسجل.",
      connected
    });
  } catch (err: any) {
    return res.status(503).json({
      success: false,
      error: err?.message || 'تعذر حفظ جلسة تيليجرام الخاصة.'
    });
  }
});

// Interactive Telegram Login Step 1: Send OTP Code
dashboardRouter.post("/api/dashboard/accounts/telegram/send-code", async (req: Request, res: Response) => {
  const { phoneNumber, apiId, apiHash } = req.body || {};

  if (!phoneNumber) {
    return res.status(400).json({ success: false, error: "رقم الهاتف مطلوب" });
  }

  try {
    const result = await sendTelegramLoginCode({
      phoneNumber,
      apiId: apiId ? Number(apiId) : undefined,
      apiHash: apiHash ? String(apiHash).trim() : undefined
    });

    return res.json({
      success: true,
      message: result.isCodeViaApp 
        ? "تم إرسال كود التحقق إلى تطبيق تيليجرام الخاص بك" 
        : "تم إرسال كود التحقق عبر رسالة SMS",
      phoneCodeHash: result.phoneCodeHash
    });
  } catch (err: any) {
    addLog("error", "تسجيل دخول تيليجرام", `فشل إرسال كود التحقق: ${err?.message || err}`);
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// Interactive Telegram Login Step 2: Verify Code
dashboardRouter.post("/api/dashboard/accounts/telegram/verify-code", async (req: Request, res: Response) => {
  const { phoneCode } = req.body || {};

  if (!phoneCode) {
    return res.status(400).json({ success: false, error: "كود التحقق مطلوب" });
  }

  try {
    const result = await verifyTelegramLoginCode(phoneCode);
    return res.json(result);
  } catch (err: any) {
    addLog("error", "تسجيل دخول تيليجرام", `فشل التحقق من الكود: ${err?.message || err}`);
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// Interactive Telegram Login Step 3: Verify 2FA Password
dashboardRouter.post("/api/dashboard/accounts/telegram/verify-2fa", async (req: Request, res: Response) => {
  const { password } = req.body || {};

  if (!password) {
    return res.status(400).json({ success: false, error: "كلمة المرور الثنائية مطلوبة" });
  }

  try {
    const result = await verifyTelegram2FAPassword(password);
    return res.json(result);
  } catch (err: any) {
    addLog("error", "تسجيل دخول تيليجرام", `فشل التحقق من كلمة المرور الثنائية: ${err?.message || err}`);
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// Telegram Reconnect
dashboardRouter.post("/api/dashboard/accounts/telegram/reconnect", async (req: Request, res: Response) => {
  addLog("info", "حسابات", "طلب إعادة اتصال تيليجرام يدوياً");
  try {
    await initializeTelegram(true);
    const connected = !!(activeClient && activeClient.connected);
    return res.status(connected ? 200 : 503).json({
      success: connected,
      message: connected ? "اتصل تيليجرام بنجاح" : "أُعيدت المحاولة لكن تيليجرام ما يزال غير متصل؛ راجع الجلسة والسجل.",
      error: connected ? undefined : "تيليجرام غير متصل بعد إعادة المحاولة",
      connected
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// Telegram Disconnect
dashboardRouter.post("/api/dashboard/accounts/telegram/disconnect", async (req: Request, res: Response) => {
  addLog("info", "حسابات", "قطع اتصال جلسة تيليجرام يدوياً");
  try {
    const holdPersisted = await disconnectTelegram(true);
    if (!holdPersisted) {
      return res.status(503).json({ success: false,
        error: "قُطع اتصال تيليجرام الآن ولن يعيد المراقب وصله، لكن تعذر حفظ القطع الدائم؛ إن أُعيد تشغيل الخادم قد يتصل مجدداً. أعد القطع بعد قليل لتأكيد الحفظ." });
    }
    return res.json({ success: true, message: "قُطع اتصال تيليجرام يدوياً ولن يعيد المراقب وصله حتى تضغط إعادة الاتصال، حتى بعد إعادة تشغيل الخادم." });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

async function waitForWhatsAppQrOrConnect(maxWaitMs = 2500): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const st = whatsappManager.getStatus();
    if (st.status === 'scan_qr' && st.qrCodeUrl) break;
    if (st.status === 'connected' || st.status === 'error') break;
    await new Promise(r => setTimeout(r, 250));
  }
}

// WhatsApp Init Client (Generates QR Code if needed)
dashboardRouter.post("/api/dashboard/accounts/whatsapp/init", async (req: Request, res: Response) => {
  if (req.body?.forceNew !== undefined && typeof req.body.forceNew !== 'boolean') {
    return res.status(400).json({ success: false, error: 'forceNew يجب أن تكون قيمة منطقية.' });
  }
  const forceNew = req.body?.forceNew === true;
  addLog("info", "حسابات", forceNew ? "حذف جلسة واتساب القديمة وبدء اتصال جديد بباركود" : "تهيئة وتشغيل عميل واتساب وتوليد الرمز");
  try {
    await whatsappManager.initClient({ forceNewSession: forceNew });
    await waitForWhatsAppQrOrConnect(2500);
    const status = whatsappManager.getStatus();
    if (status.status === 'error') {
      return res.status(502).json({ success: false, status,
        error: status.lastError || 'تعذر بدء اتصال واتساب.' });
    }
    return res.json({
      success: true,
      message: status.status === 'connected' ? "واتساب متصل" :
        status.status === 'scan_qr' ? "امسح رمز QR لربط واتساب" :
        forceNew ? "حُذفت الجلسة القديمة وبدأ توليد باركود جديد" : "بدأت تهيئة واتساب",
      status
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// WhatsApp Reset Old Session & Reconnect with New QR (Preserves sources & settings)
dashboardRouter.post("/api/dashboard/accounts/whatsapp/reset-reconnect", async (req: Request, res: Response) => {
  addLog("info", "حسابات", "قطع وحذف جلسة واتساب القديمة وإعادة الاتصال بباركود جديد (مع حفظ المصادر)");
  try {
    await whatsappManager.resetAndReconnect();
    await waitForWhatsAppQrOrConnect(3000);
    const status = whatsappManager.getStatus();
    if (status.status === 'error') {
      return res.status(502).json({ success: false, status,
        error: status.lastError || 'تعذر تجهيز اتصال واتساب جديد.' });
    }
    return res.json({
      success: true,
      message: status.status === 'scan_qr' ? "حُذفت الجلسة القديمة؛ امسح رمز QR الجديد"
        : "حُذفت الجلسة القديمة وبدأ تجهيز اتصال جديد بباركود",
      status
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// WhatsApp Disconnect
dashboardRouter.post("/api/dashboard/accounts/whatsapp/disconnect", async (req: Request, res: Response) => {
  addLog("info", "حسابات", "تسجيل الخروج وحذف جلسة واتساب");
  try {
    await whatsappManager.disconnect();
    return res.json({
      success: true,
      message: "تم تسجيل الخروج وحذف جلسة واتساب بنجاح",
      status: whatsappManager.getStatus()
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// Save Facebook Settings
dashboardRouter.post("/api/dashboard/accounts/facebook/save", async (req: Request, res: Response) => {
  const { pageId, accessToken, autoPost } = req.body || {};
  if ([pageId, accessToken].some(v => v !== undefined && typeof v !== 'string') ||
      (autoPost !== undefined && typeof autoPost !== 'boolean')) {
    return res.status(400).json({ success: false, error: 'قيم إعدادات فيسبوك غير صالحة.' });
  }
  if (pageId !== undefined && pageId.trim() && !/^\d{5,}$/.test(pageId.trim())) {
    return res.status(400).json({ success: false, error: 'معرف الصفحة يجب أن يكون رقماً (Page ID)، لا اسماً أو رابطاً.' });
  }
  if (!await saveConfigCandidate(c => {
    if (pageId !== undefined) c.facebookPageId = pageId.trim();
    if (accessToken !== undefined) c.facebookAccessToken = accessToken.trim();
    if (autoPost !== undefined) c.facebookAutoPost = autoPost;
  })) return res.status(503).json({ success: false, error: SAVE_FAILED });
  addLog("info", "حسابات", "تم حفظ إعدادات الربط مع فيسبوك");
  return res.json({ success: true, message: "تم حفظ إعدادات فيسبوك بنجاح",
    facebook: { pageId: appConfig.facebookPageId || '', hasToken: !!appConfig.facebookAccessToken,
      autoPost: !!appConfig.facebookAutoPost } });
});

// Test Facebook Post
dashboardRouter.post("/api/dashboard/accounts/facebook/test", async (req: Request, res: Response) => {
  addLog("info", "حسابات", "إرسال منشور تجريبي إلى صفحة فيسبوك");
  try {
    const result = await broadcastToSocialMedia("منشور تجريبي من لوحة تحكم مؤشر الدينار الليبي", true, "facebook", true);
    return res.json({ success: true, message: "تم نشر الرسالة التجريبية على فيسبوك بنجاح!", result });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: safeErrorText(err) });
  }
});

// ─── 8. Automation & Scraping Toggles ───
dashboardRouter.post("/api/dashboard/toggles", async (req: Request, res: Response) => {
  const { cblFetchEnabled, telegramFetchEnabled, whatsappFetchEnabled,
    telegramAutoPost, facebookAutoPost } = req.body || {};
  const entries = { cblFetchEnabled, telegramFetchEnabled, whatsappFetchEnabled,
    telegramAutoPost, facebookAutoPost };
  if (Object.values(entries).some(v => v !== undefined && typeof v !== 'boolean')) {
    return res.status(400).json({ success: false, error: 'حالات التفعيل يجب أن تكون قيماً منطقية (true/false).' });
  }
  // Persist the config-backed switches first; only then apply the live
  // fetch switches, so a failed save changes nothing anywhere.
  if (!await saveConfigCandidate(c => {
    if (telegramAutoPost !== undefined) c.telegramAutoPost = telegramAutoPost;
    if (facebookAutoPost !== undefined) c.facebookAutoPost = facebookAutoPost;
  })) return res.status(503).json({ success: false, error: SAVE_FAILED });

  if (cblFetchEnabled !== undefined) {
    setCblFetchEnabled(cblFetchEnabled);
    addLog("info", "التحكم", `تم ${cblFetchEnabled ? 'تفعيل' : 'تعطيل'} الجلب من مصرف ليبيا المركزي`);
  }
  let telegramFetchPersisted = true;
  if (telegramFetchEnabled !== undefined) {
    telegramFetchPersisted = await setTelegramFetchEnabled(telegramFetchEnabled);
    addLog("info", "التحكم", `تم ${telegramFetchEnabled ? 'تفعيل' : 'تعطيل'} الجلب من قنوات تيليجرام`);
  }
  if (whatsappFetchEnabled !== undefined) {
    setWhatsAppFetchEnabled(whatsappFetchEnabled);
    addLog("info", "التحكم", `تم ${whatsappFetchEnabled ? 'تفعيل' : 'تعطيل'} الجلب من مجموعات واتساب`);
  }
  if (telegramAutoPost !== undefined) {
    addLog("info", "التحكم", `تم ${telegramAutoPost ? 'تفعيل' : 'تعطيل'} النشر التلقائي في تيليجرام`);
  }
  if (facebookAutoPost !== undefined) {
    addLog("info", "التحكم", `تم ${facebookAutoPost ? 'تفعيل' : 'تعطيل'} النشر التلقائي في فيسبوك`);
  }

  if (!telegramFetchPersisted) {
    // Applied in RAM now, but a restart would undo it: say so plainly
    // instead of reporting a durable success. One automatic retry is
    // already scheduled; toggling again also retries the save.
    return res.status(503).json({
      success: false,
      error: "طُبّق مفتاح جلب تلغرام الآن لكن تعذر حفظه الدائم؛ إن أُعيد تشغيل الخادم قبل نجاح إعادة الحفظ التلقائية سيعود لوضعه السابق. أعد المحاولة بعد قليل.",
      toggles: {
        cblFetchEnabled: isCblFetchEnabled,
        telegramFetchEnabled: isTelegramFetchEnabled,
        whatsappFetchEnabled: isWhatsAppFetchEnabled,
        telegramAutoPost: !!appConfig.telegramAutoPost,
        facebookAutoPost: !!appConfig.facebookAutoPost
      }
    });
  }

  return res.json({
    success: true,
    message: "تم تحديث إعدادات التشغيل والتحكم بنجاح",
    toggles: {
      cblFetchEnabled: isCblFetchEnabled,
      telegramFetchEnabled: isTelegramFetchEnabled,
      whatsappFetchEnabled: isWhatsAppFetchEnabled,
      telegramAutoPost: !!appConfig.telegramAutoPost,
      facebookAutoPost: !!appConfig.facebookAutoPost
    }
  });
});

// ─── 9. Ingested Messages & Extraction History ───
dashboardRouter.get("/api/dashboard/ingested-messages", (req: Request, res: Response) => {
  const records = getRecentIngestedRecords(35);
  res.json({
    success: true,
    messages: records
  });
});

// ─── 10. Currency Terms & Extraction Settings ───
dashboardRouter.get("/api/dashboard/settings/terms", (req: Request, res: Response) => {
  res.json({ success: true, terms: appConfig.terms.filter(t => t && t.id !== 'OFFICIAL_USD') });
});

dashboardRouter.post("/api/dashboard/settings/terms/save", async (req: Request, res: Response) => {
  const { id, name, regex, min, max, flag, isInverse } = req.body || {};

  if (!id || typeof id !== 'string' || !id.trim()) {
    return res.status(400).json({ success: false, error: "كود العملة (ID) مطلوب" });
  }
  if (!name || typeof name !== 'string' || !name.trim()) {
    return res.status(400).json({ success: false, error: "اسم العملة مطلوب" });
  }
  if (!regex || typeof regex !== 'string' || !regex.trim()) {
    return res.status(400).json({ success: false, error: "نمط المطابقة (Regex) مطلوب" });
  }

  // Validate regex syntax
  try {
    new RegExp(regex.trim(), 'i');
  } catch (err: any) {
    return res.status(400).json({ success: false, error: `نمط Regex غير صالح: ${err?.message || err}` });
  }

  const numMin = typeof min === 'number' ? min : NaN;
  const numMax = typeof max === 'number' ? max : NaN;

  if (!Number.isFinite(numMin) || !Number.isFinite(numMax) || numMin < 0 ||
      (isInverse !== undefined && typeof isInverse !== 'boolean') ||
      (flag !== undefined && typeof flag !== 'string') || name.length > 120 || regex.length > 2000) {
    return res.status(400).json({ success: false, error: "تحقق من النطاق الرقمي وبقية حقول العملة" });
  }
  if (numMin > numMax) {
    return res.status(400).json({ success: false, error: "الحد الأدنى لا يمكن أن يكون أكبر من الحد الأقصى" });
  }

  const termId = id.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  if (termId === 'OFFICIAL_USD') {
    return res.status(400).json({ success: false, error: "تم إلغاء كود OFFICIAL_USD نهائياً، الأسعار الرسمية تأتي حصراً من مصرف ليبيا المركزي CBL" });
  }
  const termName = name.trim();
  const termRegex = regex.trim();
  const termFlag = (flag && String(flag).trim().toLowerCase()) || 'ly';
  const termInverse = isInverse === true;

  const newTerm = {
    id: termId,
    name: termName,
    regex: termRegex,
    min: numMin,
    max: numMax,
    isInverse: termInverse,
    flag: termFlag
  };

  if (!await saveConfigCandidate(c => {
    const existingIdx = c.terms.findIndex(t => t.id === termId);
    if (existingIdx >= 0) c.terms[existingIdx] = newTerm;
    else c.terms.unshift(newTerm);
  })) return res.status(503).json({ success: false, error: SAVE_FAILED });
  addLog("info", "إعدادات العملات", `تم حفظ شروط العملة [${termName} (${termId})] بنطاق [${numMin} - ${numMax}]`);

  return res.json({
    success: true,
    message: `تم حفظ العملة [${termName}] وشروط الاستخراج في قاعدة البيانات بنجاح`,
    terms: appConfig.terms,
    term: newTerm
  });
});

dashboardRouter.post("/api/dashboard/settings/terms/delete", async (req: Request, res: Response) => {
  const { id } = req.body || {};
  if (!id) {
    return res.status(400).json({ success: false, error: "معرف العملة مطلوب للحذف" });
  }

  const existingIdx = appConfig.terms.findIndex(t => t.id === id);
  if (existingIdx === -1) {
    return res.status(404).json({ success: false, error: "العملة غير موجودة" });
  }

  const deletedTerm = appConfig.terms[existingIdx];
  if (!await saveConfigCandidate(c => { c.terms.splice(existingIdx, 1); })) {
    return res.status(503).json({ success: false, error: SAVE_FAILED });
  }
  try {
    db.prepare('DELETE FROM currency_terms WHERE id = ?').run(id);
  } catch (e) {}
  addLog("warn", "إعدادات العملات", `تم حذف العملة [${deletedTerm.name} (${deletedTerm.id})] من شروط الاستخراج`);

  return res.json({
    success: true,
    message: `تم حذف العملة [${deletedTerm.name}] بنجاح`,
    terms: appConfig.terms
  });
});

dashboardRouter.post("/api/dashboard/settings/terms/sync-db", async (req: Request, res: Response) => {
  addLog("info", "إعدادات العملات", "طلب مزامنة شروط العملات من جدول قاعدة البيانات");
  await loadConfigFromSupabase();
  return res.json({
    success: true,
    message: "تمت مزامنة العملات من قاعدة البيانات بنجاح",
    terms: appConfig.terms
  });
});

dashboardRouter.post("/api/dashboard/settings/terms/test", (req: Request, res: Response) => {
  const { id, regex, min, max, isInverse, text } = req.body || {};
  if (typeof regex !== 'string' || !regex || typeof text !== 'string' || !text ||
      text.length > 4000 || regex.length > 2000 ||
      typeof min !== 'number' || typeof max !== 'number' ||
      !Number.isFinite(min) || !Number.isFinite(max) || min > max ||
      (isInverse !== undefined && typeof isInverse !== 'boolean')) {
    return res.status(400).json({ success: false, error: "النمط والنص والنطاق الرقمي مطلوبة للاختبار" });
  }
  try {
    // Same normalization, buy/sell capture choice and per-currency scaling
    // as live extraction; the old test took the first captured number raw,
    // so it could bless a value the extractor would never accept (or the
    // reverse for EGP/TND/TRY quoted per hundred).
    const result = testExtractionTerm(
      { id: typeof id === 'string' ? id.toUpperCase() : '', regex, min, max, isInverse: isInverse === true },
      text);
    if (!result.matched) {
      return res.json({ success: true, matched: false, message: "لم يتم العثور على مطابقة في النص" });
    }
    const withinRange = result.value !== null;
    return res.json({
      success: true,
      matched: true,
      fullMatch: result.fullMatch,
      capturedValue: result.value ?? result.rawValue,
      withinRange,
      message: withinRange
        ? `✅ تطابق ناجح! تم استخراج القيمة ${result.value} وهي تقع ضمن النطاق المطلوب [${min} - ${max}]`
        : `⚠️ تم التطابق لكن القيمة بعد التحويل (${result.rawValue}) تقع خارج النطاق المشروط [${min} - ${max}]`
    });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: `خطأ في النمط: ${err?.message || err}` });
  }
});

export default dashboardRouter;
