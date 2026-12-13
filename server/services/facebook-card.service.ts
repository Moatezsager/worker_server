import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { Resvg } from '@resvg/resvg-js';
import { rates } from '../state';
import { getLibyaTimeInfo } from '../utils/helpers';

interface EditorialTheme {
  canvasBg: string;
  brandAccent: string;
  footerBg: string;
  footerSub: string;
  cardBg: string;
  cardBorder: string;
  divider: string;
  stripBg: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  upColor: string;
  downColor: string;
}

const DAYLIGHT_EDITORIAL_THEME: EditorialTheme = {
  canvasBg: '#F6F7F4',
  brandAccent: '#065F46',
  footerBg: '#0F2922',
  footerSub: '#A7F3D0',
  cardBg: '#FFFFFF',
  cardBorder: '#DCE3DF',
  divider: '#EEF2F0',
  stripBg: '#EAEFED',
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  upColor: '#15803D',
  downColor: '#B91C1C'
};

let cachedFontFiles: string[] | null = null;
let editorialFontFamily = 'IBM Plex Sans Arabic';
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

/**
 * Cache static IBM Plex Sans Arabic fonts once per container, away from session storage.
 */
async function ensureEditorialFonts(): Promise<string[]> {
  if (cachedFontFiles && cachedFontFiles.every(p => fs.existsSync(p))) {
    return cachedFontFiles;
  }

  const privateFonts = ['Regular', 'Bold'].map(weight => path.resolve(`assets/private-fonts/thmanyahsans-${weight}.otf`));
  if (privateFonts.every(file => fs.existsSync(file))) {
    editorialFontFamily = 'thmanyah sans';
    cachedFontFiles = privateFonts;
    return privateFonts;
  }
  editorialFontFamily = 'IBM Plex Sans Arabic';

  const fontDir = path.join(os.tmpdir(), 'lyd-fonts-plex-arabic');
  const boldPath = path.join(fontDir, 'IBMPlexSansArabic-Bold.ttf');
  const regPath = path.join(fontDir, 'IBMPlexSansArabic-Regular.ttf');

  try {
    if (!fs.existsSync(fontDir)) fs.mkdirSync(fontDir, { recursive: true });

    const downloads: Array<{ url: string; dest: string }> = [
      {
        url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsansarabic/IBMPlexSansArabic-Bold.ttf',
        dest: boldPath
      },
      {
        url: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/ibmplexsansarabic/IBMPlexSansArabic-Regular.ttf',
        dest: regPath
      }
    ];

    for (const item of downloads) {
      if (!fs.existsSync(item.dest)) {
        const res = await fetch(item.url, { signal: AbortSignal.timeout(15000) });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length > 20000) {
            fs.writeFileSync(item.dest, buf);
          }
        }
      }
    }

    const ready = [boldPath, regPath].filter(p => fs.existsSync(p));
    if (ready.length > 0) {
      cachedFontFiles = ready;
      return ready;
    }
  } catch (err) {
    console.warn('[FacebookCard] Font download warning:', err instanceof Error ? err.message : err);
  }

  const systemFallback = [
    '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\arial.ttf'
  ].filter(p => fs.existsSync(p));

  if (systemFallback.length > 0) {
    cachedFontFiles = systemFallback.slice(0, 2);
    return cachedFontFiles;
  }

  return [];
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

function renderHeroDeltaBlock(item: CardItem, x: number, y: number, theme: EditorialTheme): string {
  const diff = item.price - item.prevPrice;
  const eps = item.decimals >= 3 ? 0.001 : 0.005;

  if (diff > eps) {
    return `<polygon points="${x + 8},${y + 132} ${x + 16},${y + 146} ${x},${y + 146}" fill="${theme.upColor}"/>
      <text x="${x + 24}" y="${y + 149}" text-anchor="start" font-size="30" font-weight="700" fill="${theme.upColor}">+${diff.toFixed(item.decimals)}</text>
      <text x="${x}" y="${y + 188}" text-anchor="start" font-size="21" fill="${theme.textMuted}">السابق ${item.prevPrice.toFixed(item.decimals)} د.ل</text>`;
  }

  if (diff < -eps) {
    return `<polygon points="${x + 8},${y + 146} ${x + 16},${y + 132} ${x},${y + 132}" fill="${theme.downColor}"/>
      <text x="${x + 24}" y="${y + 149}" text-anchor="start" font-size="30" font-weight="700" fill="${theme.downColor}">${diff.toFixed(item.decimals)}</text>
      <text x="${x}" y="${y + 188}" text-anchor="start" font-size="21" fill="${theme.textMuted}">السابق ${item.prevPrice.toFixed(item.decimals)} د.ل</text>`;
  }

  return `<text x="${x}" y="${y + 149}" text-anchor="start" font-size="28" font-weight="700" fill="${theme.textMuted}">مستقر</text>
    <text x="${x}" y="${y + 188}" text-anchor="start" font-size="20" fill="${theme.textMuted}">مقارنة بالسابق</text>`;
}

