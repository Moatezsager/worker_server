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
let captionVariantCounter = 0;

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Resolves static IBM Plex Sans Arabic TTF fonts (contains full Arabic + Latin + punctuation).
 * Cached in /tmp/lyd-fonts-v2 so there is zero repo bloat and zero repeated network calls.
 */
async function ensureEditorialFonts(): Promise<string[]> {
  if (cachedFontFiles && cachedFontFiles.every(p => fs.existsSync(p))) {
    return cachedFontFiles;
  }

  const fontDir = path.join(os.tmpdir(), 'lyd-fonts-v2');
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
}

function getRateItem(id: string, label: string, decimals = 2): CardItem | null {
  const val = Number(rates.parallel[id] ?? rates.parallel[id.toLowerCase()]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const prev = Number(rates.previousParallel[id] ?? rates.previousParallel[id.toLowerCase()] ?? val);
  return {
    id,
    label,
    price: val,
    prevPrice: Number.isFinite(prev) && prev > 0 ? prev : val,
    decimals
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
  const width = 1600;
  const height = 1060;

  // Top 2 Hero Cards (USD Cash & USD Checks)
  const heroCardsSvg = primary.slice(0, 2).map((item, idx) => {
    const w = 735;
    const h = 190;
    const x = idx === 0 ? 810 : 55; // RTL: first item (USD Cash) on the right!
    const y = 205;

    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.5"/>
        <rect x="${x + w - 8}" y="${y + 20}" width="8" height="${h - 40}" rx="4" fill="${theme.accent}"/>
        ${renderVectorIcon(item.id, x + w - 82, y + 30, 52, 34)}
        <text x="${x + w - 98}" y="${y + 56}" text-anchor="end" font-size="28" font-weight="700" fill="${theme.textPrimary}">${escapeXml(item.label)}</text>
        <text x="${x + w - 34}" y="${y + 144}" text-anchor="end" font-size="66" font-weight="700" fill="${theme.textPrimary}">${item.price.toFixed(item.decimals)} <tspan font-size="28" font-weight="400" fill="${theme.textMuted}">د.ل</tspan></text>
        ${renderDeltaPill(item, x + 30, y + 112, false)}
      </g>
    `;
  }).join('\n');

  // Remaining items (EUR, GBP + Currencies + Metals) in a clean 4-col x 2-row or 3-row grid
  const gridItems = [...primary.slice(2), ...secondary].slice(0, 8);
  const gridCardsSvg = gridItems.map((item, idx) => {
    const colRtl = 3 - (idx % 4); // 3 = rightmost, 0 = leftmost
    const row = Math.floor(idx / 4);
    const w = 357;
    const h = 195;
    const x = 55 + colRtl * (w + 20);
    const y = 470 + row * (h + 20);

    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.2"/>
        ${renderVectorIcon(item.id, x + w - 66, y + 24, 42, 28)}
        <text x="${x + w - 78}" y="${y + 46}" text-anchor="end" font-size="22" font-weight="700" fill="${theme.textPrimary}">${escapeXml(item.label)}</text>
        <line x1="${x + 22}" y1="${y + 72}" x2="${x + w - 22}" y2="${y + 72}" stroke="${theme.cardBorder}" stroke-width="1" opacity="0.6"/>
        <text x="${x + w - 24}" y="${y + 132}" text-anchor="end" font-size="42" font-weight="700" fill="${theme.textPrimary}">${item.price.toFixed(item.decimals)} <tspan font-size="20" font-weight="400" fill="${theme.textMuted}">د.ل</tspan></text>
        ${renderDeltaPill(item, x + 22, y + 148, true)}
      </g>
    `;
  }).join('\n');

  const officialText = officialUsd && officialUsd > 0
    ? `السعر الرسمي بالمصرف المركزي: ${officialUsd.toFixed(4)} د.ل`
    : 'نشرة السوق الموازي والمعادن في ليبيا';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${theme.canvasBg}"/>

  <!-- Editorial Header Banner -->
  <rect x="0" y="0" width="${width}" height="165" fill="${theme.headerBg}"/>
  <rect x="0" y="165" width="${width}" height="5" fill="${theme.accent}"/>

  <!-- Right (Title & Session) -->
  <rect x="1365" y="34" width="180" height="38" rx="8" fill="${theme.accent}"/>
  <text x="1455" y="60" text-anchor="middle" font-size="20" font-weight="700" fill="#FFFFFF">${escapeXml(sessionTitle)}</text>
  <text x="1345" y="68" text-anchor="end" font-size="44" font-weight="700" fill="${theme.headerText}">مؤشر الدينار الليبي</text>
  <text x="1545" y="122" text-anchor="end" font-size="23" font-weight="400" fill="${theme.headerSub}">نشرة أسعار العملات الأجنبية والمعادن الثمينة في السوق الموازي</text>

  <!-- Left (Date, Time, Official CBL) -->
  <text x="55" y="58" text-anchor="start" font-size="24" font-weight="700" fill="${theme.headerText}">${escapeXml(dateDisplay)}</text>
  <text x="55" y="96" text-anchor="start" font-size="21" font-weight="400" fill="${theme.headerSub}">تحديث الساعة ${escapeXml(timeDisplay)} | طرابلس</text>
  <text x="55" y="134" text-anchor="start" font-size="20" font-weight="700" fill="#FDE68A">${escapeXml(officialText)}</text>

  <!-- Section Title 1 -->
  <text x="1545" y="192" text-anchor="end" font-size="20" font-weight="700" fill="${theme.textMuted}">أسعار الدولار الأمريكي الرئيسية</text>

  <!-- Hero Cards -->
  ${heroCardsSvg}

  <!-- Section Title 2 -->
  <text x="1545" y="448" text-anchor="end" font-size="20" font-weight="700" fill="${theme.textMuted}">العملات الأجنبية والذهب والفضة</text>

  <!-- Secondary Grid -->
  ${gridCardsSvg}

  <!-- Editorial Footer -->
  <rect x="0" y="988" width="${width}" height="72" fill="${theme.footerBg}"/>
  <line x1="0" y1="988" x2="${width}" y2="988" stroke="${theme.cardBorder}" stroke-width="1.5"/>
  <text x="1545" y="1032" text-anchor="end" font-size="21" font-weight="700" fill="${theme.textPrimary}">شبكة مؤشر الدينار الليبي</text>
  <text x="55" y="1032" text-anchor="start" font-size="19" font-weight="400" fill="${theme.textMuted}">الأسعار استرشادية وتخضع لحركة العرض والطلب في السوق</text>
</svg>`;
}

function buildVariedFacebookCaption(
  primary: CardItem[],
  secondary: CardItem[],
  dateDisplay: string,
  timeDisplay: string,
  sessionTitle: string,
  officialUsd: number | null
): string {
  const variant = captionVariantCounter++ % 4;
  const usd = primary.find(i => i.id === 'USD');
  const checks = primary.find(i => i.id === 'USD_CHECKS');
  const eur = primary.find(i => i.id === 'EUR');
  const gbp = primary.find(i => i.id === 'GBP');
  const gold18 = secondary.find(i => i.id === 'GOLD_SCRAP_18');

  const headlines = [
    `📊 ${sessionTitle} | أسعار العملات والذهب في ليبيا`,
    `⚡ ملخص السوق الموازي (${sessionTitle}) — ${dateDisplay}`,
    `💹 رصد مؤشر الدينار الليبي | تحديث الساعة ${timeDisplay}`,
    `📌 نشرة تداولات العملات الأجنبية والمعادن الثمينة`
  ];

  const lines: string[] = [headlines[variant], `📅 ${dateDisplay} | ⏰ ${timeDisplay} (طرابلس)`, ''];

  if (variant === 0) {
    if (usd) lines.push(`🇺🇸 الدولار (كاش): ${usd.price.toFixed(usd.decimals)} د.ل`);
    if (checks) lines.push(`🏦 الدولار (صكوك): ${checks.price.toFixed(checks.decimals)} د.ل`);
    if (eur) lines.push(`🇪🇺 اليورو الأوروبي: ${eur.price.toFixed(eur.decimals)} د.ل`);
    if (gbp) lines.push(`🇬🇧 الجنيه الإسترليني: ${gbp.price.toFixed(gbp.decimals)} د.ل`);
    if (gold18) lines.push(`🥇 كسر الذهب عيار 18: ${gold18.price.toFixed(gold18.decimals)} د.ل`);
  } else if (variant === 1) {
    lines.push('أبرز الأسعار المرصودة في البطاقة:');
    for (const item of primary) {
      lines.push(`• ${item.label}: ${item.price.toFixed(item.decimals)} د.ل`);
    }
    if (gold18) lines.push(`• ${gold18.label}: ${gold18.price.toFixed(gold18.decimals)} د.ل`);
  } else if (variant === 2) {
    if (usd) lines.push(`💵 الدولار يتداول الآن عند ${usd.price.toFixed(usd.decimals)} د.ل${checks ? `، بينما تسجّل الصكوك ${checks.price.toFixed(checks.decimals)} د.ل` : ''}.`);
    if (eur || gbp) {
      const parts = [
        eur ? `اليورو ${eur.price.toFixed(eur.decimals)} د.ل` : '',
        gbp ? `الإسترليني ${gbp.price.toFixed(gbp.decimals)} د.ل` : ''
      ].filter(Boolean);
      lines.push(`🌍 العملات الأوروبية: ${parts.join(' | ')}`);
    }
    if (gold18) lines.push(`✨ الذهب عيار 18 (كسر): ${gold18.price.toFixed(gold18.decimals)} د.ل`);
  } else {
    for (const item of [...primary.slice(0, 3), ...(gold18 ? [gold18] : [])]) {
      const diff = item.price - item.prevPrice;
      const move = diff > 0.005 ? '🔺' : diff < -0.005 ? '🔻' : '▪️';
      lines.push(`${move} ${item.label}: ${item.price.toFixed(item.decimals)} د.ل`);
    }
  }

  if (officialUsd && officialUsd > 0) {
    lines.push('', `🏦 السعر الرسمي للدولار (المركزي): ${officialUsd.toFixed(4)} د.ل`);
  }

  return lines.join('\n').trim();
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

  const primaryRaw = [
    getRateItem('USD', 'دولار أمريكي (كاش)', 2),
    getRateItem('USD_CHECKS', 'دولار (صكوك مصرفية)', 2),
    getRateItem('EUR', 'يورو أوروبي', 2),
    getRateItem('GBP', 'جنيه إسترليني', 2)
  ].filter((x): x is CardItem => x !== null);

  if (primaryRaw.length === 0) {
    const emptyRev = crypto.createHash('sha256').update(`empty:${libya.dateStr}`).digest('hex');
    return { empty: true, revision: emptyRev, caption: '', image: Buffer.alloc(0) };
  }

  const todayStartMs = Date.parse(`${libya.dateStr}T00:00:00+02:00`);
  const changedToday = Object.values(rates.lastChanged?.parallel || {}).some(ts => {
    const parsed = Date.parse(ts);
    return Number.isFinite(parsed) && parsed >= todayStartMs;
  });

  if (!changedToday && !rates.lastUpdated) {
    const emptyRev = crypto.createHash('sha256').update(`stale:${libya.dateStr}`).digest('hex');
    return { empty: true, revision: emptyRev, caption: '', image: Buffer.alloc(0) };
  }

  const secondaryRaw = [
    getRateItem('TND', 'دينار تونسي', 2),
    getRateItem('EGP', 'جنيه مصري', 2),
    getRateItem('TRY', 'ليرة تركية', 2),
    getRateItem('AED', 'درهم إماراتي', 2),
    getRateItem('GOLD_SCRAP_18', 'ذهب كسر 18', 2),
    getRateItem('GOLD_SCRAP_21', 'ذهب كسر 21', 2),
    getRateItem('GOLD_CAST_18', 'ذهب مسبوك 18', 2),
    getRateItem('SILVER_CAST_1000', 'مسبوك فضة', 2)
  ].filter((x): x is CardItem => x !== null);

  const officialUsd = Number(rates.official?.USD);
  const validOfficialUsd = Number.isFinite(officialUsd) && officialUsd > 0 ? officialUsd : null;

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

  const themeIdx = (libya.dateObj.getDate() + (libya.hour < 15 ? 0 : libya.hour < 20 ? 1 : 2)) % EDITORIAL_THEMES.length;
  const theme = EDITORIAL_THEMES[themeIdx];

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

  const svg = buildEditorialMarketCardSvg(primaryRaw, secondaryRaw, theme, dateDisplay, timeDisplay, sessionTitle, validOfficialUsd);
  const fontFiles = await ensureEditorialFonts();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1600 },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: 'IBM Plex Sans Arabic'
    }
  });

  const pngData = resvg.render();
  const image = Buffer.from(pngData.asPng());
  const caption = buildVariedFacebookCaption(primaryRaw, secondaryRaw, dateDisplay, timeDisplay, sessionTitle, validOfficialUsd);

  return {
    empty: false,
    revision,
    caption,
    image
  };
}
