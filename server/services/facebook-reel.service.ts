import { FACEBOOK_API_VERSION } from './facebook-api-version';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { supabase } from '../db';
import { createHash } from 'node:crypto';
import { isStaleForDailyPost } from '../utils/price-sanity';

const ids = ['USD', 'USD_CHECKS', 'EUR'];
const labels = { USD: 'دولار كاش', USD_CHECKS: 'دولار صكوك', EUR: 'يورو', GOLD_SCRAP_18: 'ذهب كسر 18' };
const maxRows = 500;
const maxBytes = 8 * 1024 * 1024;
const renderTimeoutMs = 240_000;
const templates = ['pulse', 'briefing', 'board', 'session'] as const;
let reelRendering = false;
export const isReelRendering = () => reelRendering;

export function reelRenderFailure(error: unknown): string {
  const failure = error as { killed?: boolean; signal?: string; stderr?: string; stdout?: string } | null;
  const stderr = String(failure?.stderr || '');
  const progress = String(failure?.stdout || '').match(/Rendering \d{1,3}%/g)?.at(-1);
  const stage = progress ? ` (آخر تقدّم: ${progress.slice(10)})` : '';
  if (failure?.killed) return `انتهت مهلة توليد الريلز بعد ${renderTimeoutMs / 1000} ثانية` + stage + '.';
  if (failure?.signal === 'SIGKILL') return 'أوقف الخادم عملية توليد الريلز (SIGKILL)' + stage + '.';
  if (/spawn .*ENOENT/i.test(stderr)) return 'تعذر العثور على FFmpeg في الخادم. تحقق من FFMPEG_PATH.';
  if (/Unknown encoder.*libx264/i.test(stderr)) return 'نسخة FFmpeg على الخادم لا تدعم ترميز H.264.';
  if (failure?.signal && /^SIG[A-Z0-9]+$/.test(failure.signal)) return `توقفت عملية توليد الريلز (${failure.signal}).`;
  return 'تعذر توليد الريلز في عملية ترميز الفيديو' + stage + '.';
}

type ReelRateRow = { usd?: number; rates?: Record<string, number>; recorded_at: string; last_changed?: Record<string, string> };

export function ambiguousReelChecks(rows: ReelRateRow[]) {
  return new Set(rows.flatMap(row => {
    const observedAt = Date.parse(row.last_changed?.USD_CHECKS || '');
    return Number.isFinite(observedAt) && observedAt === Date.parse(row.last_changed?.USD || '') &&
      row.usd !== undefined && row.usd === row.rates?.USD_CHECKS ? [observedAt] : [];
  }));
}

export function latestReelQuotes(rows: ReelRateRow[], ambiguousChecks = ambiguousReelChecks(rows)) {
  const latest = new Map<string, { value: number; at: number }>();
  for (const row of rows) {
    const recorded = Date.parse(row.recorded_at);
    if (!Number.isFinite(recorded)) continue;
    for (const id of Object.keys(labels)) {
      const at = Date.parse(row.last_changed?.[id] || '');
      const value = id === 'USD' ? row.usd : row.rates?.[id];
      if (!Number.isFinite(at) || at > recorded || typeof value !== 'number' || !Number.isFinite(value) || value <= 0 ||
        (id === 'USD_CHECKS' && ambiguousChecks.has(at)) || at <= (latest.get(id)?.at ?? -Infinity)) continue;
      latest.set(id, { value, at });
    }
  }
  return latest;
}