function renderInlineDelta(item: CardItem, x: number, y: number, theme: EditorialTheme): string {
  const diff = item.price - item.prevPrice;
  const eps = item.decimals >= 3 ? 0.001 : 0.005;

  if (diff > eps) {
    return `<polygon points="${x + 6},${y - 12} ${x + 12},${y - 2} ${x},${y - 2}" fill="${theme.upColor}"/>
      <text x="${x + 18}" y="${y}" text-anchor="start" font-size="21" font-weight="700" fill="${theme.upColor}">+${diff.toFixed(item.decimals)}<tspan font-weight="400" fill="${theme.textMuted}"> · السابق ${item.prevPrice.toFixed(item.decimals)}</tspan></text>`;
  }

  if (diff < -eps) {
    return `<polygon points="${x + 6},${y - 2} ${x + 12},${y - 12} ${x},${y - 12}" fill="${theme.downColor}"/>
      <text x="${x + 18}" y="${y}" text-anchor="start" font-size="21" font-weight="700" fill="${theme.downColor}">${diff.toFixed(item.decimals)}<tspan font-weight="400" fill="${theme.textMuted}"> · السابق ${item.prevPrice.toFixed(item.decimals)}</tspan></text>`;
  }

  return `<text x="${x}" y="${y}" text-anchor="start" font-size="21" font-weight="700" fill="${theme.textMuted}">مستقر</text>`;
}

