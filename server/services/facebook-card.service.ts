import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { Resvg } from '@resvg/resvg-js';
import { rates } from '../state';
import { getLibyaTimeInfo } from '../utils/helpers';

interface EditorialTheme {
  name: string;
  canvasBg: string;
  headerBg: string;
  headerText: string;
  headerSub: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  accentBg: string;
  textPrimary: string;
  textMuted: string;
  footerBg: string;
}

const EDITORIAL_THEMES: EditorialTheme[] = [
  {
    name: 'classic-navy',
    canvasBg: '#F1F5F9',
    headerBg: '#0F172A',
    headerText: '#FFFFFF',
    headerSub: '#CBD5E1',
    cardBg: '#FFFFFF',
    cardBorder: '#CBD5E1',
    accent: '#B45309',
    accentBg: '#FEF3C7',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    footerBg: '#E2E8F0'
  },
  {
    name: 'ivory-emerald',
    canvasBg: '#F6F5F0',
    headerBg: '#064E3B',
    headerText: '#FFFFFF',
    headerSub: '#D1FAE5',
    cardBg: '#FFFFFF',
    cardBorder: '#D1D5DB',
    accent: '#B45309',
    accentBg: '#FEF3C7',
    textPrimary: '#111827',
    textMuted: '#4B5563',
    footerBg: '#E5E7EB'
  },
  {
    name: 'pearl-slate',
    canvasBg: '#EEF2F6',
    headerBg: '#1E293B',
    headerText: '#FFFFFF',
    headerSub: '#CBD5E1',
    cardBg: '#FFFFFF',
    cardBorder: '#CBD5E1',
    accent: '#0369A1',
    accentBg: '#E0F2FE',
    textPrimary: '#0F172A',
    textMuted: '#475569',
    footerBg: '#E2E8F0'
  }
];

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

/**
 * Crisp vector flag / metal icons (zero font-glyph dependency).
 */
