import crypto from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { db } from '../db';
import { loadWorkerStateFromSupabase, saveWorkerStateToSupabase } from './db.service';
import { isReelRendering, readReelSnapshot, renderReelFile, reelRenderFailure } from './facebook-reel.service';
import { studioCaption, studioIdeas, studioPeriod, studioPeriodParts, type StudioEdition, type StudioIdea, type StudioStyle } from './reel-studio-stories';

const historyKey = 'reel_studio_editions';
const ttl = 30 * 60000;
const styles = new Set<StudioStyle>(['chart', 'cards', 'rank']);
const soundtracks = new Set(['news', 'calm', 'silent']);
type Draft = { id: string; expire: number; snapshot: Awaited<ReturnType<typeof readReelSnapshot>>; ideas: StudioIdea[]; language: 'ar' | 'ly' };
type Job = { id: string; state: 'rendering' | 'ready' | 'failed'; progress: number; error?: string; dir?: string; expires: number };
let draft: Draft | null = null;
let draftRequest: Promise<ReturnType<typeof describe>> | null = null;
let job: Job | null = null;
let editions: StudioEdition[] | null = null;
let renderedAt = 0;
let expiry: ReturnType<typeof setTimeout> | undefined;

const findDraft = (id: unknown) => draft?.id === id && draft.expire > Date.now() ? draft : null;
function describe(data: Draft) {
  return { draftId: data.id, generatedAt: data.snapshot.generatedAt,
    quoteAt: data.snapshot.latestRecordedAt,
    ideas: data.ideas.map(idea => ({ id: idea.id, titles: idea.titles, style: idea.style, evidence: idea.evidence,
      period: studioPeriod(idea), lines: idea.lines, captions: idea.titles.map(title => studioCaption(idea, title)) })) };
}
async function recentEditions() {
  if (editions) return editions;
  const cloud = await loadWorkerStateFromSupabase<StudioEdition[]>(historyKey);
  let local: StudioEdition[] = [];
  try {
    const row = db.prepare('SELECT value FROM server_config WHERE key = ?').get(historyKey) as { value: string } | undefined;
    local = row ? JSON.parse(row.value) : [];
  } catch { /* a missing cache is recoverable */ }
  const records = [...(Array.isArray(local) ? local : []), ...(Array.isArray(cloud) ? cloud : [])];
  editions = [...new Map(records.filter(item => item && typeof item.title === 'string' &&
    typeof item.signature === 'string' && styles.has(item.style)).reverse().map(item => [item.signature, item])).values()].reverse().slice(0, 30);
  return editions;
}
let cachedSnapshot: Draft['snapshot'] | null = null;
let cachedUntil = 0;
export function buildStudioIdeas(input: unknown) {
  const options = input as { language?: string; period?: string } | null;
  const language = options?.language, period = options?.period;
  if ((language !== 'ar' && language !== 'ly') || (period !== 'today' && period !== '24h' && period !== '48h')) {
    throw new Error('اختر اللغة والفترة.');
  }
  if (draftRequest) throw new Error('جارٍ تجهيز الأفكار، حاول بعد لحظات.');
  draftRequest = (async () => {
    const [snapshot, recent] = await Promise.all([
      cachedSnapshot && Date.now() < cachedUntil ? cachedSnapshot : readReelSnapshot(), recentEditions()
    ]);
    if (snapshot !== cachedSnapshot) {
      cachedSnapshot = snapshot;
      cachedUntil = Date.now() + 30000;
    }
    const ideas = studioIdeas(snapshot, language, period, recent);
    const result: Draft = { id: crypto.randomUUID(), expire: Date.now() + ttl, snapshot, ideas, language };
    draft = result;
    return describe(result);
  })().finally(() => { draftRequest = null; });
  return draftRequest;
}
function discard(current: Job) {
  if (job === current) job = null;
  if (current.dir) void rm(current.dir, { recursive: true, force: true }).catch(() => {});
}
export function startStudioRender(input: unknown) {
  const settings = input as { draftId?: string; ideaId?: string; title?: number; style?: StudioStyle; music?: string } | null;
  const locked = findDraft(settings?.draftId);
  const idea = locked?.ideas.find(candidate => candidate.id === settings?.ideaId);
  const variant = settings?.title;
  if (!locked || !idea || (variant !== 0 && variant !== 1) || !settings?.style || !styles.has(settings.style) ||
      !settings.music || !soundtracks.has(settings.music)) throw new Error('اختر فكرة وعنوانًا وتصميمًا صالحًا من النشرة الحالية.');
  if (job?.state === 'rendering' || isReelRendering() || Date.now() - renderedAt < 60000) {
    throw new Error('التصيير مشغول أو انتهى للتو. انتظر دقيقة قبل طلب آخر.');
  }
  if (editions?.some(item => item.signature === idea.signature)) throw new Error('تم تصدير هذه الفكرة بالأرقام نفسها.');
  if (job) discard(job);
  clearTimeout(expiry);
  const current: Job = { id: crypto.randomUUID(), state: 'rendering', progress: 0, expires: Infinity };
  job = current;
  renderedAt = Date.now();
  const title = idea.titles[variant], style = settings.style, music = settings.music;
  void (async () => {
    try {
      current.dir = await mkdtemp(path.join(os.tmpdir(), 'dinar-studio-'));
      await renderReelFile(current.dir, { ...locked.snapshot, studio: { ...idea, title, style, music,
        period: studioPeriodParts(idea), cta: locked.language === 'ly' ? 'شن العملة اللي تتابع فيها؟' : 'تابع آخر الأسعار على مؤشر الدينار' } },
      percent => { current.progress = Math.max(current.progress, Math.min(100, percent)); });
      await writeFile(path.join(current.dir, 'caption.txt'), studioCaption(idea, title), 'utf8');
      const updated = [{ signature: idea.signature, title, style }, ...(editions || [])].slice(0, 30);
      editions = updated;
      await saveWorkerStateToSupabase(historyKey, updated);
      current.progress = 100;
      current.state = 'ready';
    } catch (error) {
      current.error = error instanceof Error && /^(ميزة|تعذر|انتهت|أوقف|توقفت|حجم)/.test(error.message)
        ? error.message : reelRenderFailure(error);
      current.state = 'failed';
      if (current.dir) await rm(current.dir, { recursive: true, force: true }).catch(() => {});
      current.dir = undefined;
    } finally {
      current.expires = Date.now() + ttl;
      expiry = setTimeout(() => discard(current), ttl);
      expiry.unref();
    }
  })();
  return getStudioJob(current.id);
}

export function getStudioJob(id: unknown) {
  const current = job;
  if (!current || current.id !== id || current.expires <= Date.now()) return null;
  const { state, error, progress } = current;
  return { id: current.id, state, error, progress };
}
export function getStudioAsset(id: unknown, asset: string) {
  const current = job;
  if (!current?.dir || getStudioJob(id)?.state !== 'ready' || !['reel.mp4', 'preview.mp4', 'cover.jpg', 'caption.txt'].includes(asset)) return null;
  return path.join(current.dir, asset);
}
