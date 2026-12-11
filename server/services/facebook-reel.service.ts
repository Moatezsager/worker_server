import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { supabase } from '../db';
import type { Rates } from '../types';

const ids = ['USD', 'USD_CHECKS', 'EUR'];
const maxRows = 500;
const maxBytes = 8 * 1024 * 1024;

export function reelHistory(rows: { usd?: number; rates?: Record<string, number>; recorded_at: string; last_changed?: Record<string, string> }[], now: number) {
  const points = new Map<number, { time: string; ratesParallel: Record<string, number>; observed: { parallel: string[] }; sharedPair: boolean }>();
  for (const row of rows) {
    const recorded = Date.parse(row.recorded_at);
    if (!Number.isFinite(recorded) || recorded > now) continue;
    for (const id of ids) {
      const at = Date.parse(row.last_changed?.[id] || '');
      const price = id === 'USD' ? row.usd : row.rates?.[id];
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

export async function prepareScheduledReel(rates: Rates, date: string) {
  const generatedAt = new Date();
  const { data, error } = await supabase!.from('parallel_rates')
    .select('usd,rates,recorded_at,last_changed')
    .gte('recorded_at', new Date(+generatedAt - 48 * 3600000).toISOString())
    .lte('recorded_at', generatedAt.toISOString())
    .order('recorded_at', { ascending: false }).limit(maxRows + 1).abortSignal(AbortSignal.timeout(8000));
  if (error || !data || data.length > maxRows) throw new Error('تعذر قراءة سجل الريلز ضمن الحد المسموح.');
  const history = reelHistory(data, +generatedAt);
  if (history.length < 2) throw new Error('لا توجد نقاط كافية لرسم حركة السوق.');
  const dir = await mkdtemp(path.join(os.tmpdir(), 'market-reel-'));
  try {
    const input = path.join(dir, 'snapshot.json'), output = path.join(dir, 'reel.mp4');
    const day = Date.parse(date + 'T00:00:00Z') / 86400000;
    const template = day % 2 ? 'briefing' : 'pulse';
    await writeFile(input, JSON.stringify({ generatedAt, rates, history, template }));
    await promisify(execFile)(process.execPath, [path.resolve('scripts/market-reel.cjs'), '--input', input, '--output', output], {
      timeout: 150000, windowsHide: true, maxBuffer: 96 * 1024
    });
    const size = (await stat(output)).size;
    if (!size || size > maxBytes) throw new Error('حجم فيديو الريلز غير صالح.');
    return { video: await readFile(output), credit: template === 'briefing'
      ? (await readFile(path.resolve('assets/clean-soul-credit.txt'), 'utf8')).trim() : '' };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function publishScheduledReel(video: Buffer, pageId: string, token: string, description: string, canPublish: () => boolean, markPublishing: () => void) {
  const graph = 'https://graph.facebook.com/v24.0/me/video_reels';
  const identity = await fetch('https://graph.facebook.com/v24.0/me?fields=id', {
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
  const uploadUrl = `https://rupload.facebook.com/video-upload/v24.0/${start.video_id}`;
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
