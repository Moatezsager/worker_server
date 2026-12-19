import crypto from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { appConfig } from '../config';
import { supabase } from '../db';
import { rates } from '../state';
import { getBroadcastQueueStatus, markWeeklyEditionDelivered } from './social.service';
import { FACEBOOK_API_VERSION } from './facebook-api-version';
import { EARLY_HARVEST_FIRST_COMMENT, EARLY_HARVEST_FULL_TEXT, EARLY_HARVEST_IMAGE_BASE64, EARLY_HARVEST_TELEGRAM_HTML, EARLY_HARVEST_WEEK } from './weekly-harvest-early';
import { getTelegramFetchWindow, isTelegramFetchEnabled, sourceHealth } from './scraper.service';
import { pipelineStatus } from './db.service';
import { addLog, sanitizeErrorMessage } from '../utils/logger';
import { getLibyaTimeInfo } from '../utils/helpers';
import { buildRichPriceTableHtml, buildDynamicRichHeadline } from './rich-telegram';

/**
 * Daily off-site backup + health alerts for the free tiers.
 *
 * Backup: one small gzipped JSON document per day sent to the admin through
 * the existing Telegram bot. It contains only what is needed to rebuild the
 * service (recent rates, daily archive, extraction terms and non-secret
 * publishing settings). Sessions, tokens, passwords and visitor data are
 * never included: config is allowlisted and every value is scrubbed again.
 *
 * Monitor: one cheap Supabase read every 15 minutes (96/day) plus in-memory
 * signals. Alerts are deduplicated with a slow reminder and a recovery note.
 */

