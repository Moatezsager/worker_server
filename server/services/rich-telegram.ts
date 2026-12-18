// Telegram Bot API 10.1+ sendRichMessage renders a real table inside the
// message (Rich HTML <table bordered striped compact>, is_rtl for Arabic).
// Owner approved rich tables for channel price posts on 2026-12-18 after a
// successful admin-chat sample. Builders here are pure so tests can verify
// payloads without sending. Callers must fall back to the legacy text post
// on any sendRichMessage failure so publication never stalls.

export interface RichTableRow {
  name: string;
  value: number;
  decimals: number;
  /** Signed change vs previous value; null/undefined renders an em dash. */
  change?: number | null;
}

export interface RichTableSection {
  label?: string;
  rows: RichTableRow[];
}

export function escapeRichHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function changeCell(row: RichTableRow): string {
  const change = row.change;
  if (change === null || change === undefined || !Number.isFinite(change)) return '—';
  const eps = row.decimals === 0 ? 0.5 : 0.0005;
  if (Math.abs(change) <= eps) return 'ثابت';
  return `${change > 0 ? '▲' : '▼'} ${Math.abs(change).toFixed(row.decimals)}`;
}

/**
 * Build the rich HTML for a price bulletin: title, date/time line, one
 * bordered striped table per section, and a footer with site/channel links.
 * Returns null when there is nothing valid to show.
 */
export function buildRichPriceTableHtml(options: {
  title: string;
  subtitle: string;
  sections: RichTableSection[];
  footerNote?: string;
}): string | null {
  const sections = options.sections
    .map(section => ({
      label: section.label,
      rows: section.rows.filter(row => Number.isFinite(row.value) && row.value > 0 && row.name)
    }))
    .filter(section => section.rows.length > 0);
  if (!sections.length) return null;

  const parts: string[] = [
    `<h2>📊 ${escapeRichHtml(options.title)}</h2>`,
    `<p>${escapeRichHtml(options.subtitle)}</p>`
  ];
  for (const section of sections) {
    if (section.label && sections.length > 1) parts.push(`<h3>${escapeRichHtml(section.label)}</h3>`);
    parts.push('<table bordered striped compact>');
    parts.push('<tr><th>العملة</th><th>السعر</th><th>التغير</th></tr>');
    for (const row of section.rows) {
      parts.push(
        `<tr><td>${escapeRichHtml(row.name)}</td>` +
        `<td align="center"><b>${row.value.toFixed(row.decimals)}</b></td>` +
        `<td align="center">${changeCell(row)}</td></tr>`
      );
    }
    parts.push('</table>');
  }
  if (options.footerNote) parts.push(`<p>${escapeRichHtml(options.footerNote)}</p>`);
  parts.push(
    '<footer><a href="https://tinyurl.com/2j7667u2">الموقع</a> · ' +
    '<a href="https://t.me/libya_index_dollar">قناة تلغرام</a></footer>'
  );
  return parts.join('');
}

/**
 * Send one rich message via the Bot API. Returns true only on a confirmed
 * ok response; any failure returns false so the caller falls back to the
 * legacy GramJS text post.
 */
export async function sendRichTelegramMessage(
  token: string,
  chatId: string,
  html: string,
  fetchImpl: typeof fetch = fetch
): Promise<boolean> {
  if (!token || !chatId || !html) return false;
  try {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendRichMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, rich_message: { html, is_rtl: true } }),
      signal: AbortSignal.timeout(10000)
    });
    const data: any = await res.json().catch(() => null);
    return Boolean(res.ok && data?.ok);
  } catch {
    return false;
  }
}

// ─── Dynamic market headline (owner-requested 2026-12-18) ───────────────────
// The rich channel post title follows the actual market state at publish
// time instead of a fixed banner. Thresholds (documented, unit-tested):
//   cash move:  ≤1 قرش calm · 2–4 light · 5–9 clear · ≥10 strong
//   spread (checks−cash) move: ≥3 قروش is meaningful (narrowed/widened)
//   gold: ≥0.8% or ≥8 د.ل on a scrap item is the story when cash is calm
//   remittances: same قرش bands as cash, story only when cash is calm
// Priority: strong/clear cash → meaningful spread with calm cash → gold →
// remittances → basket direction → mixed → calm. Phrasings rotate by seed
// so consecutive posts do not repeat verbatim; no hype, no advice.