function buildEditorialMarketCardSvg(
  primary: CardItem[],
  secondary: CardItem[],
  theme: EditorialTheme,
  dateDisplay: string,
  timeDisplay: string,
  sessionTitle: string,
  officialUsd: number | null
): string {
  const width = 1600;
  const margin = 72;
  const gap = 24;
  const featured = primary.slice(0, 3);
  const remaining = [...primary.slice(3), ...secondary];
  const columns = 2;
  const cellWidth = (width - margin * 2 - gap) / columns;

  const hasFeatured = featured.length > 0;
  const officialY = hasFeatured ? 446 : 186;
  const detailsY = officialY + 78;
  const rowStep = 148;
  const contentBottom = remaining.length
    ? detailsY + Math.ceil(remaining.length / columns) * rowStep - 16
    : officialY + 54;
  const footerHeight = 132;
  const height = contentBottom + 84 + footerHeight;

  brandLogo ??= fs.readFileSync(path.resolve('assets/brand-logo.png')).toString('base64');

  const stamp = (item: CardItem) => item.changedAt
    ? new Date(item.changedAt).toLocaleString('ar-LY-u-nu-latn', { timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit', hour12: false })
    : 'غير متاح';

  const heroWidth = (width - margin * 2 - gap * (featured.length - 1)) / Math.max(1, featured.length);
  const priceSize = featured.length === 3 ? 82 : 90;

  const hero = featured.map((item, index) => {
    const x = width - margin - heroWidth - index * (heroWidth + gap);
    const y = 186;
    return `<rect x="${x}" y="${y}" width="${heroWidth}" height="236" rx="16" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.5"/>
      <text x="${x + heroWidth - 28}" y="${y + 48}" text-anchor="end" font-size="34" font-weight="700" fill="${theme.textPrimary}">${escapeXml(item.label)}</text>
      <text x="${x + 28}" y="${y + 46}" text-anchor="start" font-size="20" fill="${theme.textMuted}">آخر تغيّر · ${escapeXml(stamp(item))}</text>
      <line x1="${x + 28}" y1="${y + 72}" x2="${x + heroWidth - 28}" y2="${y + 72}" stroke="${theme.divider}" stroke-width="1.5"/>
      <text x="${x + heroWidth - 28}" y="${y + 166}" text-anchor="end" font-size="${priceSize}" font-weight="700" fill="${theme.textPrimary}">${item.price.toFixed(item.decimals)}</text>
      <text x="${x + heroWidth - 28}" y="${y + 204}" text-anchor="end" font-size="22" fill="${theme.textMuted}">دينار ليبي لكل وحدة</text>
      ${renderHeroDeltaBlock(item, x + 28, y, theme)}`;
  }).join('');

  const details = remaining.map((item, index) => {
    const x = width - margin - cellWidth - (index % columns) * (cellWidth + gap);
    const y = detailsY + Math.floor(index / columns) * rowStep;
    return `<rect x="${x}" y="${y}" width="${cellWidth}" height="132" rx="14" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1"/>
      <text x="${x + cellWidth - 24}" y="${y + 44}" text-anchor="end" font-size="30" font-weight="700" fill="${theme.textPrimary}">${escapeXml(item.label)}</text>
      <text x="${x + cellWidth - 24}" y="${y + 96}" text-anchor="end" font-size="21" fill="${theme.textMuted}">آخر تغيّر · ${escapeXml(stamp(item))}</text>
      <text x="${x + 24}" y="${y + 54}" text-anchor="start" font-size="44" font-weight="700" fill="${theme.textPrimary}">${item.price.toFixed(item.decimals)} <tspan font-size="21" font-weight="400" fill="${theme.textMuted}">د.ل</tspan></text>
      ${renderInlineDelta(item, x + 24, y + 100, theme)}`;
  }).join('');

  const officialText = officialUsd
    ? `الدولار الرسمي (المركزي): ${officialUsd.toFixed(4)} د.ل · مرجع مستقل عن السوق الموازي`
    : 'آخر الأسعار المرصودة في السوق الموازي';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${theme.canvasBg}"/>
    <rect width="${width}" height="8" fill="${theme.brandAccent}"/>
    <text x="1528" y="74" text-anchor="end" font-size="54" font-weight="700" fill="${theme.textPrimary}">مؤشر الدينار</text>
    <text x="1528" y="124" text-anchor="end" font-size="27" font-weight="700" fill="${theme.brandAccent}">${escapeXml(sessionTitle)} · السوق الموازي</text>
    <text x="72" y="72" text-anchor="start" font-size="27" font-weight="700" fill="${theme.textPrimary}">${escapeXml(dateDisplay)}</text>
    <text x="72" y="120" text-anchor="start" font-size="23" fill="${theme.textMuted}">إعداد ${escapeXml(timeDisplay)} · بتوقيت طرابلس</text>
    <line x1="72" y1="156" x2="1528" y2="156" stroke="${theme.cardBorder}" stroke-width="1.5"/>
    ${hero}
    <rect x="72" y="${officialY}" width="1456" height="54" rx="12" fill="${theme.stripBg}"/>
    <text x="1504" y="${officialY + 35}" text-anchor="end" font-size="23" font-weight="700" fill="${officialUsd ? theme.brandAccent : theme.textSecondary}">${escapeXml(officialText)}</text>
    <text x="96" y="${officialY + 35}" text-anchor="start" font-size="21" fill="${theme.textMuted}">أسعار استرشادية · بتوقيت طرابلس</text>
    ${details}
    <line x1="72" y1="${contentBottom + 18}" x2="1528" y2="${contentBottom + 18}" stroke="${theme.cardBorder}"/>
    <text x="1528" y="${contentBottom + 56}" text-anchor="end" font-size="22" font-weight="700" fill="${theme.textSecondary}">العملات للوحدة · المعادن للجرام · التغير مقارنة بالسعر السابق المحفوظ</text>
    <text x="72" y="${contentBottom + 56}" text-anchor="start" font-size="21" fill="${theme.textMuted}">الأوقات لآخر تغير بتوقيت طرابلس</text>
    <rect x="0" y="${height - footerHeight}" width="1600" height="${footerHeight}" fill="${theme.footerBg}"/>
    <rect x="1416" y="${height - 122}" width="112" height="112" rx="18" fill="#0B3D2E" stroke="#B6A24B" stroke-width="1.5"/>
    <svg x="1424" y="${height - 114}" width="96" height="96" viewBox="250 200 1500 1500">
      <image width="2000" height="2000" href="data:image/png;base64,${brandLogo}"/>
    </svg>
    <text x="1394" y="${height - 72}" text-anchor="end" font-size="28" font-weight="700" fill="white">مؤشر الدينار</text>
    <text x="1394" y="${height - 34}" text-anchor="end" font-size="21" fill="${theme.footerSub}">تابع الأسعار والتحديثات</text>
    <rect x="72" y="${height - 102}" width="42" height="42" rx="10" fill="#FFFFFF" fill-opacity="0.10"/>
    <g transform="translate(76 ${height - 98})" fill="none" stroke="white" stroke-width="2.5">
      <ellipse cx="17" cy="17" rx="16" ry="16"/><ellipse cx="17" cy="17" rx="7" ry="16"/><path d="M1 17h32M4 8h26M4 26h26"/>
    </g>
    <text x="126" y="${height - 73}" font-size="23" fill="white">dollar-price-qp14.onrender.com</text>
    <rect x="72" y="${height - 52}" width="42" height="42" rx="10" fill="#FFFFFF" fill-opacity="0.10"/>
    <g transform="translate(79 ${height - 48}) scale(1.3)" fill="white"><path d="M22 2 2 10l7 3 3 8 4-5 5 4 3-17zM9 13 20 6l-8 10"/></g>
    <text x="126" y="${height - 23}" font-size="22" fill="white">t.me/libya_index_dollar</text>
    <rect x="703" y="${height - 102}" width="42" height="42" rx="10" fill="#FFFFFF" fill-opacity="0.10"/>
    <g transform="translate(714 ${height - 96}) scale(1.05)" fill="white"><path d="M18 2h-4c-4 0-6 3-6 6v4H4v5h4v13h6V17h4l1-5h-5V8c0-1 1-2 2-2h2z"/></g>
    <text x="760" y="${height - 73}" font-size="23" fill="white">فيسبوك · مؤشر الدينار</text>
    <text x="760" y="${height - 23}" font-size="21" fill="${theme.footerSub}">facebook.com/libyaindex</text>
  </svg>`;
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
 * Generates a fresh 1600px PNG market snapshot card directly on the Worker server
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

  const primaryRaw = [
    getRateItem('USD', 'دولار كاش', 2),
    getRateItem('USD_CHECKS', 'دولار صكوك', 2),
    getRateItem('EUR', 'يورو', 2),
    getRateItem('GBP', 'جنيه إسترليني', 2)
  ].filter(isTodayItem);

  const secondaryRaw = [
    getRateItem('TND', 'دينار تونسي', 2),
    getRateItem('EGP', 'جنيه مصري', 4),
    getRateItem('TRY', 'ليرة تركية', 2),
    getRateItem('AED', 'درهم إماراتي', 2),
    getRateItem('GOLD_SCRAP_18', 'ذهب كسر 18', 2),
    getRateItem('GOLD_SCRAP_21', 'ذهب كسر 21', 2),
    getRateItem('GOLD_CAST_18', 'ذهب مسبوك 18', 2),
    getRateItem('SILVER_CAST_1000', 'مسبوك فضة', 2)
  ].filter(isTodayItem);

  if (primaryRaw.length === 0 && secondaryRaw.length === 0) {
    const emptyRev = crypto.createHash('sha256').update(`empty:${libya.dateStr}`).digest('hex');
    return { empty: true, revision: emptyRev, caption: '', image: Buffer.alloc(0) };
  }

  const officialUsd = Number(rates.official?.USD);
  const validOfficialUsd = Number.isFinite(officialUsd) && officialUsd > 0 && isToday(rates.lastChanged?.official?.USD) ? officialUsd : null;

  const rateSignature = [...primaryRaw, ...secondaryRaw]
    .map(i => `${i.id}:${i.price.toFixed(i.decimals)}`)
    .join('|');
  const revision = crypto
    .createHash('sha256')
    .update(`${libya.dateStr}|${rateSignature}|${validOfficialUsd?.toFixed(4) || ''}`)
    .digest('hex');

  const sessionTitle =
    libya.hour < 15 ? 'نشرة الظهيرة' :
    libya.hour < 20 ? 'نشرة المساء' : 'نشرة الإغلاق';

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

  const deltaSignature = [...primaryRaw, ...secondaryRaw]
    .map(i => `${i.id}:${i.prevPrice.toFixed(i.decimals)}:${i.changedAt || ''}`)
    .join('|');
  const cacheKey = `${revision}|${sessionTitle}|${dateDisplay}|${timeDisplay}|${deltaSignature}`;
  if (cachedCard && cachedCard.key === cacheKey) {
    return {
      empty: false,
      revision: cachedCard.revision,
      caption: cachedCard.caption,
      image: Buffer.from(cachedCard.image)
    };
  }

  const svg = buildEditorialMarketCardSvg(
    primaryRaw,
    secondaryRaw,
    DAYLIGHT_EDITORIAL_THEME,
    dateDisplay,
    timeDisplay,
    sessionTitle,
    validOfficialUsd
  );
  const fontFiles = await ensureEditorialFonts();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1600 },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: editorialFontFamily
    }
  });

  const pngData = resvg.render();
  const image = Buffer.from(pngData.asPng());
  const caption = buildFacebookCaption(primaryRaw, secondaryRaw, validOfficialUsd);
  cachedCard = { key: cacheKey, revision, caption, image };

  return {
    empty: false,
    revision,
    caption,
    image: Buffer.from(image)
  };
}