function renderVectorIcon(id: string, x: number, y: number, w = 48, h = 32): string {
  const clipId = `clip_${id}_${x}_${y}`;
  const border = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="none" stroke="#CBD5E1" stroke-width="1"/>`;

  if (id === 'USD' || id === 'USD_CHECKS') {
    const stripeH = h / 7;
    return `<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath></defs>
      <g clip-path="url(#${clipId})">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#FFFFFF"/>
        <rect x="${x}" y="${y}" width="${w}" height="${stripeH}" fill="#DC2626"/>
        <rect x="${x}" y="${y + stripeH * 2}" width="${w}" height="${stripeH}" fill="#DC2626"/>
        <rect x="${x}" y="${y + stripeH * 4}" width="${w}" height="${stripeH}" fill="#DC2626"/>
        <rect x="${x}" y="${y + stripeH * 6}" width="${w}" height="${stripeH}" fill="#DC2626"/>
        <rect x="${x}" y="${y}" width="${w * 0.45}" height="${h * 0.56}" fill="#1E3A8A"/>
      </g>${border}`;
  }

  if (id === 'EUR') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#1E3A8A"/>
      <circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.28}" fill="none" stroke="#FACC15" stroke-width="2.5" stroke-dasharray="3 3"/>${border}`;
  }

  if (id === 'GBP') {
    return `<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath></defs>
      <g clip-path="url(#${clipId})">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1E3A8A"/>
        <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="#FFFFFF" stroke-width="6"/>
        <line x1="${x + w}" y1="${y}" x2="${x}" y2="${y + h}" stroke="#FFFFFF" stroke-width="6"/>
        <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y + h}" stroke="#DC2626" stroke-width="2.5"/>
        <line x1="${x + w}" y1="${y}" x2="${x}" y2="${y + h}" stroke="#DC2626" stroke-width="2.5"/>
        <rect x="${x + w * 0.4}" y="${y}" width="${w * 0.2}" height="${h}" fill="#FFFFFF"/>
        <rect x="${x}" y="${y + h * 0.35}" width="${w}" height="${h * 0.3}" fill="#FFFFFF"/>
        <rect x="${x + w * 0.44}" y="${y}" width="${w * 0.12}" height="${h}" fill="#DC2626"/>
        <rect x="${x}" y="${y + h * 0.41}" width="${w}" height="${h * 0.18}" fill="#DC2626"/>
      </g>${border}`;
  }

  if (id === 'TND') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#DC2626"/>
      <circle cx="${x + w / 2}" cy="${y + h / 2}" r="${h * 0.28}" fill="#FFFFFF"/>
      <circle cx="${x + w / 2 + 1}" cy="${y + h / 2}" r="${h * 0.18}" fill="#DC2626"/>
      <circle cx="${x + w / 2 + 4}" cy="${y + h / 2}" r="${h * 0.14}" fill="#FFFFFF"/>${border}`;
  }

  if (id === 'EGP') {
    const s = h / 3;
    return `<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath></defs>
      <g clip-path="url(#${clipId})">
        <rect x="${x}" y="${y}" width="${w}" height="${s}" fill="#DC2626"/>
        <rect x="${x}" y="${y + s}" width="${w}" height="${s}" fill="#FFFFFF"/>
        <rect x="${x}" y="${y + s * 2}" width="${w}" height="${s}" fill="#111827"/>
        <circle cx="${x + w / 2}" cy="${y + h / 2}" r="3.5" fill="#B45309"/>
      </g>${border}`;
  }

  if (id === 'TRY') {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#DC2626"/>
      <circle cx="${x + w * 0.44}" cy="${y + h / 2}" r="${h * 0.25}" fill="#FFFFFF"/>
      <circle cx="${x + w * 0.5}" cy="${y + h / 2}" r="${h * 0.2}" fill="#DC2626"/>${border}`;
  }

  if (id === 'AED') {
    const s = h / 3;
    return `<defs><clipPath id="${clipId}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath></defs>
      <g clip-path="url(#${clipId})">
        <rect x="${x}" y="${y}" width="${w}" height="${s}" fill="#16A34A"/>
        <rect x="${x}" y="${y + s}" width="${w}" height="${s}" fill="#FFFFFF"/>
        <rect x="${x}" y="${y + s * 2}" width="${w}" height="${s}" fill="#111827"/>
        <rect x="${x}" y="${y}" width="${w * 0.26}" height="${h}" fill="#DC2626"/>
      </g>${border}`;
  }

  if (id.startsWith('GOLD')) {
    return `<rect x="${x}" y="${y + 4}" width="${w}" height="${h - 8}" rx="6" fill="#F59E0B" stroke="#B45309" stroke-width="1.5"/>
      <polygon points="${x + 8},${y + 8} ${x + w - 8},${y + 8} ${x + w - 12},${y + h - 8} ${x + 12},${y + h - 8}" fill="#FDE68A" opacity="0.65"/>`;
  }

  // Silver or generic
  return `<rect x="${x}" y="${y + 4}" width="${w}" height="${h - 8}" rx="6" fill="#CBD5E1" stroke="#64748B" stroke-width="1.5"/>
    <polygon points="${x + 8},${y + 8} ${x + w - 8},${y + 8} ${x + w - 12},${y + h - 8} ${x + 12},${y + h - 8}" fill="#F8FAFC" opacity="0.8"/>`;
}

