import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Resvg as ResvgClass } from '@resvg/resvg-js';
import { rates } from '../state';

// The native Resvg renderer loads only when a card is actually rendered
// (a few times a day), not at boot; cached after the first render.
let resvgClass: typeof ResvgClass | null = null;
async function loadResvg(): Promise<typeof ResvgClass> {
  if (!resvgClass) {
    try {
      if (typeof require === 'function') resvgClass = (require('@resvg/resvg-js') as typeof import('@resvg/resvg-js')).Resvg;
    } catch { /* fall through to native import() */ }
    if (!resvgClass) {
      const nativeImport = new Function('specifier', 'return import(specifier);') as (specifier: string) => Promise<typeof import('@resvg/resvg-js')>;
      resvgClass = (await nativeImport('@resvg/resvg-js')).Resvg;
    }
  }
  return resvgClass;
}
import { getLibyaTimeInfo } from '../utils/helpers';

let cachedFontFiles: string[] | null = null;
let cachedLogoDataUri: string | null | undefined;
let editorialFontFamily = 'Cairo';
let cachedCard: { key: string; revision: string; caption: string; image: Buffer } | null = null;

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function brandLogoDataUri(): string | null {
  if (cachedLogoDataUri !== undefined) return cachedLogoDataUri;
  try {
    cachedLogoDataUri = 'data:image/png;base64,' +
      fs.readFileSync(path.resolve('assets/brand-logo-light.png')).toString('base64');
  } catch {
    cachedLogoDataUri = null;
  }
  return cachedLogoDataUri;
}

function ensureEditorialFonts(): string[] {
  if (cachedFontFiles) return cachedFontFiles;
  const privateFonts = ['Regular', 'Bold'].map(weight => path.resolve('assets/private-fonts/thmanyahsans-' + weight + '.otf'));
  if (privateFonts.every(file => fs.existsSync(file))) {
    editorialFontFamily = 'thmanyah sans';
    cachedFontFiles = privateFonts;
  } else {
    editorialFontFamily = 'Cairo';
    cachedFontFiles = [path.resolve('assets/reel-fonts/Cairo.ttf'), path.resolve('assets/reel-fonts/Alexandria.ttf')];
  }
  return cachedFontFiles;
}


interface CardItem {
  id: string;
  label: string;
  price: number;
  prevPrice: number;
  decimals: number;
  changedAt: string | null;
}

