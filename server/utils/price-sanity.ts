/**
 * Manual-entry sanity guard (typo protection) and daily-post staleness.
 *
 * A manual price that jumps far from the currently stored price is not
 * blocked: the dashboard asks the admin to confirm it explicitly first.
 * Thresholds are deliberately tighter than the automatic source-deviation
 * guard in db.service (3% USD/EUR/checks, 25% most others) because a
 * confirmation click is cheap, while a digit typo (9.80 -> 8.90, gold
 * 850 -> 580) is usually well beyond normal movement between manual edits:
 *   - 2%   USD, bank checks, USD transfers, EUR, GBP (track the dollar)
 *   - 2.5% metals (gold is entered every day or two; real moves beyond
 *          this in one edit are uncommon but possible, hence confirm-only)
 *   - 3%   every other currency
 * No current price (first ever entry) never triggers the guard.
 */
export interface SuspiciousManualPrice {
  code: string;
  name: string;
  current: number;
  proposed: number;
  changePercent: number;
  thresholdPercent: number;
}

const TIGHT_CODES = new Set([
  'USD', 'USD_CHECKS', 'USD_JBANK', 'USD_BCD', 'USD_NCB', 'USD_AB', 'USD_WB',
  'USD_TR', 'USD_AE', 'USD_CN', 'EUR', 'GBP'
]);

export function manualConfirmThresholdPercent(code: string): number {
  const id = String(code || '').trim().toUpperCase();
  if (TIGHT_CODES.has(id)) return 2;
  if (id.startsWith('GOLD') || id.startsWith('SILVER')) return 2.5;
  return 3;
}

export function findSuspiciousManualPrices(
  entries: Array<{ code: string; name?: string; proposed: number }>,
  currentParallel: Record<string, number> | undefined | null
): SuspiciousManualPrice[] {
  const suspicious: SuspiciousManualPrice[] = [];
  for (const entry of entries) {
    const code = String(entry.code || '').trim().toUpperCase() === 'GOLD'
      ? 'GOLD_SCRAP_18' : String(entry.code || '').trim().toUpperCase();
    const current = Number(currentParallel?.[code] ?? currentParallel?.[code.toLowerCase()]);
    const proposed = Number(entry.proposed);
    if (!Number.isFinite(current) || current <= 0 ||
        !Number.isFinite(proposed) || proposed <= 0) continue;
    const changePercent = Math.abs(proposed - current) / current * 100;
    const thresholdPercent = manualConfirmThresholdPercent(code);
    if (changePercent > thresholdPercent) {
      suspicious.push({
        code,
        name: entry.name || code,
        current,
        proposed,
        changePercent: Math.round(changePercent * 100) / 100,
        thresholdPercent
      });
    }
  }
  return suspicious;
}

export function suspiciousManualPricesMessage(suspicious: SuspiciousManualPrice[]): string {
  const lines = suspicious.map(item =>
    `${item.name}: الحالي ${item.current} ← الجديد ${item.proposed} (تغير ${item.changePercent}٪، حد التنبيه ${item.thresholdPercent}٪)`);
  return 'تنبيه: سعر شاذ مقارنة بالحالي، قد يكون خطأ مطبعياً. لم يُحفظ شيء بعد.\n' +
    lines.join('\n') + '\nإن كان السعر صحيحاً أكّد الحفظ صراحة.';
}

/** Items unchanged for more than a week leave the daily social post. */
export const DAILY_POST_STALE_MS = 7 * 24 * 60 * 60 * 1000;

export function isStaleForDailyPost(lastChangedAt: unknown, now = Date.now()): boolean {
  const parsed = typeof lastChangedAt === 'string' ? Date.parse(lastChangedAt)
    : typeof lastChangedAt === 'number' ? lastChangedAt : NaN;
  return Number.isFinite(parsed) && parsed <= now && now - parsed > DAILY_POST_STALE_MS;
}

/**
 * Drop broadcast updates that merely repeat a price unchanged for over a
 * week. A price that actually changed (newVal differs from the stored
 * current, or its lastChanged is within the week — e.g. manually entered
 * gold from a day or two ago) is never dropped. The item stays on the
 * website and in the data; only the daily social post omits it.
 */
export function filterStaleDailyPostUpdates<T extends { id?: string; newVal: number }>(
  updates: T[],
  currentParallel: Record<string, number> | undefined | null,
  lastChangedParallel: Record<string, string> | undefined | null,
  now = Date.now()
): T[] {
  return updates.filter(update => {
    const id = String(update.id || '').trim().toUpperCase();
    if (!id) return true;
    const current = Number(currentParallel?.[id] ?? currentParallel?.[id.toLowerCase()]);
    const unchanged = Number.isFinite(current) && current > 0 &&
      Math.abs(Number(update.newVal) - current) < 1e-9;
    if (!unchanged) return true;
    return !isStaleForDailyPost(lastChangedParallel?.[id], now);
  });
}