export interface HeadlineItem {
  id: string;
  name?: string;
  oldVal: number;
  newVal: number;
}

export interface DynamicHeadline {
  title: string;
  /** One factual line with the real numbers behind the title. */
  detail: string;
  state: string;
}

const qirsh = (diff: number) => Math.round(Math.abs(diff) * 100);
const fmt2 = (v: number) => v.toFixed(2);

function band(absQirsh: number): 'calm' | 'light' | 'clear' | 'strong' {
  if (absQirsh <= 1) return 'calm';
  if (absQirsh <= 4) return 'light';
  if (absQirsh <= 9) return 'clear';
  return 'strong';
}

export function buildDynamicRichHeadline(items: HeadlineItem[], seed = 0): DynamicHeadline {
  const valid = items.filter(i => Number.isFinite(i.newVal) && i.newVal > 0 && Number.isFinite(i.oldVal) && i.oldVal > 0);
  const pick = (options: string[]) => options[Math.abs(Math.floor(seed)) % options.length];
  const byId = (id: string) => valid.find(i => (i.id || '').toUpperCase() === id);
  const cash = byId('USD');
  const checks = byId('USD_CHECKS');
  const cashDiff = cash ? cash.newVal - cash.oldVal : 0;
  const cashBand = cash ? band(qirsh(cashDiff)) : 'calm';
  const cashDir = cashDiff > 0.005 ? 'up' : cashDiff < -0.005 ? 'down' : 'flat';

  const spread = cash && checks ? checks.newVal - cash.newVal : null;
  const prevSpread = cash && checks ? checks.oldVal - cash.oldVal : null;
  const spreadMoveQ = spread !== null && prevSpread !== null ? Math.round((spread - prevSpread) * 100) : 0;

  const goldItems = valid.filter(i => (i.id || '').toUpperCase().startsWith('GOLD'));
  const goldLead = goldItems
    .map(i => ({ i, diff: i.newVal - i.oldVal, pct: Math.abs(i.newVal - i.oldVal) / i.oldVal }))
    .sort((a, b) => b.pct - a.pct)[0];
  const goldIsStory = Boolean(goldLead && (goldLead.pct >= 0.008 || Math.abs(goldLead.diff) >= 8));

  const remitItems = valid.filter(i => ['USD_TR', 'USD_AE', 'USD_CN'].includes((i.id || '').toUpperCase()));
  const remitLead = remitItems
    .map(i => ({ i, diff: i.newVal - i.oldVal }))
    .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0];
  const remitBand = remitLead ? band(qirsh(remitLead.diff)) : 'calm';

  const up = valid.filter(i => i.newVal - i.oldVal > 0.005).length;
  const down = valid.filter(i => i.oldVal - i.newVal > 0.005).length;

  const cashDetail = cash
    ? `الدولار كاش ${fmt2(cash.newVal)}${spread !== null ? ` · الفارق مع الصكوك ${qirsh(spread)} قرشاً` : ''}`
    : '';

  // 1) Cash itself is the story (clear or strong move).
  if (cash && (cashBand === 'clear' || cashBand === 'strong')) {
    const n = qirsh(cashDiff);
    const title = cashDir === 'up'
      ? pick([
          `الدولار يصعد ${n} قروش في السوق الموازي`,
          `صعود واضح للكاش: +${n} قروش`,
          `الكاش يتحرك صعوداً ويقود السوق`
        ])
      : pick([
          `الدولار يتراجع ${n} قروش في السوق الموازي`,
          `نزول واضح للكاش: −${n} قروش`,
          `الكاش يهدأ نزولاً والسوق يتبعه`
        ]);
    return { title, detail: cashDetail, state: `cash-${cashDir}-${cashBand}` };
  }

  // 2) Meaningful spread move while cash is calm/light.
  if (spread !== null && Math.abs(spreadMoveQ) >= 3 && cashBand !== 'strong') {
    const narrowed = spreadMoveQ < 0;
    const title = narrowed
      ? pick([
          'الفارق بين الكاش والصكوك يضيق',
          'الصكوك تقترب من الكاش',
          'هدوء الكاش وضيق فارق الصكوك'
        ])
      : pick([
          'الفارق بين الكاش والصكوك يتسع',
          'الصكوك تبتعد عن الكاش',
          'اتساع فارق الصكوك رغم هدوء الكاش'
        ]);
    return {
      title,
      detail: `الكاش ${cash ? fmt2(cash.newVal) : ''} · الصكوك ${checks ? fmt2(checks.newVal) : ''} · الفارق ${qirsh(spread)} قرشاً`,
      state: narrowed ? 'spread-narrowed' : 'spread-widened'
    };
  }

  // 3) Gold is the story.
  if (goldIsStory && goldLead) {
    const upGold = goldLead.diff > 0;
    const name = goldLead.i.name || 'الذهب';
    const title = upGold
      ? pick(['الذهب يتحرك صعوداً في السوق المحلي', 'صعود لافت في أسعار الذهب', 'الذهب يقود حركة اليوم'])
      : pick(['الذهب يتراجع في السوق المحلي', 'نزول لافت في أسعار الذهب', 'الذهب يهدأ بعد حركة سابقة']);
    return {
      title,
      detail: `${name} ${Math.round(goldLead.i.newVal)} د.ل (${upGold ? '+' : '−'}${Math.abs(Math.round(goldLead.diff))})${cash ? ` · الكاش ${fmt2(cash.newVal)}` : ''}`,
      state: upGold ? 'gold-up' : 'gold-down'
    };
  }

  // 4) Remittances are the story.
  if (remitLead && (remitBand === 'clear' || remitBand === 'strong')) {
    const upRemit = remitLead.diff > 0;
    const name = remitLead.i.name || 'الحوالات';
    const title = upRemit
      ? pick(['الحوالات الخارجية تتحرك صعوداً', `${name} تقود حركة السوق`, 'صعود في أسعار الحوالات'])
      : pick(['الحوالات الخارجية تتراجع', `${name} تقود نزول السوق`, 'هدوء في أسعار الحوالات نزولاً']);
    return {
      title,
      detail: `${name} ${fmt2(remitLead.i.newVal)}${cash ? ` · الكاش ${fmt2(cash.newVal)}` : ''}`,
      state: upRemit ? 'remittance-up' : 'remittance-down'
    };
  }

  // 5) Light cash move.
  if (cash && cashBand === 'light') {
    const n = qirsh(cashDiff);
    const title = cashDir === 'up'
      ? pick([`تحرك خفيف للكاش صعوداً`, `الدولار يضيف ${n} قروش بهدوء`, 'صعود هادئ في السوق الموازي'])
      : pick([`تحرك خفيف للكاش نزولاً`, `الدولار ينقص ${n} قروش بهدوء`, 'نزول هادئ في السوق الموازي']);
    return { title, detail: cashDetail, state: `cash-${cashDir}-light` };
  }

  // 6) Basket direction / mixed / calm.
  if (up > 0 && down > 0 && Math.abs(up - down) <= 1) {
    return {
      title: pick(['تحركات متباينة في السوق الموازي', 'السوق بين صعود ونزول', 'تباين أسعار الصرف اليوم']),
      detail: cashDetail || 'آخر الأسعار من السوق الموازي',
      state: 'mixed'
    };
  }
  if (up > down) {
    return {
      title: pick(['ميل صعودي خفيف في السوق الموازي', 'العملات تميل للصعود بهدوء', 'تحركات صاعدة محدودة']),
      detail: cashDetail || 'آخر الأسعار من السوق الموازي',
      state: 'basket-up'
    };
  }
  if (down > up) {
    return {
      title: pick(['ميل نزولي خفيف في السوق الموازي', 'العملات تميل للنزول بهدوء', 'تحركات نازلة محدودة']),
      detail: cashDetail || 'آخر الأسعار من السوق الموازي',
      state: 'basket-down'
    };
  }
  return {
    title: pick(['هدوء واستقرار في السوق الموازي', 'الكاش ثابت والسوق هادئ', 'استقرار أسعار الصرف']),
    detail: cashDetail || 'آخر الأسعار من السوق الموازي',
    state: 'calm'
  };
}