function getRateItem(id: string, label: string, decimals = 2): CardItem | null {
  const val = Number(rates.parallel[id] ?? rates.parallel[id.toLowerCase()]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const prev = Number(rates.previousParallel[id] ?? rates.previousParallel[id.toLowerCase()] ?? val);
  const observed = rates.lastChanged?.parallel?.[id];
  const changedAt = typeof observed === 'string' && Number.isFinite(Date.parse(observed)) && Date.parse(observed) <= Date.now()
    ? observed : null;
  return {
    id,
    label,
    price: val,
    prevPrice: Number.isFinite(prev) && prev > 0 ? prev : val,
    decimals,
    changedAt
  };
}

const cardWidth = 1600;
const outputWidth = 1920;
const margin = 110;
const green = '#0B3D2E';
const paper = '#F4F5F1';
const gold = '#8A6D1F';
const muted = '#5F6F66';
const divider = '#C7CFC4';
const originalRevisionOrder = ['USD', 'USD_CHECKS', 'EUR', 'GBP', 'TND', 'EGP', 'TRY', 'AED',
  'GOLD_SCRAP_18', 'GOLD_SCRAP_21', 'GOLD_CAST_18', 'SILVER_CAST_1000'];
const quoteClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function cardText(x: number, y: number, size: number, value: string, fill: string, anchor = 'end', weight = 400, family = '') {
  return '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" font-size="' + size +
    '" font-weight="' + weight + '" fill="' + fill + '"' +
    (family ? ' font-family="' + family + '"' : '') + '>' + escapeXml(value) + '</text>';
}

interface CardSection {
  title: string;
  unit: string;
  items: CardItem[];
}

function percentText(item: CardItem): { text: string; color: string } {
  if (!item.prevPrice) return { text: '0.00%', color: muted };
  const pct = (item.price - item.prevPrice) / item.prevPrice * 100;
  if (Math.abs(pct) < 0.005) return { text: '0.00%', color: '#2E7D5B' };
  // A rising parallel price is the costly direction for the dinar: red up,
  // green down, exactly as the owner's chosen sample reads.
  return { text: (pct > 0 ? '+' : '-') + Math.abs(pct).toFixed(2) + '%', color: pct > 0 ? '#B3261E' : '#2E7D5B' };
}

function socialFooter(y: number, right: number) {
  // Latin handles inside an Arabic card must be bidi-isolated, otherwise
  // some font engines move the @ or slash to the wrong end of the handle.
  // Links are sized to stay readable in Facebook's phone thumbnail.
  const isolate = (value: string) => '\u2066' + value + '\u2069';
  const fbX = right - 30;
  const fb = '<circle cx="' + fbX + '" cy="' + y + '" r="32" fill="' + green + '"/>' +
    cardText(fbX, y + 16, 42, 'f', paper, 'middle', 700) +
    cardText(fbX - 54, y + 14, 36, isolate('facebook.com/libyaindex'), green, 'end', 700);
  const tgX = margin + 30;
  const tg = '<circle cx="' + tgX + '" cy="' + y + '" r="32" fill="' + green + '"/>' +
    '<path d="M' + (tgX - 15) + ' ' + (y + 1) + 'L' + (tgX + 17) + ' ' + (y - 14) +
    'L' + (tgX + 8) + ' ' + (y + 16) + 'L' + (tgX + 1) + ' ' + (y + 6) +
    'L' + (tgX - 7) + ' ' + (y + 13) + 'L' + (tgX - 5) + ' ' + (y + 2) + 'Z" fill="' + paper + '"/>' +
    cardText(margin + 80, y + 14, 36, isolate('@libya_index_dollar'), green, 'start', 700);
  const centre = cardText(cardWidth / 2, y + 12, 28, 'أسعار السوق الموازي — طرابلس', muted, 'middle');
  return fb + tg + centre;
}

// The owner's chosen format: a quiet light bulletin. Name and date, one big
// title, then sections of clean rows — name right, price left, change under
// the price, hairline dividers — adapting from a single quote to a dense
// two-column list without changing its character.
function buildMarketCardSvg(sections: CardSection[], dateDisplay: string, timeDisplay: string, officialUsd: number | null) {
  const total = sections.reduce((sum, section) => sum + section.items.length, 0);
  const dense = total > 12;
  const single = total === 1;
  const columns = dense ? 2 : 1;
  const contentWidth = cardWidth - 2 * margin;
  const right = cardWidth - margin;
  const colGap = 72;
  const colWidth = (contentWidth - colGap * (columns - 1)) / columns;
  const rowHeight = single ? 420 : dense ? 114 : total <= 5 ? 142 : 128;
  const priceSize = single ? 200 : dense ? 50 : total <= 5 ? 72 : 62;
  const labelSize = single ? 66 : dense ? 36 : total <= 5 ? 50 : 46;

  const logo = brandLogoDataUri();
  let y = 132;
  let body = (logo
    ? '<image href="' + logo + '" x="' + (right - 360) + '" y="28" width="360" height="184" preserveAspectRatio="xMidYMid meet"/>'
    : cardText(right, y, 52, 'مؤشر الدينار', green, 'end', 700) +
      '<circle cx="' + (right - 318) + '" cy="' + (y - 20) + '" r="11" fill="' + gold + '"/>') +
    cardText(margin, y - 14, 36, dateDisplay, muted, 'start') +
    cardText(margin, y + 30, 30, timeDisplay, muted, 'start');
  y += 84;
  body += '<path d="M' + margin + ' ' + y + 'H' + right + '" stroke="' + divider + '" stroke-width="2.5"/>';
  y += 104;
  const goldOnly = sections.length === 1 && sections[0].title.startsWith('الذهب');
  body += cardText(right, y, 84, goldOnly ? 'الذهب اليوم' : 'أسعار اليوم', green, 'end', 700);
  y += 50;

  for (const section of sections) {
    y += dense ? 42 : 50;
    body += cardText(right, y, dense ? 34 : 40, section.title, gold, 'end', 700);
    y += dense ? 24 : 30;
    body += '<path d="M' + margin + ' ' + y + 'H' + right + '" stroke="' + divider + '" stroke-width="2.5"/>';
    const rows = Math.ceil(section.items.length / columns);
    section.items.forEach((item, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const colRight = right - col * (colWidth + colGap);
      const colLeft = colRight - colWidth;
      const top = y + row * rowHeight;
      const pct = percentText(item);
      const unit = /_(?:LIRA|MUJARA)_/.test(item.id) ? 'د.ل للقطعة' : section.unit;
      body += '<g data-quote="' + item.id + '">' +
        cardText(colRight, top + (single ? 176 : dense ? 54 : 62), labelSize, item.label, green, 'end', single ? 700 : 400) +
        (item.changedAt
          ? cardText(colRight, top + (single ? 232 : dense ? 90 : 100), dense ? 24 : 27,
              'آخر تغير ' + quoteClock.format(new Date(item.changedAt)), muted, 'end')
          : '') +
        cardText(colLeft, top + (single ? 226 : dense ? 58 : 66), priceSize,
          /^(?:GOLD|SILVER)_/.test(item.id) && Number.isInteger(item.price)
            ? String(item.price) : item.price.toFixed(item.decimals),
          green, 'start', 800, 'Alexandria, Cairo, sans-serif') +
        cardText(colLeft, top + (single ? 288 : dense ? 92 : 104), dense ? 26 : 30, pct.text, pct.color, 'start', 700) +
        (single ? cardText(colLeft, top + 336, 30, unit, muted, 'start') : '') +
        '</g>' +
        '<path d="M' + colLeft + ' ' + (top + rowHeight) + 'H' + colRight + '" stroke="' + divider + '" stroke-width="2"/>';
    });
    y += rows * rowHeight + (dense ? 16 : 22);
  }

  if (officialUsd !== null) {
    y += 34;
    body += cardText(right, y, 32, 'الدولار الرسمي  ·  ' + officialUsd.toFixed(4) + ' د.ل', muted, 'end');
    y += 22;
  }
  y += 40;
  const footerLine = y;
  const height = footerLine + 138;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + cardWidth + '" height="' + height +
    '" viewBox="0 0 ' + cardWidth + ' ' + height + '" data-layout="' + (dense ? 'two-columns' : 'one-column') + '">' +
    '<rect width="' + cardWidth + '" height="' + height + '" fill="' + paper + '"/>' +
    '<g font-family="' + editorialFontFamily + ', Cairo, sans-serif">' + body +
    '<path d="M' + margin + ' ' + footerLine + 'H' + right + '" stroke="' + divider + '" stroke-width="2.5"/>' +
    socialFooter(footerLine + 70, right) +
    '</g></svg>';
}


function buildFacebookCaption(
  primary: CardItem[],
  secondary: CardItem[],
  officialUsd: number | null
): string {
  const lines = ['أسعار العملات في السوق الموازي', ''];
  for (const item of primary) {
    lines.push(`${item.label}: ${item.price.toFixed(item.decimals)} د.ل`);
  }
  const gold18 = secondary.find(item => item.id === 'GOLD_SCRAP_18');
  if (gold18) {
    lines.push(`${gold18.label}: ${gold18.price.toFixed(gold18.decimals)} د.ل للجرام`);
  }
  if (officialUsd && officialUsd > 0) {
    lines.push('', `الدولار الرسمي: ${officialUsd.toFixed(4)} د.ل`);
  }
  lines.push('', 'أسعار استرشادية.');
  return lines.join('\n');
}

/**
 * Generates a fresh 1920px PNG market snapshot card directly on the Worker server
 * using in-memory rates (zero extra DB queries or HTTP calls to Web).
 */
export async function requestFacebookMarketCard(): Promise<
  | { empty: true; revision: string; caption: string; image: Buffer }
  | { empty: false; revision: string; caption: string; image: Buffer }
> {
  const now = new Date();
  const libya = getLibyaTimeInfo(now);

  const todayStartMs = Date.parse(`${libya.dateStr}T00:00:00+02:00`);
  const isToday = (timestamp: unknown): boolean => {
    const parsed = typeof timestamp === 'string' ? Date.parse(timestamp) : NaN;
    return Number.isFinite(parsed) && parsed >= todayStartMs && parsed <= now.getTime();
  };
  const isTodayItem = (item: CardItem | null): item is CardItem => item !== null && isToday(item.changedAt);

  const currencies = [
    getRateItem('USD', 'دولار كاش'), getRateItem('USD_CHECKS', 'دولار صكوك'),
    getRateItem('EUR', 'يورو'), getRateItem('GBP', 'جنيه إسترليني'),
    getRateItem('TND', 'دينار تونسي'), getRateItem('EGP', 'جنيه مصري', 4),
    getRateItem('TRY', 'ليرة تركية'), getRateItem('SAR', 'ريال سعودي'),
    getRateItem('AED', 'درهم إماراتي'), getRateItem('JOD', 'دينار أردني'),
    getRateItem('CNY', 'يوان صيني'), getRateItem('BHD', 'دينار بحريني'),
    getRateItem('KWD', 'دينار كويتي'), getRateItem('QAR', 'ريال قطري')
  ].filter(isTodayItem);
  const transfers = [
    getRateItem('USD_TR', 'حوالات تركيا'), getRateItem('USD_AE', 'حوالات دبي'), getRateItem('USD_CN', 'حوالات الصين')
  ].filter(isTodayItem);
  const metals = [
    getRateItem('GOLD_SCRAP_21', 'ذهب كسر 21'), getRateItem('GOLD_SCRAP_18', 'ذهب كسر 18'),
    getRateItem('GOLD_CAST_24', 'ذهب مسبوك 24'), getRateItem('GOLD_CAST_21', 'ذهب مسبوك 21'),
    getRateItem('GOLD_CAST_18', 'ذهب مسبوك 18'), getRateItem('GOLD_EXT_21', 'ذهب خارجي 21'),
    getRateItem('GOLD_EXT_18', 'ذهب خارجي 18'), getRateItem('GOLD_LIRA_8G', 'ليرة ذهب 8 غرام'),
    getRateItem('GOLD_LIRA_14G', 'ليرة ذهب 14 غرام'), getRateItem('GOLD_MUJARA_14G', 'مجارة ذهب 14 غرام'),
    getRateItem('SILVER_CAST_1000', 'مسبوك فضة')
  ].filter(isTodayItem);
  const sections: CardSection[] = [
    { title: 'العملات', unit: 'د.ل لكل وحدة', items: currencies },
    { title: 'الحوالات', unit: 'د.ل لكل دولار', items: transfers },
    { title: 'الذهب والمعادن', unit: 'د.ل للغرام', items: metals }
  ].filter(section => section.items.length > 0);
  const items = sections.flatMap(section => section.items);


  if (items.length === 0) {
    const emptyRev = crypto.createHash('sha256').update(`empty:${libya.dateStr}`).digest('hex');
    return { empty: true, revision: emptyRev, caption: '', image: Buffer.alloc(0) };
  }

  const officialUsd = Number(rates.official?.USD);
  const validOfficialUsd = Number.isFinite(officialUsd) && officialUsd > 0 && isToday(rates.lastChanged?.official?.USD) ? officialUsd : null;

  // Preserve existing deduplication for the same set of previously supported quotes.
  const originalIds = new Set(originalRevisionOrder);
  const byId = new Map(items.map(item => [item.id, item]));
  const rateSignature = [
    ...originalRevisionOrder.flatMap(id => byId.has(id) ? [byId.get(id)!] : []),
    ...items.filter(item => !originalIds.has(item.id))
  ]
    .map(i => `${i.id}:${i.price.toFixed(i.decimals)}`)
    .join('|');
  const revision = crypto
    .createHash('sha256')
    .update(`${libya.dateStr}|${rateSignature}|${validOfficialUsd?.toFixed(4) || ''}`)
    .digest('hex');

  const [yyyy, mm, dd] = libya.dateStr.split('-');
  const dateDisplay = dd + ' · ' + mm + ' · ' + yyyy;
  const timeDisplay = quoteClock.format(now) + ' طرابلس';

  const deltaSignature = items
    .map(i => `${i.id}:${i.prevPrice.toFixed(i.decimals)}:${i.changedAt || ''}`)
    .join('|');
  const cacheKey = `${revision}|${dateDisplay}|${timeDisplay}|${deltaSignature}`;
  if (cachedCard && cachedCard.key === cacheKey) {
    return {
      empty: false,
      revision: cachedCard.revision,
      caption: cachedCard.caption,
      image: Buffer.from(cachedCard.image)
    };
  }

  const fontFiles = ensureEditorialFonts();
  const svg = buildMarketCardSvg(sections, dateDisplay, timeDisplay, validOfficialUsd);
  const resvg = new (await loadResvg())(svg, {
    fitTo: { mode: 'width', value: outputWidth },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: editorialFontFamily
    }
  });

  const pngData = resvg.render();
  const image = Buffer.from(pngData.asPng());
  const caption = buildFacebookCaption([...currencies, ...transfers].slice(0, 4), metals, validOfficialUsd);
  cachedCard = { key: cacheKey, revision, caption, image };

  return {
    empty: false,
    revision,
    caption,
    image: Buffer.from(image)
  };
}
