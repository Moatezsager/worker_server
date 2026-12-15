import { createHash } from 'node:crypto';

export type StudioSnapshot = {
  generatedAt: Date;
  rates: { parallel: Record<string, number>; lastChanged: { parallel: Record<string, string> } };
  history: { time: string; ratesParallel: Record<string, number>; observed: { parallel: string[] }; sharedPair: boolean }[];
};
export type StudioStyle = 'chart' | 'cards' | 'rank';
type Language = 'ar' | 'ly';
type Quote = { at: number; price: number };
type Line = { label: string; value: string };
export type StudioIdea = {
  id: string; titles: [string, string]; style: StudioStyle; evidence: string;
  lines: Line[]; points: Quote[]; start: number; end: number; signature: string;
};
export type StudioEdition = { signature: string; title: string; style: StudioStyle };
const names = { USD: 'الدولار الكاش', USD_CHECKS: 'الدولار صكوك', EUR: 'اليورو' };
const ids = Object.keys(names) as (keyof typeof names)[];
const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tripoli' }).format;
const displayDay = new Intl.DateTimeFormat('ar-LY', {
  timeZone: 'Africa/Tripoli', day: 'numeric', month: 'long', year: 'numeric'
}).format;
const displayWeekday = new Intl.DateTimeFormat('ar-LY', { timeZone: 'Africa/Tripoli', weekday: 'long' }).format;
const displayTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format;
const formatPrice = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format;
const price = (value: number) => formatPrice(value);
const percent = (value: number) => (value > 0 ? '+' : '') + value.toFixed(2) + '%';
const normalize = (value: string) => value.replace(/[\u064B-\u065F\u0670ـ]/g, '').replace(/\d+(?:[.,]\d+)?/g, '#')
  .replace(/[^\p{L}\p{N}#\s]/gu, '').trim();
function similar(a: string, b: string) {
  const x = new Set(normalize(a).split(/\s+/)), y = new Set(normalize(b).split(/\s+/));
  return [...x].filter(word => y.has(word)).length / new Set([...x, ...y]).size > 0.7;
}

export function studioIdeas(snapshot: StudioSnapshot, language: Language, period: 'today' | '24h' | '48h', previous: StudioEdition[]) {
  const now = +snapshot.generatedAt, localDay = day(now);
  const cutoff = period === 'today' ? Date.parse(localDay + 'T00:00:00+02:00') : now - (period === '24h' ? 24 : 48) * 3600000;
  const quotes = ids.flatMap(id => {
    const at = Date.parse(snapshot.rates.lastChanged.parallel[id] || ''), value = snapshot.rates.parallel[id];
    return Number.isFinite(at) && at <= now && Number.isFinite(value) && value > 0 ? [{ id, at, price: value }] : [];
  });
  if (!quotes.length) return [];
  const series = new Map(ids.map(id => {
    const points = new Map<number, Quote>();
    for (const row of snapshot.history) {
      const at = Date.parse(row.time), value = row.ratesParallel[id];
      if (at >= cutoff && at <= now && row.observed.parallel.includes(id) && Number.isFinite(value) && value > 0) {
        points.set(at, { at, price: value });
      }
    }
    return [id, [...points.values()].sort((a, b) => a.at - b.at)] as const;
  }));
  const ideas: StudioIdea[] = [];
  const add = (id: string, titles: [string, string], style: StudioStyle, lines: Line[], points: Quote[], start: number, end: number, evidence: string) => {
    const signature = createHash('sha256').update(JSON.stringify({ id, lines, points, start, end })).digest('hex');
    if (previous.some(item => item.signature === signature)) return;
    const second = language === 'ly' ? titles[1] : titles[0];
    const alternate = (language === 'ly' ? 'شن تحكي الأرقام؟' : 'ماذا تكشف الأرقام؟');
    const first = language === 'ly' ? (id === 'wallet' ? 'بكم الكاش وبكم الصكوك؟' : 'شن نقرأ من الأرقام؟') : (id === 'wallet' ? 'الكاش والصكوك في مقارنة' : 'قراءة في أرقام السوق');
    const recent = previous.slice(0, 10);
    const candidates = [second, first, alternate].filter(text => !recent.some(entry => similar(entry.title, text)));
    if (candidates.length) ideas.push({ id, style, lines, points, start, end, evidence, signature,
      titles: [candidates[0], candidates[1] || candidates[0]] });
  };
  const cash = series.get('USD') || [];
  if (cash.length >= 3) {
    const low = cash.reduce((a, b) => a.price <= b.price ? a : b);
    const first = cash[0], last = cash[cash.length - 1], prior = cash[cash.length - 2];
    if (low.at > first.at && low.at < last.at && first.price - low.price >= .019999 && last.price - low.price >= .019999) {
      const fell = last.price < prior.price;
      add('rebound', fell ? ['ارتدّ الدولار ثم تراجع', 'بعد الطلعة، وين وقف الكاش؟'] :
        ['الدولار يعاود الصعود', 'الدولار رجع يطلع، لوين وصل؟'], 'chart',
      [{ label: 'القاع', value: price(low.price) + ' د.ل' }, { label: 'آخر رصد للكاش', value: price(last.price) + ' د.ل' }],
      cash, first.at, last.at, 'هبوط ثم تعافٍ موثّق في سجل الدولار الكاش.');
    }
  }

  const movements = ids.flatMap(id => {
    const points = series.get(id) || [], first = points[0], last = points[points.length - 1];
    if (points.length < 2) return [];
    return [{ id, first, last, points, change: (last.price - first.price) / first.price * 100 }];
  }).sort((a, b) => b.change - a.change);
  if (movements.length >= 2) {
    const up = movements[0], down = movements[movements.length - 1];
    const cashMove = movements.find(item => item.id === 'USD'), checkMove = movements.find(item => item.id === 'USD_CHECKS');
    const mixed = up.change > .00001 && down.change < -.00001;
    const checkDivergence = cashMove && checkMove && cashMove.change < -.00001 && checkMove.change > .00001;
    const broadFall = (cashMove || checkMove)?.change < -.00001 && (movements.find(item => item.id === 'EUR')?.change ?? 0) < -.00001;
    const titles: [string, string] = checkDivergence ? ['الكاش يتراجع والصكوك ترتفع', 'الكاش نزل والصكوك طلعت'] :
      mixed ? ['اتجاهات متباينة في السوق', 'من طلع ومن نزل؟'] :
      broadFall ? ['تراجع الدولار واليورو', 'الدولار واليورو نزلوا'] :
      ['خريطة حركة السوق', 'شن صار في سوق العملات؟'];
    add('market', titles, 'rank', movements.map(m => ({ label: names[m.id], value: percent(m.change) })), [],
      Math.min(...movements.map(m => m.first.at)), Math.max(...movements.map(m => m.last.at)),
      'تغيّر كل سعر بين أول وآخر رصد له ضمن الفترة.');
  }

  const pairs = snapshot.history.filter(row => {
    const at = Date.parse(row.time);
    return row.sharedPair && at >= cutoff && at <= now && now - at <= 12 * 3600000 &&
      ['USD', 'USD_CHECKS'].every(id => row.observed.parallel.includes(id) && Number.isFinite(row.ratesParallel[id]) && row.ratesParallel[id] > 0);
  }).sort((a, b) => Date.parse(a.time) - Date.parse(b.time));
  const pair = pairs.at(-1);
  if (pair) {
    const a = pair.ratesParallel.USD, b = pair.ratesParallel.USD_CHECKS, last = Date.parse(pair.time);
    const first = pairs[0], gap = Math.abs(b - a), opening = Math.abs(first.ratesParallel.USD_CHECKS - first.ratesParallel.USD);
    if (first !== pair && opening - gap >= .009999) {
      add('narrow', ['الفارق يضيق بين السعرين', 'الفرق صغر، بكم؟'], 'cards',
        [{ label: 'الفارق أول الفترة', value: price(opening) + ' د.ل' }, { label: 'الفارق عند آخر رصد', value: price(gap) + ' د.ل' }], [],
        Date.parse(first.time), last, 'مقارنة فارق الدولار في لقطتين مشتركتين لكل دولار.');
    }
    add('wallet', ['كم تساوي 100 دولار؟', 'معاك 100 دولار؟ شوف الفرق'], 'cards',
      [{ label: '100 دولار كاش', value: price(a * 100) + ' د.ل' }, { label: '100 دولار صكوك', value: price(b * 100) + ' د.ل' },
      { label: 'الفرق لكل 100 دولار', value: price(gap * 100) + ' د.ل' },
      { label: '1000 دولار كاش', value: price(a * 1000) + ' د.ل' }, { label: '1000 دولار صكوك', value: price(b * 1000) + ' د.ل' },
      { label: 'الفرق لكل 1000 دولار', value: price(gap * 1000) + ' د.ل' }], [],
      last, last, 'حساب مبني على رصد مشترك للكاش والصكوك.');
  }

  const euro = series.get('EUR') || [], lastEuro = euro.at(-1);
  if (lastEuro && euro.length >= 2 && lastEuro.price > euro[0].price && euro.every(p => p.price <= lastEuro.price)) {
    add('euro', ['اليورو عند أعلى سعر في الفترة', 'وين وصل اليورو؟'], 'chart',
      [{ label: 'أول رصد', value: price(euro[0].price) + ' د.ل' }, { label: 'أعلى سعر مرصود', value: price(lastEuro.price) + ' د.ل' }], euro,
      euro[0].at, lastEuro.at, 'سجل اليورو من أول رصد إلى أعلى قيمة مرصودة في النافذة.');
  }
  for (const item of movements) {
    const last = item.last, prior = item.points[item.points.length - 2];
    if (last.price !== prior.price) continue;
    add('stable-' + item.id, [names[item.id] + ' ثابت في آخر رصدين', 'وين استقر ' + names[item.id] + '؟'], 'chart',
      [{ label: names[item.id], value: price(last.price) + ' د.ل' }], item.points, prior.at, last.at, 'تساوى السعر في آخر رصدين لهذه الأداة.');
  }
  const values = quotes.map(q => ({ label: names[q.id], value: price(q.price) + ' د.ل' }));
  const lo = Math.min(...quotes.map(q => q.at)), hi = Math.max(...quotes.map(q => q.at));
  add('bulletin', ['ملخص أسعار السوق الموازي', 'بكم الدولار واليورو؟'], 'cards',
    values, [], lo, hi, 'آخر الأسعار المؤكدة لكل وحدة عملة بالدينار الليبي.');
  const lead = movements.find(m => m.id === 'USD') || movements[0];
  if (lead) {
    add('timeline-' + lead.id, ['كيف تحرّك ' + names[lead.id] + '؟', 'من أول رصد لوين وصل؟'], 'chart',
      [{ label: 'أول رصد', value: price(lead.first.price) + ' د.ل' }, { label: 'آخر رصد', value: price(lead.last.price) + ' د.ل' }],
      lead.points, lead.first.at, lead.last.at, 'مقارنة أول وآخر قراءة ضمن الفترة المحددة.');
  }
  add('site', ['دليلك لمتابعة الأسعار', 'هكي تتابع أسعار السوق'], 'cards',
    [{ label: 'الأسعار', value: 'الكاش والصكوك واليورو' }, { label: 'السجل', value: 'راجع حركة السعر' },
      { label: 'المحوّل', value: 'احسب القيمة بالدينار' }], [], lo, hi, 'تابع الأسعار والسجل والمحوّل على موقع مؤشر الدينار.');
  const lastStyle = previous[0]?.style;
  return ideas.sort((a, b) => Number(a.style === lastStyle) - Number(b.style === lastStyle)).slice(0, 3);
}
export function studioPeriodParts(idea: StudioIdea) {
  const start = displayTime(idea.start), end = displayTime(idea.end);
  const sameDay = day(idea.start) === day(idea.end);
  return {
    date: sameDay ? day(idea.end) : day(idea.start) + ' / ' + day(idea.end),
    weekday: sameDay ? displayWeekday(idea.end) : '',
    time: sameDay && start === end ? end : start + ' – ' + end
  };
}
export function studioPeriod(idea: StudioIdea) {
  const { time } = studioPeriodParts(idea);
  const date = day(idea.start) === day(idea.end) ? displayDay(idea.end) : displayDay(idea.start) + ' — ' + displayDay(idea.end);
  return date + ' · \u2066' + time + '\u2069 · طرابلس';
}
export function studioCaption(idea: StudioIdea, title: string) {
  return [title, ...idea.lines.map(line => line.label + ' — ' + line.value), studioPeriod(idea),
    'dollar-price-qp14.onrender.com', '#مؤشر_الدينار #أسعار_العملات #ليبيا'].join('\n');
}