export const BACKUP_STATE_KEY = 'worker_backup_alert_state';
const SAFE_SERVER_CONFIG_KEYS = [
  'cbl_fetch_enabled', 'whatsapp_fetch_enabled', 'telegram_fetch_enabled',
  'telegram_manual_hold', 'last_official_fetch_date',
  'last_official_broadcast_date', 'last_successful_fetch_time'
];
const SAFE_CONFIG_KEYS = [
  'channels', 'terms', 'telegramPostChannel', 'telegramAutoPost', 'telegramTemplateStyle',
  'enableHttpScraper', 'enableUserTracking', 'facebookPageId', 'facebookAutoPost',
  'facebookReelsEnabled', 'facebookPostTimes', 'minBroadcastIntervalMinutes',
  'minPriceChangeThreshold', 'aggregationWindowSeconds', 'smartConsolidatedPost',
  'hourlyPostLimit', 'quietHoursEnabled', 'quietHoursStart', 'quietHoursEnd', 'apiConfig'
];
const SECRET_KEY = /(token|secret|password|passwd|session|auth|credential|api[_-]?hash|api[_-]?id|chat[_-]?id|private|cookie|bearer)/i;
const BOT_TOKEN_VALUE = /\b\d{6,}:[A-Za-z0-9_-]{25,}\b/;
const SECRET_VALUE = /(Bearer\s+[A-Za-z0-9._-]{16,}|EAA[A-Za-z0-9_-]{20,}|sbp_[A-Za-z0-9_-]{16,}|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

export function scrubSecrets(value: any): any {
  if (Array.isArray(value)) return value.map(scrubSecrets);
  if (value && typeof value === 'object') {
    const out: Record<string, any> = {};
    for (const [key, item] of Object.entries(value)) {
      if (SECRET_KEY.test(key)) continue;
      out[key] = scrubSecrets(item);
    }
    return out;
  }
  if (typeof value === 'string' && (BOT_TOKEN_VALUE.test(value) || SECRET_VALUE.test(value))) return '[محذوف]';
  return value;
}

export function sanitizeBackupConfig(config: any): Record<string, any> {
  const out: Record<string, any> = {};
  for (const key of SAFE_CONFIG_KEYS) {
    if (config && config[key] !== undefined) out[key] = scrubSecrets(config[key]);
  }
  return out;
}

export interface BackupTableSpec {
  table: string;
  select: string;
  sinceDays?: number;
  dateColumn?: string;
  limit: number;
  optional?: boolean;
}

export const BACKUP_TABLES: BackupTableSpec[] = [
  { table: 'parallel_rates', select: 'usd,rates,last_changed,recorded_at', sinceDays: 35, dateColumn: 'recorded_at', limit: 3000 },
  { table: 'official_rates', select: 'usd,rates,recorded_at', sinceDays: 180, dateColumn: 'recorded_at', limit: 500 },
  { table: 'metal_rates', select: 'rates,last_changed,recorded_at', sinceDays: 35, dateColumn: 'recorded_at', limit: 3000, optional: true },
  { table: 'rate_history_daily', select: 'source_table,local_date,mean_rates,low_rates,high_rates,last_rates,weekly_close_rates,observations,first_at,last_at', limit: 1000, optional: true },
  { table: 'price_changes_log', select: 'id,currency_code,currency_name,old_price,new_price,source,created_at', sinceDays: 35, dateColumn: 'created_at', limit: 2000, optional: true },
  // currency_terms is deliberately absent: it does not exist in production
  // Supabase (verified 2026-12-16) and lives only in Worker SQLite. The
  // authoritative extraction terms are app_config.config.terms, already
  // backed up via SAFE_CONFIG_KEYS, so reading the missing table only
  // produced a false daily warning.
  { table: 'broadcast_state', select: 'term_id,last_price,last_broadcast_time', limit: 200, optional: true }
];

export interface BackupPayload {
  format: 'lyd-index-backup';
  version: 1;
  createdAt: string;
  tables: Record<string, any[]>;
  appConfig: Record<string, any>;
  serverConfig: Array<{ key: string; value: string; updated_at?: string }>;
  counts: Record<string, number>;
  warnings: string[];
  checksum: string;
}

function checksumOf(payload: Omit<BackupPayload, 'checksum'>): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function buildBackupPayload(input: {
  createdAt: string;
  tables: Record<string, any[]>;
  appConfig: any;
  serverConfig?: Array<{ key: string; value: string; updated_at?: string }>;
  warnings?: string[];
}): BackupPayload {
  const tables: Record<string, any[]> = {};
  const counts: Record<string, number> = {};
  for (const spec of BACKUP_TABLES) {
    tables[spec.table] = scrubSecrets(Array.isArray(input.tables[spec.table]) ? input.tables[spec.table] : []);
    counts[spec.table] = tables[spec.table].length;
  }
  const serverConfig = (input.serverConfig || [])
    .filter(row => SAFE_SERVER_CONFIG_KEYS.includes(row.key))
    .map(row => ({ key: row.key, value: String(scrubSecrets(String(row.value))), updated_at: row.updated_at }));
  counts.server_config = serverConfig.length;
  const base = {
    format: 'lyd-index-backup' as const,
    version: 1 as const,
    createdAt: input.createdAt,
    tables,
    appConfig: sanitizeBackupConfig(input.appConfig),
    serverConfig,
    counts,
    warnings: input.warnings || []
  };
  return { ...base, checksum: checksumOf(base) };
}

export function encodeBackup(payload: BackupPayload): Buffer {
  return gzipSync(Buffer.from(JSON.stringify(payload), 'utf8'), { level: 9 });
}

export function decodeBackup(buffer: Buffer): BackupPayload {
  const payload = JSON.parse(gunzipSync(buffer).toString('utf8')) as BackupPayload;
  if (payload.format !== 'lyd-index-backup' || payload.version !== 1) throw new Error('صيغة النسخة غير معروفة');
  const { checksum, ...base } = payload;
  if (checksumOf(base as Omit<BackupPayload, 'checksum'>) !== checksum) throw new Error('بصمة النسخة لا تطابق محتواها');
  return payload;
}

// ─── Alert state machine ────────────────────────────────────────────────────

export interface MonitorIssue { code: string; title: string; detail: string; firstStep: string }
interface IssueState { since: number; lastAlertAt: number; alerts: number }
export interface BackupAlertState {
  lastCheckAt: number;
  lastPriceAt: number;
  lastBackupAt: number;
  lastBackupDate: string;
  lastBackupSize: number;
  lastBackupError: string;
  peerFailures: number;
  peerLastCheckAt: number;
  peerOk: boolean | null;
  issues: Record<string, IssueState>;
  apiAlertSeenIds?: string[];
  apiAlertLastSentAt?: number;
}

const emptyState = (): BackupAlertState => ({
  lastCheckAt: 0, lastPriceAt: 0, lastBackupAt: 0, lastBackupDate: '',
  lastBackupSize: 0, lastBackupError: '', peerFailures: 0, peerLastCheckAt: 0, peerOk: null, issues: {},
  apiAlertSeenIds: [], apiAlertLastSentAt: 0
});

// ─── Developer API abuse alerts (Web api-alerts, read in the health pass) ──

export interface ApiAlertItem { id: string; title: string; detail: string; ip: string; createdAt: string }

export const API_ALERT_COOLDOWN_MS = 60 * 60 * 1000;
const API_ALERT_SEEN_CAP = 200;

export function parseApiAlertsPayload(data: any): ApiAlertItem[] | null {
  const list = Array.isArray(data) ? data
    : Array.isArray(data?.alerts) ? data.alerts
    : Array.isArray(data?.items) ? data.items
    : Array.isArray(data?.data) ? data.data
    : null;
  if (!list) return null;
  const items: ApiAlertItem[] = [];
  for (const raw of list.slice(0, 100)) {
    if (!raw || typeof raw !== 'object') continue;
    if (raw.acknowledgedAt || raw.ackAt || raw.acknowledged) continue;
    const id = String(raw.id ?? '').trim();
    if (!id) continue;
    items.push({
      id,
      title: String(raw.title || raw.message || raw.type || raw.kind || 'تنبيه API').slice(0, 200),
      detail: String(raw.detail || '').slice(0, 300),
      ip: String(raw.ip || '').slice(0, 64),
      createdAt: String(raw.createdAt || raw.created_at || '').slice(0, 40)
    });
  }
  return items;
}

/**
 * New unacknowledged alerts not yet reported to the admin, aggregated into
 * at most one Telegram message per cooldown window. Held alerts stay unseen
 * so the next health pass after the cooldown reports them together.
 */
export function selectNewApiAlerts(
  alerts: ApiAlertItem[], seenIds: string[], now: number, lastSentAt: number
): { send: ApiAlertItem[]; held: boolean } {
  const seen = new Set(seenIds || []);
  const fresh = alerts.filter(alert => !seen.has(alert.id));
  if (!fresh.length) return { send: [], held: false };
  if (lastSentAt && now - lastSentAt < API_ALERT_COOLDOWN_MS) return { send: [], held: true };
  return { send: fresh, held: false };
}

export function mergeSeenApiAlertIds(seenIds: string[], sent: ApiAlertItem[]): string[] {
  return [...(seenIds || []), ...sent.map(alert => alert.id)].slice(-API_ALERT_SEEN_CAP);
}

export interface MonitorSnapshot {
  now: number;
  marketActive: boolean;
  marketOpenedAt: number;
  fetchEnabled: boolean;
  lastPriceAt: number;
  telegramLastValidAt?: number;
  supabaseOk: boolean;
  supabaseError?: string;
  queueItems: Array<{ ageSeconds?: number; attempts?: Record<string, number>; lastError?: string; retryAt?: Record<string, number> }>;
  facebookScheduleError?: string;
  backupError?: string;
  backupAgeHours?: number;
}

export const STALE_PRICE_MS = 4 * 60 * 60 * 1000;
export const REMINDER_MS = 6 * 60 * 60 * 1000;

export function evaluateMonitor(snapshot: MonitorSnapshot): MonitorIssue[] {
  const issues: MonitorIssue[] = [];
  if (!snapshot.supabaseOk) {
    issues.push({
      code: 'supabase_down', title: 'تعذر الوصول إلى قاعدة البيانات',
      detail: snapshot.supabaseError || 'فشل فحص Supabase الدوري.',
      firstStep: 'تحقق من حالة Supabase وRender، ثم أعد تشغيل Worker إن استمر الفشل.'
    });
  }
  if (snapshot.marketActive && snapshot.fetchEnabled) {
    const baseline = Math.max(snapshot.marketOpenedAt, snapshot.lastPriceAt || 0);
    const silentMs = snapshot.now - baseline;
    if (silentMs > STALE_PRICE_MS) {
      issues.push({
        code: 'stale_price', title: 'لا سعر جديد منذ أكثر من 4 ساعات داخل نافذة السوق',
        detail: `آخر نشاط سعري معروف: ${snapshot.lastPriceAt ? new Date(snapshot.lastPriceAt).toISOString() : 'غير معروف'}.`,
        firstStep: 'افتح لوحة Worker وتحقق من اتصال تلغرام وواتساب وحالة المصادر.'
      });
    } else if (snapshot.telegramLastValidAt !== undefined &&
        snapshot.now - Math.max(snapshot.marketOpenedAt, snapshot.telegramLastValidAt || 0) > STALE_PRICE_MS) {
      // Preserve the old watchdog semantics: WhatsApp success must not mask
      // a Telegram-source outage.
      issues.push({
        code: 'telegram_stale', title: 'لا سعر مقبول من تلغرام منذ أكثر من 4 ساعات داخل نافذة السوق',
        detail: `آخر سعر مقبول من تلغرام: ${snapshot.telegramLastValidAt ? new Date(snapshot.telegramLastValidAt).toISOString() : 'غير معروف'}.`,
        firstStep: 'تحقق من جلسة تلغرام وقنوات المصادر في لوحة Worker.'
      });
    }
  }
  const stuck = (snapshot.queueItems || []).filter(item =>
    (item.ageSeconds || 0) > 2 * 60 * 60 &&
    (item.lastError || Object.values(item.attempts || {}).some(n => Number(n) >= 3)));
  if (stuck.length || snapshot.facebookScheduleError) {
    issues.push({
      code: 'publish_stuck', title: 'نشر عالق أو فشل متكرر',
      detail: snapshot.facebookScheduleError || `${stuck.length} عنصر في طابور النشر منذ أكثر من ساعتين مع أخطاء أو محاولات كثيرة.`,
      firstStep: 'راجع تبويب البث والنشر في لوحة Worker قبل أي إعادة إرسال يدوية حتى لا يتكرر منشور.'
    });
  }
  if (snapshot.backupError) {
    issues.push({
      code: 'backup_failed', title: 'فشلت النسخة الاحتياطية اليومية',
      detail: snapshot.backupError,
      firstStep: 'تحقق من إعدادات البوت ومعرف محادثة الإدارة في قسم النظام والأدوات، ثم اطلب نسخة فورية من اللوحة.'
    });
  } else if ((snapshot.backupAgeHours || 0) > 48) {
    issues.push({
      code: 'backup_stale', title: 'لا نسخة احتياطية ناجحة منذ أكثر من يومين',
      detail: `عمر آخر نسخة ناجحة نحو ${Math.round(snapshot.backupAgeHours || 0)} ساعة.`,
      firstStep: 'اطلب نسخة فورية من لوحة Worker وتحقق من وصولها إلى تلغرام.'
    });
  }
  return issues;
}

export interface AlertDecision { send: MonitorIssue[]; recovered: string[]; state: BackupAlertState }

export function decideAlerts(state: BackupAlertState, issues: MonitorIssue[], now: number): AlertDecision {
  const next: BackupAlertState = { ...state, issues: { ...state.issues } };
  const send: MonitorIssue[] = [];
  const current = new Set(issues.map(issue => issue.code));
  for (const issue of issues) {
    const previous = next.issues[issue.code];
    if (!previous) {
      next.issues[issue.code] = { since: now, lastAlertAt: now, alerts: 1 };
      send.push(issue);
    } else if (now - previous.lastAlertAt >= REMINDER_MS) {
      next.issues[issue.code] = { ...previous, lastAlertAt: now, alerts: previous.alerts + 1 };
      send.push(issue);
    }
  }
  const recovered = Object.keys(next.issues).filter(code => !current.has(code));
  for (const code of recovered) delete next.issues[code];
  return { send, recovered, state: next };
}

// ─── Rich table sample (owner-requested, admin chat only) ──────────────────
// Telegram Bot API 10.1+ sendRichMessage renders a real table inside the
// message (Rich HTML <table bordered striped compact>, is_rtl for Arabic).
// This builder is pure so tests can verify the payload without sending.

export const RICH_TABLE_SAMPLE_KEY = 'worker_rich_table_sample_v4_dynamic_title';

// Every publishable parallel item (bank-check variants stay excluded, as in
// sanitizeBroadcastUpdates), grouped exactly like the channel post sections.
const RICH_SAMPLE_SECTIONS: Array<{ label: string; items: Array<{ id: string; name: string; decimals: number }> }> = [
  { label: 'العملات الأجنبية', items: [
    { id: 'USD', name: 'الدولار كاش', decimals: 2 },
    { id: 'USD_CHECKS', name: 'الدولار صكوك', decimals: 2 },
    { id: 'EUR', name: 'اليورو', decimals: 2 },
    { id: 'GBP', name: 'الجنيه الإسترليني', decimals: 2 },
    { id: 'TND', name: 'الدينار التونسي', decimals: 2 },
    { id: 'EGP', name: 'الجنيه المصري', decimals: 4 },
    { id: 'TRY', name: 'الليرة التركية', decimals: 2 },
    { id: 'JOD', name: 'الدينار الأردني', decimals: 2 },
    { id: 'AED', name: 'الدرهم الإماراتي', decimals: 2 },
    { id: 'SAR', name: 'الريال السعودي', decimals: 2 },
    { id: 'QAR', name: 'الريال القطري', decimals: 2 },
    { id: 'KWD', name: 'الدينار الكويتي', decimals: 2 },
    { id: 'BHD', name: 'الدينار البحريني', decimals: 2 },
    { id: 'CNY', name: 'اليوان الصيني', decimals: 2 },
  ]},
  { label: 'الحوالات', items: [
    { id: 'USD_TR', name: 'حوالات تركيا', decimals: 2 },
    { id: 'USD_AE', name: 'حوالات دبي', decimals: 2 },
    { id: 'USD_CN', name: 'حوالات الصين', decimals: 2 },
  ]},
  { label: 'الذهب والمعادن', items: [
    { id: 'GOLD_EXT_21', name: 'ذهب خارجي 21', decimals: 0 },
    { id: 'GOLD_EXT_18', name: 'ذهب خارجي 18', decimals: 0 },
    { id: 'GOLD_SCRAP_21', name: 'ذهب كسر 21', decimals: 0 },
    { id: 'GOLD_SCRAP_18', name: 'ذهب كسر 18', decimals: 0 },
    { id: 'GOLD_CAST_24', name: 'ذهب مسبوك 24', decimals: 0 },
    { id: 'GOLD_CAST_18', name: 'ذهب مسبوك 18', decimals: 0 },
    { id: 'GOLD_LIRA_8G', name: 'ليرة ذهب 8 جرام', decimals: 0 },
    { id: 'GOLD_LIRA_14G', name: 'ليرة ذهب 14 جرام', decimals: 0 },
    { id: 'GOLD_MUJARA_14G', name: 'مجارة ذهب 14', decimals: 0 },
    { id: 'SILVER_CAST_1000', name: 'مسبوك فضة', decimals: 0 },
  ]},
];

export function buildRichTableSampleHtml(ratesLike: any, now: number): string | null {
  const parallel = ratesLike?.parallel || {};
  const previous = ratesLike?.previousParallel || {};
  const local = getLibyaTimeInfo(new Date(now));
  const time = `${String(local.hour).padStart(2, '0')}:${String(local.minute).padStart(2, '0')}`;
  const headlineItems = RICH_SAMPLE_SECTIONS.flatMap(section => section.items.map(item => ({
    id: item.id,
    name: item.name,
    oldVal: Number(previous[item.id]),
    newVal: Number(parallel[item.id])
  })));
  const headline = buildDynamicRichHeadline(headlineItems, local.hour * 60 + local.minute);
  return buildRichPriceTableHtml({
    title: headline.title,
    subtitle: `${headline.detail} · كل الأسعار الآن · ${local.dateStr} · ${time} بتوقيت طرابلس`,
    sections: RICH_SAMPLE_SECTIONS.map(section => ({
      label: section.label,
      rows: section.items.map(item => {
        const value = Number(parallel[item.id]);
        const prev = Number(previous[item.id]);
        return {
          name: item.name,
          value,
          decimals: item.decimals,
          change: Number.isFinite(prev) && prev > 0 ? value - prev : null
        };
      })
    })),
    footerNote: 'عينة العنوان المتغير حسب حالة السوق، وصلتك في محادثة الإدارة، ومنشورات القناة صارت بنفس الأسلوب.'
  });
}

// ─── Service ────────────────────────────────────────────────────────────────

export interface BackupAlertDeps {
  client: any;
  config: any;
  fetchImpl: typeof fetch;
  now: () => number;
  marketWindow: (now: Date) => { active: boolean; openedAt: number; dateStr: string; hour: number; minute: number };
  fetchEnabled: () => boolean;
  lastActivityAt: () => number;
  telegramLastValidAt?: () => number;
  queueStatus: () => any;
  peerUrl?: () => string;
  internalSecret?: () => string;
  log: (level: string, category: string, message: string, details?: any) => void;
}

export function createBackupAlertService(deps: BackupAlertDeps) {
  let state: BackupAlertState = emptyState();
  let stateLoad: Promise<void> | null = null;
  let running: Promise<any> | null = null;
  let healthRunning: Promise<any> | null = null;

  const botTarget = () => ({
    token: String(deps.config.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || '').trim(),
    chatId: String(deps.config.telegramAdminChatId || process.env.TELEGRAM_ADMIN_CHAT_ID || process.env.TELEGRAM_CHAT_ID || '').trim()
  });

  async function persistState(): Promise<void> {
    if (!deps.client) return;
    try {
      const { error } = await deps.client.from('server_config').upsert({
        key: BACKUP_STATE_KEY, value: JSON.stringify(state), updated_at: new Date(deps.now()).toISOString()
      }).abortSignal(AbortSignal.timeout(8000));
      if (error) deps.log('warn', 'النسخ الاحتياطي', 'تعذر حفظ حالة النسخ والتنبيه في قاعدة البيانات؛ قد تتكرر نسخة اليوم بعد إعادة التشغيل.');
    } catch { deps.log('warn', 'النسخ الاحتياطي', 'تعذر حفظ حالة النسخ والتنبيه في قاعدة البيانات؛ قد تتكرر نسخة اليوم بعد إعادة التشغيل.'); }
  }

  async function loadState(): Promise<void> {
    // Coalesce: a manual backup racing the first health check used to see
    // empty state and persist it over the loaded daily checkpoint.
    if (!stateLoad) {
      stateLoad = (async () => {
        if (!deps.client) return;
        try {
          const { data, error } = await deps.client.from('server_config').select('value').eq('key', BACKUP_STATE_KEY).maybeSingle()
            .abortSignal(AbortSignal.timeout(8000));
          if (!error && data?.value) state = { ...emptyState(), ...JSON.parse(data.value) };
        } catch { /* start fresh */ }
      })();
    }
    return stateLoad;
  }

  async function botSend(method: string, body: any, isForm = false): Promise<boolean> {
    const { token, chatId } = botTarget();
    if (!token || !chatId) return false;
    try {
      const res = await deps.fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: isForm ? undefined : { 'Content-Type': 'application/json' },
        body: isForm ? body : JSON.stringify({ chat_id: chatId, ...body }),
        signal: AbortSignal.timeout(30000)
      });
      const data: any = await res.json().catch(() => null);
      return !!data?.ok;
    } catch { return false; }
  }

  const sendText = (text: string) => botSend('sendMessage', { text, link_preview_options: { is_disabled: true } });

  async function readTable(spec: BackupTableSpec, now: number, warnings: string[]): Promise<any[]> {
    // PostgREST caps a response (often 1000 rows) regardless of limit(), so
    // page explicitly; hitting the spec cap is reported, never silent.
    const rows: any[] = [];
    const pageSize = 1000;
    const deadline = Date.now() + 30000;
    for (let offset = 0; offset < spec.limit; offset += pageSize) {
      const take = Math.min(pageSize, spec.limit - offset);
      let query = deps.client.from(spec.table).select(spec.select);
      if (spec.sinceDays && spec.dateColumn) {
        query = query.gte(spec.dateColumn, new Date(now - spec.sinceDays * 86400000).toISOString());
      }
      const orderColumn = spec.dateColumn || spec.select.split(',')[0].trim();
      query = query.order(orderColumn, { ascending: false });
      const { data, error } = await query.range(offset, offset + take - 1)
        .abortSignal(AbortSignal.timeout(Math.max(1000, Math.min(10000, deadline - Date.now()))));
      if (error || !Array.isArray(data)) {
        if (spec.optional) { warnings.push(`تعذرت قراءة ${spec.table} (جدول اختياري)`); return rows; }
        throw new Error(`تعذرت قراءة جدول ${spec.table}`);
      }
      rows.push(...data);
      if (data.length < take) return rows;
    }
    // Exactly at the cap: probe one more row to tell complete from truncated.
    let probe = deps.client.from(spec.table).select(spec.select);
    if (spec.sinceDays && spec.dateColumn) {
      probe = probe.gte(spec.dateColumn, new Date(now - spec.sinceDays * 86400000).toISOString());
    }
    const { data: extra, error: probeError } = await probe
      .order(spec.dateColumn || spec.select.split(',')[0].trim(), { ascending: false })
      .range(spec.limit, spec.limit).abortSignal(AbortSignal.timeout(10000));
    if (probeError || (Array.isArray(extra) && extra.length)) {
      warnings.push(`اقتُطع ${spec.table} عند حد ${spec.limit} صف؛ توجد صفوف أقدم غير مشمولة`);
    }
    return rows;
  }

  async function runBackup(reason: 'daily' | 'manual'): Promise<{ ok: boolean; size?: number; counts?: Record<string, number>; error?: string }> {
    if (running) return running;
    running = (async () => {
      await loadState();
      const now = deps.now();
      try {
        if (!deps.client) throw new Error('قاعدة البيانات غير مضبوطة في Worker');
        const { token, chatId } = botTarget();
        if (!token || !chatId) throw new Error('بوت تلغرام أو معرف محادثة الإدارة غير مضبوط');
        const warnings: string[] = [];
        const tables: Record<string, any[]> = {};
        for (const spec of BACKUP_TABLES) tables[spec.table] = await readTable(spec, now, warnings);
        const { data: configRow, error: configError } = await deps.client.from('app_config')
          .select('config').eq('id', 1).maybeSingle().abortSignal(AbortSignal.timeout(10000));
        if (configError) throw new Error('تعذرت قراءة إعدادات app_config');
        const { data: serverRows } = await deps.client.from('server_config')
          .select('key,value,updated_at').in('key', SAFE_SERVER_CONFIG_KEYS).abortSignal(AbortSignal.timeout(10000));
        const payload = buildBackupPayload({
          createdAt: new Date(now).toISOString(), tables,
          appConfig: configRow?.config || deps.config, serverConfig: serverRows || [], warnings
        });
        const buffer = encodeBackup(payload);
        decodeBackup(buffer); // verify before claiming success
        const date = getLibyaTimeInfo(new Date(now)).dateStr;
        const filename = `lyd-index-backup-${date}.json.gz`;
        const totalRows = Object.values(payload.counts).reduce((sum, n) => sum + n, 0);
        const caption = [
          '🗄️ نسخة احتياطية — مؤشر الدينار',
          `التاريخ: ${date} (طرابلس) · ${reason === 'manual' ? 'طلب يدوي' : 'يومية تلقائية'}`,
          `الصفوف: ${totalRows} · الحجم: ${Math.max(1, Math.round(buffer.length / 1024))}KB`,
          ...(warnings.length ? [`⚠️ تحذيرات: ${warnings.join('؛ ')}`] : []),
          'بلا أسرار أو جلسات أو بيانات زوار. احفظها خارج الهاتف أيضاً.'
        ].join('\n');
        const form = new FormData();
        form.append('chat_id', chatId);
        form.append('caption', caption);
        form.append('document', new Blob([new Uint8Array(buffer)], { type: 'application/gzip' }), filename);
        if (!await botSend('sendDocument', form, true)) throw new Error('تعذر إرسال النسخة إلى تلغرام');
        state = { ...state, lastBackupAt: now, lastBackupDate: date, lastBackupSize: buffer.length, lastBackupError: '' };
        delete state.issues.backup_failed;
        delete state.issues.backup_stale;
        await persistState();
        deps.log('success', 'النسخ الاحتياطي', `أُرسلت نسخة احتياطية (${Math.round(buffer.length / 1024)}KB، ${totalRows} صف) إلى تلغرام.`);
        return { ok: true, size: buffer.length, counts: payload.counts };
      } catch (error: any) {
        const message = sanitizeErrorMessage(error) || 'فشل غير معروف';
        state = { ...state, lastBackupError: message };
        await persistState();
        deps.log('error', 'النسخ الاحتياطي', `فشلت النسخة الاحتياطية: ${message}`);
        // Alert through the same bot when possible; if the bot itself is the
        // problem this silently fails and the dashboard/log carry the error.
        await sendText(`⚠️ تنبيه مؤشر الدينار\nفشلت النسخة الاحتياطية اليومية.\nالسبب: ${message}\nأول خطوة: تحقق من إعدادات البوت في لوحة Worker ثم اطلب نسخة فورية.`).catch(() => false);
        return { ok: false, error: message };
      } finally { running = null; }
    })();
    return running;
  }

  async function checkHealth(): Promise<{ issues: MonitorIssue[]; alerted: number; recovered: string[] }> {
    if (healthRunning) return healthRunning;
    healthRunning = checkHealthOnce().finally(() => { healthRunning = null; });
    return healthRunning;
  }

  async function checkHealthOnce(): Promise<{ issues: MonitorIssue[]; alerted: number; recovered: string[] }> {
    await loadState();
    await publishEarlyWeeklyHarvestOnce();
    await sendRichTableSampleOnce();
    const now = deps.now();
    let supabaseOk = !!deps.client;
    let supabaseError = deps.client ? '' : 'قاعدة البيانات غير مضبوطة في Worker';
    let latestPriceAt = 0;
    if (deps.client) {
      try {
        const { data, error } = await deps.client.from('parallel_rates').select('recorded_at')
          .order('recorded_at', { ascending: false }).limit(1).abortSignal(AbortSignal.timeout(8000));
        if (error) throw error;
        latestPriceAt = Date.parse(data?.[0]?.recorded_at || '') || 0;
      } catch (error: any) {
        supabaseOk = false;
        supabaseError = 'تعذر فحص Supabase الدوري.';
      }
    }
    const window = deps.marketWindow(new Date(now));
    const queue = deps.queueStatus() || {};
    // Mutual health watch: Worker checks Web /health in the same 15-minute
    // pass (96 small requests/day). Issue only after 2 consecutive failures
    // so one network blip never pages the admin; decideAlerts below handles
    // dedup, 6-hour reminders and the single recovery message.
    const peerBase = (deps.peerUrl ? deps.peerUrl() : '').trim().replace(/\/+$/, '');
    let peerIssue: MonitorIssue | null = null;
    if (peerBase) {
      let peerHealthy = false;
      let peerDetail = 'تعذر الاتصال';
      try {
        const res = await deps.fetchImpl(`${peerBase}/api/health`, {
          headers: { 'User-Agent': 'Dollar-Price-Worker/1.0' },
          signal: AbortSignal.timeout(10000), redirect: 'error',
        });
        if (!res.ok) peerDetail = `HTTP ${res.status}`;
        else {
          const body: any = await res.json().catch(() => null);
          peerHealthy = body?.status === 'online';
          if (!peerHealthy) peerDetail = 'رد غير متوقع من فحص الصحة';
        }
      } catch { /* detail stays */ }
      const failures = peerHealthy ? 0 : (state.peerFailures || 0) + 1;
      state = { ...state, peerFailures: failures, peerLastCheckAt: now, peerOk: peerHealthy };
      if (!peerHealthy && failures >= 2) {
        peerIssue = {
          code: 'web_down', title: 'موقع الزوار (Web) لا يرد',
          detail: `فحص الصحة فشل ${failures} مرات متتالية، آخرها: ${peerDetail}.`,
          firstStep: 'افتح لوحة Render وتحقق من حالة خدمة موقع الزوار وسجلاتها.'
        };
      }
    }
    // Developer API abuse alerts ride the same 15-minute pass: one small
    // authenticated read of Web api-alerts, aggregated into at most one
    // admin Telegram message per hour. A missing route (Web not deployed
    // yet) or any failure is silent here; the panel shows the real error.
    let apiAlertsChanged = false;
    const internalSecret = (deps.internalSecret ? deps.internalSecret() : '').trim();
    if (peerBase && internalSecret) {
      try {
        const res = await deps.fetchImpl(`${peerBase}/api/internal/admin/api-alerts`, {
          headers: {
            'x-worker-secret': internalSecret,
            'User-Agent': 'Dollar-Price-Worker/1.0'
          },
          signal: AbortSignal.timeout(8000), redirect: 'error',
        });
        if (res.ok) {
          const alerts = parseApiAlertsPayload(await res.json().catch(() => null));
          if (alerts) {
            const selection = selectNewApiAlerts(alerts, state.apiAlertSeenIds || [], now, state.apiAlertLastSentAt || 0);
            if (selection.send.length) {
              const lines = selection.send.slice(0, 10).map(alert =>
                `• ${alert.title}${alert.ip ? ` (${alert.ip})` : ''}${alert.detail && alert.detail !== alert.title ? ` — ${alert.detail}` : ''}`);
              if (selection.send.length > 10) lines.push(`• و${selection.send.length - 10} تنبيهات أخرى في اللوحة.`);
              const sent = await sendText([
                '🛡️ تنبيهات API جديدة — مؤشر الدينار',
                `${selection.send.length} تنبيه إساءة غير مؤكد:`,
                ...lines,
                'راجعها وأكّدها من قسم API في لوحة Worker.'
              ].join('\n'));
              if (sent) {
                state = {
                  ...state,
                  apiAlertSeenIds: mergeSeenApiAlertIds(state.apiAlertSeenIds || [], selection.send),
                  apiAlertLastSentAt: now
                };
                apiAlertsChanged = true;
                deps.log('warn', 'تنبيهات API', `أُرسل تنبيه مجمع عن ${selection.send.length} تنبيه API جديد.`);
              }
              // Send failure: ids stay unseen, retried next health pass.
            }
          }
        }
      } catch { /* silent: peer health issue above already covers outages */ }
    }
    const lastPriceAt = Math.max(latestPriceAt, deps.lastActivityAt() || 0);
    const issues = evaluateMonitor({
      now, marketActive: window.active, marketOpenedAt: window.openedAt,
      fetchEnabled: deps.fetchEnabled(), lastPriceAt,
      telegramLastValidAt: deps.telegramLastValidAt ? deps.telegramLastValidAt() : undefined,
      supabaseOk, supabaseError,
      queueItems: Array.isArray(queue.items) ? queue.items : [],
      facebookScheduleError: queue.facebookSchedule?.lastError || '',
      backupError: state.lastBackupError || '',
      backupAgeHours: state.lastBackupAt ? (now - state.lastBackupAt) / 3600000 : 0
    });
    if (peerIssue) issues.push(peerIssue);
    const decision = decideAlerts(state, issues, now);
    state = { ...decision.state, lastCheckAt: now, lastPriceAt };
    let alerted = 0;
    for (const issue of decision.send) {
      const sent = await sendText([
        '⚠️ تنبيه مؤشر الدينار', issue.title, issue.detail,
        `الوقت: ${new Date(now).toISOString()}`, `أول خطوة: ${issue.firstStep}`
      ].join('\n'));
      if (sent) alerted++;
      else if (state.issues[issue.code]) state.issues[issue.code].lastAlertAt = 0; // retry next check
      deps.log('warn', 'مراقب الصحة', `${issue.title} — ${issue.detail}`);
    }
    if (decision.recovered.length) {
      await sendText(`✅ تعافى مؤشر الدينار\nزالت المشكلة: ${decision.recovered.join('، ')}\nالوقت: ${new Date(now).toISOString()}`);
      deps.log('success', 'مراقب الصحة', `زالت مشكلة: ${decision.recovered.join('، ')}`);
    }
    if (decision.send.length || decision.recovered.length || peerBase || apiAlertsChanged) await persistState();

    // Daily backup at/after 03:15 Tripoli, once per local date.
    const local = getLibyaTimeInfo(new Date(now));
    if ((local.hour > 3 || (local.hour === 3 && local.minute >= 15)) && state.lastBackupDate !== local.dateStr) {
      await runBackup('daily');
    }
    return { issues, alerted, recovered: decision.recovered };
  }

  // One owner-requested rich-table sample to the admin chat (same target as
  // the daily backup). A durable checkpoint guarantees a single send across
  // restarts; the public channel and publishing logic are untouched.
  // Owner-approved early weekly harvest (Fri 2026-12-18 ~23:00 Tripoli
  // instead of Sat 00:00): the Facebook photo post already exists, so this
  // edits its description to carry the full analysis, sends the Telegram
  // rich harvest (table + analysis) to the channel, then marks the edition
  // delivered in the broadcast checkpoint so the midnight scheduler does
  // not post a duplicate. Durable marker = exactly once across restarts;
  // any failure retries on the next health check and the marker is only
  // written after every step confirms.
  let earlyHarvestAttempted = false;
  async function publishEarlyWeeklyHarvestOnce(): Promise<void> {
    if (earlyHarvestAttempted || !deps.client) return;
    earlyHarvestAttempted = true;
    // v2: owner reported the harvest never appeared in the channel despite
    // the v1 attempt, so force one verified re-send under a fresh marker.
    const KEY = 'worker_weekly_harvest_early_2026_12_19_v2';
    try {
      const { data: done } = await deps.client.from('server_config').select('value')
        .eq('key', KEY).maybeSingle().abortSignal(AbortSignal.timeout(8000));
      let prior: any = null;
      try { prior = done?.value ? JSON.parse(done.value) : null; } catch { prior = null; }
      if (prior?.telegramMessageId) return;
      const { token } = botTarget();
      // Same normalization as the main broadcast path: the saved setting
      // may be a full t.me link, which is not a valid Bot API chat_id.
      let channel = String(deps.config.telegramPostChannel || '').trim();
      if (channel.includes('t.me/')) channel = channel.split('t.me/')[1].split('/')[0].split('?')[0];
      channel = channel.replace(/^@/, '').trim();
      const fbToken = String((deps.config as any).facebookAccessToken || '').trim();
      const pageId = String(deps.config.facebookPageId || '').trim();
      if (!token || !channel || !fbToken || !pageId) { earlyHarvestAttempted = false; return; }
      // 1) Facebook photo post already published and verified
      // (122141228673465117, full analysis in its description, links as
      // first comment); never recreate it on a Telegram retry.
      const fbPostId = String(prior?.facebookPostId || '122141228673465117');
      // 2) Telegram channel: rich harvest table + full analysis.
      const tgRes = await deps.fetchImpl(`https://api.telegram.org/bot${token}/sendRichMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: `@${channel}`, rich_message: { html: EARLY_HARVEST_TELEGRAM_HTML, is_rtl: true } }),
        signal: AbortSignal.timeout(30000)
      });
      let tgData: any = await tgRes.json().catch(() => null);
      if (!tgData?.ok) {
        // Safe fallback: plain-text harvest in <=4096-char chunks via the
        // same bot/channel, so the analysis still reaches the channel.
        const richError = tgData?.description || `Telegram HTTP ${tgRes.status}`;
        const chunks: string[] = [];
        let rest = EARLY_HARVEST_FULL_TEXT;
        while (rest.length > 4000) {
          let cut = rest.lastIndexOf('\n\n', 4000);
          if (cut < 1000) cut = 4000;
          chunks.push(rest.slice(0, cut));
          rest = rest.slice(cut).trimStart();
        }
        if (rest) chunks.push(rest);
        let lastId: any = null;
        for (const chunk of chunks) {
          const res = await deps.fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: `@${channel}`, text: chunk, link_preview_options: { is_disabled: true } }),
            signal: AbortSignal.timeout(30000)
          });
          const data: any = await res.json().catch(() => null);
          if (!data?.ok) throw new Error(`rich: ${richError} | fallback: ${data?.description || `Telegram HTTP ${res.status}`} | channel @${channel}`);
          lastId = data.result?.message_id || lastId;
        }
        tgData = { ok: true, result: { message_id: lastId }, fallbackFrom: richError };
      }
      // 3) Checkpoint: midnight scheduler must see this edition delivered.
      if (!await markWeeklyEditionDelivered(EARLY_HARVEST_WEEK)) throw new Error('تعذر تعليم الحصاد منشوراً في نقطة الحفظ');
      await deps.client.from('server_config').upsert({
        key: KEY,
        value: JSON.stringify({
          publishedAt: new Date(deps.now()).toISOString(),
          facebookPostId: fbPostId,
          telegramMessageId: tgData.result?.message_id || null,
          week: EARLY_HARVEST_WEEK
        }),
        updated_at: new Date(deps.now()).toISOString()
      }).abortSignal(AbortSignal.timeout(8000));
      deps.log('success', 'حصاد الأسبوع', `نُشر الحصاد على تلغرام @${channel} (رسالة ${tgData.result?.message_id || '?'})${tgData.fallbackFrom ? ` بسقوط نصي بعد فشل الغني: ${tgData.fallbackFrom}` : ' جدولاً غنياً'}، وعُلّمت النسخة منشورة حتى لا يكررها مجدول منتصف الليل.`);
      await sendText(`✅ حصاد الأسبوع وصل قناة تلغرام @${channel} (رسالة ${tgData.result?.message_id || '?'})${tgData.fallbackFrom ? ' بنص عادي بعد تعذر الجدول الغني' : ' جدولاً غنياً مع التحليل'}.`).catch(() => false);
    } catch (error: any) {
      earlyHarvestAttempted = false;
      deps.log('warn', 'حصاد الأسبوع', `تعذر النشر المبكر للحصاد: ${sanitizeErrorMessage(error)}`);
      await sendText(`⚠️ تعذر نشر حصاد الأسبوع على تلغرام: ${sanitizeErrorMessage(error)}`).catch(() => false);
    }
  }

  let richSampleAttempted = false;
  async function sendRichTableSampleOnce(): Promise<void> {
    if (richSampleAttempted || !deps.client) return;
    richSampleAttempted = true;
    try {
      const { data: done } = await deps.client.from('server_config').select('value')
        .eq('key', RICH_TABLE_SAMPLE_KEY).maybeSingle().abortSignal(AbortSignal.timeout(8000));
      if (done?.value) return;
      const html = buildRichTableSampleHtml(rates, deps.now());
      if (!html) { richSampleAttempted = false; return; } // prices not loaded yet; retry next check
      const { token, chatId } = botTarget();
      if (!token || !chatId) { richSampleAttempted = false; return; }
      const res = await deps.fetchImpl(`https://api.telegram.org/bot${token}/sendRichMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, rich_message: { html, is_rtl: true } }),
        signal: AbortSignal.timeout(30000)
      });
      const data: any = await res.json().catch(() => null);
      if (!data?.ok) {
        richSampleAttempted = false;
        deps.log('warn', 'عينة الجدول', `تعذر إرسال عينة جدول تلغرام: ${sanitizeErrorMessage(data?.description || `HTTP ${res.status}`)}`);
        return;
      }
      await deps.client.from('server_config').upsert({
        key: RICH_TABLE_SAMPLE_KEY,
        value: JSON.stringify({ sentAt: new Date(deps.now()).toISOString(), messageId: data.result?.message_id || null }),
        updated_at: new Date(deps.now()).toISOString()
      }).abortSignal(AbortSignal.timeout(8000));
      deps.log('success', 'عينة الجدول', 'أُرسلت عينة جدول الأسعار الغني إلى محادثة الإدارة في تلغرام.');
    } catch (error: any) {
      richSampleAttempted = false;
      deps.log('warn', 'عينة الجدول', `تعذر إرسال عينة جدول تلغرام: ${sanitizeErrorMessage(error)}`);
    }
  }

  async function sendTestAlert(): Promise<boolean> {
    return sendText('🧪 رسالة اختبار — مؤشر الدينار\nهذا تنبيه تجريبي من لوحة Worker للتأكد أن قناة التنبيه تعمل. لا توجد مشكلة.');
  }

  function status() {
    const { token, chatId } = botTarget();
    return {
      botConfigured: !!(token && chatId),
      lastCheckAt: state.lastCheckAt || null,
      lastPriceAt: state.lastPriceAt || null,
      lastBackupAt: state.lastBackupAt || null,
      lastBackupSize: state.lastBackupSize || 0,
      lastBackupError: state.lastBackupError || '',
      activeIssues: Object.keys(state.issues),
      peerConfigured: !!(deps.peerUrl && deps.peerUrl().trim()),
      peerOk: state.peerOk ?? null,
      peerFailures: state.peerFailures || 0,
      peerLastCheckAt: state.peerLastCheckAt || null
    };
  }

  return { runBackup, checkHealth, sendTestAlert, status, _state: () => state };
}

export const backupAlertService = createBackupAlertService({
  client: supabase,
  config: appConfig,
  fetchImpl: fetch,
  now: () => Date.now(),
  marketWindow: getTelegramFetchWindow,
  fetchEnabled: () => isTelegramFetchEnabled,
  lastActivityAt: () => Math.max(
    sourceHealth.telegram.lastValidAt || 0,
    sourceHealth.whatsapp.lastValidAt || 0,
    pipelineStatus.lastSavedAt || 0,
    Date.parse(rates.lastUpdated || '') || 0
  ),
  telegramLastValidAt: () => sourceHealth.telegram.lastValidAt || 0,
  queueStatus: getBroadcastQueueStatus,
  peerUrl: () => process.env.WEB_SERVER_URL || '',
  internalSecret: () => process.env.WORKER_INTERNAL_SECRET || '',
  log: addLog
});
