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
let editorialFontFamily = 'Cairo';
let brandLogo: string | null = null;
let cachedCard: { key: string; revision: string; caption: string; image: Buffer } | null = null;

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function ensureEditorialFonts(): string[] {
  if (cachedFontFiles) return cachedFontFiles;
  const privateFonts = ['Regular', 'Bold'].map(weight => path.resolve('assets/private-fonts/thmanyahsans-' + weight + '.otf'));
  if (privateFonts.every(file => fs.existsSync(file))) {
    editorialFontFamily = 'thmanyah sans';
    cachedFontFiles = privateFonts;
  } else {
    editorialFontFamily = 'Cairo';
    cachedFontFiles = [path.resolve('assets/reel-fonts/Cairo.ttf')];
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
const margin = 104;
const gap = 20;
const green = '#0B3D2E';
const ivory = '#FAF8F3';
const gold = '#B6A343';
const rule = '#436D60';
const originalRevisionOrder = ['USD', 'USD_CHECKS', 'EUR', 'GBP', 'TND', 'EGP', 'TRY', 'AED',
  'GOLD_SCRAP_18', 'GOLD_SCRAP_21', 'GOLD_CAST_18', 'SILVER_CAST_1000'];
const quoteClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

function cardText(x: number, y: number, size: number, value: string, fill: string, anchor = 'end', weight = 400) {
  return '<text x="' + x + '" y="' + y + '" text-anchor="' + anchor + '" font-size="' + size +
    '" font-weight="' + weight + '" fill="' + fill + '">' + escapeXml(value) + '</text>';
}

interface CardSection {
  title: string;
  unit: string;
  items: CardItem[];
}

function buildMarketCardSvg(sections: CardSection[], dateDisplay: string, timeDisplay: string, officialUsd: number | null) {
  if (brandLogo === null) {
    brandLogo = fs.readFileSync(path.resolve('assets/brand-logo.png')).toString('base64');
  }

  const total = sections.reduce((sum, section) => sum + section.items.length, 0);
  const dense = total > 5;
  const columns = dense ? 2 : 1;
  const contentWidth = cardWidth - 2 * margin;
  const right = cardWidth - margin;
  const tile = (contentWidth - gap * (columns - 1)) / columns;
  const rowHeight = dense ? 126 : 184;
  let y = dense ? 628 : 638;

  const groups = sections.map((section, sectionIndex) => {
    const titleY = y - 38;
    const ruleEnd = right - (section.title.length * 19 + 24);
    let markup = '<path d="M' + margin + ' ' + (titleY - 11) + 'H' + ruleEnd + '" stroke="' + rule + '" stroke-width="3"/>' +
      cardText(right, titleY, 36, section.title, '#C6B052', 'end', 700);
    section.items.forEach((item, index) => {
      const x = right - tile - (index % columns) * (tile + gap);
      const top = y + Math.floor(index / columns) * (rowHeight + gap);
      const labelRight = x + tile - (dense ? 24 : 28);
      const baseline = top + (dense ? 73 : 102);
      const small = dense ? 19 : 25;
      const detailY = baseline + (dense ? 25 : 38);
      const diff = item.price - item.prevPrice;
      const displayedDelta = Number(diff.toFixed(item.decimals));
      const cash = item.id === 'USD';
      const labelSize = dense ? (item.label.length > 20 ? 29 : 34) : 49;
      const unit = /_(?:LIRA|MUJARA)_/.test(item.id) ? 'د.ل للقطعة' : section.unit;

      markup += '<rect data-quote="' + item.id + '" x="' + x + '" y="' + top + '" width="' + tile +
        '" height="' + rowHeight + '" rx="' + (dense ? 35 : 39) + '" fill="' + (cash ? gold : ivory) + '"/>' +
        cardText(x + 27, baseline, dense ? 49 : 70, item.price.toFixed(item.decimals), green, 'start', 700) +
        cardText(x + 27, detailY, small, unit, '#334D3D', 'start') +
        cardText(labelRight, baseline - (dense ? 8 : 9), labelSize, item.label, green, 'end', 700);

      if (item.changedAt) {
        markup += cardText(labelRight, detailY - 7, small, 'آخر تغير', '#334D3D') +
          cardText(labelRight - (dense ? 73 : 94), detailY - 7, small, quoteClock.format(new Date(item.changedAt)), '#334D3D');
      }

      if (displayedDelta) {
        const up = displayedDelta > 0;
        const label = (up ? '+' : '−') + String(Math.abs(displayedDelta));
        const badgeWidth = (dense ? 34 : 44) + label.length * (dense ? 10 : 13);
        const end = labelRight - (dense ? 138 : 180);
        const left = end - badgeWidth;
        const badgeY = detailY - (dense ? 28 : 35);
        const color = up ? '#116040' : '#9E2D28';
        const ax = left + (dense ? 10 : 12);
        const ay = badgeY + (dense ? 13 : 17);
        const triangle = up ? 'l6 10h-12z' : 'l6-10h-12z';
        markup += '<rect x="' + left + '" y="' + badgeY + '" width="' + badgeWidth + '" height="' +
          (dense ? 27 : 34) + '" rx="8" fill="' + (up ? '#DDF2E8' : '#F9E2DF') + '"/>' +
          '<path d="M' + (ax + 6) + ' ' + (ay + (up ? -5 : 5)) + triangle + '" fill="' + color + '"/>' +
          cardText(end - 9, detailY - 7, small, label, color, 'end', 700);
      }
    });
    y += Math.ceil(section.items.length / columns) * (rowHeight + gap) + 98;
    return '<g data-section="' + sectionIndex + '">' + markup + '</g>';
  }).join('');

  const footerTop = y - 80;
  const referenceHeight = officialUsd === null ? 0 : 49;
  const footerLine = footerTop + referenceHeight;
  const height = footerLine + 225;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + cardWidth + '" height="' + height +
    '" viewBox="0 0 ' + cardWidth + ' ' + height + '" data-layout="' + (dense ? 'two-columns' : 'one-column') + '">' +
    '<rect width="' + cardWidth + '" height="' + height + '" fill="' + green + '"/>' +
    '<svg x="550" y="43" width="500" height="260" viewBox="322 566 1356 705">' +
    '<image width="2000" height="2000" href="data:image/png;base64,' + brandLogo + '"/></svg>' +
    '<g font-family="' + editorialFontFamily + ', Cairo, sans-serif">' +
    cardText(800, 402, 92, 'مؤشر الدينار', ivory, 'middle', 700) +
    cardText(819, 482, 37, dateDisplay, '#D0BB63', 'start') +
    cardText(789, 482, 35, timeDisplay, '#D0BB63') +
    cardText(610, 482, 35, 'طرابلس', '#D0BB63') +
    '<circle cx="804" cy="470" r="3" fill="#D0BB63"/><circle cx="630" cy="470" r="3" fill="#D0BB63"/>' +
    groups +
    (officialUsd !== null ? cardText(right, footerTop + 20, 25, 'الدولار الرسمي  ·  ' + officialUsd.toFixed(4) + ' د.ل', '#D3DFD8') : '') +
    '<path d="M' + margin + ' ' + footerLine + 'H' + right + '" stroke="' + rule + '" stroke-width="3"/>' +
    cardText(right, footerLine + 80, 40, 'مؤشر الدينار', ivory, 'end', 700) +
    cardText(right, footerLine + 141, 30, 'تابع الأسعار والتحديثات', '#D3DFD8') +
    cardText(margin, footerLine + 77, 30, 'facebook.com/libyaindex', '#D3DFD8', 'start') +
    cardText(margin, footerLine + 140, 30, 't.me/libya_index_dollar', '#D3DFD8', 'start') +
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
    getRateItem('SAR', 'ريال سعودي'), getRateItem('AED', 'درهم إماراتي'),
    getRateItem('TRY', 'ليرة تركية'), getRateItem('CNY', 'يوان صيني'),
    getRateItem('JOD', 'دينار أردني'), getRateItem('BHD', 'دينار بحريني'),
    getRateItem('KWD', 'دينار كويتي'), getRateItem('QAR', 'ريال قطري')
  ].filter(isTodayItem);
  const transfers = [
    getRateItem('USD_TR', 'حوالات تركيا'), getRateItem('USD_AE', 'حوالات دبي'), getRateItem('USD_CN', 'حوالات الصين')
  ].filter(isTodayItem);
  const metals = [
    getRateItem('GOLD_SCRAP_21', 'ذهب كسر 21'), getRateItem('GOLD_SCRAP_18', 'ذهب كسر 18'),
    getRateItem('GOLD_CAST_21', 'ذهب مسبوك 21'), getRateItem('GOLD_CAST_18', 'ذهب مسبوك 18'),
    getRateItem('GOLD_CAST_24', 'ذهب مسبوك 24'), getRateItem('SILVER_CAST_1000', 'مسبوك فضة'),
    getRateItem('GOLD_EXT_21', 'ذهب خارجي 21'), getRateItem('GOLD_EXT_18', 'ذهب خارجي 18'),
    getRateItem('GOLD_LIRA_8G', 'ليرة ذهب 8 غرام'), getRateItem('GOLD_LIRA_14G', 'ليرة ذهب 14 غرام'),
    getRateItem('GOLD_MUJARA_14G', 'مجارة ذهب 14 غرام')
  ].filter(isTodayItem);
  const sections: CardSection[] = [
    { title: 'العملات مقابل الدينار الليبي', unit: 'د.ل لكل وحدة', items: currencies },
    { title: 'الحوالات مقابل الدينار الليبي', unit: 'د.ل لكل دولار', items: transfers },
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

  const dateDisplay = now.toLocaleDateString('ar-LY-u-nu-latn', {
    timeZone: 'Africa/Tripoli',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const timeDisplay = now.toLocaleTimeString('ar-LY-u-nu-latn', {
    timeZone: 'Africa/Tripoli',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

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