export function reelHistory(rows: ReelRateRow[], now: number, ambiguousChecks = ambiguousReelChecks(rows)) {
  const points = new Map<number, { time: string; ratesParallel: Record<string, number>; observed: { parallel: string[] }; sharedPair: boolean }>();
  for (const row of rows) {
    const recorded = Date.parse(row.recorded_at);
    if (!Number.isFinite(recorded) || recorded > now) continue;
    for (const id of ids) {
      const at = Date.parse(row.last_changed?.[id] || '');
      const price = id === 'USD' ? row.usd : row.rates?.[id];
      if (id === 'USD_CHECKS' && ambiguousChecks.has(at)) continue;
      if (!Number.isFinite(at) || at > recorded || at < now - 48 * 3600000 || typeof price !== 'number' || !Number.isFinite(price) || price <= 0) continue;
      const point = points.get(at) || { time: new Date(at).toISOString(), ratesParallel: {}, observed: { parallel: [] }, sharedPair: false };
      if (point.observed.parallel.includes(id)) continue;
      point.ratesParallel[id] = price;
      point.observed.parallel.push(id);
      points.set(at, point);
    }
    const cashAt = Date.parse(row.last_changed?.USD || '');
    const point = points.get(cashAt);
    if (point && Date.parse(row.last_changed?.USD_CHECKS || '') === cashAt &&
      point.ratesParallel.USD !== undefined && point.ratesParallel.USD_CHECKS !== undefined &&
      point.ratesParallel.USD === row.usd && point.ratesParallel.USD_CHECKS === row.rates?.USD_CHECKS) point.sharedPair = true;
  }
  return [...points.values()];
}

export async function readReelSnapshot() {
  if (!supabase) throw new Error('تعذر الاتصال بقاعدة الأسعار.');
  const generatedAt = new Date();
  const { data, error } = await supabase!.from('parallel_rates')
    .select('usd,rates,recorded_at,last_changed')
    .gte('recorded_at', new Date(+generatedAt - 48 * 3600000).toISOString())
    .lte('recorded_at', generatedAt.toISOString())
    .order('recorded_at', { ascending: false }).limit(maxRows + 1).abortSignal(AbortSignal.timeout(8000));
  if (error || !data || data.length > maxRows) throw new Error('تعذر قراءة سجل الريلز ضمن الحد المسموح.');
  const latest = data[0];
  const recorded = Date.parse(latest?.recorded_at || '');
  if (!Number.isFinite(recorded) || recorded > +generatedAt) throw new Error('لا توجد لقطة أسعار صالحة.');
  const ambiguousChecks = ambiguousReelChecks(data);
  const quotes = latestReelQuotes(data, ambiguousChecks);
  // Daily-post freshness: a quote unchanged for over a week leaves the
  // Reel (it stays on the site/data). Gold entered a day or two ago stays.
  for (const [id, quote] of quotes) {
    if (isStaleForDailyPost(quote.at, +generatedAt)) quotes.delete(id);
  }
  const eligible = Object.entries(labels).flatMap(([id, label]) => {
    const quote = quotes.get(id);
    return quote ? [{ id, label, price: quote.value.toFixed(2) }] : [];
  });
  if (!eligible.some(item => ids.includes(item.id))) throw new Error('لا توجد أسعار عملات مؤكدة للنشرة.');

  const caption = ['ملخص السوق الموازي', ...eligible.map(item =>
    `${item.label}: ${item.price} د.ل${item.id === 'GOLD_SCRAP_18' ? ' للجرام' : ''}`), 'أسعار استرشادية.'].join('\n');
  const parallel = Object.fromEntries([...quotes].map(([id, quote]) => [id, quote.value]));
  const changed = Object.fromEntries([...quotes].map(([id, quote]) => [id, new Date(quote.at).toISOString()]));
  const rates = { parallel, lastChanged: { parallel: changed } };
  const history = reelHistory(data, +generatedAt, ambiguousChecks);
  return { generatedAt, latestRecordedAt: latest.recorded_at, rates, history, eligible, caption };
}

