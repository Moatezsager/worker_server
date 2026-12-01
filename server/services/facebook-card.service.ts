import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { Resvg } from '@resvg/resvg-js';
import { rates } from '../state';
import { getLibyaTimeInfo } from '../utils/helpers';

interface CardTheme {
  name: string;
  bgStart: string;
  bgEnd: string;
  cardBg: string;
  cardBorder: string;
  accent: string;
  accentSoft: string;
  titleText: string;
  subText: string;
}

const CARD_THEMES: CardTheme[] = [
  {
    name: 'navy-gold',
    bgStart: '#070d19',
    bgEnd: '#0f1c36',
    cardBg: '#111e38',
    cardBorder: '#1e355e',
    accent: '#f59e0b',
    accentSoft: 'rgba(245, 158, 11, 0.14)',
    titleText: '#f8fafc',
    subText: '#94a3b8'
  },
  {
    name: 'emerald-dark',
    bgStart: '#031512',
    bgEnd: '#072a24',
    cardBg: '#0a2620',
    cardBorder: '#134e43',
    accent: '#10b981',
    accentSoft: 'rgba(16, 185, 129, 0.14)',
    titleText: '#f0fdf4',
    subText: '#99b8b0'
  },
  {
    name: 'royal-cyan',
    bgStart: '#0b1120',
    bgEnd: '#172554',
    cardBg: '#132042',
    cardBorder: '#1e3a8a',
    accent: '#38bdf8',
    accentSoft: 'rgba(56, 189, 248, 0.14)',
    titleText: '#f8fafc',
    subText: '#94a3b8'
  },
  {
    name: 'obsidian-amber',
    bgStart: '#09090b',
    bgEnd: '#1c1917',
    cardBg: '#18181b',
    cardBorder: '#3f3f46',
    accent: '#fbbf24',
    accentSoft: 'rgba(251, 191, 36, 0.14)',
    titleText: '#fafafa',
    subText: '#a1a1aa'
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
 * Resolves Arabic-capable TTF font files once and caches their paths in memory.
 * Uses local system fonts first, or downloads Noto Sans Arabic once to /tmp (zero repo bloat).
 */
async function ensureArabicFontFiles(): Promise<string[]> {
  if (cachedFontFiles && cachedFontFiles.every(p => fs.existsSync(p))) {
    return cachedFontFiles;
  }

  const systemCandidates = [
    '/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansArabic-Regular.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansArabic-Bold.ttf',
    'C:\\Windows\\Fonts\\tahoma.ttf',
    'C:\\Windows\\Fonts\\tahomabd.ttf',
    'C:\\Windows\\Fonts\\arial.ttf'
  ].filter(p => fs.existsSync(p));

  if (systemCandidates.length > 0) {
    cachedFontFiles = systemCandidates.slice(0, 2);
    return cachedFontFiles;
  }

  const fontDir = path.join(os.tmpdir(), 'lyd-fonts');
  const boldPath = path.join(fontDir, 'NotoSansArabic-Bold.ttf');
  const regPath = path.join(fontDir, 'NotoSansArabic-Regular.ttf');

  try {
    if (!fs.existsSync(fontDir)) fs.mkdirSync(fontDir, { recursive: true });

    const downloads: Array<{ url: string; dest: string }> = [
      {
        url: 'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/hinted/ttf/NotoSansArabic/NotoSansArabic-Bold.ttf',
        dest: boldPath
      },
      {
        url: 'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/hinted/ttf/NotoSansArabic/NotoSansArabic-Regular.ttf',
        dest: regPath
      }
    ];

    for (const item of downloads) {
      if (!fs.existsSync(item.dest)) {
        const res = await fetch(item.url, { signal: AbortSignal.timeout(12000) });
        if (res.ok) {
          const buf = Buffer.from(await res.arrayBuffer());
          if (buf.length > 10000) {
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
    console.warn('[FacebookCard] Font cache warning:', err instanceof Error ? err.message : err);
  }

  return [];
}

interface CardItem {
  id: string;
  label: string;
  tag: string;
  price: number;
  prevPrice: number;
  decimals: number;
}

function getRateItem(id: string, label: string, tag: string, decimals = 2): CardItem | null {
  const val = Number(rates.parallel[id] ?? rates.parallel[id.toLowerCase()]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const prev = Number(rates.previousParallel[id] ?? rates.previousParallel[id.toLowerCase()] ?? val);
  return {
    id,
    label,
    tag,
    price: val,
    prevPrice: Number.isFinite(prev) && prev > 0 ? prev : val,
    decimals
  };
}

function renderDeltaBadge(item: CardItem, x: number, y: number): string {
  const diff = item.price - item.prevPrice;
  const eps = item.decimals >= 3 ? 0.001 : 0.005;
  if (diff > eps) {
    return `<rect x="${x}" y="${y}" width="136" height="32" rx="16" fill="rgba(16,185,129,0.16)" stroke="rgba(16,185,129,0.45)" stroke-width="1"/>
      <text x="${x + 68}" y="${y + 22}" text-anchor="middle" font-size="17" font-weight="700" fill="#34d399">▲ +${diff.toFixed(item.decimals)}</text>`;
  }
  if (diff < -eps) {
    return `<rect x="${x}" y="${y}" width="136" height="32" rx="16" fill="rgba(239,68,68,0.16)" stroke="rgba(239,68,68,0.45)" stroke-width="1"/>
      <text x="${x + 68}" y="${y + 22}" text-anchor="middle" font-size="17" font-weight="700" fill="#f87171">▼ ${diff.toFixed(item.decimals)}</text>`;
  }
  return `<rect x="${x}" y="${y}" width="120" height="32" rx="16" fill="rgba(148,163,184,0.14)" stroke="rgba(148,163,184,0.3)" stroke-width="1"/>
    <text x="${x + 60}" y="${y + 22}" text-anchor="middle" font-size="16" font-weight="700" fill="#cbd5e1">— مستقر</text>`;
}

function buildMarketCardSvg(
  primary: CardItem[],
  secondary: CardItem[],
  theme: CardTheme,
  dateDisplay: string,
  timeDisplay: string,
  sessionTitle: string,
  officialUsd: number | null
): string {
  const width = 1600;
  const height = 1060;

  const primaryCardsSvg = primary.slice(0, 4).map((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const w = 735;
    const h = 185;
    const x = 55 + col * (w + 20);
    const y = 215 + row * (h + 20);

    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="22" fill="${theme.cardBg}" stroke="${idx === 0 ? theme.accent : theme.cardBorder}" stroke-width="${idx === 0 ? 2 : 1.5}"/>
        <rect x="${x + w - 120}" y="${y + 24}" width="92" height="34" rx="10" fill="${theme.accentSoft}"/>
        <text x="${x + w - 74}" y="${y + 47}" text-anchor="middle" font-size="18" font-weight="700" fill="${theme.accent}">${escapeXml(item.tag)}</text>
        <text x="${x + w - 140}" y="${y + 49}" text-anchor="end" font-size="28" font-weight="700" fill="${theme.titleText}">${escapeXml(item.label)}</text>
        <text x="${x + w - 28}" y="${y + 132}" text-anchor="end" font-size="58" font-weight="700" fill="${theme.titleText}">${item.price.toFixed(item.decimals)} <tspan font-size="26" fill="${theme.subText}">د.ل</tspan></text>
        ${renderDeltaBadge(item, x + 28, y + 104)}
      </g>
    `;
  }).join('\n');

  const secondaryCardsSvg = secondary.slice(0, 8).map((item, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const w = 357;
    const h = 148;
    const x = 55 + col * (w + 20);
    const y = 640 + row * (h + 18);

    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="18" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.2"/>
        <text x="${x + w - 22}" y="${y + 40}" text-anchor="end" font-size="22" font-weight="700" fill="${theme.subText}">${escapeXml(item.label)}</text>
        <text x="${x + 22}" y="${y + 39}" text-anchor="start" font-size="15" font-weight="700" fill="${theme.accent}">${escapeXml(item.tag)}</text>
        <text x="${x + w - 22}" y="${y + 106}" text-anchor="end" font-size="38" font-weight="700" fill="${theme.titleText}">${item.price.toFixed(item.decimals)} <tspan font-size="18" fill="${theme.subText}">د.ل</tspan></text>
      </g>
    `;
  }).join('\n');

  const officialText = officialUsd && officialUsd > 0
    ? `السعر الرسمي بالمصرف المركزي: ${officialUsd.toFixed(4)} د.ل`
    : 'متابعة أسعار السوق الموازي والذهب في ليبيا';

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bgStart}"/>
      <stop offset="100%" stop-color="${theme.bgEnd}"/>
    </linearGradient>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#bgGrad)"/>
  <circle cx="1480" cy="90" r="240" fill="${theme.accentSoft}" opacity="0.5"/>
  <circle cx="120" cy="980" r="210" fill="${theme.accentSoft}" opacity="0.35"/>

  <!-- Header -->
  <rect x="55" y="42" width="1490" height="140" rx="24" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1.5"/>
  <rect x="1355" y="68" width="160" height="40" rx="20" fill="${theme.accentSoft}" stroke="${theme.accent}" stroke-width="1"/>
  <text x="1435" y="94" text-anchor="middle" font-size="20" font-weight="700" fill="${theme.accent}">${escapeXml(sessionTitle)}</text>
  <text x="1330" y="102" text-anchor="end" font-size="42" font-weight="700" fill="${theme.titleText}">مؤشر الدينار الليبي</text>
  <text x="1515" y="150" text-anchor="end" font-size="22" fill="${theme.subText}">الأسعار المتداولة في السوق الموازي وسوق المعادن · طرابلس</text>

  <text x="88" y="98" text-anchor="start" font-size="24" font-weight="700" fill="${theme.titleText}">${escapeXml(dateDisplay)}</text>
  <text x="88" y="142" text-anchor="start" font-size="22" fill="${theme.accent}">تحديث الساعة ${escapeXml(timeDisplay)}</text>

  <!-- Primary Market Cards -->
  ${primaryCardsSvg}

  <!-- Secondary Currencies & Gold Grid -->
  ${secondaryCardsSvg}

  <!-- Footer -->
  <rect x="55" y="972" width="1490" height="58" rx="14" fill="${theme.cardBg}" stroke="${theme.cardBorder}" stroke-width="1"/>
  <text x="1515" y="1008" text-anchor="end" font-size="20" font-weight="700" fill="${theme.titleText}">${escapeXml(officialText)}</text>
  <text x="85" y="1008" text-anchor="start" font-size="19" fill="${theme.subText}">شبكة مؤشر الدينار · الأسعار استرشادية وتخضع لحركة العرض والطلب</text>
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

  const lines: string[] = [headlines[variant], `📅 ${dateDisplay} · ⏰ ${timeDisplay} (طرابلس)`, ''];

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

  // Check if at least one parallel currency has a valid positive rate
  const primaryRaw = [
    getRateItem('USD', 'دولار أمريكي (كاش)', 'USD', 2),
    getRateItem('USD_CHECKS', 'دولار (صكوك مصرفية)', 'CHECKS', 2),
    getRateItem('EUR', 'يورو أوروبي', 'EUR', 2),
    getRateItem('GBP', 'جنيه إسترليني', 'GBP', 2)
  ].filter((x): x is CardItem => x !== null);

  if (primaryRaw.length === 0) {
    const emptyRev = crypto.createHash('sha256').update(`empty:${libya.dateStr}`).digest('hex');
    return { empty: true, revision: emptyRev, caption: '', image: Buffer.alloc(0) };
  }

  // Ensure today's parallel rates have at least one recorded change or active USD rate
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
    getRateItem('TND', 'دينار تونسي', 'TND', 2),
    getRateItem('EGP', 'جنيه مصري', 'EGP', 2),
    getRateItem('TRY', 'ليرة تركية', 'TRY', 2),
    getRateItem('AED', 'درهم إماراتي', 'AED', 2),
    getRateItem('GOLD_SCRAP_18', 'ذهب كسر 18', '18K', 2),
    getRateItem('GOLD_SCRAP_21', 'ذهب كسر 21', '21K', 2),
    getRateItem('GOLD_CAST_18', 'ذهب مسبوك 18', 'CAST', 2),
    getRateItem('SILVER_CAST_1000', 'مسبوك فضة', 'SILVER', 2)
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

  const themeIdx = (libya.dateObj.getDate() + (libya.hour < 15 ? 0 : libya.hour < 20 ? 1 : 2)) % CARD_THEMES.length;
  const theme = CARD_THEMES[themeIdx];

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

  const svg = buildMarketCardSvg(primaryRaw, secondaryRaw, theme, dateDisplay, timeDisplay, sessionTitle, validOfficialUsd);
  const fontFiles = await ensureArabicFontFiles();

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1600 },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: 'Noto Sans Arabic'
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
