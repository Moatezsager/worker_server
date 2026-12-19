import { escapeHtml, svgIcon } from './dashboard/icons';
import { DASHBOARD_CSS } from './dashboard/styles';
import { SCRIPT_CORE } from './dashboard/script-core';
import { SCRIPT_VISITORS } from './dashboard/script-visitors';
import { SCRIPT_WEB_TOOLS } from './dashboard/script-web-tools';
import { SCRIPT_PASTE_EXTRACT } from './dashboard/script-paste-extract';
import { SCRIPT_ACCOUNTS } from './dashboard/script-accounts';
import { SCRIPT_RATES } from './dashboard/script-rates';
import { SCRIPT_RATES_TABLE } from './dashboard/script-rates-table';
import { SCRIPT_TERMS } from './dashboard/script-terms';
import { DASHBOARD_NAMES as NAMES } from './dashboard/names';

export { renderLoginHtml } from './dashboard/login';
export type { LoginHtmlOptions } from './dashboard/login';

// Dashboard page assembly. Styles and client script live in ./dashboard/*
// as text chunks; the only interpolation is the shared item names
// (dashboard/names.ts), also used by the server pre-render below. The body markup below
// stays here because it interpolates pre-rendered server values.

export function renderDashboardHtml(initialState?: any): string {

  const METAL_KEYS = ['GOLD', 'GOLD_EXT_18', 'GOLD_EXT_21', 'GOLD_SCRAP_18', 'GOLD_SCRAP_21', 'GOLD_CAST_18', 'GOLD_CAST_21', 'GOLD_CAST_24', 'GOLD_LIRA_8G', 'GOLD_LIRA_14G', 'GOLD_MUJARA_14G', 'SILVER_CAST_1000', 'SILVER_SCRAP'];

  // Calculate pre-rendered values
  const usdParallel = Number(initialState?.rates?.parallel?.USD || initialState?.rates?.parallel?.usd || 0);
  const usdCbl = Number(initialState?.rates?.official?.USD?.buy || initialState?.rates?.official?.USD?.rate || initialState?.rates?.official?.USD || 0);
  const uptimeSec = Number(initialState?.uptimeSeconds || 0);
  const hrs = Math.floor(uptimeSec / 3600);
  const mins = Math.floor((uptimeSec % 3600) / 60);
  const secs = uptimeSec % 60;
  const formattedUptime = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const heapMb = Number(initialState?.memory?.heapUsedMb || 55);
  const rssMb = Number(initialState?.memory?.rssMb || 0);
  const tgConnected = Boolean(initialState?.accounts?.telegram?.connected || initialState?.telegramConnected);
  const waStatus = initialState?.accounts?.whatsapp?.status || initialState?.whatsappStatus || 'disconnected';

  // Pre-render Currencies & Metals cards
  let preCurrenciesHtml = '';
  let preMetalsHtml = '';
  if (initialState?.rates?.parallel) {
    for (const [code, val] of Object.entries(initialState.rates.parallel)) {
      const num = Number(val) || 0;
      if (num <= 0) continue;
      const isMetal = METAL_KEYS.includes(code) || code.toLowerCase().startsWith('gold') || code.toLowerCase().startsWith('silver');
      const name = NAMES[code.toLowerCase()] || NAMES[code] || code;

      const card = `
        <div class="rate-card ${isMetal ? 'gold' : ''}">
          <div class="rate-header">
            <span class="rate-name">${escapeHtml(name)}</span>
            <span class="rate-code">${escapeHtml(code)}</span>
          </div>
          <div class="rate-price font-num">${num.toFixed(isMetal ? 2 : 3)} <span class="rate-unit">د.ل</span></div>
          <button class="rate-btn-edit" onclick="openRateModal(${escapeHtml(JSON.stringify(code))}, ${escapeHtml(JSON.stringify(name))}, ${num})">${svgIcon('edit', 13)} تعديل السعر</button>
        </div>
      `;

      if (isMetal) preMetalsHtml += card;
      else preCurrenciesHtml += card;
    }
  }

  // Pre-render CBL cards
  let preCblHtml = '';
  if (initialState?.rates?.official) {
    for (const [code, item] of Object.entries(initialState.rates.official)) {
      const buy = typeof item === 'object' ? Number((item as any).buy || (item as any).rate || 0) : Number(item || 0);
      const sell = typeof item === 'object' ? Number((item as any).sell || (item as any).rate || 0) : Number(item || 0);
      if (buy <= 0 && sell <= 0) continue;
      const name = NAMES[code.toLowerCase()] || code;

      preCblHtml += `
        <div class="rate-card cbl">
          <div class="rate-header">
            <span class="rate-name">${escapeHtml(name)} (رسمي)</span>
            <span class="rate-code">${escapeHtml(code)}</span>
          </div>
          <div class="rate-price font-num" style="color: #38bdf8;">${buy.toFixed(4)} <span class="rate-unit">د.ل</span></div>
          <div style="font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; font-variant-numeric: tabular-nums;">
            <span>شراء: ${buy.toFixed(2)}</span>
            <span>بيع: ${sell > 0 ? sell.toFixed(2) : buy.toFixed(2)}</span>
          </div>
        </div>
      `;
    }
  }

  // Pre-render Ingested Messages
  let preMessagesHtml = '';
  if (initialState?.ingestedMessages && Array.isArray(initialState.ingestedMessages)) {
    for (const msg of initialState.ingestedMessages) {
      const time = new Date(msg.timestamp).toLocaleTimeString('ar-LY');
      const isExtracted = msg.status === 'extracted';
      const badge = isExtracted
        ? `<span class="status-badge" style="color:#34d399; background:rgba(16,185,129,0.14); border-color:rgba(16,185,129,0.3);">${svgIcon('check', 12)} تم استخراج أسعار</span>`
        : `<span class="status-badge" style="color:#fda4af; background:rgba(244,63,94,0.14); border-color:rgba(244,63,94,0.3);">${svgIcon('alert', 12)} تم التجاهل</span>`;

      let ratesHtml = '';
      if (isExtracted && msg.extractedRates && msg.extractedRates.length > 0) {
        ratesHtml = '<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px;">' +
          msg.extractedRates.map((r: any) => `<span class="extracted-pill font-num">${escapeHtml(r.code)}: ${Number(r.value).toFixed(2)}</span>`).join('') +
          '</div>';
      } else if (msg.ignoreReason) {
        ratesHtml = `<div style="margin-top:4px; font-size:11px; color:#fda4af;">سبب التجاهل: ${escapeHtml(msg.ignoreReason)}</div>`;
      }

      preMessagesHtml += `
        <div class="feed-item">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:8px; flex-wrap:wrap;">
            <span style="font-weight:700; color:#38bdf8; font-size:12px;">${escapeHtml(msg.source)}</span>
            <div style="display:flex; align-items:center; gap:8px;">
              ${badge}
              <span style="color:#64748b; font-size:11px;" class="font-num">${escapeHtml(time)}</span>
            </div>
          </div>
          <div style="font-size:12px; color:#cbd5e1; background:#070b14; border:1px solid #1e293b; padding:8px 10px; border-radius:6px; white-space:pre-wrap; word-break:break-word;">${escapeHtml(msg.rawText)}</div>
          ${ratesHtml}
        </div>
      `;
    }
  }

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#070b14">
  <title>مؤشر الدينار | تحديث أسعار العملات والذهب في ليبيا</title>

  <!-- OpenGraph & Social Link Preview Cards -->
  <meta property="og:site_name" content="مؤشر الدينار">
  <meta property="og:title" content="مؤشر الدينار | أسعار العملات والذهب في ليبيا">
  <meta property="og:description" content="تحديث حي ومباشر لأسعار الدولار واليورو والذهب والعملات في السوق الموازي والبنك المركزي طرابلس لحظة بلحظة.">
  <meta property="og:image" content="https://worker-server-89vz.onrender.com/banner.jpg">
  <meta property="og:image:secure_url" content="https://worker-server-89vz.onrender.com/banner.jpg">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:type" content="website">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="مؤشر الدينار | أسعار العملات والذهب في ليبيا">
  <meta name="twitter:description" content="تحديث حي ومباشر لأسعار الدولار واليورو والذهب والعملات في السوق الموازي طرابلس.">
  <meta name="twitter:image" content="https://worker-server-89vz.onrender.com/banner.jpg">
  <style>
${DASHBOARD_CSS}
  </style>
</head>
<body>
  <a class="skip-link" href="#main-content">انتقل إلى المحتوى</a>

  <!-- EMBEDDED INITIAL STATE -->
  <script id="initial-dashboard-state" type="application/json">
    ${JSON.stringify(initialState || {}).replace(/</g, '\\u003c')}
  </script>

  <!-- HEADER -->
  <header class="header">
    <div class="header-content">
      <div class="brand-title">
        <span class="brand-mark">${svgIcon('bolt', 16)}</span>
        <span>لوحة العمليات والحسابات</span>
        <span class="status-badge" id="badge-server-status"><span class="status-dot"></span> متصل</span>
      </div>

      <div class="header-actions">
        <button class="btn btn-secondary btn-sm" onclick="fetchDashboardData(true)" id="btn-refresh">
          ${svgIcon('refresh', 14)} تحديث
        </button>
        <button class="btn btn-primary btn-sm" onclick="triggerJob('refresh', 'تحديث شامل للأسعار')">
          ${svgIcon('bolt', 14)} جلب الآن
        </button>
        <button class="btn btn-secondary btn-sm" onclick="logoutAdmin()" style="border-color: rgba(244, 63, 94, 0.4); color: #fda4af;" title="تسجيل الخروج وإنهاء الجلسة">
          ${svgIcon('logout', 14)} خروج
        </button>
      </div>
    </div>
  </header>

  <!-- MAIN CONTAINER -->
  <main id="main-content" class="container">

    <!-- KPI STRIP -->
    <div class="kpi-grid">
      <div class="kpi-card kpi-card--emerald">
        <div class="kpi-title">${svgIcon('dollar', 13)} الدولار الموازي</div>
        <div class="kpi-val font-num" id="kpi-usd">${usdParallel > 0 ? usdParallel.toFixed(2) + ' د.ل' : 'غير متاح'}</div>
        <div class="kpi-sub">المركزي: <span class="font-num" id="kpi-cbl">${usdCbl > 0 ? usdCbl.toFixed(2) : 'غير متاح'}</span></div>
      </div>

      <div class="kpi-card kpi-card--sky">
        <div class="kpi-title">${svgIcon('clock', 13)} وقت التشغيل</div>
        <div class="kpi-val font-num" id="kpi-uptime">${formattedUptime}</div>
        <div class="kpi-sub" id="kpi-date">${rssMb > 0 ? `الذاكرة: ${rssMb}MB RSS` : 'نشط'}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-title">${svgIcon('send', 13)} اتصال تيليجرام</div>
        <div class="kpi-val" id="kpi-tg">${tgConnected ? 'متصل' : 'غير متصل'}</div>
        <div class="kpi-sub">قنوات الصرف</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-title">${svgIcon('chat', 13)} اتصال واتساب</div>
        <div class="kpi-val" id="kpi-wa">${waStatus === 'connected' ? 'متصل' : waStatus === 'scan_qr' ? 'امسح الرمز' : waStatus === 'connecting' ? 'جاري الاتصال' : waStatus === 'error' ? 'خطأ' : 'غير متصل'}</div>
        <div class="kpi-sub">مجموعات الصرف</div>
      </div>
    </div>

    <!-- SYSTEM ALERTS BANNER -->
    <div id="system-alerts-banner" class="hidden" role="alert" style="margin-bottom:14px; padding:12px 14px; border-radius:8px; background:rgba(127,29,29,0.35); border:1px solid #ef4444; color:#fecaca; font-size:13px; line-height:1.6;"></div>

    <!-- TABS BAR -->
    <div class="tabs-nav">
      <button class="tab-item active" onclick="switchTab('rates')" id="tab-btn-rates">${svgIcon('chart', 14)} الأسعار</button>
      <button class="tab-item" onclick="switchTab('manual')" id="tab-btn-manual" style="border-color:rgba(56,189,248,0.45);">${svgIcon('edit', 14)} التحديث اليدوي والنشر</button>
      <button class="tab-item" onclick="switchTab('settings')" id="tab-btn-settings">${svgIcon('settings', 14)} إعدادات العملات والشروط</button>
      <button class="tab-item" onclick="switchTab('sources')" id="tab-btn-sources">${svgIcon('antenna', 14)} مصادر القنوات والواتساب</button>
      <button class="tab-item" onclick="switchTab('accounts')" id="tab-btn-accounts">${svgIcon('link', 14)} الحسابات والربط <span id="tab-badge-accounts" class="tab-badge tab-badge-warn ${(!tgConnected || waStatus !== 'connected') ? '' : 'hidden'}">!</span></button>
      <button class="tab-item" onclick="switchTab('ingested')" id="tab-btn-ingested">${svgIcon('inbox', 14)} الرسائل الملتقطة</button>
      <button class="tab-item" onclick="switchTab('jobs')" id="tab-btn-jobs">${svgIcon('layers', 14)} المهام (8)</button>
      <button class="tab-item" onclick="switchTab('broadcast')" id="tab-btn-broadcast">${svgIcon('megaphone', 14)} البث والنشر <span id="tab-badge-broadcast" class="tab-badge tab-badge-info ${(initialState?.broadcastQueue?.queueSize || 0) > 0 ? '' : 'hidden'}">${initialState?.broadcastQueue?.queueSize || 0}</span></button>
      <button class="tab-item" onclick="switchTab('logs')" id="tab-btn-logs">${svgIcon('logs', 14)} السجلات <span id="tab-badge-logs" class="tab-badge tab-badge-warn ${(initialState?.logSummary?.bufferedErrors || 0) > 0 ? '' : 'hidden'}">${initialState?.logSummary?.bufferedErrors || 0}</span></button>
      <button class="tab-item" onclick="switchTab('visitors')" id="tab-btn-visitors">${svgIcon('chat', 14)} الزوار</button>
    </div>

    <!-- TAB 1: RATES & MARKET -->
    <div id="tab-content-rates">
      <h2 style="font-size:15px; margin:0 0 4px;">مسار الأسعار</h2>
      <p style="font-size:12px; color:#94a3b8; margin:0 0 10px;">آخر نشاط مؤكد منذ تشغيل هذه النسخة</p>
      <dl class="pipeline-strip" id="pipeline-status"></dl>
      <p id="pipeline-error" role="status" style="color:#fda4af; font-size:13px; overflow-wrap:anywhere;"></p>
      <p id="weekly-report-status" role="status" style="color:#cbd5e1; font-size:13px; overflow-wrap:anywhere;"></p>
      <p style="color:#cbd5e1; font-size:13px;">الحصاد الأسبوعي: السبت 00:00 بتوقيت طرابلس. صورة عالية الدقة وملخص بلا روابط على فيسبوك وتيليجرام، مستقل عن تفعيل وحدود نشر الأسعار وساعات الهدوء.</p>
      <details style="margin-bottom:18px;">
        <summary style="cursor:pointer; padding:12px 0; min-height:44px;">أسعار تحتاج مراجعة <span id="rejected-count">0</span></summary>
        <div id="rejected-rates"></div>
      </details>

      <!-- Quick Action Buttons -->
      <div class="quick-actions-3">
        <button class="btn btn-action" onclick="triggerJob('cbl', 'جلب مصرف ليبيا المركزي')">
          ${svgIcon('bank', 15)} جلب أسعار CBL
        </button>
        <button class="btn btn-action" onclick="triggerJob('broadcast_official', 'نشر نشرة المصرف المركزي')">
          ${svgIcon('megaphone', 15)} نشر النشرة الرسمية
        </button>
        <button class="btn btn-action" onclick="triggerJob('telegram', 'جلب أسعار تيليجرام')">
          ${svgIcon('send', 15)} جلب تيليجرام الموازي
        </button>
      </div>

      <!-- Manual Price Entry & Intelligent Auto-Broadcast Buttons -->
      <div class="quick-actions-2">
        <button class="btn btn-primary" onclick="switchTab('manual'); selectManualCategory('currencies');" style="background: linear-gradient(135deg, #0284c7, #0369a1); border-color: #38bdf8; font-size: 13px; font-weight: 700; padding: 10px 12px; box-shadow: 0 4px 12px rgba(2,132,199,0.22);">
          ${svgIcon('dollar', 15)} جدول تعديل ونشر العملات
        </button>
        <button class="btn btn-primary" onclick="switchTab('manual'); selectManualCategory('metals');" style="background: linear-gradient(135deg, #d97706, #b45309); border-color: #fbbf24; font-size: 13px; font-weight: 700; padding: 10px 12px; box-shadow: 0 4px 12px rgba(217,119,6,0.22);">
          ${svgIcon('coins', 15)} جدول تعديل ونشر المعادن
        </button>
      </div>

      <!-- Parallel Currencies -->
      <div style="margin-bottom: 12px;">
        <div class="section-kicker" style="color: #38bdf8;">
          ${svgIcon('dollar', 15)} أسعار السوق الموازي (الكاش)
        </div>
        <div class="rates-grid" id="grid-currencies">
          ${preCurrenciesHtml || '<div style="color: #94a3b8; font-size: 12px;">جاري تحميل الأسعار...</div>'}
        </div>
      </div>

      <!-- Gold & Metals -->
      <div style="margin-bottom: 12px;">
        <div class="section-kicker" style="color: #fbbf24;">
          ${svgIcon('coins', 15)} أسعار الذهب والفضة
        </div>
        <div class="rates-grid" id="grid-metals">
          ${preMetalsHtml || '<div style="color: #94a3b8; font-size: 12px;">جاري تحميل أسعار الذهب...</div>'}
        </div>
      </div>

      <!-- Official CBL -->
      <div style="margin-bottom: 12px;">
        <div class="section-kicker" style="color: #34d399;">
          ${svgIcon('bank', 15)} أسعار مصرف ليبيا المركزي الرسمية (CBL)
        </div>
        <div class="rates-grid" id="grid-cbl">
          ${preCblHtml || '<div style="color: #94a3b8; font-size: 12px;">جاري تحميل أسعار المصرف...</div>'}
        </div>
      </div>

    </div>

    <!-- DEDICATED INDEPENDENT TAB: MANUAL PRICE ENTRY & SMART BROADCAST -->
    <div id="tab-content-manual" class="hidden">

      <!-- Section Header Card -->
      <div class="section-card" style="margin-bottom: 14px;">
        <div class="section-header" style="flex-wrap: wrap; gap: 8px;">
          <div>
            <div class="section-title" style="display:flex; align-items:center; gap:8px;">
              ${svgIcon('edit', 16)}
              <span>قسم التدخل والتحديث اليدوي للأسعار والنشر الذكي</span>
            </div>
            <div style="font-size: 11.5px; color: #94a3b8; margin-top: 4px; max-width: 720px; line-height: 1.6;">
              قسم مستقل للتحكم وتحديث أسعار العملات أو المعادن بشكل جماعي أو فردي. اختر جدول العملات أو جدول المعادن لتحرير الأسعار بسهولة، حدد الأصناف المراد نشرها، أدخل الأسعار الجديدة، واحفظها فوراً في قاعدة البيانات مع النشر التلقائي الذكي بتسلسل دقيق على القنوات.
            </div>
          </div>
        </div>

        <!-- The Two Main Category Buttons (Currencies vs Metals) -->
        <div class="quick-actions-2" style="margin-top: 14px; margin-bottom: 0;">
          <button id="manual-cat-btn-currencies" class="btn" onclick="selectManualCategory('currencies')" style="background: linear-gradient(135deg, #0284c7, #0369a1); border: 2px solid #38bdf8; color: #ffffff; font-size: 14px; font-weight: 700; padding: 12px 14px; border-radius: 10px; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 4px 14px rgba(2,132,199,0.28);">
            ${svgIcon('dollar', 18)}
            <span>جدول أسعار العملات في السوق الموازي</span>
          </button>
          <button id="manual-cat-btn-metals" class="btn" onclick="selectManualCategory('metals')" style="background: #162033; border: 1px solid #334155; color: #cbd5e1; font-size: 14px; font-weight: 700; padding: 12px 14px; border-radius: 10px; display: flex; align-items: center; justify-content: center; gap: 8px;">
            ${svgIcon('coins', 18)}
            <span>جدول أسعار الذهب والمعادن الثمينة</span>
          </button>
        </div>
      </div>

      <!-- Paste-to-update: extract rates from free text -->
      <div class="section-card paste-extract-card">
        <div class="section-header" style="flex-wrap: wrap; gap: 8px;">
          <div>
            <div class="section-title" style="display:flex; align-items:center; gap:8px;">
              ${svgIcon('edit', 16)}
              <span>الاستخراج من النصوص — الصق وحدّث</span>
            </div>
            <div style="font-size: 12.5px; color: #94a3b8; margin-top: 4px; max-width: 720px; line-height: 1.7;">
              الصق الأسعار سطراً لكل صنف مثل «الدولار 9» و«ذهب عيار 21 850»، ثم استخرج وراجع المعاينة وعدّل أي قيمة قبل الحفظ. لا يُحفظ شيء تلقائياً.
            </div>
          </div>
        </div>
        <label class="form-label" for="paste-extract-text" style="margin-top:12px;">نص الأسعار</label>
        <textarea id="paste-extract-text" class="form-input paste-extract-text" rows="8" placeholder="الدولار 9&#10;شيك 9&#10;يورو 12&#10;ذهب عيار 21 850"></textarea>
        <div class="paste-extract-actions">
          <button class="btn btn-primary" onclick="runPasteExtract()">استخراج الأسعار</button>
          <button class="btn btn-secondary" onclick="fillPasteExtractExample()">مثال جاهز للتجربة</button>
          <button class="btn btn-secondary" onclick="clearPasteExtract()">مسح</button>
        </div>
        <div id="paste-extract-preview" style="margin-top:14px;" aria-live="polite"></div>
      </div>

      <!-- Table Toolbar Card: Search, Select/Deselect All, Broadcast Settings -->
      <div class="section-card" style="margin-bottom: 14px;">
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; padding-bottom: 12px; border-bottom: 1px solid #334155;">

          <!-- Select All / Deselect All / Reset -->
          <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
            <button class="btn btn-secondary btn-sm" onclick="toggleAllManualRows(true)">
              ${svgIcon('check', 13)} تحديد الكل
            </button>
            <button class="btn btn-secondary btn-sm" onclick="toggleAllManualRows(false)">
              ${svgIcon('x', 13)} إلغاء تحديد الكل
            </button>
            <button class="btn btn-secondary btn-sm" onclick="resetManualTableToCurrentPrices()">
              ${svgIcon('refresh', 13)} استعادة الأسعار الأصلية
            </button>
            <div style="font-size: 12px; color: #cbd5e1; margin-right: 6px;">
              المحدد: <strong id="manual-table-selected-badge" class="font-num" style="color: #34d399; font-size: 14px;">0</strong> من <span id="manual-table-total-badge" class="font-num">0</span> صنف
            </div>
          </div>

          <!-- Quick Filter Input -->
          <div style="display: flex; align-items: center; gap: 6px; max-width: 100%;">
            <input type="text" id="manual-table-search-input" class="form-input" placeholder="تصفية الجدول بالاسم أو الكود..." style="width: 220px; max-width: 100%; font-size: 12px; padding: 6px 10px;" oninput="filterManualTableRows()">
          </div>
        </div>

        <!-- Publishing Controls & Big Save Button -->
        <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; margin-top: 12px;">
          <div style="display: flex; align-items: center; gap: 16px; flex-wrap: wrap;">
            <label style="display: flex; align-items: center; gap: 8px; cursor: pointer; font-size: 13px; color: #f8fafc; font-weight: 700;">
              <input type="checkbox" id="manual-table-auto-broadcast" checked style="accent-color: #10b981; width: 18px; height: 18px; cursor: pointer;">
              <span>نشر تلقائي فوري بعد الحفظ بتسلسل احترافي</span>
            </label>

            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 12px; color: #94a3b8;">منصة النشر:</span>
              <select id="manual-table-broadcast-target" class="form-input" style="font-size: 12px; padding: 5px 8px; width: auto;">
                <option value="all">تيليجرام + فيسبوك (الكل)</option>
                <option value="telegram">تيليجرام فقط</option>
                <option value="facebook">فيسبوك فقط</option>
              </select>
            </div>
          </div>

          <!-- Primary Save & Publish Button -->
          <button class="btn btn-primary" onclick="submitManualTableRates()" id="btn-manual-table-submit" style="font-size: 13px; font-weight: 700; padding: 10px 18px; box-shadow: 0 4px 14px rgba(16,185,129,0.28);">
            ${svgIcon('save', 15)} حفظ التعديلات ونشر النشرة الآن
          </button>
        </div>
      </div>

      <!-- Editable Table Container -->
      <div class="manual-table-wrapper" style="margin-bottom: 20px;">
        <table class="manual-table">
          <thead>
            <tr>
              <th style="width: 45px; text-align: center;">
                <input type="checkbox" id="manual-th-select-all" checked onchange="toggleAllManualRows(this.checked)" style="accent-color: #10b981; width: 17px; height: 17px; cursor: pointer;" title="تحديد / إلغاء تحديد الكل">
              </th>
              <th style="min-width: 170px;">الصنف / العملة</th>
              <th style="min-width: 110px; text-align: center;">السعر الحالي المسجل</th>
              <th style="min-width: 160px; text-align: center;">السعر الجديد (مربع التحرير)</th>
              <th style="min-width: 120px; text-align: center;">مؤشر التغير اللحظي</th>
              <th style="min-width: 100px; text-align: center;">حالة التضمين</th>
            </tr>
          </thead>
          <tbody id="manual-table-tbody">
            <!-- Rendered dynamically -->
          </tbody>
        </table>
      </div>

    </div>

    <!-- TAB: CURRENCY EXTRACTION SETTINGS & RULES -->
    <div id="tab-content-settings" class="hidden">

      <!-- Action & Intro Bar -->
      <div class="section-card" style="margin-bottom:12px;">
        <div class="section-header" style="flex-wrap:wrap; gap:8px;">
          <div>
            <div class="section-title">
              ${svgIcon('settings', 16)}
              <span>إعدادات وشروط استخراج العملات (من تيليجرام وواتساب)</span>
            </div>
            <div style="font-size:11.5px; color:#94a3b8; margin-top:3px; max-width:650px; line-height:1.5;">
              تحكم في كروت جميع العملات المطلوب جلبها، وحدد شروط الحد الأدنى والأقصى للاستخراج (مثال: دولار من 9 إلى 12)، وحرر الكلمات الدلالية وأنماط المطابقة. تُحفظ التغييرات تلقائياً في قاعدة البيانات وتُطبق فوراً على الرسائل القادمة.
            </div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button class="btn btn-primary btn-sm" onclick="openTermModal()">
              ${svgIcon('plus', 14)} إضافة عملة جديدة
            </button>
            <button class="btn btn-secondary btn-sm" onclick="syncTermsFromDB()">
              ${svgIcon('refresh', 14)} مزامنة من قاعدة البيانات
            </button>
          </div>
        </div>

        <!-- Search and count bar -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:12px; flex-wrap:wrap;">
          <input type="text" id="terms-search-input" class="form-input" placeholder="بحث بالاسم أو الكود (USD, يورو, ذهب...)" style="max-width:280px;" oninput="filterTermsCards()">
          <div style="font-size:12px; color:#94a3b8;">
            إجمالي العملات المعتمدة: <strong id="terms-count-badge" class="font-num" style="color:#38bdf8;">0</strong> عملة
          </div>
        </div>
      </div>

      <!-- Currency Cards Grid -->
      <div class="terms-grid" id="terms-cards-container">
        <!-- Rendered dynamically -->
      </div>
    </div>

    <!-- TAB: SOURCES & CHANNELS MANAGEMENT -->
    <div id="tab-content-sources" class="hidden">
      <!-- Section Intro Header -->
      <div class="section-card" style="margin-bottom:12px;">
        <div class="section-header">
          <div>
            <div class="section-title">${svgIcon('antenna', 16)} إدارة مصادر الأسعار والقنوات (تيليجرام وواتساب)</div>
            <div style="font-size:11.5px; color:#94a3b8; margin-top:3px; max-width:700px; line-height:1.5;">
              إدارة القنوات والمجموعات المراقبة لاستخراج أسعار الصرف. يمكنك إضافة قنوات تيليجرام جديدة أو تعديلها وحذفها، بالإضافة لمزامنة كافة مجموعات وقنوات واتساب المنضم إليها حسابك مع إمكانية التفعيل أو التعطيل لكل مصدر.
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="loadSourcesData()">
            ${svgIcon('refresh', 14)} تحديث قائمة المصادر
          </button>
        </div>
      </div>

      <!-- Grid for Telegram Channels & WhatsApp Sources -->
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap:12px;">

        <!-- CARD 1: TELEGRAM CHANNELS -->
        <div class="card" style="background:#0f172a; border:1px solid #334155; border-radius:10px; padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:1px solid #1e293b; padding-bottom:8px;">
            <div style="font-size:13px; font-weight:700; color:#38bdf8; display:flex; align-items:center; gap:6px;">
              ${svgIcon('send', 15)}
              <span>قنوات تيليجرام المراقبة</span>
              <span id="tg-channels-count" class="status-badge" style="background:rgba(56,189,248,0.16); color:#38bdf8; border-color:rgba(56,189,248,0.3); font-size:10px;">0</span>
            </div>
          </div>

          <!-- Add Tg Channel Inline Bar -->
          <div style="display:flex; gap:6px; margin-bottom:12px;">
            <input type="text" id="add-tg-input" class="form-input" placeholder="اسم القناة (مثال: dollar_ly أو @dollarr_ly)" style="font-size:12px; padding:6px 10px;">
            <button class="btn btn-primary btn-sm" onclick="addTgChannel()" style="white-space:nowrap;">إضافة</button>
          </div>

          <!-- List Container -->
          <div id="tg-channels-list-container" style="display:flex; flex-direction:column; gap:6px; max-height:400px; overflow-y:auto;">
            <div style="color:#64748b; font-size:11px; text-align:center; padding:15px;">جاري تحميل قنوات تيليجرام...</div>
          </div>
        </div>

        <!-- CARD 2: WHATSAPP SOURCES & JOINED GROUPS -->
        <div class="card" style="background:#0f172a; border:1px solid #334155; border-radius:10px; padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; border-bottom:1px solid #1e293b; padding-bottom:8px; gap:6px; flex-wrap:wrap;">
            <div style="font-size:13px; font-weight:700; color:#34d399; display:flex; align-items:center; gap:6px;">
              ${svgIcon('chat', 15)}
              <span>مجموعات وقنوات واتساب المنضم إليها</span>
              <span id="wa-sources-count" class="status-badge" style="background:rgba(16,185,129,0.16); color:#34d399; border-color:rgba(16,185,129,0.3); font-size:10px;">0</span>
            </div>
            <button class="btn btn-secondary btn-sm" onclick="refreshWhatsAppChats()" style="font-size:11px; padding:4px 8px;">
              ${svgIcon('refresh', 13)} مزامنة المجموعات
            </button>
          </div>

          <!-- Add Manual WhatsApp Source Inline Bar -->
          <div style="display:flex; gap:6px; margin-bottom:12px; flex-wrap:wrap;">
            <input type="text" id="add-wa-name-input" class="form-input" placeholder="اسم المصدر/المجموعة" style="font-size:12px; padding:6px 8px; flex:1 1 120px;">
            <input type="text" id="add-wa-jid-input" class="form-input" placeholder="معرف JID (اختياري)" style="font-size:12px; padding:6px 8px; flex:1 1 120px;">
            <button class="btn btn-primary btn-sm" onclick="addWhatsAppSourceManual()" style="white-space:nowrap;">إضافة</button>
          </div>

          <!-- WhatsApp Sources List -->
          <div id="wa-sources-list-container" style="display:flex; flex-direction:column; gap:6px; max-height:400px; overflow-y:auto;">
            <div style="color:#64748b; font-size:11px; text-align:center; padding:15px;">جاري تحميل مصادر واتساب...</div>
          </div>
        </div>

      </div>
    </div>

    <!-- TAB 2: ACCOUNTS & INTEGRATIONS -->
    <div id="tab-content-accounts" class="hidden">

      <!-- 1. TELEGRAM ACCOUNT -->
      <div class="section-card">
        <div class="section-header">
          <div class="section-title">
            ${svgIcon('send', 16)}
            <span>تسجيل دخول وربط حساب تيليجرام (Telegram Client)</span>
          </div>
          <span class="status-badge" id="acc-tg-badge">
            ${tgConnected ? 'متصل' : 'غير متصل'}
          </span>
        </div>

        <div style="font-size:12px; color:#94a3b8; margin-bottom:12px;">
          قم بربط حسابك عبر رقم الهاتف وتأكيد الرمز وكلمة المرور الثنائية (2FA) لتوليد الجلسة وحفظها تلقائياً.
        </div>

        <!-- Configuration Inputs (Can be set via Render Environment Variables: TELEGRAM_API_ID and TELEGRAM_API_HASH) -->
        <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap:8px; margin-bottom:8px;">
          <div class="form-group" style="margin-bottom:4px;">
            <label class="form-label">App api_id (TELEGRAM_API_ID):</label>
            <input type="text" id="tg-api-id" class="form-input font-num" value="${initialState?.accounts?.telegram?.apiId || ''}" placeholder="معرف التطبيق api_id">
          </div>
          <div class="form-group" style="margin-bottom:4px;">
            <label class="form-label">App api_hash (TELEGRAM_API_HASH):</label>
            <input type="password" id="tg-api-hash" class="form-input font-num" placeholder="${initialState?.accounts?.telegram?.hasApiHash ? 'موجود في البيئة (يمكن تركه فارغاً)' : 'رمز api_hash'}">
          </div>
        </div>

        <!-- STEP 1: Phone Number -->
        <div id="tg-login-step-1" style="background:#070b14; padding:10px; border-radius:8px; border:1px solid #334155; margin-bottom:10px;">
          <div style="font-size:12px; font-weight:700; color:#38bdf8; margin-bottom:6px;">الخطوة 1: أدخل رقم الهاتف</div>
          <div class="form-group">
            <label class="form-label">رقم الهاتف الدولي (مع رمز الدولة، مثال: 21891XXXXXXX+):</label>
            <input type="tel" id="tg-phone-input" class="form-input font-num" placeholder="+21891XXXXXXX أو +21892XXXXXXX">
          </div>
          <button class="btn btn-primary btn-sm" onclick="sendTelegramCode()" id="btn-send-code" style="width:100%;">
            ${svgIcon('send', 14)} إرسال كود التحقق (Send Code)
          </button>
        </div>

        <!-- STEP 2: Code Verification (Initially Hidden) -->
        <div id="tg-login-step-2" class="hidden" style="background:#070b14; padding:10px; border-radius:8px; border:1px solid #38bdf8; margin-bottom:10px;">
          <div style="font-size:12px; font-weight:700; color:#38bdf8; margin-bottom:6px;">الخطوة 2: كود التحقق المستلم (OTP)</div>
          <div style="font-size:11px; color:#cbd5e1; margin-bottom:6px;">تم إرسال الكود إلى تطبيق تيليجرام الخاص بك. أدخله هنا:</div>
          <div class="form-group">
            <input type="text" id="tg-otp-input" class="form-input font-num" placeholder="12345" style="letter-spacing:4px; font-size:16px; text-align:center;">
          </div>
          <button class="btn btn-primary btn-sm" onclick="verifyTelegramCode()" id="btn-verify-code" style="width:100%;">
            ${svgIcon('check', 14)} تأكيد الكود
          </button>
        </div>

        <!-- STEP 3: 2FA Password (Initially Hidden) -->
        <div id="tg-login-step-3" class="hidden" style="background:#070b14; padding:10px; border-radius:8px; border:1px solid #f59e0b; margin-bottom:10px;">
          <div style="font-size:12px; font-weight:700; color:#f59e0b; margin-bottom:4px;">الخطوة 3: كلمة المرور الثنائية (2FA Password)</div>
          <div style="font-size:11px; color:#cbd5e1; margin-bottom:6px;">حسابك محمي بالتحقق بخطوتين. أدخل كلمة المرور لإتمام الربط وحفظ الجلسة:</div>
          <div class="form-group">
            <input type="password" id="tg-2fa-input" class="form-input" placeholder="كلمة المرور الثنائية الخاصة بحسابك...">
          </div>
          <button class="btn btn-primary btn-sm" onclick="verifyTelegram2FA()" id="btn-verify-2fa" style="width:100%; background:#d97706; border-color:#f59e0b;">
            ${svgIcon('lock', 14)} تأكيد كلمة المرور وحفظ الجلسة الدائمة
          </button>
        </div>

        <!-- Advanced or Direct Session String -->
        <details style="margin-top:10px; font-size:12px; color:#94a3b8; background:#070b14; border-radius:8px; padding:8px 10px; border:1px solid #334155;">
          <summary style="cursor:pointer; font-weight:600; color:#cbd5e1;">خيارات متقدمة (قناة النشر / كود جلسة جاهز / Bot Token)</summary>
          <div style="margin-top:8px;">
            <div class="form-group">
              <label class="form-label">قناة النشر التلقائي (@channel):</label>
              <input type="text" id="tg-post-channel-input" class="form-input" placeholder="غير مضبوطة — النشر متوقف" value="${escapeHtml(initialState?.accounts?.telegram?.channel || '')}">
            </div>
            <div class="form-group">
              <label class="form-label">جلسة جاهزة (Session String):</label>
              <input type="password" id="tg-session-input" class="form-input" placeholder="ألصق كود الجلسة المشفرة مباشرة هنا إذا كان متوفراً لديك...">
            </div>
            <div class="form-group">
              <label class="form-label">أو توكن بوت تيليجرام (Bot Token):</label>
              <input type="password" id="tg-bot-token-input" class="form-input font-num" placeholder="123456789:ABCdef...">
            </div>
            <button class="btn btn-secondary btn-sm" onclick="saveTelegramSettings()" style="width:100%;">
              ${svgIcon('save', 14)} حفظ الإعدادات المتقدمة
            </button>
          </div>
        </details>

        <!-- Quick Action Buttons -->
        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:10px;">
          <button class="btn btn-secondary btn-sm" onclick="reconnectTelegram()">
            ${svgIcon('refresh', 14)} فحص وإعادة الاتصال
          </button>
          <button class="btn btn-danger btn-sm" onclick="disconnectTelegram()">
            ${svgIcon('x', 14)} قطع الاتصال
          </button>
        </div>
      </div>

      <!-- 2. WHATSAPP ACCOUNT -->
      <div class="section-card">
        <div class="section-header">
          <div class="section-title">
            ${svgIcon('chat', 16)}
            <span>حساب واتساب (WhatsApp Web / Baileys)</span>
          </div>
          <span class="status-badge" id="acc-wa-badge">
            ${waStatus === 'connected' ? 'متصل' : waStatus === 'scan_qr' ? 'امسح الرمز' : waStatus === 'connecting' ? 'جاري الاتصال...' : waStatus === 'error' ? 'خطأ في الاتصال' : 'غير متصل'}
          </span>
        </div>

        <div id="wa-details-box" style="font-size:12px; color:#cbd5e1; margin-bottom:10px; background:#070b14; border:1px solid #1e293b; border-radius:8px; padding:10px; display:flex; flex-direction:column; gap:4px;">
          <div>الحالة: <strong id="wa-status-text">${waStatus === 'connected' ? 'متصل وجاهز للاستقبال والإرسال' : waStatus === 'scan_qr' ? 'بانتظار مسح رمز QR من هاتفك' : waStatus === 'connecting' ? 'جاري الاتصال وتهيئة الجلسة...' : waStatus === 'error' ? 'تعذر الاتصال (راجع الخطأ أدناه)' : 'غير متصل'}</strong></div>
          <div id="wa-phone-text">${initialState?.accounts?.whatsapp?.phoneNumber ? 'الرقم: ' + escapeHtml(initialState.accounts.whatsapp.phoneNumber) : ''}</div>
          <div id="wa-user-text">${initialState?.accounts?.whatsapp?.userName ? 'اسم الحساب: ' + escapeHtml(initialState.accounts.whatsapp.userName) : ''}</div>
          <div id="wa-session-text">الجلسة المحفوظة: <strong>${initialState?.accounts?.whatsapp?.hasSavedSession ? 'محفوظة في السحابة' : 'لا توجد جلسة محفوظة'}</strong></div>
          <div id="wa-connected-at-text">${initialState?.accounts?.whatsapp?.connectedAt ? 'متصل منذ: ' + new Date(initialState.accounts.whatsapp.connectedAt).toLocaleString('ar-LY') : ''}</div>
          <div id="wa-stats-text" style="color:#94a3b8; font-size:11px; margin-top:2px;">الرسائل المستلمة: ${initialState?.accounts?.whatsapp?.messagesReceivedCount || 0} | الأسعار المستخرجة: ${initialState?.accounts?.whatsapp?.ratesExtractedCount || 0} | المحادثات النشطة: ${initialState?.accounts?.whatsapp?.activeChatsCount || 0}</div>
        </div>

        <div id="wa-error-box" class="${initialState?.accounts?.whatsapp?.lastError ? '' : 'hidden'}" style="font-size:12px; color:#fecaca; background:rgba(127, 29, 29, 0.35); border:1px solid #ef4444; border-radius:8px; padding:8px 10px; margin-bottom:10px; line-height:1.5;">
          <span id="wa-error-text">${escapeHtml(initialState?.accounts?.whatsapp?.lastError || '')}</span>
        </div>

        <div id="wa-qr-loading" class="${waStatus === 'connecting' ? '' : 'hidden'}" style="text-align:center; padding:12px; background:#070b14; border-radius:8px; margin-bottom:10px; font-size:12px; color:#38bdf8;">
          جاري الاتصال بخوادم واتساب وتوليد رمز QR الجديد...
        </div>

        <!-- QR Code Container -->
        <div id="wa-qr-container" class="${initialState?.accounts?.whatsapp?.qrCodeUrl && waStatus === 'scan_qr' ? '' : 'hidden'}" style="text-align:center; padding:12px; background:#070b14; border:1px solid #1e3a5f; border-radius:8px; margin-bottom:10px;">
          <div style="font-size:12px; color:#38bdf8; font-weight:700; margin-bottom:6px;">امسح رمز QR بكاميرا واتساب:</div>
          <img id="wa-qr-image" src="${initialState?.accounts?.whatsapp?.qrCodeUrl || ''}" alt="WhatsApp QR Code" style="max-width:210px; margin:0 auto; border-radius:8px; background:white; padding:6px; display:block;">
          <div style="font-size:11px; color:#94a3b8; margin-top:8px;">افتح واتساب على هاتفك ← الأجهزة المرتبطة ← ربط جهاز</div>
        </div>

        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button class="btn btn-primary btn-sm" onclick="initWhatsApp(false)">
            ${svgIcon('play', 14)} تشغيل والربط (QR)
          </button>
          <button class="btn btn-secondary btn-sm" onclick="initWhatsApp(false)">
            ${svgIcon('refresh', 14)} إعادة الاتصال
          </button>
          <button class="btn btn-sm" onclick="resetAndReconnectWhatsApp()" style="background:#d97706; color:#fff; border-color:#f59e0b;">
            ${svgIcon('bolt', 14)} حذف الجلسة وباركود جديد
          </button>
          <button class="btn btn-danger btn-sm" onclick="disconnectWhatsApp()">
            ${svgIcon('x', 14)} تسجيل الخروج
          </button>
        </div>
      </div>

      <!-- 3. FACEBOOK ACCOUNT -->
      <div class="section-card">
        <div class="section-header">
          <div class="section-title">
            ${svgIcon('globe', 16)}
            <span>صفحة فيسبوك (Facebook Page)</span>
          </div>
          <span class="status-badge" id="acc-fb-badge">
            ${initialState?.accounts?.facebook?.hasToken ? 'التوكن مهيأ' : 'غير مكتمل'}
          </span>
        </div>

        <div class="form-group">
          <label class="form-label">معرف الصفحة (Page ID):</label>
          <input type="text" id="fb-page-id-input" class="form-input" value="${escapeHtml(initialState?.accounts?.facebook?.pageId || '')}" placeholder="مثال: 1029384756...">
        </div>

        <div class="form-group">
          <label class="form-label">رمز الوصول الممتد (Page Access Token):</label>
          <input type="password" id="fb-token-input" class="form-input" placeholder="ألصق Access Token لصفحة فيسبوك...">
        </div>

        <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
          <button class="btn btn-primary btn-sm" onclick="saveFacebookSettings()">
            ${svgIcon('save', 14)} حفظ الإعدادات
          </button>
          <button class="btn btn-secondary btn-sm" onclick="testFacebookPost()">
            ${svgIcon('megaphone', 14)} تجربة نشر الآن
          </button>
        </div>
      </div>

      <!-- 4. AUTOMATION & SOURCE TOGGLES -->
      <div class="section-card">
        <div class="section-title" style="margin-bottom:12px;">
          ${svgIcon('settings', 16)}
          <span>التحكم في مصادر الجلب والنشر التلقائي</span>
        </div>

        <div class="toggle-row">
          <div>
            <div class="toggle-title">جلب أسعار المصرف المركزي (CBL)</div>
            <div class="toggle-desc">تشغيل الكاشط التلقائي لموقع المصرف</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggle-cbl" onchange="updateToggles()" ${initialState?.toggles?.cblFetchEnabled !== false ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>

        <div class="toggle-row">
          <div>
            <div class="toggle-title">جلب قنوات تيليجرام الموازي</div>
            <div class="toggle-desc">التقاط وتحليل رسائل قنوات الصرف اللحظية</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggle-telegram" onchange="updateToggles()" ${initialState?.toggles?.telegramFetchEnabled !== false ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>

        <div class="toggle-row">
          <div>
            <div class="toggle-title">جلب مجموعات وقنوات واتساب</div>
            <div class="toggle-desc">معالجة الرسائل الواردة من تجار الصرف</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggle-whatsapp" onchange="updateToggles()" ${initialState?.toggles?.whatsappFetchEnabled !== false ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>

        <div class="toggle-row">
          <div>
            <div class="toggle-title">النشر التلقائي في تيليجرام</div>
            <div class="toggle-desc">بث الأسعار الجديدة فور اعتمادها في القناة</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggle-tg-auto" onchange="updateToggles()" ${initialState?.toggles?.telegramAutoPost ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>

        <div class="toggle-row">
          <div>
            <div class="toggle-title">النشر التلقائي في فيسبوك</div>
            <div class="toggle-desc">نشر التحديثات الدورية على صفحة فيسبوك</div>
          </div>
          <label class="switch">
            <input type="checkbox" id="toggle-fb-auto" onchange="updateToggles()" ${initialState?.toggles?.facebookAutoPost ? 'checked' : ''}>
            <span class="slider"></span>
          </label>
        </div>

      </div>

    </div>

    <!-- TAB 3: INGESTED MESSAGES -->
    <div id="tab-content-ingested" class="hidden">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
        <div>
          <div class="section-kicker" style="color:#38bdf8; margin-bottom:2px;">${svgIcon('inbox', 15)} الرسائل الملتقطة من المصادر</div>
          <div style="font-size:11.5px; color:#94a3b8;">عرض الرسائل وتحليل الأسعار المستخرجة منها أو أسباب تجاهلها</div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="fetchIngestedMessages(true)">
          ${svgIcon('refresh', 14)} تحديث الرسائل
        </button>
      </div>

      <div id="ingested-feed-container">
        ${preMessagesHtml || '<div style="color: #64748b; font-size: 12px; padding: 12px;">لا توجد رسائل ملتقطة حالياً</div>'}
      </div>
    </div>

    <!-- TAB: VISITORS (Web data via internal proxy) -->
    <div id="tab-content-visitors" class="hidden">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; gap:8px; flex-wrap:wrap;">
        <div>
          <div class="section-kicker" style="color:#38bdf8; margin-bottom:2px;">الزوار</div>
          <div style="font-size:11.5px; color:#94a3b8;">كل إدارة موقع الزوار هنا: زوار وسجلات ومحتوى ونظام — اختر مجموعة من الشريط أسفله</div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="loadVisitorsTab(true)">تحديث</button>
      </div>
      <div id="visitors-error" class="hidden" style="color:#fda4af; font-size:12.5px; margin-bottom:10px;"></div>
      <nav class="vis-subnav" aria-label="أقسام الإدارة">
        <button type="button" class="active" id="vis-nav-visitors" onclick="showVisitorsGroup('visitors')">الزوار</button>
        <button type="button" id="vis-nav-records" onclick="showVisitorsGroup('records')">السجلات</button>
        <button type="button" id="vis-nav-content" onclick="showVisitorsGroup('content')">المحتوى والنشر</button>
        <button type="button" id="vis-nav-system" onclick="showVisitorsGroup('system')">النظام والأدوات</button>
      </nav>
      <div id="vis-group-visitors" class="vis-group">
      <section class="vis-card" aria-label="مؤشرات الزوار">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <div class="section-kicker" style="color:#38bdf8; margin:0;">الاتصالات الآن وحركة الفترة المحددة</div>
          <div class="vis-period" role="group" aria-label="فترة التحليلات">
            <button type="button" id="vis-days-1" onclick="setVisitorDays(1)">اليوم</button>
            <button type="button" id="vis-days-7" class="active" onclick="setVisitorDays(7)">7 أيام</button>
            <button type="button" id="vis-days-30" onclick="setVisitorDays(30)">30 يوماً</button>
          </div>
        </div>
        <div class="vis-kpi-grid">
          <div class="vis-kpi"><div class="vis-kpi-label"><span class="vis-live-dot" aria-hidden="true"></span>اتصالات مباشرة الآن</div>
            <div class="vis-kpi-value" id="kpi-online">—</div><div class="vis-kpi-sub" id="kpi-online-sub">اتصالات Socket؛ قد تتعدد للجهاز الواحد</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">أحداث تثبيت مُسجلة اليوم</div>
            <div class="vis-kpi-value" id="kpi-installs">—</div><div class="vis-kpi-sub" id="kpi-installs-sub">إجمالي أحداث التثبيت المسجلة: —</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">مشاهدات الصفحات في الفترة</div>
            <div class="vis-kpi-value" id="kpi-views">—</div><div class="vis-kpi-sub" id="kpi-views-sub">جارٍ التحميل…</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">معرّفات زوار مميزة في الفترة</div>
            <div class="vis-kpi-value" id="kpi-visitors">—</div><div class="vis-kpi-sub" id="kpi-visitors-sub">جارٍ التحميل…</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">الجلسات</div>
            <div class="vis-kpi-value" id="kpi-sessions">—</div><div class="vis-kpi-sub">جلسات مسجلة في الفترة المعروضة</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">زوار بأكثر من جلسة</div>
            <div class="vis-kpi-value" id="kpi-returning">—</div><div class="vis-kpi-sub">معرّفات لها أكثر من جلسة داخل الفترة فقط</div></div>
        </div>
        <div id="visitors-analytics-warn" aria-live="polite"></div>
        <p style="color:#94a3b8; font-size:11.5px; margin:8px 0 0;">الزوار والجلسات تُحسب بمعرّفات المتصفح/الجهاز لا بأشخاص مؤكدين؛ قد يتعدد المعرّف للشخص الواحد عند تغيير الجهاز أو المتصفح أو مسح بياناته. أحداث التثبيت ليست عدد الأجهزة المثبتة حالياً.</p>
        <div id="visitors-expanded" class="vis-expanded" aria-label="إحصائيات التتبع الموسعة"></div>
        <h4 id="visitors-trend-title" style="color:#e2e8f0; font-size:13px; margin:12px 0 2px;">الحركة اليومية</h4>
        <div class="vis-legend"><span><i style="background:#38bdf8;"></i>المشاهدات</span><span><i style="background:#f59e0b;"></i>معرّفات زوار اليوم</span></div>
        <div id="visitors-trend" class="vis-trend-wrap"><div class="vis-empty">جارٍ التحميل…</div></div>
        <div id="visitors-breakdowns" class="vis-break-grid"></div>
        <div id="visitors-overview" class="vis-sys-strip" aria-label="حالة موقع الزوار"></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:12px;">
          <button class="btn btn-secondary btn-sm" onclick="refreshVisitorLive(true)">تحديث المؤشرات</button>
          <button class="btn btn-primary btn-sm" onclick="requestWebRefresh()">طلب تحديث الأسعار من Worker</button>
          <button class="btn btn-secondary btn-sm" onclick="runWebCleanup()">تنظيف السجلات القديمة</button>
        </div>
      </section>
      <section class="vis-card" aria-label="الزوار المتصلون والأخيرون">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
          <div class="section-kicker" style="color:#38bdf8; margin:0;">الزوار المتصلون والأخيرون</div>
          <span id="visitors-tracking-count" style="color:#94a3b8; font-size:12px;"></span>
        </div>
        <p style="color:#94a3b8; font-size:11.5px; margin:6px 0 10px;">الموقع يُعرض فقط بمستوى الدقة الذي يعلنه الخادم (مدينة تقريبية أو بلد فقط أو غير متاح) وهو تقدير من الشبكة لا GPS، والجهاز كما يبلّغ عنه المتصفح وقد تخفيه بعض المتصفحات. السجل مؤقت محدود الحجم ويُفقد عند إعادة تشغيل موقع الزوار، فعدّاداته ليست تاريخ الزوار كله.</p>
        <div id="visitors-tracking-warn" aria-live="polite"></div>
        <div class="vis-controls">
          <input type="search" id="vis-search" class="form-input" placeholder="ابحث بالبلد أو الجهاز أو المتصفح…" aria-label="بحث في الزوار" oninput="renderVisitorTracking()">
          <select id="vis-status-filter" class="form-input" aria-label="حالة الاتصال" onchange="renderVisitorTracking()">
            <option value="all">كل الأجهزة</option><option value="online">أجهزة متصلة الآن</option><option value="offline">أجهزة غير متصلة</option>
          </select>
          <select id="vis-sort" class="form-input" aria-label="ترتيب الزوار" onchange="renderVisitorTracking()">
            <option value="smart">الأجهزة المتصلة أولاً</option><option value="recent">الأحدث نشاطاً</option><option value="visits">الأكثر زيارة في السجل</option>
          </select>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <button class="btn btn-secondary btn-sm" id="vis-tracking-toggle" onclick="toggleVisitorTracking()">تفعيل/إيقاف التتبع</button>
          <button class="btn btn-secondary btn-sm" onclick="clearVisitorTracking()">مسح سجل الزوار</button>
        </div>
        <div id="visitors-tracking"><div class="vis-empty">جارٍ التحميل…</div></div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">رسائل الزوار</div>
      <div id="visitors-messages" style="margin-bottom:18px;"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">إشعارات Push</div>
      <div id="visitors-push-status" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <div class="form-group">
        <label class="form-label" for="push-title">العنوان (حتى 60 حرفاً)</label>
        <input type="text" id="push-title" class="form-input" maxlength="60" placeholder="عنوان مختصر وواضح">
      </div>
      <div class="form-group">
        <label class="form-label" for="push-body">نص الإشعار (حتى 240 حرفاً)</label>
        <textarea id="push-body" class="form-input" maxlength="240" rows="3" placeholder="اكتب المعلومة المهمة للمشتركين"></textarea>
      </div>
      <div class="form-group">
        <label class="form-label" for="push-url">الوجهة عند فتح الإشعار</label>
        <select id="push-url" class="form-input">
          <option value="/">الصفحة الرئيسية</option>
          <option value="/#rates-section">أسعار العملات</option>
          <option value="/#charts-section">التحليل</option>
          <option value="/#currency-converter-section">المحول</option>
          <option value="/#metals-grid">الذهب والمعادن</option>
        </select>
      </div>
      <button class="btn btn-primary btn-sm" onclick="sendVisitorPush()" style="margin-bottom:18px;">إرسال الإشعار للمشتركين</button>
      </section>
      </div>
      <div id="vis-group-records" class="vis-group hidden">
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">سجل الأسعار</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <select id="records-market" class="form-input" style="max-width:170px;" onchange="loadVisitorRecords()">
          <option value="parallel">السوق الموازي</option>
          <option value="official">السوق الرسمي</option>
        </select>
        <select id="records-currency" class="form-input" style="max-width:220px;" onchange="loadVisitorRecords()"></select>
        <button class="btn btn-secondary btn-sm" onclick="loadVisitorRecords()">تحديث السجلات</button>
      </div>
      <div id="visitors-records" style="margin-bottom:18px;"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">حركة الأسعار</div>
      <button class="btn btn-secondary btn-sm" onclick="clearVisitorChanges()" style="margin-bottom:8px;">مسح سجل الحركة</button>
      <div id="visitors-changes" style="margin-bottom:18px;"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">سجل النشر</div>
      <div id="visitors-broadcast-summary" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <div id="visitors-broadcast-log"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">سجل الأخطاء</div>
      <button class="btn btn-secondary btn-sm" onclick="clearVisitorErrorLogs()" style="margin-bottom:8px;">تنظيف سجل الأخطاء</button>
      <div id="visitors-error-logs"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      </section>
      </div>
      <div id="vis-group-content" class="vis-group hidden">
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">حصاد الأسبوع</div>
      <p style="color:#94a3b8; font-size:12px; margin:0 0 10px;">نشرة الأسبوع بتصميمها الكامل كما تُنشر، تُرسم في خادم موقع الزوار من أحدث سجل. راجع الصورة، عدّل الأرقام أو أخفِ أصنافاً إن لزم، ثم حمّل أو شارك أو أرسل.</p>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        <button class="btn btn-secondary btn-sm" onclick="loadWeeklyHarvest()">تحديث بيانات الحصاد</button>
        <button class="btn btn-primary btn-sm" id="harvest-refresh-image" onclick="refreshHarvestImage()" disabled>تحديث الصورة بالتعديلات</button>
        <span id="harvest-status" role="status" style="color:#94a3b8; font-size:12px; align-self:center;"></span>
      </div>
      <div id="visitors-harvest" style="margin-bottom:10px;"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      <div id="harvest-editor" style="margin-bottom:10px;"></div>
      <div class="form-group">
        <label class="form-label" for="harvest-title">عنوان النشرة</label>
        <input id="harvest-title" class="form-input" maxlength="70" oninput="harvestEdited()">
      </div>
      <div class="form-group">
        <label class="form-label" for="harvest-notes">ملاحظات قراءة الأسبوع (سطر لكل ملاحظة، حتى 3)</label>
        <textarea id="harvest-notes" class="form-input" rows="3" oninput="harvestEdited()"></textarea>
      </div>
      <div class="form-group">
        <label class="form-label" for="harvest-caption">نص النشرة المرافق للصورة (حتى 1024 حرفاً)</label>
        <textarea id="harvest-caption" class="form-input" maxlength="1024" rows="4"></textarea>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        <button class="btn btn-secondary btn-sm" onclick="downloadHarvestImage()">تحميل الصورة</button>
        <button class="btn btn-secondary btn-sm" onclick="copyHarvestImage()">نسخ الصورة</button>
        <button class="btn btn-secondary btn-sm" onclick="shareHarvestImage()">مشاركة الصورة</button>
        <button class="btn btn-secondary btn-sm" onclick="copyHarvestText()">نسخ النص</button>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
        <select id="harvest-destination" class="form-input" style="max-width:220px;" aria-label="وجهة إرسال الحصاد">
          <option value="me">إرسال للإدارة فقط</option>
          <option value="channel">نشر في القناة</option>
        </select>
        <button class="btn btn-primary btn-sm" onclick="sendWeeklyHarvest()">إرسال نشرة الحصاد تلغرام</button>
      </div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">التحليل والاستخراج</div>
      <div class="form-group">
        <label class="form-label" for="extract-text">الصق نص الأسعار هنا</label>
        <textarea id="extract-text" class="form-input" rows="6" placeholder="مثال: الدولار 11.72 واليورو 12.64"></textarea>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <button class="btn btn-primary btn-sm" onclick="runExtract()">استخراج الأسعار من النص</button>
        <button class="btn btn-secondary btn-sm" onclick="runFetchEssale()">جلب أسعار الصراف (essale)</button>
      </div>
      <div id="visitors-extract" style="margin-bottom:18px;"><div style="color:#64748b; font-size:12px;">لا نتائج بعد. راجع الأسعار المستخرجة وعدّلها قبل الحفظ.</div></div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">المصرف المركزي</div>
      <div style="font-size:11.5px; color:#94a3b8; margin-bottom:8px;">الحالة الحية من Worker، صاحب الجلب. يعمل 09:00–11:00 بتوقيت طرابلس ويحفظ مرة واحدة يومياً حتى للطلبات اليدوية، ولا يجلب عند الإقلاع.</div>
      <div id="visitors-cbl" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
        <button class="btn btn-secondary btn-sm" onclick="loadCblStatus()">تحديث الحالة</button>
        <button class="btn btn-secondary btn-sm" id="cbl-toggle-btn" onclick="toggleCbl()">تفعيل/إيقاف الجلب في Worker</button>
        <button class="btn btn-primary btn-sm" onclick="refreshOfficial()">طلب تحديث الأسعار الرسمية</button>
        <button class="btn btn-secondary btn-sm" onclick="broadcastOfficial()">نشر النشرة الرسمية تلغرام</button>
      </div>
      </section>
      </div>
      <div id="vis-group-system" class="vis-group hidden">
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">النسخ الاحتياطي والتنبيه</div>
      <div id="backup-alert-status" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <p style="color:#94a3b8; font-size:11.5px; margin:0 0 10px;">نسخة يومية 03:15 بتوقيت طرابلس تصل إلى تلغرام بلا أسرار أو جلسات، ومراقب صحة كل 15 دقيقة ينبه عند قدم السعر أو تعذر القاعدة أو تعلق النشر، والخدمتان تراقبان بعضهما فتصلك رسالة إن توقفت إحداهما بالكامل.</p>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
        <button class="btn btn-primary btn-sm" onclick="runBackupNow()">طلب نسخة فورية الآن</button>
        <button class="btn btn-secondary btn-sm" onclick="sendAlertTest()">إرسال تنبيه تجريبي</button>
      </div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">أجهزة الإدارة</div>
      <p style="color:#94a3b8; font-size:11.5px; margin:0 0 10px;">توكنات تطبيق الإدارة (180 يوماً، قابلة للإلغاء). ألغِ أي جهاز لا تعرفه أو فقدته؛ سيحتاج تسجيل دخول جديداً. جلسة المتصفح الحالية منفصلة وتنتهي بعد 12 ساعة.</p>
      <div id="admin-devices" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <button class="btn btn-secondary btn-sm" onclick="loadAdminDevices()" style="margin-bottom:18px;">تحديث قائمة الأجهزة</button>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">البوت والتنبيهات</div>
      <div id="visitors-bot-status" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <div class="form-group">
        <label class="form-label" for="bot-token">توكن البوت (اتركه فارغاً للإبقاء على الحالي — لا يُعرض أبداً)</label>
        <input type="password" id="bot-token" class="form-input" dir="ltr" autocomplete="new-password" placeholder="TELEGRAM_BOT_TOKEN">
      </div>
      <div class="form-group">
        <label class="form-label" for="bot-chat-id">معرف محادثة الإدارة</label>
        <input type="text" id="bot-chat-id" class="form-input" dir="ltr" inputmode="numeric" placeholder="TELEGRAM_ADMIN_CHAT_ID">
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
        <button class="btn btn-primary btn-sm" onclick="saveBotConfig()">حفظ إعدادات البوت</button>
        <button class="btn btn-secondary btn-sm" onclick="detectBotChat()">اقتراح معرف من المحادثات</button>
        <button class="btn btn-secondary btn-sm" onclick="testBotDelivery('test-contact')">إرسال رسالة اتصال تجريبية</button>
        <button class="btn btn-secondary btn-sm" onclick="testBotDelivery('test-error-alert')">إرسال تنبيه تجريبي</button>
      </div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">واجهة API للمطورين</div>
      <div id="visitors-api-stats" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <div class="form-group">
        <label class="form-label"><input type="checkbox" id="api-enabled"> تفعيل الرابط المجاني</label>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <input type="number" id="api-window-minutes" class="form-input" style="max-width:170px;" min="1" max="60" step="1" aria-label="مدة الحصة بالدقائق" placeholder="المدة بالدقائق">
        <input type="number" id="api-max-requests" class="form-input" style="max-width:200px;" min="1" max="5" step="1" aria-label="عدد الطلبات لكل عنوان" placeholder="طلبات لكل IP">
        <button class="btn btn-primary btn-sm" onclick="saveApiConfig()">حفظ سياسة الوصول</button>
      </div>
      <div id="visitors-api-requests" style="margin-bottom:18px;"></div>
      <div style="background:#f8fafc; color:#0f172a; border:1px solid #e2e8f0; border-radius:12px; padding:14px; margin-bottom:18px;">
        <div style="font-weight:700; font-size:14px; margin-bottom:4px;">مفاتيح العملاء والحظر والتنبيهات</div>
        <p style="color:#475569; font-size:11.5px; margin:0 0 12px;">مفتاح لكل عميل بصلاحيات وحصة وانتهاء، يظهر مرة واحدة عند الإنشاء فقط. الحظر والتنبيهات من موقع الزوار مباشرة.</p>
        <div id="api-admin-error" style="display:none; background:#fef3c7; color:#92400e; border:1px solid #fde68a; border-radius:8px; padding:8px 10px; font-size:12px; margin-bottom:12px;"></div>

        <div style="font-weight:700; font-size:13px; margin:6px 0;">المفاتيح</div>
        <div id="api-keys-list" style="font-size:12.5px; margin-bottom:10px;">جاري التحميل…</div>
        <div id="api-key-once" style="display:none; background:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:10px; margin-bottom:10px;">
          <div style="font-size:12px; color:#065f46; margin-bottom:6px;">المفتاح الجديد — انسخه الآن، لن يظهر مرة أخرى:</div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <input type="text" id="api-key-once-value" readonly dir="ltr" style="flex:1; min-width:220px; background:#fff; color:#0f172a; border:1px solid #a7f3d0; border-radius:8px; padding:8px; font-family:monospace; font-size:12px;">
            <button class="btn btn-primary btn-sm" onclick="copyApiKeyOnce()">نسخ</button>
            <button class="btn btn-secondary btn-sm" onclick="dismissApiKeyOnce()">إخفاء</button>
          </div>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:end; margin-bottom:6px;">
          <label style="font-size:12px;">اسم العميل<br><input type="text" id="api-key-name" maxlength="80" placeholder="مثال: تطبيق فلان" style="background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:8px;"></label>
          <label style="font-size:12px;">حصة بالدقيقة<br><input type="number" id="api-key-quota" min="1" max="10000" step="1" value="60" style="width:110px; background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:8px;"></label>
          <label style="font-size:12px;">ينتهي في (اختياري)<br><input type="date" id="api-key-expires" style="background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:8px;"></label>
        </div>
        <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:12.5px; margin-bottom:8px;">
          <label><input type="checkbox" class="api-key-scope" value="rates:read" checked> الأسعار الحالية</label>
          <label><input type="checkbox" class="api-key-scope" value="history:read"> السجل التاريخي</label>
          <label><input type="checkbox" class="api-key-scope" value="official:read"> الأسعار الرسمية</label>
          <label>صلاحيات إضافية <input type="text" id="api-key-scopes-extra" dir="ltr" placeholder="scope1, scope2" style="background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:6px 8px; font-size:12px;"></label>
        </div>
        <button class="btn btn-primary btn-sm" onclick="createApiKey()">إنشاء مفتاح</button>

        <div style="font-weight:700; font-size:13px; margin:18px 0 6px;">العناوين المحظورة</div>
        <div id="api-bans-list" style="font-size:12.5px; margin-bottom:10px;">جاري التحميل…</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:end;">
          <label style="font-size:12px;">العنوان IP<br><input type="text" id="api-ban-ip" dir="ltr" placeholder="203.0.113.7" style="background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:8px;"></label>
          <label style="font-size:12px;">السبب<br><input type="text" id="api-ban-reason" maxlength="200" placeholder="مسح ثغرات" style="background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:8px;"></label>
          <label style="font-size:12px;">المدة بالساعات<br><input type="number" id="api-ban-hours" min="1" max="8760" step="1" value="24" style="width:110px; background:#fff; color:#0f172a; border:1px solid #cbd5e1; border-radius:8px; padding:8px;"></label>
          <button class="btn btn-danger btn-sm" onclick="banApiIp()">حظر</button>
        </div>

        <div style="font-weight:700; font-size:13px; margin:18px 0 6px;">تنبيهات الإساءة</div>
        <div id="api-alerts-list" style="font-size:12.5px; margin-bottom:10px;">جاري التحميل…</div>
        <div id="api-alerts-config" style="font-size:12.5px;"></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
          <button class="btn btn-secondary btn-sm" onclick="loadApiAdmin()">تحديث المفاتيح والحظر والتنبيهات</button>
        </div>
      </div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">تقرير Web</div>
      <button class="btn btn-secondary btn-sm" onclick="loadWebReport()" style="margin-bottom:8px;">تحديث التقرير</button>
      <div id="visitors-report" style="font-size:12.5px; color:#cbd5e1; margin-bottom:18px;">جاري التحميل…</div>
      </section>
      <section class="vis-card">
<div class="section-kicker" style="color:#38bdf8;">أدوات متقدمة</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <button class="btn btn-secondary btn-sm" onclick="runWebDiagnostics()">تشغيل التشخيص</button>
        <button class="btn btn-secondary btn-sm" onclick="clearWebRam()">تنظيف ذاكرة Web</button>
        <button class="btn btn-secondary btn-sm" onclick="clearWebQueue()">تفريغ طابور الرسائل</button>
        <button class="btn btn-secondary btn-sm" onclick="loadLiveFeed()">تحديث البث الحي</button>
      </div>
      <div id="visitors-diagnostics" style="margin-bottom:12px;"></div>
      <div class="form-group">
        <label class="form-label" for="live-feed-search">بحث في البث الحي (قناة أو نص أو حالة)</label>
        <input type="text" id="live-feed-search" class="form-input" oninput="renderLiveFeed()">
      </div>
      <div id="visitors-live-feed" style="margin-bottom:18px;"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
    </div>
      </section>
      </div>
    </div>

    <!-- TAB 4: JOBS (8) -->
    <div id="tab-content-jobs" class="hidden">
      <div class="section-kicker" style="color: #38bdf8;">
        ${svgIcon('layers', 15)} جميع مهام الخادم التلقائية
      </div>
      <div id="jobs-list-container">
        <div style="color: #64748b;">جاري تحميل المهام...</div>
      </div>
    </div>

    <!-- TAB 5: BROADCAST STUDIO & SMART QUEUE -->
    <div id="tab-content-broadcast" class="hidden">

      <!-- SMART QUEUE & ANTI-SPAM CONTROL CARD -->
      <div class="section-card" style="margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
          <div>
            <div class="section-kicker" style="font-size:14px; color:#38bdf8; margin-bottom:2px;">${svgIcon('inbox', 16)} طابور التحديثات المجمعة وشروط منع الإزعاج</div>
            <div style="font-size:11.5px; color:#94a3b8;">تجميع التحديثات السريعة ودمجها في منشور موحد لمنع تكرار الإشعارات المزعجة للمتابعين</div>
          </div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <span id="queue-status-badge" class="status-badge" style="background:rgba(56,189,248,0.15); color:#38bdf8; border-color:rgba(56,189,248,0.3); font-size:11px; font-weight:700;">
              جاري الفحص...
            </span>
            <button class="btn btn-secondary btn-sm" onclick="openBroadcastPreviewModal()" title="معاينة شكل المنشور المنسق كما سيصل للمتابعين">${svgIcon('eye', 13)} معاينة</button>
            <button class="btn btn-primary btn-sm" onclick="flushBroadcastQueue()">${svgIcon('send', 13)} نشر الطابور فوراً</button>
            <button class="btn btn-secondary btn-sm" onclick="clearBroadcastQueueClient()" title="مسح الطابور وتصفير الوقت للبدء من جديد">${svgIcon('trash', 13)} مسح</button>
          </div>
        </div>

        <!-- LIVE COUNTDOWN TIMER BAR -->
        <div id="queue-countdown-box" style="background:linear-gradient(135deg, #070b14, #162033); border:1px solid #334155; border-radius:9px; padding:10px 14px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div id="queue-countdown-icon-wrap" style="width:40px; height:40px; border-radius:8px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.28); color:#38bdf8; display:flex; align-items:center; justify-content:center; font-size:16px; font-weight:800; flex-shrink:0;">
              ${svgIcon('clock', 18)}
            </div>
            <div>
              <div style="font-size:11px; color:#94a3b8; font-weight:600;">الوقت المتبقي حتى موعد النشر التلقائي القادم:</div>
              <div style="display:flex; align-items:baseline; gap:8px; margin-top:2px; flex-wrap:wrap;">
                <span id="queue-countdown-clock" class="font-num" style="font-size:22px; font-weight:800; color:#38bdf8; letter-spacing:1px; line-height:1;">00:00</span>
                <span id="queue-countdown-status-text" style="font-size:11px; color:#94a3b8;">(جاهز للنشر)</span>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="resetBroadcastCooldownOnly()" title="تصفير وإعادة تشغيل عداد الوقت للبدء من جديد" style="font-size:11px; padding:5px 10px;">
              ${svgIcon('refresh', 13)} إعادة تشغيل العداد
            </button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="bypassBroadcastCooldown()" title="تجاوز فترة الانتظار وإتاحة النشر فوراً دون انتظار العداد" style="font-size:11px; padding:5px 10px; color:#34d399; border-color:rgba(52,211,153,0.3);">
              ${svgIcon('bolt', 13)} إتاحة النشر فوراً
            </button>
          </div>
        </div>

        <!-- QUEUE ITEMS DISPLAY -->
        <div id="queue-items-container" style="background:#070b14; border:1px solid #334155; border-radius:8px; padding:10px; margin-bottom:12px; min-height:50px;">
          <div style="color:#64748b; font-size:12px; text-align:center;">طابور التحديثات فارغ حالياً (لا توجد عملات بانتظار النشر)</div>
        </div>

        <!-- SETTINGS FORM -->
        <div style="border-top:1px solid #334155; padding-top:10px; margin-top:10px;">
          <div style="font-size:12px; font-weight:700; color:#cbd5e1; margin-bottom:8px;">سياسة النشر لكل منصة</div>
          <section aria-labelledby="facebook-schedule-heading" style="border-bottom:1px solid #334155; padding-bottom:14px; margin-bottom:14px;">
            <h3 id="facebook-schedule-heading" style="font-size:14px; margin:0 0 8px; color:#e2e8f0;">نشرات فيسبوك · توقيت طرابلس</h3>
            <p style="font-size:12px; color:#a7f3d0; line-height:1.8;">الجمعة: منشور واحد فقط من الساعة 16:00. إذا لم تتوفر أسعار محدّثة اليوم، ننتظر أول تحديث مؤهل حتى نهاية الجمعة. المواعيد الثلاثة أدناه لبقية الأيام.</p>
            <p style="font-size:12px; color:#cbd5e1; line-height:1.8;">النشرة الرسمية صباح الأحد إلى الخميس مع تيليجرام. بقية المواعيد تنشر صورة حركة الكاش والصكوك واليورو وملخص العملات والمعادن التي ثبت تغيرها اليوم فقط؛ الأسعار القديمة أو مجهولة التاريخ لا تظهر. الروابط في أول تعليق، ولا نكرر الأسعار دون تغيير. الحصاد الأسبوعي منفصل: السبت 00:00 بتوقيت طرابلس، دون روابط أو انتظار هذه المواعيد.</p>
            <div style="display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:10px;">
              <label class="form-label" style="font-size:12px;" for="setting-facebook-time-0">النشرة الأولى<input type="time" dir="ltr" id="setting-facebook-time-0" class="form-input font-num" value="14:00" oninput="this.dataset.dirty='true'"></label>
              <label class="form-label" style="font-size:12px;" for="setting-facebook-time-1">النشرة الثانية<input type="time" dir="ltr" id="setting-facebook-time-1" class="form-input font-num" value="18:00" oninput="this.dataset.dirty='true'"></label>
              <label class="form-label" style="font-size:12px;" for="setting-facebook-time-2">النشرة الثالثة<input type="time" dir="ltr" id="setting-facebook-time-2" class="form-input font-num" value="22:00" oninput="this.dataset.dirty='true'"></label>
            </div>
            <p id="facebook-schedule-status" role="status" style="font-size:12px; color:#cbd5e1; margin-bottom:8px;"></p>
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-secondary btn-sm" onclick="previewFacebookMarketCard()" id="btn-fb-card-preview">
                ${svgIcon('image', 14)} معاينة بطاقة فيسبوك الحالية
              </button>
            </div>
            <div id="fb-card-preview-box" class="hidden" style="margin-top:10px; background:#070b14; border:1px solid #334155; border-radius:10px; padding:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px;">
                <span style="font-size:12px; font-weight:700; color:#38bdf8; display:inline-flex; align-items:center; gap:6px;">${svgIcon('image', 14)} معاينة البطاقة المولدة من الخادم</span>
                <button type="button" class="btn btn-secondary btn-sm" onclick="document.getElementById('fb-card-preview-box').classList.add('hidden')" style="font-size:11px; padding:3px 8px;">إغلاق</button>
              </div>
              <div id="fb-card-preview-status" style="font-size:12px; color:#94a3b8; margin-bottom:8px;"></div>
              <img id="fb-card-preview-img" src="" alt="Facebook Market Card Preview" class="hidden" style="width:100%; max-width:640px; border-radius:8px; border:1px solid #334155; display:block; margin-bottom:10px;">
              <pre id="fb-card-preview-caption" class="hidden" style="white-space:pre-wrap; font-family:inherit; font-size:12px; color:#e2e8f0; background:#020617; border:1px solid #1e293b; border-radius:8px; padding:10px; line-height:1.6;"></pre>
            </div>
          </section>
          <h3 style="font-size:14px; color:#e2e8f0; margin:0 0 10px;">شروط طابور تيليجرام</h3>

          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:10px; margin-bottom:10px;">
            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">الفاصل الزمني الأدنى بين المنشورات (بالدقائق):</label>
              <input type="number" id="setting-broadcast-interval" class="form-input font-num" min="1" max="180" placeholder="20" oninput="this.dataset.dirty=\'true\'">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">الحد الأدنى للانتظار بين منشورين متتاليين للقناة</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">فارق التغير الأدنى للعملات (د.ل):</label>
              <input type="number" id="setting-price-threshold" class="form-input font-num" step="0.005" min="0.001" placeholder="0.015" oninput="this.dataset.dirty=\'true\'">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">استبعاد تغيرات القرش الهامشية لحين تراكم الفارق</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">نافذة تجميع التحديثات في الطابور (بالثواني):</label>
              <input type="number" id="setting-agg-window" class="form-input font-num" min="10" max="300" placeholder="45" oninput="this.dataset.dirty=\'true\'">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">زمن انتظار وصول باقي العملات قبل دمجها</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">الحد الأقصى للمنشورات في الساعة:</label>
              <input type="number" id="setting-hourly-cap" class="form-input font-num" min="1" max="20" placeholder="4" oninput="this.dataset.dirty=\'true\'">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">سقف المنشورات التلقائية لكل ساعة حماية للقناة</div>
            </div>
          </div>

          <!-- QUIET HOURS CONFIGURATION -->
          <div style="margin-top:12px; margin-bottom:12px; padding:10px 12px; background:#070b14; border:1px solid #334155; border-radius:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
              <label style="font-size:12px; color:#fbbf24; font-weight:700; display:flex; align-items:center; gap:6px; cursor:pointer;">
                <input type="checkbox" id="setting-quiet-hours-enabled" onchange="this.dataset.dirty=\'true\'">
                ${svgIcon('moon', 14)}
                <span>تفعيل ساعات الصمت الليلي (كتم النشر التلقائي أثناء نوم المتابعين)</span>
              </label>
              <span style="font-size:10px; color:#94a3b8;">توقيت ليبيا (UTC+2)</span>
            </div>

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:10px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:11px;">بداية الصمت الليلي:</label>
                <input type="time" id="setting-quiet-hours-start" class="form-input font-num" value="01:00" oninput="this.dataset.dirty=\'true\'">
                <div style="font-size:10px; color:#64748b; margin-top:2px;">بدء حظر إرسال الإشعارات التلقائية للمتابعين</div>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:11px;">انتهاء الصمت الليلي (استئناف النشر):</label>
                <input type="time" id="setting-quiet-hours-end" class="form-input font-num" value="08:30" oninput="this.dataset.dirty=\'true\'">
                <div style="font-size:10px; color:#64748b; margin-top:2px;">موعد استئناف النشر وإرسال النشرة الصباحية المجمعة</div>
              </div>
            </div>
            <div style="font-size:10px; color:#94a3b8; margin-top:6px;">يتم الاحتفاظ بالتحديثات في الطابور ونشرها صباحاً دون إزعاج. النشر اليدوي عبر "نشر الطابور فوراً" متاح في أي وقت.</div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <label style="font-size:12px; color:#38bdf8; display:flex; align-items:center; gap:6px; cursor:pointer;">
              <input type="checkbox" id="setting-smart-consolidated" checked onchange="this.dataset.dirty=\'true\'">
              <span>تفعيل الدمج التلقائي الذكي في منشور موحد وأنيق</span>
            </label>

            <button class="btn btn-primary btn-sm" onclick="saveBroadcastSettings()">${svgIcon('save', 14)} حفظ شروط وإعدادات النشر</button>
          </div>
        </div>
      </div>

      <section class="section-card" aria-labelledby="reel-studio-heading">
        <h3 id="reel-studio-heading" style="color:#71f4c0;margin:0 0 12px">استوديو الريلز</h3>
        <div style="display:flex;flex-wrap:wrap;align-items:end;gap:12px">
          <label class="form-label">اللغة <select id="studio-language"><option value="ly">اللهجة الليبية</option><option value="ar">العربية الفصحى</option></select></label>
          <label class="form-label">الفترة <select id="studio-period"><option value="24h">آخر 24 ساعة</option><option value="today">اليوم بتوقيت طرابلس</option><option value="48h">آخر 48 ساعة</option></select></label>
          <button type="button" id="studio-suggest" class="btn btn-primary" onclick="studioSuggest()">اقترح أفكارًا</button>
        </div>
        <p id="studio-status" role="status" aria-live="polite" style="font-size:13px;margin:12px 0"></p>
        <div id="studio-controls" hidden>
          <div style="display:flex;flex-wrap:wrap;align-items:end;gap:12px;margin-bottom:12px">
            <label class="form-label">الفكرة <select id="studio-idea" onchange="studioSelectIdea()"></select></label>
            <label class="form-label">العنوان <select id="studio-title" onchange="studioShowCaption()"></select></label>
            <label class="form-label">التصميم <select id="studio-style"><option value="chart">المنحنى المتحرك</option><option value="cards">بطاقات الأسعار</option><option value="rank">خريطة السوق</option></select></label>
            <label class="form-label">الموسيقى <select id="studio-music"><option value="news">نشرة خفيفة</option><option value="calm">إيقاع هادئ</option><option value="silent">بدون موسيقى</option></select></label>
          </div>
          <p id="studio-evidence" style="font-size:13px;color:#bdd9d0;line-height:1.8"></p>
          <label class="form-label" for="studio-caption">وصف المنشور والوسوم</label>
          <textarea id="studio-caption" rows="7" readonly style="width:100%;max-width:680px"></textarea>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin:12px 0">
            <button type="button" id="studio-render" class="btn btn-primary" onclick="studioRender()">توليد معاينة وملف Full HD</button>
            <button type="button" class="btn btn-secondary" onclick="studioCopy()">نسخ الوصف</button>
          </div>
        </div>
        <div id="studio-output" hidden>
          <video id="studio-video" controls playsinline preload="metadata" style="display:block;width:min(100%,288px);aspect-ratio:9/16;background:#051f1b;border-radius:12px"></video>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px">
            <a id="studio-download" class="btn btn-primary">تحميل 1080×1920</a>
            <a id="studio-cover" class="btn btn-secondary">تحميل الغلاف</a>
            <a id="studio-text" class="btn btn-secondary">تحميل الوصف</a>
          </div>
        </div>
      </section>

      <section class="section-card" aria-labelledby="facebook-reel-heading">
        <h3 id="facebook-reel-heading" style="font-size:14px;margin:0 0 8px;color:#38bdf8;display:flex;align-items:center;gap:6px;">${svgIcon('video', 15)} ريلز فيسبوك</h3>
        <label class="form-label" style="display:flex;align-items:center;gap:8px;">
          <input type="checkbox" id="setting-facebook-reels" onchange="this.dataset.dirty='true'" ${initialState?.broadcastConfig?.facebookReelsEnabled ? 'checked' : ''}>
          نشر ريلز تلقائيًا
        </label>
        <p style="font-size:12px;color:#cbd5e1;line-height:1.8;">موعد الريلز 20:00 بتوقيت طرابلس، مستقل عن مواعيد الصور. احفظ إعدادات النشر لتطبيق التغيير.</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-primary" id="facebook-reel-now" onclick="publishFacebookReelNow()">توليد ونشر ريلز الآن</button>
          <button type="button" class="btn btn-secondary" id="facebook-reel-preview" onclick="publishFacebookReelNow(true)">اختبار التوليد دون نشر</button>
          <button type="button" class="btn btn-secondary" onclick="saveBroadcastSettings()">حفظ إعداد الريلز</button>
        </div>
        <p id="facebook-reel-status" role="status" style="font-size:12px;color:#cbd5e1;margin:10px 0 0;"></p>
      </section>

      <div class="section-card">
        <div class="section-kicker" style="color: #38bdf8;">
          ${svgIcon('megaphone', 15)} إرسال ونشر رسالة مخصصة
        </div>

        <div style="display: flex; gap: 6px; margin-bottom: 8px; flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" onclick="setBroadcastText('rates')">قالب أسعار الصرف</button>
          <button class="btn btn-secondary btn-sm" onclick="setBroadcastText('gold')">قالب أسعار الذهب</button>
        </div>

        <label for="broadcast-input" class="form-label">نص الرسالة <span id="broadcast-char-count" style="color:#94a3b8;">0 / 4000</span></label>
        <textarea id="broadcast-input" maxlength="4000" oninput="updateBroadcastCount()" style="width:100%; min-height:90px; background:#070b14; border:1px solid #334155; border-radius:8px; color:#fff; padding:10px; font-size:13px;" placeholder="اكتب نص الرسالة هنا..."></textarea>

        <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-top:8px;">
          <label style="font-size: 12px; display: flex; align-items: center; gap: 4px; cursor: pointer; color: #f59e0b;">
            <input type="checkbox" id="broadcast-test-check" checked>
            <span>إرسال مع وسم تجريبي</span>
          </label>

          <label style="font-size:12px;">وجهة النشر
            <select id="broadcast-target" class="form-input">
              <option value="all">تيليجرام وفيسبوك</option>
              <option value="telegram">تيليجرام فقط</option>
              <option value="facebook">فيسبوك فقط</option>
            </select>
          </label>
          <button type="button" id="broadcast-send" class="btn btn-primary" onclick="submitBroadcast()">
            نشر الرسالة الآن
          </button>
        </div>
      </div>
    </div>

    <!-- TAB 6: LIVE LOGS -->
    <div id="tab-content-logs" class="hidden">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
        <div class="section-kicker" style="color: #38bdf8; margin-bottom:0;">
          ${svgIcon('terminal', 15)} سجل الأحداث والعمليات (Live Logs)
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary" style="min-height:44px;" onclick="loadPersistedErrors()">
            ${svgIcon('logs', 14)} أخطاء ما قبل التشغيل
          </button>
          <button class="btn btn-secondary" style="min-height:44px;" onclick="clearLiveLogs()">
            مسح السجلات
          </button>
        </div>
      </div>
      <div id="persisted-errors-box" class="hidden" style="margin-bottom:12px; padding:12px; background:#0f172a; border:1px solid #475569; border-radius:8px; font-size:12px; line-height:1.7;"></div>
      <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:end; margin-bottom:12px;">
        <label style="flex:1 1 180px; font-size:13px; color:#cbd5e1;" for="logs-search">بحث في السجل
          <input id="logs-search" type="search" oninput="renderLiveLogs()" style="display:block; width:100%; min-height:44px; margin-top:6px; padding:8px; background:#0f172a; border:1px solid #475569; border-radius:6px; color:#f1f5f9;" />
        </label>
        <label style="flex:0 1 180px; font-size:13px; color:#cbd5e1;" for="logs-level">المستوى
          <select id="logs-level" onchange="renderLiveLogs()" style="display:block; width:100%; min-height:44px; margin-top:6px; padding:8px; background:#0f172a; border:1px solid #475569; border-radius:6px; color:#f1f5f9;">
            <option value="all">جميع الأحداث</option><option value="error">الأخطاء</option><option value="warn">التحذيرات</option><option value="success">العمليات الناجحة</option><option value="info">المعلومات</option>
          </select>
        </label>
        <span id="logs-count" style="font-size:13px; color:#cbd5e1; padding-bottom:12px;"></span>
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="quickFilterLogs('all', '')">الكل</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="quickFilterLogs('error', '')" style="color:#fda4af;">${svgIcon('alert', 13)} الأخطاء فقط</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="quickFilterLogs('all', 'واتساب')">${svgIcon('chat', 13)} واتساب</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="quickFilterLogs('all', 'تيليجرام')">${svgIcon('send', 13)} تيليجرام</button>
        <button type="button" class="btn btn-secondary btn-sm" onclick="quickFilterLogs('all', 'نشر')">${svgIcon('megaphone', 13)} البث والنشر</button>
      </div>
      <div class="logs-container" id="logs-feed" role="region" aria-label="سجل الأحداث والعمليات" tabindex="0" style="background:#020617; border:1px solid #334155; border-radius:8px; padding:12px; font-size:13px; line-height:1.7; height:440px; overflow-y:auto; color:#cbd5e1;">
        <div style="color: #64748b;">جاري تحميل السجلات...</div>
      </div>
    </div>

  </main>

  <!-- RATE OVERRIDE MODAL -->
  <div id="rate-modal" class="modal-overlay hidden">
    <div class="modal-box">
      <div style="font-size: 14px; font-weight: 700; color: #ffffff; margin-bottom: 6px; display:flex; align-items:center; gap:6px;">
        ${svgIcon('edit', 15)} تعديل السعر يدوياً
      </div>
      <div style="font-size: 12px; color: #94a3b8;" id="modal-title">--</div>
      <input type="hidden" id="modal-code">

      <input type="number" step="0.01" id="modal-input" class="modal-input">

      <div style="display: flex; justify-content: flex-end; gap: 8px;">
        <button class="btn btn-secondary" onclick="closeRateModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="saveRateModal()">حفظ ومزامنة</button>
      </div>
    </div>
  </div>

  <!-- BROADCAST QUEUE LIVE PREVIEW MODAL -->
  <div id="queue-preview-modal" class="modal-overlay hidden">
    <div class="modal-box modal-box-large" style="max-width:580px; max-height:92vh; display:flex; flex-direction:column; padding:0; overflow:hidden;">
      <div style="padding:14px 18px; background:#070b14; border-bottom:1px solid #334155; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-size:15px; font-weight:800; color:#ffffff; display:flex; align-items:center; gap:8px;">
            ${svgIcon('eye', 16)}
            <span>معاينة شكل المنشور الموحد</span>
          </div>
          <div style="font-size:11px; color:#94a3b8; margin-top:2px;">
            هذا هو الشكل النهائي للرسالة الموحدة المدمجة كما ستظهر تماماً للمتابعين على تيليجرام وفيسبوك
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="closeBroadcastPreviewModal()" aria-label="إغلاق" style="padding:4px 8px;">${svgIcon('x', 14)}</button>
      </div>

      <div style="padding:8px 18px; background:#162033; border-bottom:1px solid #334155; display:flex; justify-content:space-between; align-items:center; font-size:11px; color:#94a3b8; flex-wrap:wrap; gap:6px;">
        <span id="preview-stat-count">العملات: 0</span>
        <span id="preview-stat-chars">الأحرف: 0</span>
        <span id="preview-stat-lines">الأسطر: 0</span>
        <span id="preview-stat-target" style="color:#38bdf8;">الوجهة: تيليجرام / فيسبوك</span>
      </div>

      <div style="padding:16px; background:#070b14; overflow-y:auto; flex:1;">
        <div id="preview-message-body" style="background:#0f172a; border:1px solid #334155; border-radius:10px; padding:16px; color:#f1f5f9; font-size:13px; line-height:1.8; white-space:pre-wrap; font-family:system-ui, -apple-system, sans-serif; box-shadow:inset 0 2px 4px rgba(0,0,0,0.3);">
          جاري تجهيز المعاينة الحية...
        </div>
      </div>

      <div style="padding:12px 18px; background:#070b14; border-top:1px solid #334155; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" onclick="copyPreviewMessageText()">${svgIcon('copy', 13)} نسخ نص المنشور</button>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-secondary btn-sm" onclick="closeBroadcastPreviewModal()">إغلاق</button>
          <button class="btn btn-primary btn-sm" onclick="flushQueueFromPreview()">${svgIcon('send', 13)} نشر الطابور فوراً</button>
        </div>
      </div>
    </div>
  </div>

  <!-- MANUAL BATCH RATES & AUTO-BROADCAST MODAL -->
  <div id="manual-batch-modal" class="modal-overlay hidden">
    <div class="modal-box modal-box-large" style="max-width:760px; max-height:92vh; display:flex; flex-direction:column; padding:0; overflow:hidden;">

      <!-- Modal Header -->
      <div style="padding:14px 18px; background:#070b14; border-bottom:1px solid #334155; display:flex; justify-content:space-between; align-items:center;">
        <div>
          <div style="font-size:16px; font-weight:800; color:#ffffff; display:flex; align-items:center; gap:8px;" id="batch-modal-title">
            ${svgIcon('dollar', 16)}<span>تحديث ونشر أسعار العملات يدوياً</span>
          </div>
          <div style="font-size:11px; color:#94a3b8; margin-top:2px;" id="batch-modal-subtitle">
            حدد الأصناف المراد تحديثها، أدخل القيم الجديدة، ثم احفظها في قاعدة البيانات وانشرها بتسلسل احترافي.
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" onclick="closeManualBatchModal()" aria-label="إغلاق" style="padding:4px 8px;">${svgIcon('x', 14)}</button>
      </div>

      <!-- Modal Toolbar: Select/Deselect, Search, Counters -->
      <div style="padding:10px 18px; background:#162033; border-bottom:1px solid #334155; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px;">
        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
          <button class="btn btn-secondary btn-sm" onclick="selectAllBatchItems(true)" style="font-size:11px; padding:4px 8px;">
            ${svgIcon('check', 12)} تحديد الكل
          </button>
          <button class="btn btn-secondary btn-sm" onclick="selectAllBatchItems(false)" style="font-size:11px; padding:4px 8px;">
            ${svgIcon('x', 12)} إلغاء تحديد الكل
          </button>
          <span style="font-size:12px; color:#cbd5e1; margin-right:4px;">
            المحدد: <strong id="batch-selected-count" class="font-num" style="color:#34d399;">0</strong> / <span id="batch-total-count" class="font-num">0</span>
          </span>
        </div>

        <div style="display:flex; gap:6px; align-items:center;">
          <input type="text" id="batch-search-input" class="form-input" placeholder="تصفية بالاسم أو الكود..." style="font-size:11px; padding:4px 10px; width:160px;" oninput="filterBatchModalItems()">
        </div>
      </div>

      <!-- Broadcast Options Bar -->
      <div style="padding:8px 18px; background:#070b14; border-bottom:1px solid #334155; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px;">
        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:12px; color:#f1f5f9; font-weight:600;">
          <input type="checkbox" id="batch-auto-broadcast" checked style="accent-color:#10b981; width:17px; height:17px;">
          <span>نشر تلقائي فوري بعد الحفظ على القنوات</span>
        </label>

        <div style="display:flex; align-items:center; gap:6px;">
          <label style="font-size:11px; color:#94a3b8;">منصة النشر:</label>
          <select id="batch-broadcast-target" class="form-input" style="font-size:11px; padding:4px 8px; width:auto;">
            <option value="all">تيليجرام + فيسبوك (الكل)</option>
            <option value="telegram">تيليجرام فقط</option>
            <option value="facebook">فيسبوك فقط</option>
          </select>
        </div>
      </div>

      <!-- Items List Container (Scrollable) -->
      <div id="batch-items-container" style="flex:1; overflow-y:auto; padding:12px 18px; display:flex; flex-direction:column; gap:8px; max-height:480px;">
        <!-- Rendered dynamically -->
      </div>

      <!-- Modal Footer -->
      <div style="padding:12px 18px; background:#070b14; border-top:1px solid #334155; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <div style="font-size:11px; color:#64748b;" id="batch-footer-hint">
          * يتم تحديث قاعدة البيانات ومزامنة موقع الويب وإرسال إشعار فوري للمشتركين.
        </div>
        <div style="display:flex; gap:8px;">
          <button class="btn btn-secondary" onclick="closeManualBatchModal()">إلغاء</button>
          <button class="btn btn-primary" onclick="submitManualBatchRates()" id="btn-submit-batch">
            ${svgIcon('save', 14)} حفظ ونشر الآن
          </button>
        </div>
      </div>

    </div>
  </div>

  <!-- CURRENCY TERM ADD/EDIT MODAL -->
  <div id="term-modal" class="modal-overlay hidden">
    <div class="modal-box modal-box-large">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div style="font-size:15px; font-weight:700; color:#ffffff; display:flex; align-items:center; gap:6px;" id="term-modal-title">
          ${svgIcon('settings', 16)} إضافة عملة جديدة
        </div>
        <button class="btn btn-secondary btn-sm" onclick="closeTermModal()" aria-label="إغلاق" style="padding:4px 8px;">${svgIcon('x', 14)}</button>
      </div>

      <input type="hidden" id="term-modal-is-edit" value="0">

      <div style="display:grid; grid-template-columns: repeat(2, 1fr); gap:8px; margin-bottom:8px;">
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label">كود العملة (ID الفريد):</label>
          <input type="text" id="term-modal-id" class="form-input font-num" placeholder="مثال: USD, CAD, CHF" style="text-transform:uppercase;">
          <div style="font-size:10px; color:#64748b; margin-top:2px;">أحرف إنجليزية كبيرة وأرقام فقط</div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label">اسم العملة بالعربية:</label>
          <input type="text" id="term-modal-name" class="form-input" placeholder="مثال: دولار أمريكي، دولار كندي">
        </div>
      </div>

      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px; margin-bottom:8px;">
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label">أيقونة الدولة / العلم:</label>
          <select id="term-modal-flag" class="form-input">
            <option value="us">🇺🇸 أمريكا (us)</option>
            <option value="eu">🇪🇺 أوروبا (eu)</option>
            <option value="gb">🇬🇧 بريطانيا (gb)</option>
            <option value="tr">🇹🇷 تركيا (tr)</option>
            <option value="tn">🇹🇳 تونس (tn)</option>
            <option value="eg">🇪🇬 مصر (eg)</option>
            <option value="ae">🇦🇪 الإمارات (ae)</option>
            <option value="sa">🇸🇦 السعودية (sa)</option>
            <option value="qa">🇶🇦 قطر (qa)</option>
            <option value="kw">🇰🇼 الكويت (kw)</option>
            <option value="jo">🇯🇴 الأردن (jo)</option>
            <option value="bh">🇧🇭 البحرين (bh)</option>
            <option value="cn">🇨🇳 الصين (cn)</option>
            <option value="ca">🇨🇦 كندا (ca)</option>
            <option value="ch">🇨🇭 سويسرا (ch)</option>
            <option value="gold">ذهب (gold)</option>
            <option value="silver">فضة (silver)</option>
            <option value="ly">🇱🇾 ليبيا (ly)</option>
          </select>
        </div>

        <div class="form-group" style="margin-bottom:0; display:flex; flex-direction:column; justify-content:center;">
          <label class="form-label">معادلة عكسية:</label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:12px; color:#cbd5e1; margin-top:6px;">
            <input type="checkbox" id="term-modal-inverse" style="accent-color:#10b981; width:16px; height:16px;">
            <span>حساب عكسي (1/x)</span>
          </label>
        </div>
      </div>

      <!-- EXTRACTION CONDITIONS: MIN & MAX (HIGHLIGHTED) -->
      <div style="background:#070b14; padding:10px; border-radius:8px; border:1px solid #10b981; margin-bottom:10px;">
        <div style="font-size:12px; font-weight:700; color:#34d399; margin-bottom:4px;">
          شروط نطاق الاستخراج (Range Validation)
        </div>
        <div style="font-size:11px; color:#94a3b8; margin-bottom:8px;">
          لن يتم قبول أو مطابقة أي سعر يتم التقاطه من الرسائل إلا إذا كان يقع بين الحدين الأدنى والأعلى (مثال: من 9 إلى 12):
        </div>
        <div style="display:grid; grid-template-columns: repeat(2, 1fr); gap:8px;">
          <div>
            <label class="form-label" style="color:#cbd5e1;">الحد الأدنى المقبول (Min):</label>
            <input type="number" step="0.01" id="term-modal-min" class="form-input font-num" placeholder="مثال: 9.00" style="color:#34d399; font-weight:bold; font-size:15px;">
          </div>
          <div>
            <label class="form-label" style="color:#cbd5e1;">الحد الأقصى المقبول (Max):</label>
            <input type="number" step="0.01" id="term-modal-max" class="form-input font-num" placeholder="مثال: 12.00" style="color:#34d399; font-weight:bold; font-size:15px;">
          </div>
        </div>
      </div>

      <!-- KEYWORDS & REGEX BUILDER -->
      <div class="form-group" style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <label class="form-label" style="margin-bottom:0;">الكلمات الدلالية للتعرف على العملة:</label>
          <button type="button" class="btn btn-secondary btn-sm" onclick="autoGenerateRegexFromKeywords()" style="font-size:10px; padding:2px 6px;">
            ${svgIcon('bolt', 12)} توليد Regex من الكلمات
          </button>
        </div>
        <input type="text" id="term-modal-keywords" class="form-input" placeholder="اكتب كلمات مفصولة بفاصلة، مثال: دولار, الدولار, الخضراء, كاش, USD">
        <div style="font-size:10px; color:#64748b; margin-top:2px;">الكلمات التي يبحث عنها النظام في رسائل تيليجرام وواتساب للتعرف على هذه العملة</div>
      </div>

      <div class="form-group" style="margin-bottom:12px;">
        <label class="form-label">نمط المطابقة المتقدم (Regex Pattern):</label>
        <textarea id="term-modal-regex" class="form-input font-num" rows="3" style="direction:ltr; text-align:left; font-size:11px; line-height:1.4;" placeholder="(?:USD|usd|دولار)[^\\d]{0,40}(\\d{1,2}(?:[\\.,]\\d{1,4})?)"></textarea>
      </div>

      <div style="display:flex; justify-content:flex-end; gap:8px;">
        <button class="btn btn-secondary" onclick="closeTermModal()">إلغاء</button>
        <button class="btn btn-primary" onclick="saveTermModal()">${svgIcon('save', 14)} حفظ في قاعدة البيانات</button>
      </div>
    </div>
  </div>

  <!-- TEST TERM MODAL -->
  <div id="test-term-modal" class="modal-overlay hidden">
    <div class="modal-box modal-box-large">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <div style="font-size:14px; font-weight:700; color:#ffffff; display:flex; align-items:center; gap:6px;">
          ${svgIcon('flask', 15)} اختبار استخراج العملة والشروط
        </div>
        <button class="btn btn-secondary btn-sm" onclick="closeTestTermModal()" aria-label="إغلاق" style="padding:4px 8px;">${svgIcon('x', 14)}</button>
      </div>

      <div style="font-size:12px; color:#94a3b8; margin-bottom:8px;" id="test-term-info">--</div>

      <div class="form-group">
        <label class="form-label">ألصق نص رسالة تجريبية من تيليجرام أو واتساب:</label>
        <textarea id="test-term-text" class="form-input" rows="4" placeholder="مثال: أسعار اليوم كاش طرابلس: دولار أمريكي 9.50 بيع 9.52 شراء"></textarea>
      </div>

      <button class="btn btn-primary btn-sm" onclick="executeTermTest()" style="width:100%; margin-bottom:10px;">
        فحص المطابقة واستخراج السعر
      </button>

      <div id="test-term-result" class="hidden" style="padding:10px; border-radius:8px; font-size:12px; line-height:1.5;"></div>
    </div>
  </div>

  <!-- TOAST NOTIFICATION -->
  <div id="toast" class="toast-box hidden"></div>

  <!-- CLIENT SCRIPTS -->
  <script>
${SCRIPT_CORE}
${SCRIPT_VISITORS}
${SCRIPT_WEB_TOOLS}
${SCRIPT_PASTE_EXTRACT}
${SCRIPT_ACCOUNTS}
${SCRIPT_RATES}
${SCRIPT_RATES_TABLE}
${SCRIPT_TERMS}
  </script>
</body>
</html>`;
}