export async function renderReelFile(dir: string, snapshot: unknown, onProgress?: (percent: number) => void) {
  if (reelRendering) throw new Error('ميزة التصيير مشغولة بمهمة أخرى.');
  reelRendering = true;
  try {
    const input = path.join(dir, 'snapshot.json'), output = path.join(dir, 'reel.mp4');
    await writeFile(input, JSON.stringify(snapshot));
    const execution = promisify(execFile)(process.execPath, [path.resolve('scripts/market-reel.cjs'), '--input', input, '--output', output], {
      timeout: renderTimeoutMs, windowsHide: true, maxBuffer: 96 * 1024
    });
    let lastProgress = 0;
    execution.child.stdout?.on('data', chunk => {
      // A chunk can carry several lines; take the largest value and never
      // report progress going backwards.
      const values = [...String(chunk).matchAll(/Rendering (\d{1,3})%/g)]
        .map(m => Math.min(100, Number(m[1])));
      if (!values.length) return;
      lastProgress = Math.max(lastProgress, ...values);
      onProgress?.(lastProgress);
    });
    try { await execution; } catch (error) { throw new Error(reelRenderFailure(error)); }
    return output;
  } finally {
    reelRendering = false;
  }
}

export async function prepareScheduledReel(date: string, admit: (revision: string) => void) {
  const snapshot = await readReelSnapshot();
  const { eligible, caption } = snapshot;
  const revision = createHash('sha256').update(JSON.stringify(eligible)).digest('hex');
  admit(revision);
  const dir = await mkdtemp(path.join(os.tmpdir(), 'market-reel-'));
  try {
    const day = Date.parse(date + 'T00:00:00Z') / 86400000;
    const template = templates[day % templates.length];
    const output = await renderReelFile(dir, { ...snapshot, template });
    const size = (await stat(output)).size;
    if (!size || size > maxBytes) throw new Error('حجم فيديو الريلز غير صالح.');
    return { video: await readFile(output), revision, caption, credit: template === 'briefing'
      ? (await readFile(path.resolve('assets/clean-soul-credit.txt'), 'utf8')).trim() : '' };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function publishScheduledReel(video: Buffer, pageId: string, token: string, description: string, canPublish: () => boolean, markPublishing: () => void) {
  const graph = `https://graph.facebook.com/${FACEBOOK_API_VERSION}/me/video_reels`;
  const identity = await fetch(`https://graph.facebook.com/${FACEBOOK_API_VERSION}/me?fields=id`, {
    headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(8000)
  });
  const page = await identity.json() as { id?: string };
  if (!identity.ok || page?.id !== pageId) throw new Error('رمز فيسبوك لا يطابق الصفحة المحددة.');
  async function post(url: string, headers: Record<string,string>, body: URLSearchParams | Buffer, phase: string) {
    const response = await fetch(url, { method: 'POST', headers, body, redirect: 'error', signal: AbortSignal.timeout(25000) });
    const result = await response.json() as { error?: unknown; video_id?: unknown; success?: boolean; post_id?: unknown };
    if (!response.ok || result?.error) throw new Error(`Facebook Reel ${phase} failed (HTTP ${response.status}).`);
    return result;
  }
  const graphHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/x-www-form-urlencoded' };
  const start = await post(graph, graphHeaders, new URLSearchParams({ upload_phase: 'start' }), 'start');
  if (typeof start.video_id !== 'string' || !/^\d+$/.test(start.video_id)) throw new Error('Facebook returned an invalid Reel ID.');
  const uploadUrl = `https://rupload.facebook.com/video-upload/${FACEBOOK_API_VERSION}/${start.video_id}`;
  const upload = await post(uploadUrl, { Authorization: `OAuth ${token}`, 'Content-Type': 'application/octet-stream',
    offset: '0', file_size: String(video.length) }, video, 'upload');
  if (upload.success !== true) throw new Error('Facebook did not confirm Reel upload.');
  if (!canPublish()) throw new Error('انتهت نافذة نشر الريلز أو توقفت ملكية النشر.');
  markPublishing();
  const finish = await post(graph, graphHeaders, new URLSearchParams({ upload_phase: 'finish', video_id: start.video_id,
    video_state: 'PUBLISHED', title: 'ملخص السوق | مؤشر الدينار', description }), 'finish');
  if (finish.success !== true) throw new Error('Facebook did not confirm Reel publication.');
  return { id: start.video_id, post_id: typeof finish.post_id === 'string' && /^\d+(?:_\d+)?$/.test(finish.post_id) ? finish.post_id : undefined };
}