function renderDeltaPill(item: CardItem, x: number, y: number, compact = false): string {
  const diff = item.price - item.prevPrice;
  const eps = item.decimals >= 3 ? 0.001 : 0.005;
  const w = compact ? 102 : 128;
  const h = compact ? 30 : 34;

  if (diff > eps) {
    const tx = x + w / 2 + 8;
    const ty = y + h / 2 + 6;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#DCFCE7" stroke="#86EFAC" stroke-width="1"/>
      <polygon points="${x + 16},${y + h / 2 - 5} ${x + 22},${y + h / 2 + 5} ${x + 10},${y + h / 2 + 5}" fill="#15803D"/>
      <text x="${tx}" y="${ty}" text-anchor="middle" font-size="${compact ? 15 : 17}" font-weight="700" fill="#15803D">+${diff.toFixed(item.decimals)}</text>`;
  }
  if (diff < -eps) {
    const tx = x + w / 2 + 8;
    const ty = y + h / 2 + 6;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#FEE2E2" stroke="#FCA5A5" stroke-width="1"/>
      <polygon points="${x + 16},${y + h / 2 + 5} ${x + 22},${y + h / 2 - 5} ${x + 10},${y + h / 2 - 5}" fill="#B91C1C"/>
      <text x="${tx}" y="${ty}" text-anchor="middle" font-size="${compact ? 15 : 17}" font-weight="700" fill="#B91C1C">${diff.toFixed(item.decimals)}</text>`;
  }
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#F1F5F9" stroke="#CBD5E1" stroke-width="1"/>
    <text x="${x + w / 2}" y="${y + h / 2 + 6}" text-anchor="middle" font-size="${compact ? 14 : 16}" font-weight="700" fill="#475569">مستقر</text>`;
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
  const width = 1600, margin = 72, gap = 24;
  const featured = primary.slice(0, 3);
  const remaining = [...primary.slice(3), ...secondary];
  const columns = 2, cellWidth = (width - margin * 2 - gap) / columns;
  const detailsY = 584;
  const contentBottom = remaining.length ? detailsY + Math.ceil(remaining.length / columns) * 164 : 558;
  const height = contentBottom + 270;
  brandLogo ??= fs.readFileSync(path.resolve('assets/brand-logo.png')).toString('base64');
  const stamp = (item: CardItem) => item.changedAt
    ? new Date(item.changedAt).toLocaleString('ar-LY-u-nu-latn', { timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit', hour12: false })
    : 'وقت الرصد غير متاح';
  const heroWidth = (width - margin * 2 - gap * (featured.length - 1)) / Math.max(1, featured.length);
  const hero = featured.map((item, index) => {
    const x = width - margin - heroWidth - index * (heroWidth + gap), y = 224;
    return `<rect x="${x}" y="${y}" width="${heroWidth}" height="270" rx="18" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.5"/>
      <rect x="${x + 18}" y="${y + 10}" width="${heroWidth - 36}" height="5" rx="2.5" fill="${theme.accent}"/>
      <text x="${x + heroWidth - 26}" y="${y + 66}" text-anchor="end" font-size="38" font-weight="700" fill="${theme.textPrimary}">${escapeXml(item.label)}</text>
      <text x="${x + heroWidth - 26}" y="${y + 162}" text-anchor="end" font-size="90" font-weight="700" fill="${theme.textPrimary}">${item.price.toFixed(item.decimals)}</text>
      ${renderDeltaPill(item, x + 22, y + 182, true)}
      <text x="${x + heroWidth - 26}" y="${y + 206}" text-anchor="end" font-size="27" fill="${theme.textMuted}">د.ل لكل وحدة</text>
      <text x="${x + heroWidth - 26}" y="${y + 244}" text-anchor="end" font-size="24" fill="${theme.textMuted}">آخر تغيّر · ${escapeXml(stamp(item))}</text>`;
  }).join('');
  const details = remaining.map((item, index) => {
    const x = width - margin - cellWidth - (index % columns) * (cellWidth + gap);
    const y = detailsY + Math.floor(index / columns) * 164;
    return `<rect x="${x}" y="${y}" width="${cellWidth}" height="148" rx="14" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1"/>
      <rect x="${x + cellWidth - 6}" y="${y + 22}" width="6" height="44" rx="3" fill="${theme.accent}"/>
      <text x="${x + cellWidth - 24}" y="${y + 44}" text-anchor="end" font-size="33" font-weight="700" fill="${theme.textPrimary}">${escapeXml(item.label)}</text>
      <text x="${x + 24}" y="${y + 88}" font-size="50" font-weight="700" fill="${theme.textPrimary}">${item.price.toFixed(item.decimals)} <tspan font-size="24" fill="${theme.textMuted}">د.ل</tspan></text>
      <text x="${x + cellWidth - 24}" y="${y + 88}" text-anchor="end" font-size="24" fill="${theme.textMuted}">آخر تغيّر · ${escapeXml(stamp(item))}</text>
      ${renderDeltaPill(item, x + cellWidth - 126, y + 104, true)}`;
  }).join('');
  const officialText = officialUsd ? `الدولار الرسمي: ${officialUsd.toFixed(4)} د.ل · مرجع مستقل عن السوق الموازي` : 'آخر الأسعار المرصودة · السوق الموازي';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="${theme.canvasBg}"/>
    <rect width="${width}" height="186" fill="${theme.headerBg}"/>
    <rect width="${width}" height="6" fill="#B6A24B"/>
    <text x="1528" y="84" text-anchor="end" font-size="58" font-weight="700" fill="${theme.headerText}">مؤشر الدينار</text>
    <text x="1528" y="144" text-anchor="end" font-size="31" fill="${theme.headerSub}">${escapeXml(sessionTitle)} · أسعار العملات والمعادن</text>
    <text x="72" y="78" font-size="28" font-weight="700" fill="${theme.headerText}">${escapeXml(dateDisplay)}</text>
    <text x="72" y="130" font-size="26" fill="${theme.headerSub}">إعداد ${escapeXml(timeDisplay)} · طرابلس</text>
    ${hero}
    <text x="1528" y="540" text-anchor="end" font-size="26" font-weight="700" fill="${theme.textMuted}">${escapeXml(officialText)}</text>
    ${details}
    <line x1="72" y1="${contentBottom + 14}" x2="1528" y2="${contentBottom + 14}" stroke="${theme.cardBorder}"/>
    <text x="1528" y="${contentBottom + 58}" text-anchor="end" font-size="25" font-weight="700" fill="${theme.textPrimary}">العملات للوحدة · المعادن للجرام · أسعار استرشادية</text>
    <text x="1528" y="${contentBottom + 100}" text-anchor="end" font-size="23" fill="${theme.textMuted}">التغير مقارنة بالسعر السابق المحفوظ · الأوقات لآخر تغير بتوقيت طرابلس</text>
    <rect x="0" y="${height - 130}" width="1600" height="130" fill="${theme.headerBg}"/>
    <rect x="1412" y="${height - 121}" width="112" height="112" rx="18" fill="#0B3D2E" stroke="#B6A24B" stroke-width="2"/>
    <svg x="1420" y="${height - 113}" width="96" height="96" viewBox="250 200 1500 1500">
      <image width="2000" height="2000" href="data:image/png;base64,${brandLogo}"/>
    </svg>
    <text x="1394" y="${height - 70}" text-anchor="end" font-size="28" font-weight="700" fill="white">مؤشر الدينار</text>
    <text x="1394" y="${height - 30}" text-anchor="end" font-size="21" fill="${theme.headerSub}">تابع الأسعار والتحديثات</text>
    <rect x="68" y="${height - 98}" width="42" height="42" rx="10" fill="#FFFFFF" fill-opacity="0.10"/>
    <g transform="translate(72 ${height - 94})" fill="none" stroke="white" stroke-width="2.5">
      <ellipse cx="17" cy="17" rx="16" ry="16"/><ellipse cx="17" cy="17" rx="7" ry="16"/><path d="M1 17h32M4 8h26M4 26h26"/>
    </g>
    <text x="122" y="${height - 68}" font-size="24" fill="white">dollar-price-qp14.onrender.com</text>
    <rect x="68" y="${height - 50}" width="42" height="42" rx="10" fill="#FFFFFF" fill-opacity="0.10"/>
    <g transform="translate(75 ${height - 46}) scale(1.3)" fill="white"><path d="M22 2 2 10l7 3 3 8 4-5 5 4 3-17zM9 13 20 6l-8 10"/></g>
    <text x="122" y="${height - 22}" font-size="22" fill="white">t.me/libya_index_dollar</text>
    <rect x="703" y="${height - 98}" width="42" height="42" rx="10" fill="#FFFFFF" fill-opacity="0.10"/>
    <g transform="translate(714 ${height - 92}) scale(1.05)" fill="white"><path d="M18 2h-4c-4 0-6 3-6 6v4H4v5h4v13h6V17h4l1-5h-5V8c0-1 1-2 2-2h2z"/></g>
    <text x="760" y="${height - 68}" font-size="24" fill="white">فيسبوك · مؤشر الدينار</text>
    <text x="760" y="${height - 22}" font-size="21" fill="${theme.headerSub}">facebook.com/libyaindex</text>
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

  const theme = { ...EDITORIAL_THEMES[1], canvasBg: '#F4F7F6', cardBorder: '#D5E2DC', accent: '#065F46', accentBg: '#E8F4EE' };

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

  const svg = buildEditorialMarketCardSvg(primaryRaw, secondaryRaw, theme, dateDisplay, timeDisplay, sessionTitle, validOfficialUsd);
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
