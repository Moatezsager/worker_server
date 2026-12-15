export interface LoginHtmlOptions {
  isLocked?: boolean;
  remainingSeconds?: number;
  attemptsLeft?: number;
  clientIp?: string;
  error?: string;
}

export function renderLoginHtml(options: LoginHtmlOptions = {}): string {
  const isLocked = Boolean(options.isLocked);
  const remainingSeconds = Number(options.remainingSeconds || 0);
  const clientIp = escapeHtml(options.clientIp || '');

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#070b14">
  <title>بوابة الوصول المشفرة | LYD Shield v3.0</title>
  <style>
    :root {
      color-scheme: dark;
      --bg-canvas: #070b14;
      --bg-surface: #0f172a;
      --bg-elevated: #162033;
      --border: #1e293b;
      --border-strong: #334155;
      --accent-sky: #38bdf8;
      --accent-emerald: #10b981;
      --accent-danger: #f43f5e;
      --accent-amber: #f59e0b;
      --text-primary: #f8fafc;
      --text-muted: #94a3b8;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-tap-highlight-color: transparent;
    }
    :focus-visible {
      outline: 2px solid var(--accent-sky);
      outline-offset: 2px;
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
      }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Arabic", "Cairo", sans-serif;
      background: radial-gradient(circle at 50% 15%, #111c33 0%, var(--bg-canvas) 75%);
      color: var(--text-primary);
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      overflow-x: hidden;
    }
    .shield-card {
      width: 100%;
      max-width: 432px;
      background: rgba(15, 23, 42, 0.92);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      border: 1px solid rgba(56, 189, 248, 0.22);
      border-radius: 16px;
      padding: 28px 24px;
      box-shadow: 0 24px 48px -12px rgba(0, 0, 0, 0.72), 0 0 32px rgba(56, 189, 248, 0.08);
      position: relative;
    }
    .shield-card::before {
      content: '';
      position: absolute;
      top: -1px;
      left: 18%;
      right: 18%;
      height: 2px;
      background: linear-gradient(90deg, transparent, var(--accent-sky), transparent);
    }
    .icon-wrapper {
      width: 58px;
      height: 58px;
      margin: 0 auto 16px;
      background: radial-gradient(circle, rgba(56, 189, 248, 0.16) 0%, rgba(15, 23, 42, 0.5) 100%);
      border: 1px solid rgba(56, 189, 248, 0.42);
      border-radius: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: var(--accent-sky);
      box-shadow: 0 0 24px rgba(56, 189, 248, 0.18);
    }
    .title {
      text-align: center;
      font-size: 20px;
      font-weight: 800;
      color: var(--text-primary);
      margin-bottom: 6px;
      letter-spacing: -0.3px;
    }
    .subtitle {
      text-align: center;
      font-size: 13px;
      color: var(--text-muted);
      margin-bottom: 14px;
      line-height: 1.55;
    }
    .sec-meta {
      text-align: center;
      font-size: 11px;
      font-weight: 600;
      color: #cbd5e1;
      padding: 8px 10px;
      margin-bottom: 20px;
      border-block: 1px solid var(--border);
      letter-spacing: 0.1px;
    }
    .form-group {
      margin-bottom: 16px;
    }
    .form-label {
      display: block;
      font-size: 12px;
      font-weight: 700;
      color: #e2e8f0;
      margin-bottom: 8px;
    }
    .input-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    .input-field {
      width: 100%;
      background: var(--bg-canvas);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      padding: 12px 14px 12px 44px;
      color: var(--text-primary);
      font-size: 14px;
      min-height: 44px;
      transition: border-color 0.18s ease, box-shadow 0.18s ease;
      letter-spacing: 0.8px;
    }
    .input-field:focus {
      outline: none;
      border-color: var(--accent-sky);
      box-shadow: 0 0 0 3px rgba(56, 189, 248, 0.2);
    }
    .toggle-pass {
      position: absolute;
      left: 6px;
      min-width: 36px;
      min-height: 36px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: transparent;
      border: none;
      border-radius: 6px;
      color: var(--text-muted);
      cursor: pointer;
      transition: color 0.15s ease, background-color 0.15s ease;
    }
    .toggle-pass:hover {
      color: var(--text-primary);
      background: rgba(148, 163, 184, 0.12);
    }
    .btn-login {
      width: 100%;
      min-height: 46px;
      background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%);
      border: 1px solid var(--accent-sky);
      border-radius: 10px;
      padding: 12px 16px;
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
      font-family: inherit;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      transition: background-color 0.18s ease, transform 0.15s ease;
      box-shadow: 0 6px 18px rgba(2, 132, 199, 0.32);
    }
    .btn-login:hover:not(:disabled) {
      background: linear-gradient(135deg, #0369a1 0%, #075985 100%);
      transform: translateY(-1px);
    }
    .btn-login:disabled {
      opacity: 0.5;
      cursor: not-allowed;
      transform: none;
    }
    .alert-box {
      border-radius: 10px;
      padding: 12px 14px;
      margin-bottom: 16px;
      font-size: 12px;
      line-height: 1.55;
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .alert-danger {
      background: rgba(244, 63, 94, 0.14);
      border: 1px solid rgba(244, 63, 94, 0.35);
      color: #fecdd3;
    }
    .alert-warning {
      background: rgba(245, 158, 11, 0.14);
      border: 1px solid rgba(245, 158, 11, 0.35);
      color: #fde68a;
    }
    .footer-note {
      text-align: center;
      font-size: 11px;
      color: #64748b;
      margin-top: 20px;
      line-height: 1.65;
    }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <main class="shield-card">
    <div class="icon-wrapper">${svgIcon('shield', 28)}</div>
    <h1 class="title">بوابة الوصول المشفرة</h1>
    <p class="subtitle">منطقة إدارية مقيدة ومحمية بجدار ناري مشفر ضد الاختراق والتخمين</p>

    <div class="sec-meta">تشفير SHA-256 · حظر IP تلقائي · جلسات HMAC</div>

    <div id="lockout-banner" class="alert-box alert-danger ${isLocked ? '' : 'hidden'}" role="alert">
      <span style="flex-shrink:0; margin-top:1px; color:#fb7185;">${svgIcon('alert', 16)}</span>
      <div>
        <strong>تم حظر عنوان IP مؤقتاً</strong>
        <div style="margin-top: 4px;">تجاوزت الحد الأقصى للمحاولات الخاطئة. يرجى الانتظار <span id="lock-countdown" style="font-weight: 700; font-family: ui-monospace, monospace; font-variant-numeric: tabular-nums;">${remainingSeconds}</span> ثانية.</div>
      </div>
    </div>

    <div id="error-banner" class="alert-box alert-warning hidden" role="alert">
      <span style="flex-shrink:0; margin-top:1px; color:#fbbf24;">${svgIcon('alert', 16)}</span>
      <span id="error-text">كلمة المرور غير صحيحة.</span>
    </div>

    <form id="login-form" onsubmit="handleLogin(event)">
      <div class="form-group">
        <label class="form-label" for="password">كلمة مرور الإدارة الرئيسية (Master Password)</label>
        <div class="input-wrap">
          <input
            type="password"
            id="password"
            class="input-field"
            placeholder="أدخل كلمة المرور المشفرة..."
            autocomplete="current-password"
            required
            ${isLocked ? 'disabled' : ''}
            autofocus
          />
          <button type="button" class="toggle-pass" id="toggle-pass-btn" onclick="togglePassVisibility()" aria-label="إظهار أو إخفاء كلمة المرور" title="إظهار/إخفاء">
            ${svgIcon('eye', 17)}
          </button>
        </div>
      </div>

      <button type="submit" id="btn-submit" class="btn-login" ${isLocked ? 'disabled' : ''}>
        ${svgIcon('lock', 16)}
        <span id="btn-text">دخول آمن للنظام</span>
      </button>
    </form>

    <div class="footer-note">
      يتم تسجيل عنوان الـ IP والبيانات الأمنية لكل طلب لضمان سلامة قاعدة البيانات والخدمة.
      ${clientIp ? `<div style="margin-top: 6px; font-family: ui-monospace, monospace; color: #64748b; direction: ltr;">IP: ${clientIp}</div>` : ''}
    </div>
  </main>

  <script>
    let remainingLockTime = ${remainingSeconds};
    let lockTimer = null;

    if (remainingLockTime > 0) {
      startLockCountdown();
    }

    function togglePassVisibility() {
      const passInput = document.getElementById('password');
      if (!passInput) return;
      passInput.type = passInput.type === 'password' ? 'text' : 'password';
    }

    function startLockCountdown() {
      const banner = document.getElementById('lockout-banner');
      const counter = document.getElementById('lock-countdown');
      const btn = document.getElementById('btn-submit');
      const passInput = document.getElementById('password');

      banner.classList.remove('hidden');
      btn.disabled = true;
      passInput.disabled = true;

      if (lockTimer) clearInterval(lockTimer);

      lockTimer = setInterval(() => {
        remainingLockTime--;
        if (counter) counter.textContent = remainingLockTime;

        if (remainingLockTime <= 0) {
          clearInterval(lockTimer);
          banner.classList.add('hidden');
          btn.disabled = false;
          passInput.disabled = false;
          passInput.focus();
        }
      }, 1000);
    }

    async function handleLogin(e) {
      e.preventDefault();
      const passInput = document.getElementById('password');
      const password = passInput.value.trim();
      const btn = document.getElementById('btn-submit');
      const btnText = document.getElementById('btn-text');
      const errBanner = document.getElementById('error-banner');
      const errText = document.getElementById('error-text');

      if (!password) return;

      btn.disabled = true;
      btnText.textContent = 'جارٍ التحقق المشفر...';
      errBanner.classList.add('hidden');

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });

        const data = await res.json();

        if (res.ok && data.success) {
          btnText.textContent = 'تم التحقق، جارٍ الدخول...';
          localStorage.removeItem('lyd_admin_token'); // legacy cleanup; session lives in the HttpOnly cookie
          setTimeout(() => {
            window.location.reload();
          }, 300);
          return;
        }

        if (data.isLocked) {
          remainingLockTime = data.remainingSeconds || 1800;
          startLockCountdown();
        } else {
          errBanner.classList.remove('hidden');
          const left = data.attemptsLeft !== undefined ? (' (المحاولات المتبقية: ' + data.attemptsLeft + ')') : '';
          errText.textContent = (data.error || 'كلمة المرور غير صحيحة') + left;
          passInput.value = '';
          passInput.focus();
        }
      } catch (err) {
        errBanner.classList.remove('hidden');
        errText.textContent = 'تعذّر الاتصال بخادم الحماية، يرجى المحاولة لاحقاً.';
      } finally {
        if (!remainingLockTime || remainingLockTime <= 0) {
          btn.disabled = false;
          btnText.textContent = 'دخول آمن للنظام';
        }
      }
    }
  </script>
</body>
</html>`;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

const SVG_ICON_PATHS: Record<string, string> = {
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
  dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  antenna: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  inbox: '<polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  megaphone: '<path d="m3 11 18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  logs: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>',
  bank: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
  play: '<polygon points="5 3 19 12 5 21 5 3"/>',
  moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>',
  video: '<polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/>',
  terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  flask: '<path d="M10 2v7.31"/><path d="M14 9.3V1.99"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/>',
};

function svgIcon(name: string, size = 16): string {
  const path = SVG_ICON_PATHS[name] || SVG_ICON_PATHS.bolt;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0; display:inline-block; vertical-align:middle;">${path}</svg>`;
}

export function renderDashboardHtml(initialState?: any): string {
  const NAMES: Record<string, string> = {
    usd: 'الدولار الأمريكي (كاش)',
    eur: 'اليورو الأوروبي',
    gbp: 'الجنيه الإسترليني',
    egp: 'الجنيه المصري',
    tnd: 'الدينار التونسي',
    try: 'الليرة التركية',
    usd_checks: 'دولار الصكوك (طرابلس)',
    usd_tr: 'دولار حوالات تركيا',
    usd_ae: 'دولار حوالات دبي',
    gold: 'ذهب كسر عيار 18',
    gold_scrap_18: 'ذهب كسر 18',
    gold_scrap_21: 'ذهب كسر 21',
    gold_ext_18: 'ذهب خارجي 18',
    gold_ext_21: 'ذهب خارجي 21',
    gold_cast_18: 'سبائك عيار 18',
    gold_cast_21: 'سبائك عيار 21',
    gold_cast_24: 'سبائك عيار 24',
    gold_lira_8g: 'ليرة ذهب (8 جرام)',
    gold_lira_14g: 'ليرة ذهب (14 جرام)',
    gold_mujara_14g: 'مجرية ذهب (14 جرام)',
    silver_cast_1000: 'فضة سبائك 1000',
    silver_scrap: 'فضة كسر (جرام)'
  };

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
    /* ─── DESIGN TOKENS & STANDALONE TERMINAL CSS ─── */
    :root {
      color-scheme: dark;
      --bg-canvas: #070b14;
      --bg-surface: #0f172a;
      --bg-elevated: #162033;
      --border: #1e293b;
      --border-strong: #334155;
      --accent-emerald: #10b981;
      --accent-gold: #f59e0b;
      --accent-sky: #38bdf8;
      --accent-danger: #f43f5e;
      --text-primary: #f8fafc;
      --text-secondary: #cbd5e1;
      --text-muted: #94a3b8;
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-tap-highlight-color: transparent;
    }

    :focus-visible {
      outline: 2px solid var(--accent-sky);
      outline-offset: 2px;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        transition-duration: 0.01ms !important;
        animation-duration: 0.01ms !important;
      }
    }

    .skip-link {
      position: absolute;
      top: -48px;
      right: 12px;
      background: var(--accent-sky);
      color: #020617;
      font-weight: 800;
      font-size: 13px;
      padding: 10px 14px;
      border-radius: 8px;
      z-index: 2000;
      text-decoration: none;
    }
    .skip-link:focus {
      top: 10px;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans Arabic", "Cairo", sans-serif;
      background-color: var(--bg-canvas);
      color: var(--text-primary);
      font-size: 14px;
      line-height: 1.55;
      padding-bottom: 48px;
      overflow-x: hidden;
    }

    .font-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-variant-numeric: tabular-nums;
      direction: ltr;
      unicode-bidi: isolate;
      display: inline-block;
    }

    .container {
      max-width: 960px;
      margin: 0 auto;
      padding: 14px 16px;
    }

    /* ─── FROSTED HEADER BAR ─── */
    .header {
      background: rgba(15, 23, 42, 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border-strong);
      padding: 11px 16px;
      position: sticky;
      top: 0;
      z-index: 100;
      box-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
    }
    .header-content {
      max-width: 960px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
    }
    .brand-title {
      font-size: 15px;
      font-weight: 800;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      gap: 8px;
      letter-spacing: -0.2px;
    }
    .brand-mark {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: var(--accent-emerald);
    }
    .status-badge {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 9999px;
      background: rgba(16, 185, 129, 0.14);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.32);
      display: inline-flex;
      align-items: center;
      gap: 5px;
    }
    .status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      display: inline-block;
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    /* ─── BUTTONS ─── */
    button, .btn {
      font-family: inherit;
      font-size: 13px;
      font-weight: 600;
      padding: 8px 12px;
      border-radius: 8px;
      border: 1px solid transparent;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease, transform 0.12s ease;
      touch-action: manipulation;
    }
    button:active, .btn:active {
      transform: scale(0.98);
    }
    .btn-primary {
      background: #059669;
      color: #ffffff;
      border-color: #10b981;
    }
    .btn-primary:hover:not(:disabled) {
      background: #047857;
    }
    .btn-secondary {
      background: var(--bg-elevated);
      color: var(--text-primary);
      border-color: var(--border-strong);
    }
    .btn-secondary:hover:not(:disabled) {
      background: #1e293b;
      border-color: #475569;
    }
    .btn-danger {
      background: #be123c;
      color: #ffffff;
      border-color: #e11d48;
    }
    .btn-danger:hover:not(:disabled) {
      background: #9f1239;
    }
    .btn-action {
      background: var(--bg-surface);
      color: var(--text-secondary);
      border: 1px solid var(--border-strong);
      padding: 10px 12px;
      font-size: 13px;
      width: 100%;
      text-align: center;
      border-radius: 9px;
      min-height: 42px;
    }
    .btn-action:hover:not(:disabled) {
      background: var(--bg-elevated);
      border-color: var(--accent-sky);
      color: var(--text-primary);
    }
    .btn-sm {
      padding: 6px 10px;
      font-size: 12px;
    }

    /* ─── QUICK STATUS KPI CARDS ─── */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 16px;
    }
    @media (min-width: 640px) {
      .kpi-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
    }
    .kpi-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-top: 2px solid var(--border-strong);
      border-radius: 10px;
      padding: 11px 13px;
      min-width: 0;
    }
    .kpi-card--emerald { border-top-color: var(--accent-emerald); }
    .kpi-card--sky { border-top-color: var(--accent-sky); }
    .kpi-card--gold { border-top-color: var(--accent-gold); }
    .kpi-title {
      font-size: 11px;
      font-weight: 600;
      color: var(--text-muted);
      margin-bottom: 5px;
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .kpi-val {
      font-size: 17px;
      font-weight: 800;
      color: var(--text-primary);
      line-height: 1.25;
      overflow-wrap: anywhere;
    }
    .kpi-sub {
      font-size: 11px;
      color: #64748b;
      margin-top: 4px;
    }

    /* ─── TABS NAVIGATION ─── */
    .tabs-nav {
      display: flex;
      overflow-x: auto;
      gap: 6px;
      padding-bottom: 8px;
      margin-bottom: 16px;
      border-bottom: 1px solid var(--border-strong);
      -webkit-overflow-scrolling: touch;
      scrollbar-width: none;
      -ms-overflow-style: none;
    }
    .tabs-nav::-webkit-scrollbar {
      display: none;
    }
    .tab-item {
      padding: 8px 12px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--text-muted);
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      white-space: nowrap;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .tab-item:hover {
      color: var(--text-primary);
      background: var(--bg-elevated);
      border-color: #475569;
    }
    .tab-item.active {
      background: #059669;
      color: #ffffff;
      border-color: #10b981;
    }
    .tab-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 800;
      line-height: 1;
    }
    .tab-badge-warn {
      background: #e11d48;
      color: #ffffff;
    }
    .tab-badge-info {
      background: #0284c7;
      color: #ffffff;
    }
    @media (max-width: 639px) {
      .btn-sm {
        min-height: 38px;
        padding: 7px 11px;
      }
      .tab-item {
        min-height: 40px;
      }
    }


    /* ─── VISITORS SUB-NAVIGATION (grouped sections) ─── */
    .vis-subnav {
      display: flex; gap: 6px; overflow-x: auto; padding: 8px 2px;
      position: sticky; top: 54px; z-index: 40;
      background: var(--bg-canvas); scrollbar-width: none;
    }
    .vis-subnav::-webkit-scrollbar { display: none; }
    .vis-subnav button {
      flex: 0 0 auto; min-height: 44px; padding: 8px 16px; border-radius: 999px;
      font-size: 13px; font-weight: 700; color: var(--text-muted);
      background: var(--bg-surface); border: 1px solid var(--border-strong);
    }
    .vis-subnav button.active { background: #0284c7; color: #fff; border-color: #38bdf8; }
    .vis-card {
      background: var(--bg-surface); border: 1px solid var(--border-strong);
      border-radius: 12px; padding: 14px; margin-bottom: 14px; min-width: 0;
    }
    .vis-card > .section-kicker { font-size: 14px; margin-bottom: 10px; }
    .vis-card table { display: block; overflow-x: auto; max-width: 100%; }
    .vis-card pre { overflow-x: auto; max-width: 100%; }
    .vis-card img, .vis-card canvas { max-width: 100%; height: auto; }


    /* ─── VISITOR ANALYTICS (live KPIs, trend, breakdowns, visitor cards) ─── */
    .vis-kpi-grid { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 8px; margin-bottom: 12px; }
    @media (min-width: 720px) { .vis-kpi-grid { grid-template-columns: repeat(3, minmax(0,1fr)); } }
    .vis-kpi { border: 1px solid var(--border-strong); border-radius: 12px; padding: 12px; min-width: 0;
      background: linear-gradient(160deg, rgba(56,189,248,.08), rgba(15,23,42,0) 55%); }
    .vis-kpi-label { color: var(--text-muted); font-size: 12px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
    .vis-kpi-value { color: #f1f5f9; font-size: 30px; font-weight: 800; line-height: 1.15; font-variant-numeric: tabular-nums; }
    .vis-kpi-sub { color: #94a3b8; font-size: 11.5px; margin-top: 2px; }
    .vis-kpi-sub .up { color: #6ee7b7; font-weight: 700; }
    .vis-kpi-sub .down { color: #fda4af; font-weight: 700; }
    .vis-live-dot { width: 9px; height: 9px; border-radius: 999px; background: #34d399; flex: 0 0 auto;
      box-shadow: 0 0 0 0 rgba(52,211,153,.55); animation: vis-pulse 2s infinite; }
    @keyframes vis-pulse { 70% { box-shadow: 0 0 0 7px rgba(52,211,153,0); } 100% { box-shadow: 0 0 0 0 rgba(52,211,153,0); } }
    @media (prefers-reduced-motion: reduce) { .vis-live-dot { animation: none; } }
    .vis-period { display: inline-flex; gap: 4px; background: rgba(15,23,42,.6); border: 1px solid var(--border-strong);
      border-radius: 999px; padding: 4px; }
    .vis-period button { min-height: 40px; padding: 6px 14px; border-radius: 999px; border: 0; cursor: pointer;
      background: transparent; color: var(--text-muted); font-size: 12.5px; font-weight: 700; touch-action: manipulation; }
    .vis-period button.active { background: #0284c7; color: #fff; }
    .vis-period button:focus-visible, .vis-subnav button:focus-visible { outline: 2px solid #38bdf8; outline-offset: 2px; }
    .vis-trend-wrap { overflow-x: auto; padding-bottom: 4px; }
    .vis-trend { display: flex; align-items: flex-end; justify-content: center; gap: 6px; height: 132px; min-width: 100%; padding-top: 18px; }
    .vis-trend-day { flex: 1 0 26px; max-width: 84px; display: flex; flex-direction: column; align-items: center; gap: 4px; height: 100%; justify-content: flex-end; }
    .vis-trend-bars { display: flex; align-items: flex-end; gap: 2px; height: 96px; }
    .vis-trend-bar { width: 9px; border-radius: 4px 4px 0 0; min-height: 2px; }
    .vis-trend-bar.views { background: #38bdf8; }
    .vis-trend-bar.visitors { background: #f59e0b; }
    .vis-trend-label { color: #94a3b8; font-size: 10px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .vis-legend { display: flex; gap: 14px; flex-wrap: wrap; color: #94a3b8; font-size: 11.5px; margin: 6px 0 2px; }
    .vis-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-inline-end: 5px; }
    .vis-break-grid { display: grid; grid-template-columns: 1fr; gap: 14px; margin-top: 14px; }
    @media (min-width: 720px) { .vis-break-grid { grid-template-columns: 1fr 1fr; } }
    .vis-break h4 { color: #e2e8f0; font-size: 13px; margin: 0 0 8px; }
    .vis-break-row { margin-bottom: 8px; }
    .vis-break-head { display: flex; justify-content: space-between; gap: 8px; font-size: 12.5px; color: #cbd5e1; }
    .vis-break-head span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .vis-break-head strong { font-variant-numeric: tabular-nums; color: #f1f5f9; flex: 0 0 auto; }
    .vis-break-track { height: 7px; border-radius: 999px; background: rgba(148,163,184,.16); margin-top: 4px; overflow: hidden; }
    .vis-break-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #0284c7, #38bdf8); }
    .vis-warn { color: #fbbf24; font-size: 12px; margin-top: 8px; }
    .vis-sys-strip { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 12px; }
    .vis-sys-strip span { border: 1px solid var(--border-strong); border-radius: 999px; padding: 4px 10px;
      font-size: 11.5px; color: #cbd5e1; font-variant-numeric: tabular-nums; }
    .vis-controls { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 10px; }
    .vis-controls .form-input { flex: 1 1 150px; min-width: 0; }
    .vis-visitor { border: 1px solid var(--border-strong); border-radius: 12px; padding: 11px 12px; margin-bottom: 8px; }
    .vis-visitor-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
    .vis-visitor-name { color: #f1f5f9; font-weight: 800; font-size: 14px; overflow-wrap: anywhere; }
    .vis-visitor-meta { color: #94a3b8; font-size: 12px; margin-top: 3px; line-height: 1.7; overflow-wrap: anywhere; }
    .vis-status { flex: 0 0 auto; font-size: 11px; font-weight: 800; border-radius: 999px; padding: 4px 10px; }
    .vis-status.on { background: rgba(52,211,153,.14); color: #6ee7b7; border: 1px solid rgba(52,211,153,.4); }
    .vis-status.off { background: rgba(148,163,184,.1); color: #94a3b8; border: 1px solid var(--border-strong); }
    .vis-visitor details { margin-top: 8px; }
    .vis-visitor summary { cursor: pointer; color: #38bdf8; font-size: 12.5px; font-weight: 700; min-height: 32px; }
    .vis-visitor dl { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; margin: 8px 0 0; font-size: 12px; }
    .vis-visitor dt { color: #94a3b8; } .vis-visitor dd { color: #e2e8f0; margin: 0; overflow-wrap: anywhere; }
    .vis-empty { color: #64748b; font-size: 12.5px; padding: 10px 2px; }

    /* ─── MOBILE (phones 360-430px) ─── */
    @media (max-width: 639px) {
      .container { padding: 10px 10px 24px; }
      .header { padding: 9px 10px; }
      .brand-title { font-size: 13.5px; }
      .tabs-nav { position: sticky; top: 0; z-index: 50; background: var(--bg-canvas); padding-top: 6px; margin: 0 -2px 10px; }
      .tab-item { min-height: 44px; padding: 9px 14px; font-size: 13px; flex: 0 0 auto; }
      button, .btn, .btn-sm, .btn-action { min-height: 44px; }
      .btn-sm { padding: 9px 14px; font-size: 13px; }
      input, select, textarea, .form-input { font-size: 16px !important; min-height: 44px; }
      textarea.form-input { min-height: 88px; }
      .form-group { margin-bottom: 12px; }
      .section-card, .vis-card { padding: 12px 10px; border-radius: 12px; }
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
      .pipeline-strip { grid-template-columns: 1fr 1fr; }
      table { max-width: 100%; }
      .manual-table-wrapper, .table-wrapper { overflow-x: auto; -webkit-overflow-scrolling: touch; }
      img, canvas, video { max-width: 100%; height: auto; }
      pre { overflow-x: auto; max-width: 100%; }
      .vis-subnav { top: 50px; }
      .vis-card select.form-input, .vis-card input.form-input { max-width: 100% !important; flex: 1 1 140px; }
    }

    .pipeline-strip {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 12px;
      padding: 14px;
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      margin-bottom: 14px;
    }
    .pipeline-strip dt { font-size: 12px; font-weight: 600; color: var(--text-muted); margin-bottom: 4px; }
    .pipeline-strip dd { margin: 0; color: var(--text-secondary); font-size: 12.5px; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
    .rejected-row { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding:12px 0; border-bottom:1px solid var(--border-strong); }
    .rejected-row button { min-height:44px; }
    .rejected-row > div { min-width:0; flex:1 1 200px; overflow-wrap:anywhere; }

    /* ─── DEDICATED MANUAL EDITABLE TABLE ─── */
    .manual-table-wrapper {
      width: 100%;
      overflow-x: auto;
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      background: var(--bg-surface);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.3);
    }
    .manual-table {
      width: 100%;
      border-collapse: collapse;
      text-align: right;
      font-size: 13px;
    }
    .manual-table th {
      background: var(--bg-elevated);
      color: var(--text-muted);
      font-weight: 700;
      font-size: 12px;
      padding: 12px 14px;
      border-bottom: 1px solid var(--border-strong);
      white-space: nowrap;
    }
    .manual-table td {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }
    .manual-table tr:hover {
      background: rgba(30, 41, 59, 0.45);
    }
    .manual-table tr.manual-row-selected {
      background: rgba(16, 185, 129, 0.06);
    }
    .manual-table-input {
      background: var(--bg-canvas);
      border: 1px solid var(--accent-sky);
      border-radius: 6px;
      color: #ffffff;
      font-weight: 700;
      font-size: 15px;
      padding: 7px 12px;
      width: 136px;
      max-width: 100%;
      text-align: center;
      transition: border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease;
    }
    .manual-table-input:focus {
      outline: none;
      border-color: var(--accent-emerald);
      box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.25);
      background: var(--bg-surface);
    }

    /* ─── RATES CARDS ─── */
    .rates-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 9px;
      margin-bottom: 16px;
    }
    @media (min-width: 640px) {
      .rates-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .rate-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-right: 3px solid var(--accent-emerald);
      border-radius: 10px;
      padding: 11px 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 6px;
      position: relative;
      min-width: 0;
    }
    .rate-card.gold { border-right-color: var(--accent-gold); }
    .rate-card.cbl { border-right-color: var(--accent-sky); }
    .rate-card:active {
      border-color: var(--accent-emerald);
    }
    .rate-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .rate-name {
      font-size: 12px;
      font-weight: 700;
      color: var(--text-primary);
      overflow-wrap: anywhere;
    }
    .rate-code {
      font-size: 10px;
      color: var(--text-muted);
      font-family: ui-monospace, monospace;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .rate-price {
      font-size: 18px;
      font-weight: 800;
      color: #34d399;
    }
    .rate-unit {
      font-size: 11px;
      font-weight: 500;
      color: var(--text-muted);
    }
    .rate-card.gold .rate-price {
      color: #fbbf24;
    }
    .rate-btn-edit {
      font-size: 11.5px;
      padding: 6px 8px;
      background: var(--bg-elevated);
      color: var(--text-secondary);
      border-radius: 7px;
      border: 1px solid var(--border-strong);
      width: 100%;
      text-align: center;
      margin-top: 2px;
      cursor: pointer;
    }
    .rate-btn-edit:hover {
      background: #1e293b;
      color: var(--text-primary);
      border-color: #475569;
    }

    /* ─── ACCOUNTS & TOGGLES CARDS ─── */
    .section-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 12px;
      padding: 15px;
      margin-bottom: 14px;
    }
    .paste-extract-card { border: 1px solid rgba(56,189,248,.45); background: linear-gradient(160deg, rgba(2,132,199,.14), var(--bg-surface) 55%); }
    .paste-extract-text { width: 100%; min-height: 168px; font-size: 16px; line-height: 1.9; resize: vertical; }
    .paste-extract-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 12px; }
    .paste-extract-actions .btn { min-height: 44px; font-size: 14px; font-weight: 700; padding: 10px 18px; }
    .paste-row { display: grid; grid-template-columns: minmax(130px,1.4fr) 1fr 1fr auto; gap: 10px; align-items: center; padding: 10px 4px; border-bottom: 1px solid #1e293b; }
    .paste-row label { display: flex; align-items: center; gap: 8px; color: #f1f5f9; font-size: 14px; font-weight: 700; min-height: 44px; cursor: pointer; }
    .paste-row input[type="checkbox"] { width: 20px; height: 20px; accent-color: #10b981; flex: none; }
    .paste-current { color: #94a3b8; font-size: 13px; text-align: center; }
    .paste-current strong { display: block; color: #cbd5e1; font-size: 15px; }
    .paste-row input[type="number"] { font-size: 16px; min-height: 44px; text-align: center; width: 100%; }
    .paste-diff { font-size: 12.5px; font-weight: 700; min-width: 74px; text-align: center; padding: 6px 8px; border-radius: 999px; background: #1e293b; color: #94a3b8; }
    .paste-diff.up { color: #6ee7b7; background: rgba(16,185,129,.14); }
    .paste-diff.down { color: #fda4af; background: rgba(244,63,94,.13); }
    .paste-note { border-radius: 10px; padding: 10px 12px; font-size: 13px; line-height: 1.7; margin-top: 10px; }
    .paste-note.warn { color: #fcd34d; background: rgba(245,158,11,.12); border: 1px solid rgba(245,158,11,.35); }
    .paste-note.err { color: #fda4af; background: rgba(244,63,94,.1); border: 1px solid rgba(244,63,94,.35); }
    .paste-note.ok { color: #6ee7b7; background: rgba(16,185,129,.12); border: 1px solid rgba(16,185,129,.35); }
    @media (max-width: 560px) {
      .paste-row { grid-template-columns: 1fr 1fr; }
      .paste-row label { grid-column: 1 / -1; min-height: 32px; }
      .paste-extract-actions .btn { flex: 1 1 140px; justify-content: center; }
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
      gap: 8px;
      flex-wrap: wrap;
    }
    .section-title {
      font-size: 14px;
      font-weight: 700;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      gap: 7px;
    }

    .form-group {
      margin-bottom: 10px;
    }
    .form-label {
      display: block;
      font-size: 11.5px;
      color: var(--text-muted);
      margin-bottom: 4px;
    }
    .form-input {
      width: 100%;
      background: var(--bg-canvas);
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      color: var(--text-primary);
      padding: 8px 10px;
      font-size: 13px;
      font-family: inherit;
      transition: border-color 0.15s ease;
    }
    select.form-input {
      background-color: var(--bg-canvas);
      color: var(--text-primary);
    }
    .form-input:focus {
      outline: none;
      border-color: var(--accent-emerald);
    }

    /* Toggle Switch */
    .toggle-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 0;
      border-bottom: 1px solid rgba(51, 65, 85, 0.45);
      gap: 12px;
    }
    .toggle-row:last-child {
      border-bottom: none;
    }
    .toggle-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--text-primary);
    }
    .toggle-desc {
      font-size: 11px;
      color: var(--text-muted);
    }
    .switch {
      position: relative;
      display: inline-block;
      width: 44px;
      height: 24px;
      flex-shrink: 0;
    }
    .switch input {
      opacity: 0;
      width: 0;
      height: 0;
    }
    .slider {
      position: absolute;
      cursor: pointer;
      inset: 0;
      background-color: #334155;
      transition: background-color 0.2s ease;
      border-radius: 24px;
    }
    .slider:before {
      position: absolute;
      content: "";
      height: 18px;
      width: 18px;
      left: 3px;
      bottom: 3px;
      background-color: #ffffff;
      transition: transform 0.2s ease;
      border-radius: 50%;
    }
    input:checked + .slider {
      background-color: var(--accent-emerald);
    }
    input:checked + .slider:before {
      transform: translateX(20px);
    }

    /* ─── INGESTED FEED & LOGS PERF ─── */
    .feed-item {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 10px;
      padding: 11px 13px;
      margin-bottom: 8px;
      content-visibility: auto;
      contain-intrinsic-size: 0 96px;
    }
    #logs-feed article {
      content-visibility: auto;
      contain-intrinsic-size: 0 72px;
    }
    .extracted-pill {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(16, 185, 129, 0.16);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.35);
    }

    /* ─── MODAL & TOAST ─── */
    .modal-overlay {
      position: fixed;
      inset: 0;
      background: rgba(4, 7, 15, 0.8);
      backdrop-filter: blur(4px);
      -webkit-backdrop-filter: blur(4px);
      overscroll-behavior: contain;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      z-index: 999;
    }
    .modal-box {
      background: var(--bg-surface);
      border: 1px solid #475569;
      border-radius: 12px;
      max-width: 380px;
      width: 100%;
      padding: 16px;
      box-shadow: 0 24px 36px -8px rgba(0,0,0,0.65);
    }
    .modal-input {
      width: 100%;
      background: var(--bg-canvas);
      border: 1px solid #475569;
      border-radius: 8px;
      color: #34d399;
      font-size: 20px;
      font-weight: 700;
      padding: 8px 12px;
      font-family: ui-monospace, monospace;
      margin: 8px 0 14px 0;
    }
    .toast-box {
      position: fixed;
      bottom: 16px;
      left: 16px;
      right: 16px;
      max-width: 380px;
      margin: 0 auto;
      background: var(--bg-surface);
      border: 1px solid var(--accent-emerald);
      color: var(--text-primary);
      padding: 11px 14px;
      border-radius: 10px;
      box-shadow: 0 12px 24px -4px rgba(0,0,0,0.6);
      font-size: 12.5px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 1000;
    }

    /* ─── TERMS & CURRENCY SETTINGS ─── */
    .terms-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
      margin-bottom: 16px;
    }
    @media (min-width: 640px) {
      .terms-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (min-width: 1024px) {
      .terms-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
    }
    .term-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 12px;
      padding: 12px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 10px;
      transition: border-color 0.2s ease;
    }
    .term-card:hover {
      border-color: var(--accent-sky);
    }
    .term-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    .term-title {
      font-size: 13px;
      font-weight: 700;
      color: var(--text-primary);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .term-badge {
      font-size: 10px;
      font-family: ui-monospace, monospace;
      padding: 2px 6px;
      border-radius: 4px;
      background: var(--bg-canvas);
      color: var(--accent-sky);
      border: 1px solid var(--border-strong);
    }
    .term-range-badge {
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #34d399;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 8px;
      border-radius: 6px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .term-regex-box {
      font-family: ui-monospace, monospace;
      font-size: 10px;
      color: var(--text-muted);
      background: var(--bg-canvas);
      padding: 6px 8px;
      border-radius: 6px;
      border: 1px solid var(--border-strong);
      max-height: 48px;
      overflow-y: auto;
      word-break: break-all;
      direction: ltr;
      text-align: left;
    }
    .modal-box-large {
      max-width: 520px !important;
    }

    .quick-actions-3 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 160px), 1fr));
      gap: 8px;
      margin-bottom: 8px;
    }
    .quick-actions-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
      gap: 8px;
      margin-bottom: 16px;
    }
    .section-kicker {
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .hidden { display: none !important; }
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
      <p style="color:#cbd5e1; font-size:13px;">الحصاد الأسبوعي: السبت 00:05 بتوقيت طرابلس. صورة عالية الدقة وملخص بلا روابط على فيسبوك وتيليجرام، مستقل عن تفعيل وحدود نشر الأسعار وساعات الهدوء.</p>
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
              <input type="text" id="tg-post-channel-input" class="form-input" value="${escapeHtml(initialState?.accounts?.telegram?.channel || 'lydollar')}">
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
          <div class="section-kicker" style="color:#38bdf8; margin:0;">الزوار الآن ونمو الزيارات</div>
          <div class="vis-period" role="group" aria-label="فترة التحليلات">
            <button type="button" id="vis-days-1" onclick="setVisitorDays(1)">اليوم</button>
            <button type="button" id="vis-days-7" class="active" onclick="setVisitorDays(7)">7 أيام</button>
            <button type="button" id="vis-days-30" onclick="setVisitorDays(30)">30 يوماً</button>
          </div>
        </div>
        <div class="vis-kpi-grid">
          <div class="vis-kpi"><div class="vis-kpi-label"><span class="vis-live-dot" aria-hidden="true"></span>متصلون الآن</div>
            <div class="vis-kpi-value" id="kpi-online">—</div><div class="vis-kpi-sub" id="kpi-online-sub">يتحدث كل 30 ثانية</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">تثبيت التطبيق اليوم</div>
            <div class="vis-kpi-value" id="kpi-installs">—</div><div class="vis-kpi-sub" id="kpi-installs-sub">إجمالي التثبيتات: —</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">مشاهدات الصفحات</div>
            <div class="vis-kpi-value" id="kpi-views">—</div><div class="vis-kpi-sub" id="kpi-views-sub">جارٍ التحميل…</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">زوار فريدون</div>
            <div class="vis-kpi-value" id="kpi-visitors">—</div><div class="vis-kpi-sub" id="kpi-visitors-sub">جارٍ التحميل…</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">الجلسات</div>
            <div class="vis-kpi-value" id="kpi-sessions">—</div><div class="vis-kpi-sub">تتجدد بعد 30 دقيقة خمول</div></div>
          <div class="vis-kpi"><div class="vis-kpi-label">زوار عائدون</div>
            <div class="vis-kpi-value" id="kpi-returning">—</div><div class="vis-kpi-sub">ظهروا في أكثر من جلسة</div></div>
        </div>
        <div id="visitors-analytics-warn" aria-live="polite"></div>
        <h4 style="color:#e2e8f0; font-size:13px; margin:12px 0 2px;">الحركة اليومية</h4>
        <div class="vis-legend"><span><i style="background:#38bdf8;"></i>المشاهدات</span><span><i style="background:#f59e0b;"></i>الزوار الفريدون</span></div>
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
        <p style="color:#94a3b8; font-size:11.5px; margin:6px 0 10px;">الموقع تقدير من عنوان الشبكة لا GPS، والجهاز كما يبلّغ عنه المتصفح. السجل مؤقت لأحدث 200 جهاز ويُفقد عند إعادة تشغيل موقع الزوار.</p>
        <div id="visitors-tracking-warn" aria-live="polite"></div>
        <div class="vis-controls">
          <input type="search" id="vis-search" class="form-input" placeholder="ابحث بالمدينة أو الجهاز أو المتصفح…" aria-label="بحث في الزوار" oninput="renderVisitorTracking()">
          <select id="vis-status-filter" class="form-input" aria-label="حالة الاتصال" onchange="renderVisitorTracking()">
            <option value="all">كل الاتصالات</option><option value="online">متصلون الآن</option><option value="offline">غير متصلين</option>
          </select>
          <select id="vis-sort" class="form-input" aria-label="ترتيب الزوار" onchange="renderVisitorTracking()">
            <option value="smart">المتصلون أولاً</option><option value="recent">الأحدث نشاطاً</option><option value="visits">الأكثر اتصالاً</option>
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
      <button class="btn btn-secondary btn-sm" onclick="loadWeeklyHarvest()" style="margin-bottom:8px;">تحديث بيانات الحصاد</button>
      <div id="visitors-harvest" style="margin-bottom:8px;"><div style="color:#64748b; font-size:12px;">جاري التحميل…</div></div>
      <div class="form-group">
        <label class="form-label" for="harvest-caption">نص النشرة المرافق للصورة (حتى 1024 حرفاً)</label>
        <textarea id="harvest-caption" class="form-input" maxlength="1024" rows="4"></textarea>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
        <select id="harvest-destination" class="form-input" style="max-width:220px;">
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
      <div style="font-size:11.5px; color:#94a3b8; margin-bottom:8px;">الحالة أدناه كما يعيدها موقع الزوار (حالة محلية قديمة)، وليست حالة مهمة Worker الحية. مهمة Worker تعمل 09:00–11:00 بتوقيت طرابلس وتحفظ مرة واحدة يومياً، ومفتاحها وأزرارها في تبويبي المهام والأسعار.</div>
      <div id="visitors-cbl" style="font-size:12.5px; color:#cbd5e1; margin-bottom:8px;">جاري التحميل…</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:18px;">
        <button class="btn btn-secondary btn-sm" onclick="loadCblStatus()">تحديث الحالة</button>
        <button class="btn btn-secondary btn-sm" id="cbl-toggle-btn" onclick="toggleCbl()">تفعيل/إيقاف في موقع الزوار</button>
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
            <p style="font-size:12px; color:#cbd5e1; line-height:1.8;">النشرة الرسمية صباح الأحد إلى الخميس مع تيليجرام. بقية المواعيد تنشر صورة حركة الكاش والصكوك واليورو وملخص العملات والمعادن التي ثبت تغيرها اليوم فقط؛ الأسعار القديمة أو مجهولة التاريخ لا تظهر. الروابط في أول تعليق، ولا نكرر الأسعار دون تغيير. الحصاد الأسبوعي منفصل: السبت 00:05 بتوقيت طرابلس، دون روابط أو انتظار هذه المواعيد.</p>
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
              <input type="number" id="setting-broadcast-interval" class="form-input font-num" min="1" max="180" placeholder="20">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">الحد الأدنى للانتظار بين منشورين متتاليين للقناة</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">فارق التغير الأدنى للعملات (د.ل):</label>
              <input type="number" id="setting-price-threshold" class="form-input font-num" step="0.005" min="0.001" placeholder="0.015">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">استبعاد تغيرات القرش الهامشية لحين تراكم الفارق</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">نافذة تجميع التحديثات في الطابور (بالثواني):</label>
              <input type="number" id="setting-agg-window" class="form-input font-num" min="10" max="300" placeholder="45">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">زمن انتظار وصول باقي العملات قبل دمجها</div>
            </div>

            <div class="form-group" style="margin-bottom:0;">
              <label class="form-label" style="font-size:11px;">الحد الأقصى للمنشورات في الساعة:</label>
              <input type="number" id="setting-hourly-cap" class="form-input font-num" min="1" max="20" placeholder="4">
              <div style="font-size:10px; color:#64748b; margin-top:2px;">سقف المنشورات التلقائية لكل ساعة حماية للقناة</div>
            </div>
          </div>

          <!-- QUIET HOURS CONFIGURATION -->
          <div style="margin-top:12px; margin-bottom:12px; padding:10px 12px; background:#070b14; border:1px solid #334155; border-radius:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
              <label style="font-size:12px; color:#fbbf24; font-weight:700; display:flex; align-items:center; gap:6px; cursor:pointer;">
                <input type="checkbox" id="setting-quiet-hours-enabled">
                ${svgIcon('moon', 14)}
                <span>تفعيل ساعات الصمت الليلي (كتم النشر التلقائي أثناء نوم المتابعين)</span>
              </label>
              <span style="font-size:10px; color:#94a3b8;">توقيت ليبيا (UTC+2)</span>
            </div>

            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap:10px;">
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:11px;">بداية الصمت الليلي:</label>
                <input type="time" id="setting-quiet-hours-start" class="form-input font-num" value="01:00">
                <div style="font-size:10px; color:#64748b; margin-top:2px;">بدء حظر إرسال الإشعارات التلقائية للمتابعين</div>
              </div>
              <div class="form-group" style="margin-bottom:0;">
                <label class="form-label" style="font-size:11px;">انتهاء الصمت الليلي (استئناف النشر):</label>
                <input type="time" id="setting-quiet-hours-end" class="form-input font-num" value="08:30">
                <div style="font-size:10px; color:#64748b; margin-top:2px;">موعد استئناف النشر وإرسال النشرة الصباحية المجمعة</div>
              </div>
            </div>
            <div style="font-size:10px; color:#94a3b8; margin-top:6px;">يتم الاحتفاظ بالتحديثات في الطابور ونشرها صباحاً دون إزعاج. النشر اليدوي عبر "نشر الطابور فوراً" متاح في أي وقت.</div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <label style="font-size:12px; color:#38bdf8; display:flex; align-items:center; gap:6px; cursor:pointer;">
              <input type="checkbox" id="setting-smart-consolidated" checked>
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
    function escapeHtml(value) {
      const span = document.createElement('span');
      span.textContent = String(value ?? '');
      return span.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function jsArg(value) { return escapeHtml(JSON.stringify(String(value))); }
    const UI_SVG_PATHS = {
      check: '<polyline points="20 6 9 17 4 12"/>',
      alert: '<path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
      clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
      moon: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
      send: '<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>',
      chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
      megaphone: '<path d="m3 11 18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
      edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
      trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
      flask: '<path d="M10 2v7.31"/><path d="M14 9.3V1.99"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.52 16h12.96"/>',
      plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
      save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>',
      coins: '<circle cx="8" cy="8" r="6"/><path d="M18.09 10.37A6 6 0 1 1 10.34 18"/><path d="M7 6h1v4"/>',
      dollar: '<line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
      x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>'
    };
    function uiIcon(name, size) {
      const s = size || 14;
      const p = UI_SVG_PATHS[name] || UI_SVG_PATHS.check;
      return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0; display:inline-block; vertical-align:middle;">' + p + '</svg>';
    }
    // ─── AUTHENTICATED FETCH & SESSION INTERCEPTOR ───
    const originalFetch = window.fetch;
    window.fetch = async function(url, options = {}) {
      const res = await originalFetch(url, options);

      // Handle session timeout / unauthorized
      if (res.status === 401 && String(url).includes('/api/dashboard/')) {
        stopPolling();
        stopFastWaPoll();
        localStorage.removeItem('lyd_admin_token');
        showToast('انتهت صلاحية الجلسة، جارٍ التحويل لشاشة الدخول...', true);
        setTimeout(() => {
          window.location.reload();
        }, 1200);
      }

      return res;
    };

    async function logoutAdmin() {
      if (!confirm('هل أنت متأكد من رغبتك في تسجيل الخروج وإنهاء الجلسة الآمنة؟')) return;
      try {
        await originalFetch('/api/auth/logout', { method: 'POST' });
      } catch (e) {}
      localStorage.removeItem('lyd_admin_token');
      document.cookie = 'lyd_admin_token=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT';
      window.location.reload();
    }

    // Stats poll every 10s; startPolling/stopPolling already pause it while
    // the page is hidden and fetch immediately when it becomes visible.
    let pollInterval = 10000;
    let pollTimer = null;
    let currentRates = null;
    let lastWaStatus = 'disconnected';
    let toastTimer = null;

    const NAMES = {
      usd: 'الدولار الأمريكي (كاش)',
      eur: 'اليورو الأوروبي',
      gbp: 'الجنيه الإسترليني',
      egp: 'الجنيه المصري',
      tnd: 'الدينار التونسي',
      try: 'الليرة التركية',
      usd_checks: 'دولار الصكوك (طرابلس)',
      usd_tr: 'دولار حوالات تركيا',
      usd_ae: 'دولار حوالات دبي',
      gold: 'ذهب كسر عيار 18',
      gold_scrap_18: 'ذهب كسر 18',
      gold_scrap_21: 'ذهب كسر 21',
      gold_ext_18: 'ذهب خارجي 18',
      gold_ext_21: 'ذهب خارجي 21',
      gold_cast_18: 'سبائك عيار 18',
      gold_cast_21: 'سبائك عيار 21',
      gold_cast_24: 'سبائك عيار 24',
      gold_lira_8g: 'ليرة ذهب (8غ)',
      gold_lira_14g: 'ليرة ذهب (14غ)',
      gold_mujara_14g: 'مجرية ذهب (14غ)',
      silver_cast_1000: 'فضة سبائك 1000',
      silver_scrap: 'فضة كسر (جرام)'
    };

    // ─── Visitors tab: Web data through /api/dashboard/web/* proxy ───
    let visitorsLoaded = false;
    async function webAdminFetch(path, options) {
      const res = await fetch('/api/dashboard/web/' + path, Object.assign({ cache: 'no-store' }, options || {}));
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && (data.error || data.message)) || 'تعذر الوصول إلى موقع الزوار حالياً.');
      return data;
    }
    function visitorsError(message) {
      const box = document.getElementById('visitors-error');
      box.textContent = message || '';
      box.classList.toggle('hidden', !message);
    }
    async function loadVisitorsTab(force) {
      if (visitorsLoaded && !force) return;
      visitorsLoaded = true;
      visitorsError('');
      const results = await Promise.allSettled([loadVisitorMessages(), loadVisitorAnalytics(), loadVisitorTracking(), loadVisitorPush(), loadVisitorBroadcast(), loadVisitorRecords(), loadVisitorChanges(), loadVisitorErrorLogs(), loadWeeklyHarvest(), loadBotStatus(), loadApiStats(), loadWebOverview(), loadCblStatus(), loadWebReport(), loadLiveFeed()]);
      const failed = results.find(r => r.status === 'rejected');
      if (failed) visitorsError(failed.reason && failed.reason.message ? failed.reason.message : 'تعذر جلب بعض بيانات الزوار.');
      startVisitorLiveTimer();
    }
    let visitorLiveTimer = null;
    function visitorsGroupVisible() {
      const tab = document.getElementById('tab-content-visitors');
      const group = document.getElementById('vis-group-visitors');
      return tab && group && !tab.classList.contains('hidden') && !group.classList.contains('hidden') && document.visibilityState === 'visible';
    }
    function startVisitorLiveTimer() {
      if (visitorLiveTimer) return;
      visitorLiveTimer = setInterval(() => { if (visitorsGroupVisible()) refreshVisitorLive(false); }, 30000);
    }
    async function refreshVisitorLive(manual) {
      const results = await Promise.allSettled([loadWebOverview(), loadVisitorTracking()]);
      if (manual && results.some(r => r.status === 'rejected')) showToast('تعذر تحديث بعض مؤشرات الزوار.', true);
      if (manual && results.every(r => r.status === 'fulfilled')) showToast('حُدّثت مؤشرات الزوار.');
    }
    async function loadVisitorMessages() {
      const box = document.getElementById('visitors-messages');
      const messages = await webAdminFetch('messages?limit=50');
      if (!Array.isArray(messages) || !messages.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا رسائل زوار بعد.</div>'; return; }
      const statusLabels = { new: 'جديدة', read: 'مقروءة', replied: 'تم الرد' };
      box.innerHTML = messages.map(m =>
        '<div style="border:1px solid #1e293b; border-radius:8px; padding:10px; margin-bottom:8px; font-size:12.5px;">' +
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><strong style="color:#e2e8f0;">' + escapeHtml(m.name || 'زائر') + '</strong>' +
        '<span style="color:#94a3b8;">' + escapeHtml(m.created_at || '') + ' · ' + escapeHtml(statusLabels[m.status] || m.status || '') + '</span></div>' +
        '<div style="color:#94a3b8; margin:4px 0;">' + escapeHtml([m.email, m.phone].filter(Boolean).join(' · ')) + '</div>' +
        '<div style="color:#cbd5e1; white-space:pre-wrap; word-break:break-word;">' + escapeHtml(m.message || '') + '</div>' +
        '<div style="display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;">' +
        ['read', 'replied'].map(s => '<button class="btn btn-secondary btn-sm" onclick="setVisitorMessageStatus(' + Number(m.id) + ',' + jsArg(s) + ')">' + statusLabels[s] + '</button>').join('') +
        '<button class="btn btn-secondary btn-sm" onclick="deleteVisitorMessage(' + Number(m.id) + ')">حذف</button></div></div>'
      ).join('');
    }
    async function setVisitorMessageStatus(id, status) {
      try {
        await webAdminFetch('messages/' + id + '/status', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
        await loadVisitorMessages();
      } catch (e) { showToast(e.message, true); }
    }
    async function deleteVisitorMessage(id) {
      if (!confirm('حذف هذه الرسالة نهائياً؟')) return;
      try {
        await webAdminFetch('messages/' + id, { method: 'DELETE' });
        await loadVisitorMessages();
      } catch (e) { showToast(e.message, true); }
    }
    let visitorDays = 7;
    const visNum = value => Number.isFinite(Number(value)) ? Number(value).toLocaleString('ar-LY') : '—';
    const visGrowth = value => value == null || !Number.isFinite(Number(value))
      ? 'المقارنة غير متاحة'
      : '<span class="' + (Number(value) >= 0 ? 'up' : 'down') + '">' + (Number(value) > 0 ? '+' : '') + visNum(value) + '%</span> عن الفترة السابقة';
    function setVisitorDays(days) {
      visitorDays = days;
      [1, 7, 30].forEach(d => document.getElementById('vis-days-' + d).classList.toggle('active', d === days));
      loadVisitorAnalytics().catch(e => visitorsError(e.message));
    }
    function visBreakdown(title, values, names) {
      const entries = Object.entries(values || {}).filter(([, v]) => Number(v) > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
      const total = entries.reduce((sum, [, v]) => sum + Number(v), 0);
      if (!entries.length) return '<div class="vis-break"><h4>' + title + '</h4><div class="vis-empty">لا بيانات مسجلة بعد.</div></div>';
      return '<div class="vis-break"><h4>' + title + '</h4>' + entries.map(([name, count]) => {
        const pct = total ? Math.round(Number(count) / total * 100) : 0;
        const label = (names && names[name]) || name;
        return '<div class="vis-break-row"><div class="vis-break-head"><span dir="auto" title="' + escapeHtml(label) + '">' + escapeHtml(label) +
          '</span><strong>' + visNum(count) + ' · ' + visNum(pct) + '%</strong></div>' +
          '<div class="vis-break-track" role="img" aria-label="' + escapeHtml(label) + ' ' + pct + '%">' +
          '<div class="vis-break-fill" style="width:' + pct + '%"></div></div></div>';
      }).join('') + '</div>';
    }
    async function loadVisitorAnalytics() {
      const data = await webAdminFetch('analytics?days=' + visitorDays);
      const s = (data && data.summary) || {};
      const set = (id, value) => { document.getElementById(id).textContent = value; };
      set('kpi-views', visNum(s.totalPageviews));
      set('kpi-visitors', visNum(s.totalVisitors));
      set('kpi-sessions', visNum(s.sessions));
      set('kpi-returning', visNum(s.returningVisitors));
      document.getElementById('kpi-views-sub').innerHTML = visGrowth(s.pageviewGrowth);
      document.getElementById('kpi-visitors-sub').innerHTML = visGrowth(s.visitorGrowth);
      const warn = [];
      if (data && data.trackingEnabled === false) warn.push('تسجيل الزيارات متوقف من إعدادات الموقع؛ المعروض بيانات سابقة فقط.');
      if (data && data.writeHealth && data.writeHealth.localOnly) warn.push('تعذر تأكيد الحفظ البعيد لـ ' + visNum(data.writeHealth.localOnly) + ' مشاهدة؛ حُفظت محلياً وقد تنقص من التقرير.');
      if (data && (data.source === 'local' || data.truncated)) warn.push('الأرقام قد تكون غير مكتملة، ومقارنة النمو معطلة لهذه النتيجة.');
      document.getElementById('visitors-analytics-warn').innerHTML = warn.map(w => '<div class="vis-warn">' + escapeHtml(w) + '</div>').join('');
      const trend = Array.isArray(data && data.trend) ? data.trend : [];
      const max = Math.max(1, ...trend.map(d => Math.max(Number(d.pageviews) || 0, Number(d.visitors) || 0)));
      document.getElementById('visitors-trend').innerHTML = !trend.length || !Number(s.totalPageviews)
        ? '<div class="vis-empty">لا مشاهدات مسجلة لهذه الفترة بعد.</div>'
        : '<div class="vis-trend" role="img" aria-label="رسم الحركة اليومية للمشاهدات والزوار">' + trend.map(d => {
            const views = Number(d.pageviews) || 0, visitors = Number(d.visitors) || 0;
            const label = String(d.date || '').slice(5);
            return '<div class="vis-trend-day" title="' + escapeHtml(d.date) + ': ' + visNum(views) + ' مشاهدة، ' + visNum(visitors) + ' زائر">' +
              '<div class="vis-trend-bars">' +
              '<div class="vis-trend-bar views" style="height:' + Math.max(2, Math.round(views / max * 96)) + 'px"></div>' +
              '<div class="vis-trend-bar visitors" style="height:' + Math.max(2, Math.round(visitors / max * 96)) + 'px"></div></div>' +
              '<div class="vis-trend-label">' + escapeHtml(label) + '</div></div>';
          }).join('') + '</div>';
      const pageNames = { '/': 'الأسعار (الرئيسية)', '/api': 'بوابة المطورين', '/contact': 'اتصل بنا', '/about': 'عن المنصة', '/privacy': 'الخصوصية', '/terms': 'شروط الاستخدام' };
      const deviceNames = { Mobile: 'هاتف', Tablet: 'جهاز لوحي', Desktop: 'كمبيوتر', Bot: 'أداة آلية', Other: 'جهاز آخر', Unknown: 'غير محدد' };
      document.getElementById('visitors-breakdowns').innerHTML =
        visBreakdown('أكثر الصفحات زيارة', data && data.pages, pageNames) +
        visBreakdown('مصادر الزيارة', data && data.sources, { direct: 'دخول مباشر', Direct: 'دخول مباشر' }) +
        visBreakdown('أنواع الأجهزة', data && data.deviceTypes, deviceNames) +
        visBreakdown('المتصفحات', data && data.browsers, {}) +
        visBreakdown('أنظمة التشغيل', data && data.os, {});
    }
    let visitorLogs = [], visitorTrackingEnabled = null, visitorLogsStamp = '';
    const visDate = value => {
      const parsed = new Date(value);
      return Number.isFinite(parsed.getTime())
        ? parsed.toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : 'غير متاح';
    };
    async function loadVisitorTracking() {
      const data = await webAdminFetch('tracking/logs');
      const logs = Array.isArray(data && data.logs) ? data.logs : [];
      visitorTrackingEnabled = data && data.trackingEnabled !== undefined ? data.trackingEnabled : null;
      const stamp = JSON.stringify(logs) + '|' + visitorTrackingEnabled;
      if (stamp === visitorLogsStamp) return;
      visitorLogsStamp = stamp;
      visitorLogs = logs;
      renderVisitorTracking();
    }
    function renderVisitorTracking() {
      const box = document.getElementById('visitors-tracking');
      if (!box) return;
      const deviceNames = { Mobile: 'هاتف', Tablet: 'جهاز لوحي', Desktop: 'كمبيوتر', Bot: 'أداة آلية', Other: 'جهاز آخر', Unknown: 'غير محدد' };
      const search = (document.getElementById('vis-search').value || '').trim().toLowerCase();
      const status = document.getElementById('vis-status-filter').value;
      const sortBy = document.getElementById('vis-sort').value;
      const online = visitorLogs.filter(l => l.isOnline).length;
      document.getElementById('visitors-tracking-count').textContent = visNum(online) + ' متصل الآن · ' + visNum(visitorLogs.length) + ' في السجل';
      document.getElementById('visitors-tracking-warn').innerHTML = visitorTrackingEnabled === false
        ? '<div class="vis-warn">جمع سجل الزوار متوقف حالياً؛ البيانات الظاهرة سابقة لإيقافه.</div>' : '';
      const toggleBtn = document.getElementById('vis-tracking-toggle');
      toggleBtn.textContent = visitorTrackingEnabled === false ? 'تفعيل تتبع الزوار' : 'إيقاف تتبع الزوار';
      const filtered = visitorLogs.filter(l =>
        (status === 'all' || Boolean(l.isOnline) === (status === 'online')) &&
        [l.location, l.deviceName, l.deviceModel, l.browser, l.os, l.ip, deviceNames[l.deviceType]]
          .some(v => String(v || '').toLowerCase().includes(search)));
      const time = l => { const t = new Date(l.last_active || l.timestamp || 0).getTime(); return Number.isFinite(t) ? t : 0; };
      filtered.sort((a, b) => sortBy === 'visits'
        ? (Number(b.visits) || 1) - (Number(a.visits) || 1) || time(b) - time(a)
        : sortBy === 'recent' ? time(b) - time(a)
        : Boolean(a.isOnline) !== Boolean(b.isOnline) ? (a.isOnline ? -1 : 1) : time(b) - time(a));
      if (!filtered.length) {
        box.innerHTML = '<div class="vis-empty">' + (visitorLogs.length ? 'لا زوار مطابقين للبحث أو التصفية.' : 'لا اتصالات زوار مسجلة بعد.') + '</div>';
        return;
      }
      box.innerHTML = filtered.slice(0, 100).map(l => {
        const name = l.deviceName || deviceNames[l.deviceType] || 'جهاز غير محدد';
        const meta = [l.location || 'الموقع غير متاح', deviceNames[l.deviceType] || '', l.os || '', l.browser || '']
          .filter(Boolean).map(escapeHtml).join(' · ');
        return '<article class="vis-visitor"><div class="vis-visitor-top"><div style="min-width:0;">' +
          '<div class="vis-visitor-name" dir="auto">' + escapeHtml(name) + '</div>' +
          '<div class="vis-visitor-meta">' + meta + '<br>آخر نشاط: ' + escapeHtml(visDate(l.last_active || l.timestamp)) +
          ' · مرات الاتصال: ' + visNum(l.visits) + '</div></div>' +
          '<span class="vis-status ' + (l.isOnline ? 'on' : 'off') + '">' + (l.isOnline ? 'متصل الآن' : 'غير متصل') + '</span></div>' +
          '<details><summary>تفاصيل الجهاز والشبكة</summary><dl>' +
          '<div><dt>الطراز المبلّغ عنه</dt><dd dir="auto">' + escapeHtml(l.deviceModel || 'غير متاح') + '</dd></div>' +
          '<div><dt>المتصفح</dt><dd dir="auto">' + escapeHtml(l.browser || 'غير متاح') + '</dd></div>' +
          '<div><dt>نظام التشغيل</dt><dd dir="auto">' + escapeHtml(l.os || 'غير متاح') + '</dd></div>' +
          '<div><dt>عنوان الشبكة IP</dt><dd dir="ltr" style="text-align:right;">' + escapeHtml(l.ip || 'غير متاح') + '</dd></div>' +
          '<div><dt>أول اتصال مسجل</dt><dd>' + escapeHtml(visDate(l.firstVisit)) + '</dd></div>' +
          '<div><dt>آخر اتصال / انقطاع</dt><dd>' + escapeHtml(visDate(l.last_active || l.timestamp)) + '</dd></div>' +
          '</dl></details></article>';
      }).join('') + (filtered.length > 100 ? '<div class="vis-empty">تُعرض أحدث 100 نتيجة؛ ضيّق البحث لعرض غيرها.</div>' : '');
    }
    async function toggleVisitorTracking() {
      const turningOff = visitorTrackingEnabled !== false;
      if (!confirm(turningOff ? 'إيقاف جمع سجل الزوار؟ ستتوقف بيانات الموقع والجهاز الجديدة.' : 'تفعيل جمع سجل الزوار من جديد؟')) return;
      try {
        const data = await webAdminFetch('tracking/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        visitorTrackingEnabled = data.enabled;
        visitorLogsStamp = '';
        showToast(data.enabled ? 'فُعّل تتبع الزوار.' : 'أُوقف تتبع الزوار.');
        await loadVisitorTracking();
      } catch (e) { showToast(e.message, true); }
    }
    async function clearVisitorTracking() {
      if (!confirm('مسح سجل الزوار الحالي كله؟ لا يمكن التراجع.')) return;
      try {
        await webAdminFetch('tracking/clear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        visitorLogsStamp = '';
        showToast('مُسح سجل الزوار.');
        await loadVisitorTracking();
      } catch (e) { showToast(e.message, true); }
    }
    async function loadVisitorPush() {
      const box = document.getElementById('visitors-push-status');
      const data = await webAdminFetch('push/status');
      box.textContent = 'المشتركون: ' + (data.subscribers ?? '—') + (data.sending ? ' · يوجد إرسال جارٍ الآن' : '');
    }
    async function sendVisitorPush() {
      const title = document.getElementById('push-title').value.trim();
      const body = document.getElementById('push-body').value.trim();
      const url = document.getElementById('push-url').value;
      if (!title || !body) { showToast('أدخل عنوان الإشعار ونصه أولاً.', true); return; }
      if (!confirm('إرسال هذا الإشعار إلى جميع المشتركين؟\\n' + title)) return;
      try {
        await webAdminFetch('push/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body, url }) });
        showToast('قُبل الإشعار وبدأ الإرسال من موقع الزوار.');
        await loadVisitorPush();
      } catch (e) { showToast(e.message, true); }
    }
    async function loadVisitorBroadcast() {
      const summaryBox = document.getElementById('visitors-broadcast-summary');
      const logBox = document.getElementById('visitors-broadcast-log');
      const [summary, page] = await Promise.all([webAdminFetch('broadcast-log/summary'), webAdminFetch('broadcast-log?limit=25')]);
      summaryBox.textContent = 'آخر 24 ساعة: ' + (summary.successful24h ?? 0) + ' ناجح من ' + (summary.total24h ?? 0) +
        (summary.successRate24h != null ? ' (' + summary.successRate24h + '%)' : '') +
        ' · فاشل: ' + (summary.failed24h ?? 0);
      const rows = (page && page.rows) || [];
      if (!rows.length) { logBox.innerHTML = '<div style="color:#64748b; font-size:12px;">لا سجلات نشر بعد.</div>'; return; }
      const statusLabels = { success: 'نجح', success_after_retry: 'نجح بعد إعادة', failed: 'فشل' };
      logBox.innerHTML = rows.map(r =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<span style="color:#e2e8f0;">' + escapeHtml(r.platform || '') + ' · ' + escapeHtml(r.currency_ids || '') + '</span>' +
        '<span style="color:' + (r.status === 'failed' ? '#fda4af' : '#6ee7b7') + ';">' + escapeHtml(statusLabels[r.status] || r.status || '') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(r.created_at ? new Date(Number(r.created_at)).toLocaleString('ar-LY') : '') + '</span></div>' +
        (r.error_message ? '<div style="color:#fda4af; font-size:11.5px;">' + escapeHtml(r.error_message) + '</div>' : '')
      ).join('');
    }

    function fillRecordsCurrencies() {
      const select = document.getElementById('records-currency');
      if (select.options.length) return;
      const terms = Array.isArray(currentTerms) && currentTerms.length ? currentTerms : [{ id: 'USD', name: 'الدولار' }];
      select.innerHTML = terms.map(t => '<option value="' + escapeHtml(t.id) + '">' + escapeHtml((t.name || t.id) + ' (' + t.id + ')') + '</option>').join('');
    }
    async function loadVisitorRecords() {
      fillRecordsCurrencies();
      const market = document.getElementById('records-market').value;
      const currency = document.getElementById('records-currency').value || 'USD';
      const box = document.getElementById('visitors-records');
      const data = await webAdminFetch('records/' + market + '/' + encodeURIComponent(currency));
      const records = (data && data.records) || [];
      if (!records.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا سجلات لهذه العملة بعد.</div>'; return; }
      box.innerHTML = records.slice(0, 100).map(r =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<span style="color:#94a3b8;">' + escapeHtml(r.recorded_at ? new Date(r.recorded_at).toLocaleString('ar-LY') : '') + '</span>' +
        '<span style="display:flex; gap:6px; align-items:center;">' +
        '<input type="number" step="' + (market === 'official' ? '0.0001' : '0.001') + '" class="form-input" style="max-width:120px;" id="record-value-' + escapeHtml(r.id) + '" value="' + escapeHtml(r.value) + '" aria-label="السعر المصحح">' +
        '<button class="btn btn-secondary btn-sm" onclick="saveVisitorRecord(' + jsArg(String(r.id)) + ')">تصحيح</button>' +
        '<button class="btn btn-secondary btn-sm" onclick="deleteVisitorRecord(' + jsArg(String(r.id)) + ')">حذف</button></span></div>'
      ).join('');
    }
    async function saveVisitorRecord(id) {
      const market = document.getElementById('records-market').value;
      const currency = document.getElementById('records-currency').value || 'USD';
      const value = document.getElementById('record-value-' + id).value;
      if (!value) { showToast('أدخل القيمة المصححة أولاً.', true); return; }
      try {
        const data = await webAdminFetch('records/' + market + '/' + encodeURIComponent(id), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currency, value }) });
        showToast(data.message || 'تم تصحيح السجل.');
        await loadVisitorRecords();
      } catch (e) { showToast(e.message, true); }
    }
    async function deleteVisitorRecord(id) {
      if (!confirm('حذف هذا السجل نهائياً؟')) return;
      const market = document.getElementById('records-market').value;
      try {
        const data = await webAdminFetch('records/' + market + '/' + encodeURIComponent(id), { method: 'DELETE' });
        showToast(data.message || 'تم حذف السجل.');
        await loadVisitorRecords();
      } catch (e) { showToast(e.message, true); }
    }
    async function loadVisitorChanges() {
      const box = document.getElementById('visitors-changes');
      const changes = await webAdminFetch('recent-changes');
      if (!Array.isArray(changes) || !changes.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا تغيرات مسجلة حالياً.</div>'; return; }
      box.innerHTML = changes.slice(0, 50).map(c =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<span style="color:#e2e8f0;">' + escapeHtml(c.currencyName || c.currencyCode || '') + '</span>' +
        '<span style="color:#cbd5e1;">' + escapeHtml(c.oldPrice ?? '') + ' ← ' + escapeHtml(c.newPrice ?? '') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(c.source || '') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(c.timestamp ? new Date(c.timestamp).toLocaleString('ar-LY') : '') + '</span></div>'
      ).join('');
    }
    async function clearVisitorChanges() {
      if (!confirm('مسح سجل تغيرات الأسعار؟ لا يمكن التراجع.')) return;
      try { await webAdminFetch('recent-changes', { method: 'DELETE' }); showToast('تم مسح سجل الحركة.'); await loadVisitorChanges(); }
      catch (e) { showToast(e.message, true); }
    }
    async function loadVisitorErrorLogs() {
      const box = document.getElementById('visitors-error-logs');
      const data = await webAdminFetch('error-logs?limit=50');
      const logs = (data && data.logs) || [];
      if (!logs.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا سجلات أخطاء حالياً.</div>'; return; }
      box.innerHTML = logs.map(l =>
        '<div style="border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">' +
        '<span style="color:#fda4af;">' + escapeHtml(l.message || 'خطأ غير معروف') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(l.created_at ? new Date(l.created_at).toLocaleString('ar-LY') : '') + '</span></div>' +
        '<div style="color:#94a3b8; font-size:11.5px;">' + escapeHtml([l.context, l.url].filter(Boolean).join(' · ')) + '</div></div>'
      ).join('');
    }
    async function clearVisitorErrorLogs() {
      if (!confirm('مسح جميع سجلات الأخطاء؟')) return;
      try { await webAdminFetch('error-logs', { method: 'DELETE' }); showToast('تم تنظيف سجل الأخطاء.'); await loadVisitorErrorLogs(); }
      catch (e) { showToast(e.message, true); }
    }

    // ─── Weekly harvest / extraction / bot / developer API (Web-owned) ───
    let harvestData = null;
    async function loadWeeklyHarvest() {
      const box = document.getElementById('visitors-harvest');
      const data = await webAdminFetch('weekly-harvest/data');
      harvestData = data;
      const items = (data && data.items) || [];
      if (!items.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا قراءات لهذه الفترة بعد.</div>'; return; }
      box.innerHTML = '<div style="color:#94a3b8; font-size:12px; margin-bottom:6px;">' + escapeHtml(data.dateRange || '') +
        ' · الرصد في ' + escapeHtml(data.daysObserved ?? '—') + ' من 7 أيام</div>' +
        items.map(i => '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:6px 0; font-size:12.5px;">' +
          '<span style="color:#e2e8f0;">' + escapeHtml(i.name || i.id) + '</span>' +
          '<span style="color:#cbd5e1;" dir="ltr">' + escapeHtml(i.open) + ' ← ' + escapeHtml(i.close) + '</span>' +
          '<span style="color:' + (i.changePct > 0 ? '#6ee7b7' : i.changePct < 0 ? '#fda4af' : '#94a3b8') + ';" dir="ltr">' +
          (i.changePct == null ? '—' : (i.changePct > 0 ? '+' : '') + Number(i.changePct).toFixed(2) + '%') + '</span></div>').join('');
      const caption = document.getElementById('harvest-caption');
      if (!caption.value) {
        caption.value = ((data.title || 'حصاد الأسبوع') + '\\n' + (data.dateRange || '') + '\\n' +
          items.slice(0, 12).map(i => i.name + ': ' + i.close + ' د.ل').join('\\n') +
          '\\nالأرقام من السجلات المتاحة خلال الفترة، وليست أسعار تنفيذ ملزمة.').slice(0, 1024);
      }
    }
    function harvestImageDataUrl() {
      const items = (harvestData && harvestData.items) || [];
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = 170 + items.length * 42;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0f172a'; ctx.textAlign = 'right';
      ctx.font = 'bold 40px sans-serif';
      ctx.fillText((harvestData && harvestData.title) || 'حصاد الأسبوع', 860, 64);
      ctx.font = '24px sans-serif'; ctx.fillStyle = '#475569';
      ctx.fillText((harvestData && harvestData.dateRange) || '', 860, 106);
      ctx.font = '26px sans-serif';
      items.forEach((item, index) => {
        const y = 165 + index * 42;
        ctx.fillStyle = '#0f172a'; ctx.textAlign = 'right';
        ctx.fillText(String(item.name || item.id), 860, y);
        ctx.textAlign = 'left';
        ctx.fillText(String(item.close) + ' د.ل', 60, y);
        if (item.changePct != null) {
          ctx.fillStyle = item.changePct > 0 ? '#059669' : item.changePct < 0 ? '#e11d48' : '#64748b';
          ctx.fillText((item.changePct > 0 ? '+' : '') + Number(item.changePct).toFixed(2) + '%', 300, y);
        }
      });
      return canvas.toDataURL('image/png');
    }
    async function sendWeeklyHarvest() {
      if (!harvestData || !(harvestData.items || []).length) { showToast('حدّث بيانات الحصاد أولاً.', true); return; }
      const destination = document.getElementById('harvest-destination').value;
      const caption = document.getElementById('harvest-caption').value.trim();
      if (!confirm(destination === 'channel' ? 'نشر نشرة الحصاد في القناة؟' : 'إرسال نشرة الحصاد إلى محادثة الإدارة؟')) return;
      try {
        const data = await webAdminFetch('weekly-harvest/send-telegram', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ imageBase64: harvestImageDataUrl(), caption, destination }),
        });
        showToast(data.message || 'أُرسلت نشرة الحصاد.');
      } catch (e) { showToast(e.message, true); }
    }

    let extractedRates = {};
    function renderExtracted(data) {
      const box = document.getElementById('visitors-extract');
      extractedRates = (data && data.extractedRates) || {};
      const codes = Object.keys(extractedRates);
      if (!codes.length) { box.innerHTML = '<div style="color:#fda4af; font-size:12.5px;">' + escapeHtml((data && data.message) || 'لم يتم العثور على أسعار.') + '</div>'; return; }
      const names = {};
      (Array.isArray(currentTerms) ? currentTerms : []).forEach(t => { names[t.id] = t.name; });
      box.innerHTML = codes.map(code =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid #1e293b; padding:6px 0; font-size:12.5px;">' +
        '<label style="color:#e2e8f0;"><input type="checkbox" checked id="extract-include-' + escapeHtml(code) + '"> ' +
        escapeHtml(names[code] || code) + ' <span style="color:#64748b;" dir="ltr">' + escapeHtml(code) + '</span></label>' +
        '<input type="number" step="0.001" min="0" class="form-input" style="max-width:140px;" dir="ltr" id="extract-value-' + escapeHtml(code) + '" value="' + escapeHtml(extractedRates[code]) + '" aria-label="السعر المستخرج"></div>'
      ).join('') +
      ((data.unmatchedLines || []).length ? '<div style="color:#fbbf24; font-size:11.5px; margin-top:6px;">أسطر لم تُطابق: ' +
        data.unmatchedLines.slice(0, 10).map(line => escapeHtml(line)).join(' · ') + '</div>' : '') +
      '<label style="display:block; margin:10px 0; font-size:12.5px; color:#cbd5e1;"><input type="checkbox" id="extract-publish"> نشر الأسعار المحفوظة في تلغرام وفيسبوك</label>' +
      '<button class="btn btn-primary btn-sm" onclick="saveExtractedRates()">حفظ الأسعار المحددة</button>';
    }
    async function runExtract() {
      const text = document.getElementById('extract-text').value.trim();
      if (!text) { showToast('الصق نص الأسعار أولاً.', true); return; }
      try {
        renderExtracted(await webAdminFetch('extract', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
        }));
      } catch (e) { showToast(e.message, true); }
    }
    async function runFetchEssale() {
      try {
        renderExtracted(await webAdminFetch('fetch-essale', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        }));
      } catch (e) { showToast(e.message, true); }
    }
    async function saveExtractedRates() {
      const updates = {};
      for (const code of Object.keys(extractedRates)) {
        if (!document.getElementById('extract-include-' + code).checked) continue;
        const value = Number(document.getElementById('extract-value-' + code).value);
        if (!Number.isFinite(value) || value <= 0) { showToast('سعر غير صالح للصنف ' + code, true); return; }
        updates[code] = value;
      }
      if (!Object.keys(updates).length) { showToast('حدد سعراً واحداً على الأقل للحفظ.', true); return; }
      if (!confirm('حفظ ' + Object.keys(updates).length + ' سعراً في قاعدة البيانات وتحديث شاشات الزوار؟')) return;
      try {
        const data = await webAdminFetch('rates', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ updates, isManual: true, publishToSocial: document.getElementById('extract-publish').checked, queueAfterSave: true }),
        });
        showToast(data.message || 'تم حفظ الأسعار.');
        document.getElementById('visitors-extract').innerHTML = '<div style="color:#6ee7b7; font-size:12.5px;">تم الحفظ.</div>';
        extractedRates = {};
      } catch (e) { showToast(e.message, true); }
    }

    // ─── Paste-to-update extraction (manual tab) ───
    let pasteExtractedRates = {};
    const PASTE_NAMES = { USD: 'الدولار', USD_CHECKS: 'شيك', USD_TR: 'حوالة تركيا', USD_AE: 'حوالة دبي', USD_CN: 'حوالة الصين', TND: 'دينار تونسي', TRY: 'ليرة تركية', EUR: 'يورو', EGP: 'جنيه مصري', GBP: 'باوند', GOLD_SCRAP_18: 'ذهب عيار 18', GOLD_SCRAP_21: 'ذهب عيار 21', GOLD_CAST_24: 'ذهب عيار 24', GOLD_CAST_18: 'سبيكة 18', GOLD_EXT_18: 'ذهب خارجي 18', GOLD_EXT_21: 'ذهب خارجي 21', GOLD_SCRAP_24: 'ذهب كسر 24' };
    function fillPasteExtractExample() {
      document.getElementById('paste-extract-text').value = ['الدولار 9', 'شيك 9', 'حوالة تركيا 9', 'حوالة دبي 9', 'حوالة الصين 9', 'دينار تونسي 3', 'ليرة تركيا 0.15', 'يورو 12', 'جنيه مصري 17', 'باوند 10', 'ذهب عيار 21 850'].join('\\n');
      document.getElementById('paste-extract-preview').innerHTML = '<div class="paste-note warn">هذا مثال للتجربة فقط، عدّل الأرقام ثم اضغط «استخراج الأسعار». لن يُحفظ شيء قبل تأكيدك.</div>';
    }
    function clearPasteExtract() {
      document.getElementById('paste-extract-text').value = '';
      document.getElementById('paste-extract-preview').innerHTML = '';
      pasteExtractedRates = {};
    }
    function pasteCurrentPrice(code) {
      const parallel = (currentRates && currentRates.parallel) || {};
      const value = Number(parallel[code] ?? parallel[code.toLowerCase()]);
      return Number.isFinite(value) && value > 0 ? value : null;
    }
    function updatePasteDiff(code) {
      const badge = document.getElementById('paste-diff-' + code);
      const input = document.getElementById('paste-value-' + code);
      if (!badge || !input) return;
      const current = pasteCurrentPrice(code);
      const next = Number(input.value);
      if (current === null || !Number.isFinite(next) || next <= 0) { badge.textContent = '—'; badge.className = 'paste-diff'; return; }
      const diff = next - current;
      const pct = (diff / current) * 100;
      badge.textContent = (diff > 0 ? '+' : '') + diff.toFixed(2) + ' (' + (pct > 0 ? '+' : '') + pct.toFixed(1) + '%)';
      badge.className = 'paste-diff' + (diff > 0 ? ' up' : diff < 0 ? ' down' : '');
      updatePasteSaveLabel();
    }
    function updatePasteSaveLabel() {
      const btn = document.getElementById('paste-save-btn');
      if (!btn) return;
      const count = Object.keys(pasteExtractedRates).filter(code => {
        const box = document.getElementById('paste-include-' + code);
        return box && box.checked;
      }).length;
      btn.textContent = 'حفظ ' + count + ' سعراً محدداً';
      btn.disabled = count === 0;
    }
    function renderPasteExtracted(data) {
      const box = document.getElementById('paste-extract-preview');
      pasteExtractedRates = (data && data.extractedRates) || {};
      const codes = Object.keys(pasteExtractedRates);
      const names = Object.assign({}, PASTE_NAMES);
      (Array.isArray(currentTerms) ? currentTerms : []).forEach(t => { if (!names[t.id]) names[t.id] = t.name; });
      let html = '';
      if (!codes.length) {
        html += '<div class="paste-note err">' + escapeHtml((data && data.message) || 'لم يتم العثور على أسعار في النص. تأكد أن كل سطر فيه اسم الصنف وسعره.') + '</div>';
      } else {
        html += '<div style="font-size:13px; color:#cbd5e1; margin-bottom:6px;">راجع الأسعار المستخرجة، عدّل أي قيمة، وألغِ تحديد ما لا تريد حفظه:</div>';
        html += codes.map(code => {
          const current = pasteCurrentPrice(code);
          return '<div class="paste-row">' +
            '<label><input type="checkbox" checked id="paste-include-' + escapeHtml(code) + '" onchange="updatePasteSaveLabel()"> ' +
            escapeHtml(names[code] || code) + '</label>' +
            '<div class="paste-current">الحالي<strong dir="ltr">' + (current === null ? '—' : current.toFixed(2)) + '</strong></div>' +
            '<input type="number" step="0.001" min="0" class="form-input" dir="ltr" id="paste-value-' + escapeHtml(code) + '" value="' + escapeHtml(pasteExtractedRates[code]) + '" aria-label="السعر الجديد" oninput="updatePasteDiff(\\'' + escapeHtml(code) + '\\')">' +
            '<span class="paste-diff" dir="ltr" id="paste-diff-' + escapeHtml(code) + '">—</span></div>';
        }).join('');
        html += '<label style="display:flex; align-items:center; gap:8px; margin:14px 0 4px; font-size:13.5px; color:#e2e8f0; cursor:pointer; min-height:44px;">' +
          '<input type="checkbox" id="paste-publish" style="width:20px; height:20px; accent-color:#10b981;"> نشر الأسعار المحفوظة في تلغرام وفيسبوك</label>' +
          '<div class="paste-extract-actions"><button class="btn btn-primary" id="paste-save-btn" onclick="savePasteExtractedRates()">حفظ الأسعار المحددة</button></div>';
      }
      const warnings = (data && data.warnings) || [];
      if (warnings.length) {
        html += '<div class="paste-note warn"><strong>تنبيهات لم تُحفظ:</strong><br>' +
          warnings.slice(0, 10).map(w => escapeHtml(w.line) + ' — ' + escapeHtml(w.message)).join('<br>') + '</div>';
      }
      const unmatched = (data && data.unmatchedLines) || [];
      if (unmatched.length) {
        html += '<div class="paste-note warn"><strong>أسطر لم تُفهم، صحّحها أو تجاهلها:</strong><br>' +
          unmatched.slice(0, 10).map(line => escapeHtml(line)).join('<br>') + '</div>';
      }
      box.innerHTML = html;
      codes.forEach(updatePasteDiff);
      updatePasteSaveLabel();
    }
    async function runPasteExtract() {
      const text = document.getElementById('paste-extract-text').value.trim();
      if (!text) { showToast('الصق نص الأسعار أولاً.', true); return; }
      const box = document.getElementById('paste-extract-preview');
      box.innerHTML = '<div style="color:#94a3b8; font-size:13px;">جاري الاستخراج…</div>';
      try {
        renderPasteExtracted(await webAdminFetch('extract', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
        }));
      } catch (e) {
        box.innerHTML = '<div class="paste-note err">' + escapeHtml(e.message) + '</div>';
      }
    }
    async function savePasteExtractedRates() {
      const updates = {};
      for (const code of Object.keys(pasteExtractedRates)) {
        const include = document.getElementById('paste-include-' + code);
        if (!include || !include.checked) continue;
        const value = Number(document.getElementById('paste-value-' + code).value);
        if (!Number.isFinite(value) || value <= 0) { showToast('سعر غير صالح لصنف ' + (PASTE_NAMES[code] || code), true); return; }
        updates[code] = value;
      }
      const count = Object.keys(updates).length;
      if (!count) { showToast('حدد سعراً واحداً على الأقل للحفظ.', true); return; }
      const publish = document.getElementById('paste-publish').checked;
      if (!confirm('حفظ ' + count + ' سعراً وتحديث شاشات الزوار' + (publish ? ' مع النشر في تلغرام وفيسبوك' : ' دون نشر اجتماعي') + '؟')) return;
      const btn = document.getElementById('paste-save-btn');
      if (btn) btn.disabled = true;
      try {
        const data = await webAdminFetch('rates', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ updates, isManual: true, publishToSocial: publish, queueAfterSave: true }),
        });
        document.getElementById('paste-extract-preview').innerHTML =
          '<div class="paste-note ok">' + escapeHtml(data.message || 'تم حفظ الأسعار بنجاح.') + '</div>';
        showToast(data.message || 'تم حفظ الأسعار.');
        pasteExtractedRates = {};
      } catch (e) {
        showToast(e.message, true);
        if (btn) btn.disabled = false;
      }
    }

    async function loadBotStatus() {
      const box = document.getElementById('visitors-bot-status');
      const data = await webAdminFetch('telegram/bot-status');
      box.textContent = data.connected
        ? 'البوت متصل' + (data.bot && data.bot.username ? ' · @' + data.bot.username : '') +
          ' · وجهة الرسائل: ' + (data.configuredAdminChatId || 'لم تُحدد بعد')
        : 'البوت غير متصل: ' + (data.error || data.message || 'تعذر التحقق');
      if (data.configuredAdminChatId && !document.getElementById('bot-chat-id').value) {
        document.getElementById('bot-chat-id').value = data.configuredAdminChatId;
      }
    }
    async function detectBotChat() {
      try {
        const data = await webAdminFetch('telegram/bot-status?detectChatId=true');
        if (!data.detectedChatId) { showToast('لا توجد محادثة خاصة حديثة مع البوت.', true); return; }
        if (confirm('اعتماد محادثة ' + (data.detectedChatUser || 'المستخدم') + ' بالمعرف ' + data.detectedChatId + '؟')) {
          document.getElementById('bot-chat-id').value = data.detectedChatId;
          showToast('تم اختيار المحادثة. اضغط حفظ إعدادات البوت للتطبيق.');
        }
      } catch (e) { showToast(e.message, true); }
    }
    async function saveBotConfig() {
      const token = document.getElementById('bot-token').value.trim();
      const chatId = document.getElementById('bot-chat-id').value.trim();
      const body = {};
      if (token) body.telegramBotToken = token;
      if (chatId) body.telegramAdminChatId = chatId;
      if (!Object.keys(body).length) { showToast('أدخل التوكن أو معرف المحادثة أولاً.', true); return; }
      if (!confirm('حفظ إعدادات البوت في موقع الزوار؟')) return;
      try {
        const data = await webAdminFetch('telegram/bot-config', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        document.getElementById('bot-token').value = '';
        showToast(data.message || 'تم حفظ إعدادات البوت.');
        await loadBotStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function testBotDelivery(kind) {
      if (!confirm('إرسال رسالة فحص تجريبية إلى محادثة الإدارة؟')) return;
      try {
        const data = await webAdminFetch('telegram/' + kind, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        });
        showToast(data.message || 'وصلت رسالة الفحص.');
      } catch (e) { showToast(e.message, true); }
    }

    async function loadApiStats() {
      const box = document.getElementById('visitors-api-stats');
      const data = await webAdminFetch('api-stats');
      const pub = (data && data.public) || {};
      box.textContent = 'طلبات API منذ التشغيل: ' + (pub.totalRequests ?? '—') +
        ' · ناجحة: ' + (pub.successfulRequests ?? '—') + ' · مرفوضة: ' + (pub.failedRequests ?? '—') +
        ' · المسار المدفوع: ' + (data.premiumConfigured ? 'مفعّل' : 'غير مفعّل');
      const config = (data && data.config) || {};
      document.getElementById('api-enabled').checked = config.enabled !== false;
      document.getElementById('api-window-minutes').value = config.rateLimitWindowMs ? Math.round(config.rateLimitWindowMs / 60000) : '';
      document.getElementById('api-max-requests').value = config.rateLimitMaxRequests ?? '';
      const rows = (pub.recentRequests || []).slice(0, 20);
      document.getElementById('visitors-api-requests').innerHTML = rows.length
        ? rows.map(r => '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:5px 0; font-size:12px;">' +
            '<span style="color:#94a3b8;">' + escapeHtml(r.timestamp ? new Date(r.timestamp).toLocaleString('ar-LY') : '') + '</span>' +
            '<span style="color:#cbd5e1;" dir="ltr">' + escapeHtml(r.ip || '') + '</span>' +
            '<span style="color:' + (r.status >= 400 ? '#fda4af' : '#6ee7b7') + ';">' + escapeHtml(r.status) + '</span>' +
            '<span style="color:#94a3b8;" dir="ltr">' + escapeHtml(r.responseTime) + ' ms</span></div>').join('')
        : '<div style="color:#64748b; font-size:12px;">لا طلبات API بعد.</div>';
    }
    async function saveApiConfig() {
      const body = {
        enabled: document.getElementById('api-enabled').checked,
        rateLimitWindowMs: Number(document.getElementById('api-window-minutes').value) * 60000,
        rateLimitMaxRequests: Number(document.getElementById('api-max-requests').value),
      };
      if (!confirm('حفظ سياسة وصول API وتطبيقها؟')) return;
      try {
        const data = await webAdminFetch('api-config', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
        });
        showToast(data.persisted ? 'تم حفظ الإعدادات وتطبيقها.' : 'طُبقت محلياً وتعذرت المزامنة مع قاعدة البيانات.');
        await loadApiStats();
      } catch (e) { showToast(e.message, true); }
    }

    async function loadWebOverview() {
      const s = await webAdminFetch('stats');
      document.getElementById('kpi-online').textContent = visNum(s.onlineUsers);
      document.getElementById('kpi-installs').textContent = visNum(s.installs && s.installs.today);
      document.getElementById('kpi-installs-sub').textContent = 'إجمالي التثبيتات: ' + visNum(s.installs && s.installs.total);
      const chip = (label, value) => '<span>' + label + ': <strong>' + escapeHtml(value ?? '—') + '</strong></span>';
      document.getElementById('visitors-overview').innerHTML =
        chip('قاعدة البيانات', s.dbConnected === true ? 'متصلة' : s.dbConnected === false ? 'تعذر التحقق' : 'غير متحقق') +
        chip('ذاكرة Web', s.memoryUsage ? Math.round(s.memoryUsage.heapUsed / 1048576) + ' MB' : null) +
        chip('العملات والأصناف', s.termsCount) +
        chip('آخر تحديث أسعار', s.lastRateUpdate || s.lastSuccessfulScrape ? visDate(s.lastRateUpdate || s.lastSuccessfulScrape) : null) +
        chip('سجلات الموازي', s.dbStats && s.dbStats.parallelRatesCount) +
        chip('السجلات الرسمية', s.dbStats && s.dbStats.officialRatesCount) +
        chip('تغيرات الأسعار', s.dbStats && s.dbStats.priceChangesCount) +
        chip('سجل الأخطاء', s.dbStats && s.dbStats.errorLogsCount);
    }
    async function requestWebRefresh() {
      try {
        const data = await webAdminFetch('refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'قبل Worker طلب التحديث.');
        await loadWebOverview();
      } catch (e) { showToast(e.message, true); }
    }
    async function runWebCleanup() {
      if (!confirm('تشغيل تنظيف السجلات القديمة في موقع الزوار؟ سيُحتفظ بقراءات آخر 30 يوماً وملخصات ما قبلها.')) return;
      try {
        const data = await webAdminFetch('cleanup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'أُرسلت مهمة التنظيف.');
        await loadWebOverview();
      } catch (e) { showToast(e.message, true); }
    }
    let cblEnabled = null;
    async function loadCblStatus() {
      const box = document.getElementById('visitors-cbl');
      const data = await webAdminFetch('cbl-status');
      const st = data.status || data;
      cblEnabled = st.enabled === true;
      const rates = st.rates ? Object.entries(st.rates).slice(0, 20).map(([code, value]) =>
        '<span style="border:1px solid #1e293b; border-radius:6px; padding:2px 8px;" dir="ltr">' + escapeHtml(code) + ': ' + escapeHtml(value) + '</span>').join(' ') : '';
      box.innerHTML = 'الحالة في موقع الزوار: <strong>' + (cblEnabled ? 'مفعّلة' : 'متوقفة') + '</strong>' +
        ' · جُلبت اليوم: ' + (st.isTodayFetched ? 'نعم' : 'لا') +
        ' · داخل نافذة العمل: ' + (st.isInActiveWindow ? 'نعم' : 'لا') +
        ' · عطلة نهاية أسبوع: ' + (st.isWeekend ? 'نعم' : 'لا') +
        '<br>توقيت ليبيا: ' + escapeHtml([st.currentLibyaDate, st.currentLibyaTime].filter(Boolean).join(' ')) +
        ' · آخر جلب رسمي: ' + escapeHtml(st.lastOfficialFetchDate || '—') +
        ' · آخر نشر رسمي: ' + escapeHtml(st.lastOfficialBroadcastDate || '—') +
        (rates ? '<div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">' + rates + '</div>' : '');
      document.getElementById('cbl-toggle-btn').textContent = cblEnabled ? 'إيقاف في موقع الزوار' : 'تفعيل في موقع الزوار';
    }
    async function toggleCbl() {
      if (cblEnabled === null) { showToast('حدّث الحالة أولاً.', true); return; }
      try {
        const data = await webAdminFetch('cbl-toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !cblEnabled }) });
        showToast(data.message || 'تم تغيير الحالة في موقع الزوار.');
        await loadCblStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function refreshOfficial() {
      if (!confirm('طلب تحديث الأسعار الرسمية من المصرف المركزي الآن؟ مهمة Worker ترفض خارج 09:00–11:00 أو بعد حفظ اليوم.')) return;
      try {
        const data = await webAdminFetch('refresh-official', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'تم طلب تحديث الأسعار الرسمية.');
        await loadCblStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function broadcastOfficial() {
      if (!confirm('نشر نشرة الأسعار الرسمية على قنوات تلغرام الآن؟')) return;
      try {
        const data = await webAdminFetch('telegram/official-broadcast', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'تم إرسال النشرة الرسمية.');
        await loadCblStatus();
      } catch (e) { showToast(e.message, true); }
    }
    async function loadWebReport() {
      const box = document.getElementById('visitors-report');
      const r = await webAdminFetch('system-report');
      const h = r.system_health || {}; const db = r.database_status || {}; const net = r.network_stats || {};
      const row = (label, value) => '<div style="display:flex; justify-content:space-between; gap:8px; border-bottom:1px solid #1e293b; padding:5px 0;"><span style="color:#94a3b8;">' + label + '</span><strong style="color:#e2e8f0;">' + escapeHtml(value ?? 'غير متاح') + '</strong></div>';
      box.innerHTML =
        row('وقت التقرير', r.generated_at ? new Date(r.generated_at).toLocaleString('ar-LY') : null) +
        row('مدة تشغيل Web', h.uptime_formatted) +
        row('الذاكرة Heap (MB)', h.memory_mb && h.memory_mb.heap_used) +
        row('إجمالي RSS (MB)', h.memory_mb && h.memory_mb.rss) +
        row('إصدار Node', h.node_version) +
        row('قراءة Supabase', db.supabase && db.supabase.connected === true ? 'ناجحة' : db.supabase && db.supabase.connected === false ? 'تعذر التحقق' : null) +
        row('سجلات الموازي / الرسمي', db.supabase && db.supabase.stats ? (db.supabase.stats.parallel_rates ?? '—') + ' / ' + (db.supabase.stats.official_rates ?? '—') : null) +
        row('رسائل الزوار / مشتركو Push', db.sqlite ? (db.sqlite.visitor_messages_count ?? '—') + ' / ' + (db.sqlite.push_subscriptions_count ?? '—') : null) +
        row('اتصالات Socket.IO', net.active_websocket_connections) +
        row('طلبات API العامة / المميزة', (net.public_api_requests ?? '—') + ' / ' + (net.premium_api_requests ?? '—')) +
        row('العناوين المحظورة مؤقتاً', net.banned_ips_count) +
        row('الدولار / اليورو الرسمي', r.central_bank_status ? (r.central_bank_status.usd_official ?? '—') + ' / ' + (r.central_bank_status.eur_official ?? '—') : null) +
        '<details style="margin-top:8px;"><summary style="cursor:pointer; color:#94a3b8;">البيانات التشخيصية الكاملة JSON</summary><pre dir="ltr" style="white-space:pre-wrap; word-break:break-word; font-size:11px; color:#cbd5e1;">' + escapeHtml(JSON.stringify(r, null, 2)) + '</pre></details>';
    }
    async function runWebDiagnostics() {
      const box = document.getElementById('visitors-diagnostics');
      box.innerHTML = '<div style="color:#64748b; font-size:12px;">جاري التشخيص…</div>';
      try {
        const data = await webAdminFetch('diagnostics');
        box.innerHTML = '<pre dir="ltr" style="white-space:pre-wrap; word-break:break-word; font-size:11px; color:#cbd5e1; border:1px solid #1e293b; border-radius:8px; padding:10px;">' + escapeHtml(JSON.stringify(data, null, 2)) + '</pre>';
      } catch (e) { box.innerHTML = '<div style="color:#fda4af; font-size:12.5px;">' + escapeHtml(e.message) + '</div>'; }
    }
    async function clearWebRam() {
      if (!confirm('تنظيف ذاكرة موقع الزوار وكاشه الداخلي؟')) return;
      try {
        const data = await webAdminFetch('clear-ram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'تم تنظيف الذاكرة.');
      } catch (e) { showToast(e.message, true); }
    }
    async function clearWebQueue() {
      if (!confirm('تفريغ طابور الرسائل والبث الحي في موقع الزوار؟')) return;
      try {
        const data = await webAdminFetch('clear-queue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        showToast(data.message || 'تم تفريغ الطابور.');
        await loadLiveFeed();
      } catch (e) { showToast(e.message, true); }
    }
    let liveFeedItems = [];
    async function loadLiveFeed() {
      const data = await webAdminFetch('live-feed');
      liveFeedItems = Array.isArray(data.feed) ? data.feed : [];
      renderLiveFeed();
    }
    function renderLiveFeed() {
      const box = document.getElementById('visitors-live-feed');
      const query = (document.getElementById('live-feed-search').value || '').trim().toLowerCase();
      const items = liveFeedItems.filter(m => !query || [m.channel, m.text, m.status].join(' ').toLowerCase().includes(query)).slice(0, 50);
      if (!items.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا رسائل في البث الحي مطابقة.</div>'; return; }
      box.innerHTML = items.map(m => {
        const index = liveFeedItems.indexOf(m);
        const extracted = Array.isArray(m.extractedRates) && m.extractedRates.length
          ? '<div style="color:#6ee7b7; margin-top:4px;" dir="ltr">' + escapeHtml(m.extractedRates.map(r => (r.code || '') + ': ' + (r.value ?? r.rate ?? '')).join(' · ')) + '</div>' : '';
        return '<div style="border:1px solid #1e293b; border-radius:8px; padding:10px; margin-bottom:8px; font-size:12.5px;">' +
          '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><strong style="color:#e2e8f0;">' + escapeHtml(m.channel || '') + '</strong>' +
          '<span style="color:#94a3b8;">' + escapeHtml(m.time ? new Date(m.time).toLocaleString('ar-LY') : '') + ' · ' + escapeHtml(m.status || '') + '</span></div>' +
          '<div style="color:#cbd5e1; white-space:pre-wrap; word-break:break-word; margin-top:4px;">' + escapeHtml(m.text || '') + '</div>' + extracted +
          '<button class="btn btn-secondary btn-sm" style="margin-top:8px;" onclick="manualExtractFeed(' + index + ')">استخراج وحفظ يدوي من هذه الرسالة</button></div>';
      }).join('');
    }
    async function manualExtractFeed(index) {
      const m = liveFeedItems[index];
      if (!m) return;
      if (!confirm('استخراج الأسعار من هذه الرسالة وحفظها في قاعدة البيانات وتحديث شاشات الزوار؟')) return;
      try {
        const data = await webAdminFetch('manual-extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: m.text, time: m.time, channel: m.channel }) });
        showToast(data.message || 'تم الاستخراج اليدوي.');
        await loadLiveFeed();
      } catch (e) { showToast(e.message, true); }
    }



    function renderBackupAlert(data) {
      const box = document.getElementById('backup-alert-status');
      if (!box || !data) return;
      const stamp = value => value ? new Date(value).toLocaleString('ar-LY', { timeZone:'Africa/Tripoli' }) : 'لم يُسجّل بعد';
      const issues = Array.isArray(data.activeIssues) && data.activeIssues.length ? data.activeIssues.join('، ') : 'لا مشاكل نشطة';
      const html = 'قناة التنبيه: <strong>' + (data.botConfigured ? 'مضبوطة' : 'غير مضبوطة') + '</strong>' +
        ' · آخر فحص: ' + escapeHtml(stamp(data.lastCheckAt)) +
        ' · آخر سعر: ' + escapeHtml(stamp(data.lastPriceAt)) +
        '<br>آخر نسخة ناجحة: ' + escapeHtml(stamp(data.lastBackupAt)) +
        (data.lastBackupSize ? ' (' + Math.max(1, Math.round(data.lastBackupSize / 1024)) + 'KB)' : '') +
        ' · الحالة: ' + escapeHtml(issues) +
        '<br>المراقبة المتبادلة مع موقع الزوار: ' + (!data.peerConfigured ? 'غير مضبوطة (WEB_SERVER_URL)' : data.peerOk === null ? 'لم تُفحص بعد' : data.peerOk ? 'يرد ✓' : 'لا يرد ✗ (' + (data.peerFailures || 0) + ' فشل متتالٍ)') +
        ' · آخر فحص متبادل: ' + escapeHtml(stamp(data.peerLastCheckAt)) +
        (data.lastBackupError ? '<br><span style="color:#fda4af;">آخر خطأ نسخ: ' + escapeHtml(data.lastBackupError) + '</span>' : '');
      if (box.dataset.snapshot !== html) { box.innerHTML = html; box.dataset.snapshot = html; }
    }
    async function runBackupNow() {
      if (!confirm('إرسال نسخة احتياطية فورية إلى تلغرام الآن؟')) return;
      try {
        const res = await fetch('/api/dashboard/backup-now', { method:'POST', cache:'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.error || 'فشلت النسخة الاحتياطية');
        showToast(data.message || 'أُرسلت النسخة الاحتياطية.');
        fetchDashboardData(true);
      } catch (e) { showToast(e.message, true); }
    }
    async function sendAlertTest() {
      if (!confirm('إرسال تنبيه تجريبي موسوم بوضوح إلى تلغرام؟')) return;
      try {
        const res = await fetch('/api/dashboard/alert-test', { method:'POST', cache:'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success) throw new Error(data?.error || 'تعذر إرسال التنبيه التجريبي');
        showToast(data.message || 'أُرسل التنبيه التجريبي.');
      } catch (e) { showToast(e.message, true); }
    }
    function showVisitorsGroup(group) {
      document.querySelectorAll('.vis-group').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.vis-subnav button').forEach(el => el.classList.remove('active'));
      const sec = document.getElementById('vis-group-' + group);
      const btn = document.getElementById('vis-nav-' + group);
      if (sec) sec.classList.remove('hidden');
      if (btn) { btn.classList.add('active'); btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }
    }

    function switchTab(tabId) {
      document.querySelectorAll('[id^="tab-content-"]').forEach(el => el.classList.add('hidden'));
      document.querySelectorAll('.tab-item').forEach(el => el.classList.remove('active'));

      const activeSec = document.getElementById('tab-content-' + tabId);
      const activeBtn = document.getElementById('tab-btn-' + tabId);
      if (activeSec) activeSec.classList.remove('hidden');
      if (activeBtn) { activeBtn.classList.add('active'); activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }); }

      if (tabId === 'manual') {
        renderManualTable();
      }
      if (tabId === 'ingested') {
        fetchIngestedMessages();
      }
      if (tabId === 'settings') {
        renderTermsCards(currentTerms);
      }
      if (tabId === 'sources') {
        loadSourcesData();
      }
      if (tabId === 'visitors') {
        loadVisitorsTab(false);
      }
    }

    async function loadSourcesData() {
      try {
        const res = await fetch('/api/dashboard/sources');
        const data = await res.json();
        if (data.success) {
          renderTgChannels(data.telegramChannels || []);
          renderWaSources(data.whatsappSources || [], data.whatsappReachableChats || []);
        } else {
          showToast(data.error || 'فشل جلب المصادر', true);
        }
      } catch (e) {
        console.error('loadSourcesData error:', e);
      }
    }

    function renderTgChannels(channels) {
      const list = document.getElementById('tg-channels-list-container');
      const countBadge = document.getElementById('tg-channels-count');
      if (countBadge) countBadge.textContent = channels.length;
      if (!list) return;

      let html = '';
      if (!channels || channels.length === 0) {
        html = '<div style="color: #64748b; font-size: 11px; text-align: center; padding: 15px;">لا توجد قنوات تيليجرام مضافة حالياً</div>';
      } else {
        html = channels.map(function(ch) {
          return '<div style="display:flex; justify-content:space-between; align-items:center; background:#162033; border:1px solid #334155; border-radius:8px; padding:8px 12px;">' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
              '<span style="color:#38bdf8; display:inline-flex;">' + uiIcon('send', 14) + '</span>' +
              '<div>' +
                '<div style="font-size:12px; font-weight:700; color:#e2e8f0;">@' + escapeHtml(ch) + '</div>' +
                '<div style="font-size:10px; color:#94a3b8;">قناة تيليجرام جلب تلقائي</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex; gap:4px;">' +
              '<button class="btn btn-secondary btn-sm" onclick="editTgChannel(' + jsArg(ch) + ')" style="padding:3px 8px; font-size:11px;">' + uiIcon('edit', 12) + ' تعديل</button>' +
              '<button class="btn btn-danger btn-sm" onclick="deleteTgChannel(' + jsArg(ch) + ')" style="padding:3px 8px; font-size:11px;">' + uiIcon('trash', 12) + ' حذف</button>' +
            '</div>' +
          '</div>';
        }).join('');
      }
      if (list.dataset.snapshot !== html) {
        list.innerHTML = html;
        list.dataset.snapshot = html;
      }
    }

    async function addTgChannel() {
      const input = document.getElementById('add-tg-input');
      if (!input || !input.value.trim()) {
        showToast('يرجى أدخال اسم القناة أولاً', true);
        return;
      }
      try {
        const res = await fetch('/api/dashboard/sources/telegram/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel: input.value.trim() })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          input.value = '';
          renderTgChannels(data.channels);
        } else {
          showToast(data.error || 'فشل إضافة القناة', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء إضافة القناة', true);
      }
    }

    async function editTgChannel(oldChannel) {
      const newChannel = prompt('تعديل معرف القناة (@' + oldChannel + '):', oldChannel);
      if (!newChannel || !newChannel.trim() || newChannel.trim() === oldChannel) return;

      try {
        const res = await fetch('/api/dashboard/sources/telegram/edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ oldChannel, newChannel: newChannel.trim() })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderTgChannels(data.channels);
        } else {
          showToast(data.error || 'فشل تعديل القناة', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء تعديل القناة', true);
      }
    }

    async function deleteTgChannel(channel) {
      if (!confirm('هل تريد حذف القناة @' + channel + ' من قائمة المراقبة؟')) return;

      try {
        const res = await fetch('/api/dashboard/sources/telegram/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ channel })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderTgChannels(data.channels);
        } else {
          showToast(data.error || 'فشل حذف القناة', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء حذف القناة', true);
      }
    }

    function renderWaSources(sources, reachableChats) {
      const list = document.getElementById('wa-sources-list-container');
      const countBadge = document.getElementById('wa-sources-count');
      
      const mergedMap = new Map();
      (sources || []).forEach(s => mergedMap.set(s.jid, s));
      (reachableChats || []).forEach(c => {
        if (!mergedMap.has(c.id)) {
          mergedMap.set(c.id, { jid: c.id, name: c.name, enabled: false, type: c.type });
        }
      });

      const allItems = Array.from(mergedMap.values());
      if (countBadge) countBadge.textContent = allItems.length;
      if (!list) return;

      let html = '';
      if (allItems.length === 0) {
        html = '<div style="color: #64748b; font-size: 11px; text-align: center; padding: 15px;">لا توجد مجموعات أو مصادر واتساب. اضغط على "مزامنة المجموعات" للبحث عن المجموعات المنضم إليها الحساب.</div>';
      } else {
        html = allItems.map(function(item) {
          var isAutomatic = typeof item.jid === 'string' && (item.jid.endsWith('@newsletter') || item.jid.endsWith('@g.us'));
          var isEnabled = isAutomatic || item.enabled === true;
          var iconSvg = uiIcon(item.type === 'channel' ? 'megaphone' : 'chat', 15);
          return '<div style="display:flex; justify-content:space-between; align-items:center; background:#162033; border:1px solid #334155; border-radius:8px; padding:8px 12px; gap:8px;">' +
            '<div style="display:flex; align-items:center; gap:8px; flex:1; min-width:0;">' +
              '<span style="color:#34d399; display:inline-flex;">' + iconSvg + '</span>' +
              '<div style="min-width:0; flex:1;">' +
                '<div style="font-size:12px; font-weight:700; color:#e2e8f0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + escapeHtml(item.name || item.jid) + '</div>' +
                '<div style="font-size:10px; color:#94a3b8; font-family:monospace;">' + escapeHtml(item.jid) + '</div>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
              (isAutomatic ? '<span style="font-size:11px; color:#a7f3d0;">تلقائي</span>' : '') +
              '<label class="switch" style="transform:scale(0.85);" title="' + (isAutomatic ? 'مفعّل تلقائيًا' : isEnabled ? 'تعطيل الاستخراج' : 'تفعيل الاستخراج') + '">' +
                '<input type="checkbox" aria-label="' + escapeHtml(item.name || item.jid) + '" onchange="toggleWhatsAppSource(' + jsArg(item.jid) + ', this.checked)" ' + (isEnabled ? 'checked' : '') + (isAutomatic ? ' disabled' : '') + '>' +
                '<span class="slider"></span>' +
              '</label>' +
              (isAutomatic ? '' : '<button class="btn btn-danger btn-sm" onclick="deleteWhatsAppSource(' + jsArg(item.jid) + ')" style="padding:3px 7px; font-size:11px;" aria-label="حذف المصدر" title="حذف المصدر">' + uiIcon('trash', 12) + '</button>') +
            '</div>' +
          '</div>';
        }).join('');
      }
      if (list.dataset.snapshot !== html) {
        list.innerHTML = html;
        list.dataset.snapshot = html;
      }
    }

    async function refreshWhatsAppChats() {
      showToast('جاري مزامنة كافة المجموعات والقنوات من حساب واتساب...');
      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/refresh', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderWaSources(data.whatsappSources, data.chats);
        } else {
          showToast(data.error || 'فشل المزامنة. تأكد من إتصال حساب واتساب أولاً', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء المزامنة', true);
      }
    }

    async function toggleWhatsAppSource(jid, enabled) {
      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jid, enabled })
        });
        const data = await res.json();
        if (data.success) {
          showToast(enabled ? 'تم تفعيل مصدر الواتساب' : 'تم تعطيل مصدر الواتساب');
        } else {
          showToast(data.error || 'فشل تفعيل/تعطيل المصدر', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء التعديل', true);
      }
    }

    async function addWhatsAppSourceManual() {
      const nameInput = document.getElementById('add-wa-name-input');
      const jidInput = document.getElementById('add-wa-jid-input');
      if (!nameInput || !nameInput.value.trim()) {
        showToast('يرجى كتابة اسم المصدر/المجموعة', true);
        return;
      }
      const name = nameInput.value.trim();
      const jid = (jidInput && jidInput.value && jidInput.value.trim()) ? jidInput.value.trim() : ('manual_' + Date.now() + '@g.us');

      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/add', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jid, name })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          nameInput.value = '';
          if (jidInput) jidInput.value = '';
          renderWaSources(data.whatsappSources, []);
        } else {
          showToast(data.error || 'فشل إضافة المصدر', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء إضافة المصدر', true);
      }
    }

    async function deleteWhatsAppSource(jid) {
      if (!confirm('هل تريد حذف هذا المصدر من القائمة؟')) return;
      try {
        const res = await fetch('/api/dashboard/sources/whatsapp/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jid })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          renderWaSources(data.whatsappSources, []);
        } else {
          showToast(data.error || 'فشل حذف المصدر', true);
        }
      } catch (e) {
        showToast('خطأ بالاتصال أثناء حذف المصدر', true);
      }
    }

    function showToast(msg, isError = false) {
      const toast = document.getElementById('toast');
      if (!toast) return;
      toast.innerHTML = '<span style="color:' + (isError ? '#fb7185' : '#34d399') + '; display:inline-flex;">' +
        uiIcon(isError ? 'alert' : 'check', 15) + '</span><span>' + escapeHtml(msg) + '</span>';
      toast.style.borderColor = isError ? '#f43f5e' : '#10b981';
      toast.classList.remove('hidden');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.add('hidden'), 3500);
    }

    function quickFilterLogs(level, keyword) {
      const lvlEl = document.getElementById('logs-level');
      const searchEl = document.getElementById('logs-search');
      if (lvlEl) lvlEl.value = level || 'all';
      if (searchEl) searchEl.value = keyword || '';
      renderLiveLogs();
    }

    function hidePersistedErrors() {
      const box = document.getElementById('persisted-errors-box');
      if (box) box.classList.add('hidden');
    }

    async function loadPersistedErrors() {
      const box = document.getElementById('persisted-errors-box');
      if (!box) return;
      box.classList.remove('hidden');
      box.textContent = 'جاري جلب آخر الأخطاء المسجلة في قاعدة البيانات...';
      try {
        const res = await fetch('/api/dashboard/logs?source=persisted&limit=30');
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || ('HTTP ' + res.status));
        const rows = Array.isArray(data.logs) ? data.logs : [];
        if (!rows.length) {
          box.textContent = 'لا توجد أخطاء مسجلة في قاعدة البيانات.';
          return;
        }
        box.innerHTML = '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;"><strong style="color:#fda4af;">آخر ' + rows.length + ' خطأ محفوظ قبل/بعد التشغيل</strong><button type="button" class="btn btn-secondary btn-sm" onclick="hidePersistedErrors()">إخفاء</button></div>' +
          rows.map(row => {
            const t = row.created_at ? new Date(row.created_at).toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli' }) : '--';
            return '<div style="padding:6px 0; border-top:1px solid #334155;"><span style="color:#94a3b8;">' + escapeHtml(t) + '</span> · <strong>' + escapeHtml(row.context || 'النظام') + '</strong>: ' + escapeHtml(row.message || '') + '</div>';
          }).join('');
      } catch (err) {
        box.textContent = 'تعذر جلب الأخطاء المحفوظة: ' + (err.message || err);
      }
    }

    async function previewFacebookMarketCard() {
      const box = document.getElementById('fb-card-preview-box');
      const statusEl = document.getElementById('fb-card-preview-status');
      const imgEl = document.getElementById('fb-card-preview-img');
      const capEl = document.getElementById('fb-card-preview-caption');
      const btn = document.getElementById('btn-fb-card-preview');
      if (!box || !statusEl || !imgEl || !capEl) return;

      box.classList.remove('hidden');
      statusEl.textContent = 'جاري توليد معاينة بطاقة فيسبوك من الأسعار الحالية...';
      imgEl.classList.add('hidden');
      capEl.classList.add('hidden');
      if (btn) btn.disabled = true;

      try {
        const res = await fetch('/api/dashboard/broadcast/facebook-card-preview');
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || ('HTTP ' + res.status));
        }
        if (data.empty || !data.imageBase64) {
          statusEl.textContent = 'لا توجد أسعار مؤكدة محدثة اليوم لتوليد البطاقة حالياً.';
          return;
        }
        statusEl.textContent = 'تم التوليد بنجاح (Revision: ' + String(data.revision || '').slice(0, 12) + '...)';
        imgEl.src = data.imageBase64;
        imgEl.classList.remove('hidden');
        capEl.textContent = data.caption || '';
        capEl.classList.remove('hidden');
      } catch (err) {
        statusEl.textContent = 'تعذر توليد المعاينة: ' + (err.message || err);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function fetchDashboardData(isManual = false) {
      try {
        const res = await fetch('/api/dashboard/stats', { cache: 'no-cache', headers: { 'Accept': 'application/json' } });
        if (res.status === 304) {
          if (isManual) showToast('البيانات محدّثة بالفعل');
          return;
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();
        currentRates = data.rates;
        renderUI(data);
        if (isManual) showToast('تم تحديث البيانات بنجاح');
      } catch (err) {
        if (isManual) showToast('تعذر التحديث: ' + err.message, true);
      }
    }

    let recentLiveLogs = [];
    let liveLogsRenderKey = '';
    function renderLiveLogs(logs) {
      if (Array.isArray(logs)) recentLiveLogs = logs;
      const feed = document.getElementById('logs-feed');
      if (!feed) return;
      const level = document.getElementById('logs-level').value;
      const query = document.getElementById('logs-search').value.trim().toLowerCase();
      const visible = recentLiveLogs.filter(log => (level === 'all' || log.level === level) &&
        [log.category, log.message, log.details].join(' ').toLowerCase().includes(query));
      const renderKey = JSON.stringify([level, query, recentLiveLogs]);
      if (renderKey === liveLogsRenderKey) return;
      liveLogsRenderKey = renderKey;
      const opened = new Set([...feed.querySelectorAll('details[open]')].map(el => el.dataset.logId));
      const focusedId = document.activeElement?.closest('#logs-feed details')?.dataset.logId;
      const scrollTop = feed.scrollTop;
      const labels = { error: 'خطأ', warn: 'تحذير', success: 'نجاح', info: 'معلومة' };
      const colors = { error: '#f87171', warn: '#fbbf24', success: '#34d399', info: '#38bdf8' };
      feed.innerHTML = visible.map((log, index) => {
        const id = String(log.id || index), date = new Date(log.timestamp);
        const time = Number.isFinite(date.getTime()) ? date.toLocaleString('ar-LY', {
          timeZone: 'Africa/Tripoli', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
        }) : '--';
        let details = log.details || '';
        try { details = JSON.stringify(JSON.parse(details), null, 2); } catch {}
        return '<article style="padding:12px 0; border-bottom:1px solid #334155; overflow-wrap:anywhere;">' +
          '<header style="display:flex; flex-wrap:wrap; gap:8px; align-items:center;">' +
          '<span style="font-weight:700; color:' + (colors[log.level] || colors.info) + ';">' + (labels[log.level] || labels.info) + '</span>' +
          '<strong>' + escapeHtml(log.category || 'النظام') + '</strong>' +
          '<time style="color:#94a3b8; font-size:12px; margin-inline-start:auto;" datetime="' + escapeHtml(log.timestamp || '') + '">' + escapeHtml(time) + '</time></header>' +
          '<div style="margin-top:4px;">' + escapeHtml(log.message || '') + '</div>' +
          (details ? '<details data-log-id="' + escapeHtml(id) + '"' + (opened.has(id) ? ' open' : '') + '>' +
            '<summary style="min-height:44px; padding:10px 0; cursor:pointer; color:#7dd3fc;">تفاصيل الحدث</summary>' +
            '<pre dir="ltr" style="margin:0; padding:12px; background:#0f172a; white-space:pre-wrap; overflow-wrap:anywhere; font-size:12px; line-height:1.7;">' + escapeHtml(details) + '</pre></details>' : '') +
          '</article>';
      }).join('') || '<div style="padding:16px 0; color:#cbd5e1;">لا توجد أحداث مطابقة.</div>';
      document.getElementById('logs-count').textContent = visible.length + ' / ' + recentLiveLogs.length;
      if (focusedId) [...feed.querySelectorAll('details')].find(el => el.dataset.logId === focusedId)?.querySelector('summary')?.focus({ preventScroll: true });
      feed.scrollTop = scrollTop;
    }

    function renderUI(data) {
      if (!data) return;
      if (data.pipeline) {
        const p = data.pipeline;
        const stamp = value => value ? new Date(value).toLocaleString('ar-LY', { timeZone:'Africa/Tripoli' }) : 'لم يُسجّل بعد';
        const stages = [
          ['قراءة تيليجرام', p.sources?.telegram?.lastReadAt], ['سعر مقبول من تيليجرام', p.sources?.telegram?.lastValidAt],
          ['قراءة واتساب', p.sources?.whatsapp?.lastReadAt], ['سعر مقبول من واتساب', p.sources?.whatsapp?.lastValidAt],
          ['حفظ الأسعار', p.lastSavedAt], ['تأكيد مزامنة Web', p.lastWebSyncAt],
          ['نشر Telegram', p.telegram?.lastSuccessTime], ['نشر Facebook', p.facebook?.lastSuccessTime],
          ['حفظ الطابور سحابيًا', data.broadcastQueue?.checkpoint?.lastSavedAt]
        ];
        const pipelineHtml = stages.map(([label, value]) =>
          '<div><dt>' + escapeHtml(label) + '</dt><dd>' + escapeHtml(stamp(value)) + '</dd></div>').join('');
        const pipelineEl = document.getElementById('pipeline-status');
        if (pipelineEl && pipelineEl.dataset.snapshot !== pipelineHtml) {
          pipelineEl.innerHTML = pipelineHtml;
          pipelineEl.dataset.snapshot = pipelineHtml;
        }
        document.getElementById('pipeline-error').textContent = [p.sources?.telegram?.lastError, p.sources?.whatsapp?.lastError,
          p.lastWebSyncError, data.broadcastQueue?.checkpoint?.lastError, data.broadcastQueue?.weekly?.lastError].filter(Boolean).join(' | ');
        const weekly = data.broadcastQueue?.weekly;
        const reportState = platform => weekly?.delivered?.[platform] ? 'تم الإرسال' :
          (weekly?.attempts?.[platform] || 0) > 3 ? 'يتطلب مراجعة' :
          platform === 'facebook' ? 'بانتظار موعد نشرة فيسبوك' : 'بانتظار المحاولة';
        document.getElementById('weekly-report-status').textContent = weekly?.date ?
          'الحصاد الأسبوعي ' + weekly.date + ' · Telegram: ' + reportState('telegram') + ' · Facebook: ' + reportState('facebook') : '';
      }
      if (Array.isArray(data.rejectedRates)) {
        document.getElementById('rejected-count').textContent = String(data.rejectedRates.length);
        const content = data.rejectedRates.map(item => '<div class="rejected-row"><div><strong>' + escapeHtml(item.name) +
          '</strong><div style="font-size:13px; color:#cbd5e1; margin-top:6px;">المحفوظ: ' + escapeHtml(item.previous) +
          ' د.ل · المقترح: ' + escapeHtml(item.proposed) + ' د.ل</div><div style="font-size:12px; color:#94a3b8; margin-top:4px;">' +
          escapeHtml(item.source) + ' · تجاوز حد التغير المسموح</div></div><button class="btn btn-secondary" onclick="openRateModal(' +
          jsArg(item.code) + ', ' + jsArg(item.name) + ', ' + Number(item.proposed) + ')">مراجعة السعر</button></div>').join('');
        const container = document.getElementById('rejected-rates');
        if (container.dataset.snapshot !== content) {
          container.innerHTML = content || '<p style="color:#94a3b8;">لا توجد أسعار مرفوضة تحتاج مراجعة.</p>';
          container.dataset.snapshot = content;
        }
      }

      // 1. KPIs
      if (data.rates && data.rates.parallel) {
        const usd = data.rates.parallel.USD || data.rates.parallel.usd || 0;
        const usdEl = document.getElementById('kpi-usd');
        if (usdEl && Number(usd) > 0) usdEl.textContent = Number(usd).toFixed(2) + ' د.ل';
      }
      if (data.rates && data.rates.official) {
        const cblItem = data.rates.official.USD;
        const cbl = cblItem && typeof cblItem === 'object' ? (cblItem.buy || cblItem.rate || 0) : (cblItem || 0);
        const cblEl = document.getElementById('kpi-cbl');
        if (cblEl) cblEl.textContent = Number(cbl) > 0 ? Number(cbl).toFixed(2) : 'غير متاح';
      }
      if (typeof data.uptimeSeconds === 'number') {
        const h = Math.floor(data.uptimeSeconds / 3600);
        const m = Math.floor((data.uptimeSeconds % 3600) / 60);
        const s = data.uptimeSeconds % 60;
        const upEl = document.getElementById('kpi-uptime');
        if (upEl) {
          upEl.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
        }
      }
      
      // Telegram / WhatsApp KPIs
      const tgConn = Boolean(data.accounts?.telegram?.connected || data.telegramConnected);
      const tgEl = document.getElementById('kpi-tg');
      if (tgEl) {
        tgEl.textContent = tgConn ? 'متصل' : 'غير متصل';
        tgEl.style.color = tgConn ? '#34d399' : '#fda4af';
      }

      const waStatus = data.accounts?.whatsapp?.status || data.whatsappStatus || 'disconnected';
      lastWaStatus = waStatus;
      const waBadgeText =
        waStatus === 'connected' ? 'متصل' :
        waStatus === 'scan_qr' ? 'امسح الرمز' :
        waStatus === 'connecting' ? 'جاري الاتصال...' :
        waStatus === 'error' ? 'خطأ في الاتصال' : 'غير متصل';

      const waEl = document.getElementById('kpi-wa');
      if (waEl) {
        waEl.textContent =
          waStatus === 'connected' ? 'متصل' :
          waStatus === 'scan_qr' ? 'امسح الرمز' :
          waStatus === 'connecting' ? 'جاري الاتصال' :
          waStatus === 'error' ? 'خطأ' : 'غير متصل';
        waEl.style.color = waStatus === 'connected' ? '#34d399' : waStatus === 'scan_qr' || waStatus === 'connecting' ? '#fbbf24' : '#fda4af';
      }

      // Accounts tab badges
      const accTgBadge = document.getElementById('acc-tg-badge');
      if (accTgBadge) {
        accTgBadge.textContent = tgConn ? 'متصل' : 'غير متصل';
        accTgBadge.style.color = tgConn ? '#34d399' : '#fda4af';
      }

      const accWaBadge = document.getElementById('acc-wa-badge');
      if (accWaBadge) {
        accWaBadge.textContent = waBadgeText;
        accWaBadge.style.color = waStatus === 'connected' ? '#34d399' : waStatus === 'scan_qr' || waStatus === 'connecting' ? '#fbbf24' : '#fda4af';
      }

      const tabBadgeAccounts = document.getElementById('tab-badge-accounts');
      if (tabBadgeAccounts) {
        if (!tgConn || waStatus !== 'connected') {
          tabBadgeAccounts.classList.remove('hidden');
        } else {
          tabBadgeAccounts.classList.add('hidden');
        }
      }

      if (data.memory && document.getElementById('kpi-date')) {
        const rss = Number(data.memory.rssMb || 0);
        const heap = Number(data.memory.heapUsedMb || 0);
        const pLabel = data.memory.pressure === 'critical' ? ' · ضغط حرج' : data.memory.pressure === 'elevated' ? ' · مرتفع' : '';
        document.getElementById('kpi-date').textContent = (rss > 0 ? 'الذاكرة: ' + rss + 'MB (Heap ' + heap + 'MB)' : 'نشط') + pLabel;
      }

      renderBackupAlert(data.backupAlert);
      const alertBanner = document.getElementById('system-alerts-banner');
      if (alertBanner) {
        const alerts = Array.isArray(data.alerts) ? data.alerts : [];
        const alertsHtml = alerts.length > 0
          ? alerts.map(a => '<div style="display:flex; align-items:flex-start; gap:6px;">' + uiIcon('alert', 14) + '<span><strong>' + escapeHtml(a.title || '') + ':</strong> ' + escapeHtml(a.detail || '') + '</span></div>').join('')
          : '';
        if (alertBanner.dataset.snapshot !== alertsHtml) {
          alertBanner.innerHTML = alertsHtml;
          alertBanner.dataset.snapshot = alertsHtml;
        }
        if (alerts.length > 0) {
          alertBanner.classList.remove('hidden');
        } else {
          alertBanner.classList.add('hidden');
        }
      }

      const tabBadgeBroadcast = document.getElementById('tab-badge-broadcast');
      if (tabBadgeBroadcast) {
        const qSize = Number(data.broadcastQueue?.queueSize || 0);
        tabBadgeBroadcast.textContent = String(qSize);
        if (qSize > 0) {
          tabBadgeBroadcast.classList.remove('hidden');
        } else {
          tabBadgeBroadcast.classList.add('hidden');
        }
      }

      const tabBadgeLogs = document.getElementById('tab-badge-logs');
      if (tabBadgeLogs) {
        const errCount = Number(data.logSummary?.bufferedErrors ?? (Array.isArray(data.recentLogs) ? data.recentLogs.filter(l => l.level === 'error').length : 0));
        tabBadgeLogs.textContent = String(errCount);
        if (errCount > 0) {
          tabBadgeLogs.classList.remove('hidden');
        } else {
          tabBadgeLogs.classList.add('hidden');
        }
      }

      // WhatsApp Full Details & QR Code display
      const waData = data.accounts?.whatsapp;
      const waQrContainer = document.getElementById('wa-qr-container');
      const waQrLoading = document.getElementById('wa-qr-loading');
      const waQrImg = document.getElementById('wa-qr-image');
      const waStatusText = document.getElementById('wa-status-text');
      const waPhoneText = document.getElementById('wa-phone-text');
      const waUserText = document.getElementById('wa-user-text');
      const waSessionText = document.getElementById('wa-session-text');
      const waConnectedAtText = document.getElementById('wa-connected-at-text');
      const waStatsText = document.getElementById('wa-stats-text');
      const waErrorBox = document.getElementById('wa-error-box');
      const waErrorText = document.getElementById('wa-error-text');

      if (waStatusText) {
        waStatusText.textContent =
          waStatus === 'connected' ? 'متصل وجاهز للاستقبال والإرسال' :
          waStatus === 'scan_qr' ? 'بانتظار مسح رمز QR من هاتفك' :
          waStatus === 'connecting' ? 'جاري الاتصال وتهيئة الجلسة...' :
          waStatus === 'error' ? 'تعذر الاتصال (راجع الخطأ أدناه)' : 'غير متصل';
      }
      if (waPhoneText) {
        waPhoneText.textContent = waData?.phoneNumber ? 'الرقم: ' + waData.phoneNumber : '';
      }
      if (waUserText) {
        waUserText.textContent = waData?.userName ? 'اسم الحساب: ' + waData.userName : '';
      }
      if (waSessionText) {
        waSessionText.innerHTML = 'الجلسة المحفوظة: <strong style="color:' + (waData?.hasSavedSession ? '#34d399' : '#94a3b8') + ';">' + (waData?.hasSavedSession ? 'محفوظة في السحابة' : 'لا توجد جلسة محفوظة') + '</strong>';
      }
      if (waConnectedAtText) {
        waConnectedAtText.textContent = waData?.connectedAt ? 'متصل منذ: ' + new Date(waData.connectedAt).toLocaleString('ar-LY') : '';
      }
      if (waStatsText && waData) {
        const lastMsgPart = waData.lastMessageTime ? ' | آخر رسالة: ' + new Date(waData.lastMessageTime).toLocaleTimeString('ar-LY') : '';
        waStatsText.textContent = 'الرسائل المستلمة: ' + (waData.messagesReceivedCount || 0) + ' | الأسعار المستخرجة: ' + (waData.ratesExtractedCount || 0) + ' | المحادثات النشطة: ' + (waData.activeChatsCount || 0) + lastMsgPart;
      }
      if (waErrorBox && waErrorText) {
        if (waData?.lastError) {
          waErrorText.textContent = waData.lastError;
          waErrorBox.classList.remove('hidden');
        } else {
          waErrorText.textContent = '';
          waErrorBox.classList.add('hidden');
        }
      }
      if (waQrLoading) {
        if (waStatus === 'connecting') {
          waQrLoading.classList.remove('hidden');
        } else {
          waQrLoading.classList.add('hidden');
        }
      }
      if (waQrContainer && waQrImg) {
        if (waData?.qrCodeUrl && waStatus === 'scan_qr') {
          waQrImg.src = waData.qrCodeUrl;
          waQrContainer.classList.remove('hidden');
        } else {
          waQrContainer.classList.add('hidden');
        }
      }
      if (waStatus === 'connecting' || waStatus === 'scan_qr') {
        scheduleFastWaPoll();
      } else {
        stopFastWaPoll();
      }

      // 2. Jobs List
      if (data.activeJobs && Array.isArray(data.activeJobs)) {
        const jContainer = document.getElementById('jobs-list-container');
        let jHtml = '';
        for (const job of data.activeJobs) {
          const badgeColor = job.isRunning ? '#38bdf8' : job.status === 'success' ? '#34d399' : job.status === 'failed' ? '#fb7185' : '#94a3b8';
          const badge = job.isRunning ? 'قيد التشغيل' :
            job.status === 'success' ? 'ناجحة' :
            job.status === 'failed' ? 'فشلت' : 'خامل';
          
          jHtml += '<div style="background:#162033; border:1px solid #334155; border-radius:10px; padding:10px 12px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; gap:8px;">' +
            '<div>' +
              '<div style="font-size:12px; font-weight:700; color:#f1f5f9; margin-bottom:2px;">' + escapeHtml(job.name) + '</div>' +
              '<div style="font-size:11px; color:#94a3b8; display:flex; gap:10px; flex-wrap:wrap;">' +
                '<span>الحالة: <strong style="color:' + badgeColor + ';">' + badge + '</strong></span>' +
                '<span>المدة: <span class="font-num">' + (job.lastRunDurationMs ? job.lastRunDurationMs + 'ms' : '--') + '</span></span>' +
                '<span>مرات التشغيل: <span class="font-num">#' + (job.runCount || 0) + '</span></span>' +
              '</div>' +
            '</div>' +
            '<button class="btn btn-secondary btn-sm" onclick="triggerJobById(' + jsArg(job.id) + ', ' + jsArg(job.name) + ')">تشغيل</button>' +
          '</div>';
        }
        if (jContainer && jHtml && jContainer.dataset.snapshot !== jHtml) {
          jContainer.innerHTML = jHtml;
          jContainer.dataset.snapshot = jHtml;
        }
      }

      // 3. Live Logs
      if (Array.isArray(data.recentLogs)) renderLiveLogs(data.recentLogs);

      // Populate Broadcast Queue and Settings
      if (data.broadcastConfig) {
        const reelsToggle = document.getElementById('setting-facebook-reels');
        if (reelsToggle && !reelsToggle.dataset.dirty) reelsToggle.checked = data.broadcastConfig.facebookReelsEnabled === true;
        if (data.broadcastConfig.facebookReel) renderFacebookReelStatus(data.broadcastConfig.facebookReel);
        (data.broadcastConfig.facebookPostTimes || ['14:00', '18:00', '22:00']).forEach((time, i) => {
          const input = document.getElementById('setting-facebook-time-' + i);
          if (input && document.activeElement !== input && !input.dataset.dirty) input.value = time;
        });
        const intervalEl = document.getElementById('setting-broadcast-interval');
        const threshEl = document.getElementById('setting-price-threshold');
        const aggEl = document.getElementById('setting-agg-window');
        const capEl = document.getElementById('setting-hourly-cap');
        const checkEl = document.getElementById('setting-smart-consolidated');
        const quietEnabledEl = document.getElementById('setting-quiet-hours-enabled');
        const quietStartEl = document.getElementById('setting-quiet-hours-start');
        const quietEndEl = document.getElementById('setting-quiet-hours-end');

        if (intervalEl) intervalEl.value = data.broadcastConfig.minBroadcastIntervalMinutes || 20;
        if (threshEl) threshEl.value = data.broadcastConfig.minPriceChangeThreshold || 0.015;
        if (aggEl) aggEl.value = data.broadcastConfig.aggregationWindowSeconds || 45;
        if (capEl) capEl.value = data.broadcastConfig.hourlyPostLimit || 4;
        if (checkEl) checkEl.checked = Boolean(data.broadcastConfig.smartConsolidatedPost !== false);
        if (quietEnabledEl) quietEnabledEl.checked = Boolean(data.broadcastConfig.quietHoursEnabled);
        if (quietStartEl && data.broadcastConfig.quietHoursStart) quietStartEl.value = data.broadcastConfig.quietHoursStart;
        if (quietEndEl && data.broadcastConfig.quietHoursEnd) quietEndEl.value = data.broadcastConfig.quietHoursEnd;
      }

      if (data.broadcastQueue) {
        const schedule = data.broadcastQueue.facebookSchedule;
        const status = document.getElementById('facebook-schedule-status');
        if (schedule && status) {
          const labels = { sending: 'غير مؤكد بعد بدء الإرسال؛ راجع الصفحة', posted: 'نُشرت', skipped: 'لا تغير في الأسعار', uncertain: 'تحتاج مراجعة الصفحة قبل إعادة النشر' };
          status.textContent = (schedule.enabled ? 'نشر فيسبوك مفعّل' : 'نشر فيسبوك متوقف') +
            (schedule.date ? ' · ' + schedule.date : '') + ' · ' + (schedule.times || []).join(' / ') +
            Object.entries(schedule.slots || {}).map(([time, state]) => ' · ' + time + ': ' + (labels[state] || state)).join('') +
            (schedule.lastError ? ' · ' + schedule.lastError : '');
        }
        renderQueueUI(data.broadcastQueue);
      }
    }

    // Interactive Telegram Authentication
    async function sendTelegramCode() {
      const phone = document.getElementById('tg-phone-input')?.value.trim();
      const apiId = document.getElementById('tg-api-id')?.value.trim();
      const apiHash = document.getElementById('tg-api-hash')?.value.trim();

      if (!phone) {
        showToast('يرجى إدخال رقم الهاتف مع رمز الدولة (مثال: +21891XXXXXXX)', true);
        return;
      }

      const btn = document.getElementById('btn-send-code');
      if (btn) btn.disabled = true;
      showToast('جاري إرسال كود التحقق من سيرفرات تيليجرام...');

      try {
        const res = await fetch('/api/dashboard/accounts/telegram/send-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phoneNumber: phone, apiId, apiHash })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          document.getElementById('tg-login-step-2')?.classList.remove('hidden');
          document.getElementById('tg-otp-input')?.focus();
        } else {
          showToast('فشل إرسال الكود: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function verifyTelegramCode() {
      const code = document.getElementById('tg-otp-input')?.value.trim();
      if (!code) {
        showToast('أدخل كود التحقق أولاً', true);
        return;
      }

      const btn = document.getElementById('btn-verify-code');
      if (btn) btn.disabled = true;
      showToast('جاري التحقق من الكود وتوليد الجلسة...');

      try {
        const res = await fetch('/api/dashboard/accounts/telegram/verify-code', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phoneCode: code })
        });
        const data = await res.json();
        if (data.success) {
          if (data.requires2FA) {
            showToast(data.message, false);
            document.getElementById('tg-login-step-3')?.classList.remove('hidden');
            document.getElementById('tg-2fa-input')?.focus();
          } else {
            showToast(data.message);
            document.getElementById('tg-login-step-2')?.classList.add('hidden');
            document.getElementById('tg-login-step-3')?.classList.add('hidden');
            fetchDashboardData();
          }
        } else {
          showToast('فشل التحقق: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    async function verifyTelegram2FA() {
      const password = document.getElementById('tg-2fa-input')?.value.trim();
      if (!password) {
        showToast('يرجى إدخال كلمة المرور الثنائية (2FA)', true);
        return;
      }

      const btn = document.getElementById('btn-verify-2fa');
      if (btn) btn.disabled = true;
      showToast('جاري التحقق من كلمة المرور الثنائية وحفظ الجلسة...');

      try {
        const res = await fetch('/api/dashboard/accounts/telegram/verify-2fa', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          document.getElementById('tg-login-step-2')?.classList.add('hidden');
          document.getElementById('tg-login-step-3')?.classList.add('hidden');
          fetchDashboardData();
        } else {
          showToast('خطأ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    // Accounts operations
    async function saveTelegramSettings() {
      const channel = document.getElementById('tg-post-channel-input')?.value.trim();
      const session = document.getElementById('tg-session-input')?.value.trim();

      showToast('جاري حفظ إعدادات تيليجرام والاتصال...');
      try {
        const res = await fetch('/api/dashboard/accounts/telegram/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ postChannel: channel, sessionString: session || undefined })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function reconnectTelegram() {
      showToast('جاري إعادة الاتصال بتيليجرام...');
      try {
        const res = await fetch('/api/dashboard/accounts/telegram/reconnect', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function disconnectTelegram() {
      if (!confirm('هل تريد بالتأكيد قطع اتصال تيليجرام؟')) return;
      try {
        const res = await fetch('/api/dashboard/accounts/telegram/disconnect', { method: 'POST' });
        const data = await res.json();
        showToast(data.message);
        fetchDashboardData();
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    let waFastPollTimer = null;
    function scheduleFastWaPoll() {
      if (waFastPollTimer) return;
      waFastPollTimer = setInterval(() => {
        fetchDashboardData();
      }, 1500);
    }
    function stopFastWaPoll() {
      if (waFastPollTimer) {
        clearInterval(waFastPollTimer);
        waFastPollTimer = null;
      }
    }

    async function initWhatsApp(forceNew = false) {
      showToast(forceNew ? 'جاري حذف الجلسة القديمة وتوليد باركود جديد...' : 'جاري تشغيل واتساب وتوليد رمز QR...');
      try {
        const res = await fetch('/api/dashboard/accounts/whatsapp/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ forceNew: Boolean(forceNew) })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم إطلاق عميل واتساب. بانتظار مسح الرمز...');
          scheduleFastWaPoll();
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function resetAndReconnectWhatsApp() {
      if (!confirm('هل تريد قطع وحذف جلسة واتساب القديمة وإعادة الاتصال بباركود جديد؟ (سيتم الاحتفاظ بجميع القنوات والمصادر المحفوظة)')) return;
      showToast('جاري حذف الجلسة القديمة وتجهيز باركود جديد...');
      try {
        const res = await fetch('/api/dashboard/accounts/whatsapp/reset-reconnect', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم حذف الجلسة القديمة. بانتظار ظهور الباركود الجديد...');
          scheduleFastWaPoll();
          fetchDashboardData();
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function disconnectWhatsApp() {
      if (!confirm('هل تريد تسجيل الخروج وحذف جلسة واتساب نهائياً؟')) return;
      stopFastWaPoll();
      try {
        const res = await fetch('/api/dashboard/accounts/whatsapp/disconnect', { method: 'POST' });
        const data = await res.json();
        showToast(data.message);
        fetchDashboardData();
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function saveFacebookSettings() {
      const pageId = document.getElementById('fb-page-id-input')?.value.trim();
      const accessToken = document.getElementById('fb-token-input')?.value.trim();

      showToast('جاري حفظ إعدادات فيسبوك...');
      try {
        const res = await fetch('/api/dashboard/accounts/facebook/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pageId, accessToken: accessToken || undefined })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
        } else {
          showToast('فشل: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function testFacebookPost() {
      showToast('جاري إرسال منشور تجريبي إلى صفحة فيسبوك...');
      try {
        const res = await fetch('/api/dashboard/accounts/facebook/test', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast('تم نشر المنشور التجريبي على فيسبوك بنجاح!');
        } else {
          showToast('فشل: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function updateToggles() {
      const cbl = document.getElementById('toggle-cbl')?.checked;
      const tg = document.getElementById('toggle-telegram')?.checked;
      const wa = document.getElementById('toggle-whatsapp')?.checked;
      const tgPost = document.getElementById('toggle-tg-auto')?.checked;
      const fbPost = document.getElementById('toggle-fb-auto')?.checked;

      try {
        const res = await fetch('/api/dashboard/toggles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cblFetchEnabled: cbl,
            telegramFetchEnabled: tg,
            whatsappFetchEnabled: wa,
            telegramAutoPost: tgPost,
            facebookAutoPost: fbPost
          })
        });
        const data = await res.json();
        if (data.success) {
          showToast('تم حفظ إعدادات التشغيل التلقائي');
        }
      } catch (err) {}
    }

    // Ingested messages fetch
    async function fetchIngestedMessages(isManual = false) {
      try {
        const res = await fetch('/api/dashboard/ingested-messages');
        const data = await res.json();
        if (data.success && Array.isArray(data.messages)) {
          const container = document.getElementById('ingested-feed-container');
          if (!container) return;

          let html = '';
          for (const msg of data.messages) {
            const dateObj = new Date(msg.timestamp);
            const dateStr = dateObj.toLocaleDateString('ar-LY', { month: 'numeric', day: 'numeric' });
            const timeStr = dateObj.toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit' });
            const time = dateStr + ' ' + timeStr;
            const isExtracted = msg.status === 'extracted';
            const badge = isExtracted 
              ? '<span class="status-badge" style="color:#34d399; background:rgba(16,185,129,0.14); border-color:rgba(16,185,129,0.3);">' + uiIcon('check', 12) + ' تم استخراج أسعار</span>'
              : '<span class="status-badge" style="color:#fda4af; background:rgba(244,63,94,0.14); border-color:rgba(244,63,94,0.3);">' + uiIcon('alert', 12) + ' تم التجاهل</span>';

            let ratesHtml = '';
            if (isExtracted && msg.extractedRates && msg.extractedRates.length > 0) {
              ratesHtml = '<div style="margin-top:6px; display:flex; flex-wrap:wrap; gap:6px;">' + 
                msg.extractedRates.map(r => '<span class="extracted-pill font-num">' + escapeHtml(r.code) + ': ' + Number(r.value).toFixed(2) + '</span>').join('') +
                '</div>';
            } else if (msg.ignoreReason) {
              ratesHtml = '<div style="margin-top:4px; font-size:11px; color:#fda4af;">سبب التجاهل: ' + escapeHtml(msg.ignoreReason) + '</div>';
            }

            html += '<div class="feed-item">' +
              '<div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; gap:8px; flex-wrap:wrap;">' +
                '<span style="font-weight:700; color:#38bdf8; font-size:12px;">' + escapeHtml(msg.source) + '</span>' +
                '<div style="display:flex; align-items:center; gap:8px;">' +
                  badge +
                  '<span style="color:#64748b; font-size:11px;" class="font-num">' + time + '</span>' +
                '</div>' +
              '</div>' +
              '<div style="font-size:12px; color:#cbd5e1; background:#070b14; border:1px solid #1e293b; padding:8px 10px; border-radius:6px; white-space:pre-wrap; word-break:break-word;">' + escapeHtml(msg.rawText) + '</div>' +
              ratesHtml +
            '</div>';
          }
          const finalHtml = html || '<div style="color:#64748b; font-size:12px; padding:12px;">لا توجد رسائل ملتقطة حالياً</div>';
          if (container.dataset.snapshot !== finalHtml) {
            container.innerHTML = finalHtml;
            container.dataset.snapshot = finalHtml;
          }
          if (isManual) showToast('تم تحديث الرسائل الملتقطة');
        }
      } catch (err) {}
    }

    async function triggerJob(jobAction, label) {
      showToast('بدء: ' + label + '...');
      try {
        const res = await fetch('/api/dashboard/trigger', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: jobAction })
        });
        const data = await res.json();
        if (data.success) {
          showToast('اكتمل: ' + label);
          fetchDashboardData();
          fetchIngestedMessages();
        } else {
          showToast('فشل: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    function triggerJobById(jobId, jobName) {
      const map = {
        'official_rates_scraper': 'cbl',
        'official_rates_broadcast': 'broadcast_official',
        'parallel_rates_scraper': 'telegram',
        'database_cleanup': 'maintenance',
        'periodic_supabase_sync': 'refresh',
        'memory_cleanup_watchdog': 'gc',
        'social_tokens_validity': 'telegram_reconnect',
        'ai_rates_extraction': 'ai',
        'periodic_auto_broadcast': 'broadcast_test'
      };
      triggerJob(map[jobId] || 'refresh', jobName);
    }

    function openRateModal(code, name, rate) {
      const modal = document.getElementById('rate-modal');
      const input = document.getElementById('modal-input');
      const codeInput = document.getElementById('modal-code');
      const title = document.getElementById('modal-title');
      if (codeInput) codeInput.value = code;
      if (title) title.textContent = name + ' (' + code + ')';
      if (input) input.value = rate;
      if (modal) modal.classList.remove('hidden');
    }

    function closeRateModal() {
      const modal = document.getElementById('rate-modal');
      if (modal) modal.classList.add('hidden');
    }

    async function saveRateModal() {
      const code = document.getElementById('modal-code')?.value;
      const rate = parseFloat(document.getElementById('modal-input')?.value || '0');

      if (!code || isNaN(rate) || rate <= 0) {
        showToast('يرجى كتابة سعر صحيح وموجب', true);
        return;
      }

      showToast('جاري حفظ السعر ومزامنته...');
      try {
        const res = await fetch('/api/dashboard/update-rate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, rate })
        });
        const data = await res.json();
        if (data.success) {
          showToast('تم حفظ السعر وتحديثه بنجاح');
          closeRateModal();
          fetchDashboardData();
        } else {
          showToast('فشل الحفظ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    // ─── Manual Batch Rates Entry & Intelligent Auto-Broadcast ───
    let activeBatchCategory = 'currencies'; // 'currencies' | 'metals'
    let batchItemsState = [];

    const CURRENCY_DEFINITIONS = [
      { code: 'USD', name: 'دولار أمريكي (كاش)', flag: 'us', decimals: 3 },
      { code: 'USD_CHECKS', name: 'دولار أمريكي (صكوك)', flag: 'us', decimals: 3 },
      { code: 'EUR', name: 'يورو أوروبي', flag: 'eu', decimals: 3 },
      { code: 'GBP', name: 'جنيه إسترليني', flag: 'gb', decimals: 3 },
      { code: 'TND', name: 'دينار تونسي', flag: 'tn', decimals: 3 },
      { code: 'EGP', name: 'جنيه مصري', flag: 'eg', decimals: 3 },
      { code: 'TRY', name: 'ليرة تركية', flag: 'tr', decimals: 3 },
      { code: 'JOD', name: 'دينار أردني', flag: 'jo', decimals: 3 },
      { code: 'AED', name: 'درهم إماراتي', flag: 'ae', decimals: 3 },
      { code: 'SAR', name: 'ريال سعودي', flag: 'sa', decimals: 3 },
      { code: 'QAR', name: 'ريال قطري', flag: 'qa', decimals: 3 },
      { code: 'KWD', name: 'دينار كويتي', flag: 'kw', decimals: 3 },
      { code: 'BHD', name: 'دينار بحريني', flag: 'bh', decimals: 3 },
      { code: 'USD_TR', name: 'حوالات تركيا', flag: 'tr', decimals: 3 },
      { code: 'USD_AE', name: 'حوالات دبي', flag: 'ae', decimals: 3 },
      { code: 'USD_CN', name: 'حوالات الصين', flag: 'cn', decimals: 3 },
      { code: 'CNY', name: 'يوان صيني', flag: 'cn', decimals: 3 }
    ];

    const METAL_DEFINITIONS = [
      { code: 'GOLD_SCRAP_18', name: 'ذهب كسر 18', flag: 'gold', decimals: 2 },
      { code: 'GOLD_SCRAP_21', name: 'ذهب كسر 21', flag: 'gold', decimals: 2 },
      { code: 'GOLD_CAST_18', name: 'ذهب مسبوك 18 (سبائك)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_CAST_21', name: 'ذهب مسبوك 21 (سبائك)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_CAST_24', name: 'ذهب مسبوك 24 (سبائك)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_EXT_18', name: 'ذهب خارجي 18', flag: 'gold', decimals: 2 },
      { code: 'GOLD_EXT_21', name: 'ذهب خارجي 21', flag: 'gold', decimals: 2 },
      { code: 'GOLD_LIRA_8G', name: 'ليرة ذهب (8 جرام)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_LIRA_14G', name: 'ليرة ذهب (14 جرام)', flag: 'gold', decimals: 2 },
      { code: 'GOLD_MUJARA_14G', name: 'مجارة ذهب (14 جرام)', flag: 'gold', decimals: 2 },
      { code: 'SILVER_CAST_1000', name: 'مسبوك فضة 1000', flag: 'silver', decimals: 2 },
      { code: 'SILVER_SCRAP', name: 'فضة كسر (جرام)', flag: 'silver', decimals: 2 }
    ];

    function openManualBatchModal(category) {
      activeBatchCategory = category || 'currencies';
      const isMetals = activeBatchCategory === 'metals';

      const titleEl = document.getElementById('batch-modal-title');
      const subtitleEl = document.getElementById('batch-modal-subtitle');
      const searchInput = document.getElementById('batch-search-input');
      const modal = document.getElementById('manual-batch-modal');

      if (titleEl) {
        titleEl.innerHTML = isMetals 
          ? '<span style="color:#fbbf24; display:inline-flex;">' + uiIcon('coins', 18) + '</span><span>تحديث ونشر أسعار المعادن والذهب يدوياً</span>'
          : '<span style="color:#38bdf8; display:inline-flex;">' + uiIcon('dollar', 18) + '</span><span>تحديث ونشر أسعار العملات يدوياً</span>';
      }
      if (subtitleEl) {
        subtitleEl.textContent = isMetals
          ? 'حدد أصناف الذهب والفضة، أدخل الأسعار الجديدة، وسيتم حفظها في قاعدة البيانات ونشر نشرة احترافية مخصصة للمعادن.'
          : 'حدد العملات المراد تحديثها، أدخل الأسعار الجديدة، وسيتم حفظها في قاعدة البيانات ونشر نشرة السوق الموازي بتسلسل دقيق.';
      }
      if (searchInput) searchInput.value = '';

      const defs = isMetals ? METAL_DEFINITIONS : CURRENCY_DEFINITIONS;
      const seenCodes = new Set();
      batchItemsState = [];

      const currentParallel = (currentRates && currentRates.parallel) ? currentRates.parallel : {};

      for (const def of defs) {
        seenCodes.add(def.code.toUpperCase());
        const curVal = Number(currentParallel[def.code] || currentParallel[def.code.toLowerCase()] || 0);
        batchItemsState.push({
          code: def.code,
          name: def.name,
          flag: def.flag,
          decimals: def.decimals,
          oldRate: curVal,
          newRate: curVal,
          selected: curVal > 0
        });
      }

      // Check any terms from currentTerms that fit this category but weren't in default definitions
      if (Array.isArray(currentTerms)) {
        for (const t of currentTerms) {
          const tId = t.id.toUpperCase();
          if (seenCodes.has(tId)) continue;
          if (tId === 'OFFICIAL_USD') continue;

          const isMetalTerm = (t.flag === 'gold' || t.flag === 'silver' || tId.startsWith('GOLD_') || tId.startsWith('SILVER_'));
          if ((isMetals && isMetalTerm) || (!isMetals && !isMetalTerm)) {
            seenCodes.add(tId);
            const curVal = Number(currentParallel[t.id] || currentParallel[t.id.toLowerCase()] || 0);
            batchItemsState.push({
              code: t.id,
              name: t.name,
              flag: t.flag || (isMetals ? 'gold' : 'us'),
              decimals: isMetals ? 2 : 3,
              oldRate: curVal,
              newRate: curVal,
              selected: curVal > 0
            });
          }
        }
      }

      renderBatchModalItems();
      if (modal) modal.classList.remove('hidden');
    }

    function closeManualBatchModal() {
      const modal = document.getElementById('manual-batch-modal');
      if (modal) modal.classList.add('hidden');
    }

    function selectAllBatchItems(selectAll) {
      for (const item of batchItemsState) {
        item.selected = Boolean(selectAll);
      }
      renderBatchModalItems();
    }

    function filterBatchModalItems() {
      renderBatchModalItems();
    }

    function onBatchItemPriceChange(code, val) {
      const item = batchItemsState.find(i => i.code === code);
      if (!item) return;
      const num = parseFloat(val);
      item.newRate = isNaN(num) ? 0 : num;
      if (item.newRate > 0) {
        item.selected = true;
        const chk = document.getElementById('batch-chk-' + code);
        if (chk) chk.checked = true;
      }
      updateBatchItemRowDiff(item);
      updateBatchCounts();
    }

    function toggleBatchItemSelection(code, forceVal) {
      const item = batchItemsState.find(i => i.code === code);
      if (!item) return;
      if (typeof forceVal === 'boolean') {
        item.selected = forceVal;
      } else {
        item.selected = !item.selected;
      }
      updateBatchCounts();
    }

    function updateBatchCounts() {
      const selectedCount = batchItemsState.filter(i => i.selected).length;
      const totalCount = batchItemsState.length;
      const selBadge = document.getElementById('batch-selected-count');
      const totBadge = document.getElementById('batch-total-count');
      if (selBadge) selBadge.textContent = String(selectedCount);
      if (totBadge) totBadge.textContent = String(totalCount);
    }

    function updateBatchItemRowDiff(item) {
      const diffBadge = document.getElementById('batch-diff-' + item.code);
      if (!diffBadge) return;

      const oldR = Number(item.oldRate) || 0;
      const newR = Number(item.newRate) || 0;

      if (newR <= 0) {
        diffBadge.innerHTML = '<span style="color:#64748b; font-size:11px;">--</span>';
        return;
      }

      const diff = newR - oldR;
      const absDiff = Math.abs(diff);
      const dec = item.decimals || 3;

      if (oldR > 0 && Math.abs(diff) >= 0.0001) {
        if (diff > 0) {
          diffBadge.innerHTML = '<span style="color:#34d399; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▲ +' + absDiff.toFixed(dec) + '</span>';
        } else {
          diffBadge.innerHTML = '<span style="color:#f87171; font-weight:700; font-size:11px; background:rgba(244,63,94,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▼ -' + absDiff.toFixed(dec) + '</span>';
        }
      } else {
        diffBadge.innerHTML = '<span style="color:#94a3b8; font-size:11px; background:rgba(148,163,184,0.1); padding:2px 6px; border-radius:4px;">استقرار</span>';
      }
    }

    function renderBatchModalItems() {
      const container = document.getElementById('batch-items-container');
      if (!container) return;

      const q = (document.getElementById('batch-search-input')?.value || '').trim().toLowerCase();
      const filtered = q
        ? batchItemsState.filter(i => i.name.toLowerCase().includes(q) || i.code.toLowerCase().includes(q))
        : batchItemsState;

      updateBatchCounts();

      if (filtered.length === 0) {
        container.innerHTML = '<div style="color:#94a3b8; font-size:12px; text-align:center; padding:25px;">لا توجد عناصر مطابقة لبحثك</div>';
        return;
      }

      let html = '';
      for (const item of filtered) {
        const flagIcon = getFlagEmoji(item.flag);
        const dec = item.decimals || (activeBatchCategory === 'metals' ? 2 : 3);
        const oldR = Number(item.oldRate) || 0;
        const newR = Number(item.newRate) || oldR;

        const isUp = oldR > 0 && newR > oldR;
        const isDown = oldR > 0 && newR < oldR;
        const diff = Math.abs(newR - oldR);

        let diffHtml = '<span style="color:#94a3b8; font-size:11px; background:rgba(148,163,184,0.1); padding:2px 6px; border-radius:4px;">استقرار</span>';
        if (oldR > 0 && Math.abs(newR - oldR) >= 0.0001) {
          if (isUp) {
            diffHtml = '<span style="color:#34d399; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▲ +' + diff.toFixed(dec) + '</span>';
          } else if (isDown) {
            diffHtml = '<span style="color:#f87171; font-weight:700; font-size:11px; background:rgba(244,63,94,0.15); padding:2px 6px; border-radius:4px;" class="font-num">▼ -' + diff.toFixed(dec) + '</span>';
          }
        }

        html += '<div style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:#1e293b; border:1px solid #334155; border-radius:8px; padding:10px 12px; transition:border 0.15s;" id="batch-row-' + escapeHtml(item.code) + '">' +
          '<div style="display:flex; align-items:center; gap:10px; flex:1; min-width:0;">' +
            '<input type="checkbox" id="batch-chk-' + escapeHtml(item.code) + '" ' + (item.selected ? 'checked' : '') + ' onchange="toggleBatchItemSelection(' + jsArg(item.code) + ', this.checked)" style="accent-color:#10b981; width:18px; height:18px; cursor:pointer;">' +
            '<span style="font-size:18px;">' + flagIcon + '</span>' +
            '<div style="min-width:0; flex:1;">' +
              '<div style="display:flex; align-items:center; gap:6px;">' +
                '<span style="font-size:13px; font-weight:700; color:#f8fafc;">' + escapeHtml(item.name) + '</span>' +
                '<span style="font-size:10px; background:#0f172a; color:#94a3b8; border:1px solid #334155; border-radius:4px; padding:1px 5px; font-family:monospace;">' + escapeHtml(item.code) + '</span>' +
              '</div>' +
              '<div style="font-size:11px; color:#94a3b8; margin-top:2px;">' +
                'السعر المسجل: <span class="font-num" style="color:#cbd5e1; font-weight:600;">' + (oldR > 0 ? oldR.toFixed(dec) : 'غير محدد') + ' د.ل</span>' +
              '</div>' +
            '</div>' +
          '</div>' +

          '<div style="display:flex; align-items:center; gap:8px;">' +
            '<div id="batch-diff-' + escapeHtml(item.code) + '" style="min-width:70px; text-align:center;">' + diffHtml + '</div>' +
            '<div style="display:flex; align-items:center; gap:4px;">' +
              '<input type="number" step="any" id="batch-input-' + escapeHtml(item.code) + '" value="' + (newR > 0 ? newR : '') + '" placeholder="' + (oldR > 0 ? oldR.toFixed(dec) : '0.00') + '" class="form-input font-num" style="width:115px; font-size:14px; font-weight:700; text-align:center; padding:6px 8px; border-color:#38bdf8;" oninput="onBatchItemPriceChange(' + jsArg(item.code) + ', this.value)">' +
              '<span style="font-size:11px; color:#94a3b8;">د.ل</span>' +
            '</div>' +
          '</div>' +
        '</div>';
      }

      container.innerHTML = html;
    }

    async function submitManualBatchRates() {
      const selectedItems = batchItemsState.filter(i => i.selected && i.newRate > 0);
      if (selectedItems.length === 0) {
        showToast('يرجى تحديد عنصر واحد على الأقل وإدخال سعر صحيح أكبر من الصفر', true);
        return;
      }

      const autoBroadcast = Boolean(document.getElementById('batch-auto-broadcast')?.checked);
      const broadcastTarget = document.getElementById('batch-broadcast-target')?.value || 'all';
      const submitBtn = document.getElementById('btn-submit-batch');

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'جاري الحفظ والنشر...';
      }

      showToast('جاري حفظ الأسعار ومزامنة قاعدة البيانات والنشر...');

      try {
        const res = await fetch('/api/dashboard/manual-rates-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: activeBatchCategory,
            items: selectedItems,
            autoBroadcast,
            broadcastTarget
          })
        });

        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم حفظ ونشر الأسعار بنجاح!');
          closeManualBatchModal();
          fetchDashboardData();
        } else {
          showToast(data.error || 'فشل تحديث الأسعار', true);
        }
      } catch (err) {
        showToast('خطأ أثناء إرسال البيانات: ' + err.message, true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = uiIcon('save', 14) + ' حفظ ونشر الآن';
        }
      }
    }

    // ─── DEDICATED MANUAL RATES SECTION & EDITABLE TABLE ───
    let manualCategory = 'currencies'; // 'currencies' | 'metals'
    let manualTableRows = [];

    function selectManualCategory(cat) {
      manualCategory = cat || 'currencies';
      const isMetals = manualCategory === 'metals';

      const btnCur = document.getElementById('manual-cat-btn-currencies');
      const btnMet = document.getElementById('manual-cat-btn-metals');

      if (btnCur && btnMet) {
        if (isMetals) {
          btnCur.style.background = '#1e293b';
          btnCur.style.border = '1px solid #334155';
          btnCur.style.color = '#cbd5e1';
          btnCur.style.boxShadow = 'none';

          btnMet.style.background = 'linear-gradient(135deg, #d97706, #b45309)';
          btnMet.style.border = '2px solid #fbbf24';
          btnMet.style.color = '#ffffff';
          btnMet.style.boxShadow = '0 4px 14px rgba(217,119,6,0.35)';
        } else {
          btnMet.style.background = '#1e293b';
          btnMet.style.border = '1px solid #334155';
          btnMet.style.color = '#cbd5e1';
          btnMet.style.boxShadow = 'none';

          btnCur.style.background = 'linear-gradient(135deg, #0284c7, #0369a1)';
          btnCur.style.border = '2px solid #38bdf8';
          btnCur.style.color = '#ffffff';
          btnCur.style.boxShadow = '0 4px 14px rgba(2,132,199,0.35)';
        }
      }

      loadManualTableData();
    }

    function loadManualTableData() {
      const isMetals = manualCategory === 'metals';
      const defs = isMetals ? METAL_DEFINITIONS : CURRENCY_DEFINITIONS;
      const seenCodes = new Set();
      manualTableRows = [];

      const currentParallel = (currentRates && currentRates.parallel) ? currentRates.parallel : {};

      for (const def of defs) {
        seenCodes.add(def.code.toUpperCase());
        const curVal = Number(currentParallel[def.code] || currentParallel[def.code.toLowerCase()] || 0);
        manualTableRows.push({
          code: def.code,
          name: def.name,
          flag: def.flag,
          decimals: def.decimals,
          oldRate: curVal,
          newRate: curVal,
          selected: curVal > 0
        });
      }

      if (Array.isArray(currentTerms)) {
        for (const t of currentTerms) {
          const tId = t.id.toUpperCase();
          if (seenCodes.has(tId)) continue;
          if (tId === 'OFFICIAL_USD') continue;

          const isMetalTerm = (t.flag === 'gold' || t.flag === 'silver' || tId.startsWith('GOLD_') || tId.startsWith('SILVER_'));
          if ((isMetals && isMetalTerm) || (!isMetals && !isMetalTerm)) {
            seenCodes.add(tId);
            const curVal = Number(currentParallel[t.id] || currentParallel[t.id.toLowerCase()] || 0);
            manualTableRows.push({
              code: t.id,
              name: t.name,
              flag: t.flag || (isMetals ? 'gold' : 'us'),
              decimals: isMetals ? 2 : 3,
              oldRate: curVal,
              newRate: curVal,
              selected: curVal > 0
            });
          }
        }
      }

      renderManualTable();
    }

    function toggleAllManualRows(selectAll) {
      for (const row of manualTableRows) {
        row.selected = Boolean(selectAll);
      }
      const masterChk = document.getElementById('manual-th-select-all');
      if (masterChk) masterChk.checked = Boolean(selectAll);
      renderManualTable();
    }

    function toggleManualRow(code, forceVal) {
      const row = manualTableRows.find(r => r.code === code);
      if (!row) return;
      row.selected = (typeof forceVal === 'boolean') ? forceVal : !row.selected;
      updateManualRowVisual(row);
      updateManualTableBadges();
    }

    function onManualTablePriceChange(code, val) {
      const row = manualTableRows.find(r => r.code === code);
      if (!row) return;
      const num = parseFloat(val);
      row.newRate = isNaN(num) ? 0 : num;
      if (row.newRate > 0) {
        row.selected = true;
        const chk = document.getElementById('manual-row-chk-' + code);
        if (chk) chk.checked = true;
      }
      updateManualRowVisual(row);
      updateManualTableBadges();
    }

    function resetManualTableToCurrentPrices() {
      const currentParallel = (currentRates && currentRates.parallel) ? currentRates.parallel : {};
      for (const row of manualTableRows) {
        const curVal = Number(currentParallel[row.code] || currentParallel[row.code.toLowerCase()] || 0);
        row.oldRate = curVal;
        row.newRate = curVal;
      }
      renderManualTable();
      showToast('تم استعادة الأسعار الحالية المسجلة');
    }

    function filterManualTableRows() {
      renderManualTable();
    }

    function updateManualTableBadges() {
      const selectedCount = manualTableRows.filter(r => r.selected).length;
      const totalCount = manualTableRows.length;
      const selBadge = document.getElementById('manual-table-selected-badge');
      const totBadge = document.getElementById('manual-table-total-badge');
      const masterChk = document.getElementById('manual-th-select-all');
      if (selBadge) selBadge.textContent = String(selectedCount);
      if (totBadge) totBadge.textContent = String(totalCount);
      if (masterChk) masterChk.checked = (selectedCount > 0 && selectedCount === totalCount);
    }

    function updateManualRowVisual(row) {
      const tr = document.getElementById('manual-tr-' + row.code);
      const diffBadge = document.getElementById('manual-diff-' + row.code);
      const statusBadge = document.getElementById('manual-status-' + row.code);

      if (tr) {
        if (row.selected) tr.classList.add('manual-row-selected');
        else tr.classList.remove('manual-row-selected');
      }

      if (statusBadge) {
        if (row.selected) {
          statusBadge.innerHTML = '<span style="color:#10b981; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:9999px;">✓ محدد</span>';
        } else {
          statusBadge.innerHTML = '<span style="color:#64748b; font-size:11px; background:rgba(100,116,139,0.15); padding:3px 8px; border-radius:9999px;">✕ مستبعد</span>';
        }
      }

      if (diffBadge) {
        const oldR = Number(row.oldRate) || 0;
        const newR = Number(row.newRate) || 0;
        const dec = row.decimals || (manualCategory === 'metals' ? 2 : 3);

        if (newR <= 0) {
          diffBadge.innerHTML = '<span style="color:#64748b; font-size:11px;">--</span>';
          return;
        }

        const diff = newR - oldR;
        const absDiff = Math.abs(diff);

        if (oldR > 0 && Math.abs(diff) >= 0.0001) {
          if (diff > 0) {
            diffBadge.innerHTML = '<span style="color:#34d399; font-weight:700; font-size:12px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▲ +' + absDiff.toFixed(dec) + '</span>';
          } else {
            diffBadge.innerHTML = '<span style="color:#f87171; font-weight:700; font-size:12px; background:rgba(244,63,94,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▼ -' + absDiff.toFixed(dec) + '</span>';
          }
        } else {
          diffBadge.innerHTML = '<span style="color:#94a3b8; font-size:12px; background:rgba(148,163,184,0.1); padding:3px 8px; border-radius:6px;">استقرار</span>';
        }
      }
    }

    function renderManualTable() {
      const tbody = document.getElementById('manual-table-tbody');
      if (!tbody) return;

      if (!manualTableRows || manualTableRows.length === 0) {
        loadManualTableData();
        return;
      }

      const q = (document.getElementById('manual-table-search-input')?.value || '').trim().toLowerCase();
      const filtered = q
        ? manualTableRows.filter(r => r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
        : manualTableRows;

      updateManualTableBadges();

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:30px; color:#94a3b8;">لا توجد أصناف مطابقة لبحثك في جدول ' + (manualCategory === 'metals' ? 'المعادن' : 'العملات') + '</td></tr>';
        return;
      }

      let html = '';
      for (const row of filtered) {
        const flagIcon = getFlagEmoji(row.flag);
        const dec = row.decimals || (manualCategory === 'metals' ? 2 : 3);
        const oldR = Number(row.oldRate) || 0;
        const newR = Number(row.newRate) || oldR;

        const isUp = oldR > 0 && newR > oldR;
        const isDown = oldR > 0 && newR < oldR;
        const diff = Math.abs(newR - oldR);

        let diffHtml = '<span style="color:#94a3b8; font-size:12px; background:rgba(148,163,184,0.1); padding:3px 8px; border-radius:6px;">استقرار</span>';
        if (oldR > 0 && Math.abs(newR - oldR) >= 0.0001) {
          if (isUp) {
            diffHtml = '<span style="color:#34d399; font-weight:700; font-size:12px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▲ +' + diff.toFixed(dec) + '</span>';
          } else if (isDown) {
            diffHtml = '<span style="color:#f87171; font-weight:700; font-size:12px; background:rgba(244,63,94,0.15); padding:3px 8px; border-radius:6px;" class="font-num">▼ -' + diff.toFixed(dec) + '</span>';
          }
        }

        const statusHtml = row.selected 
          ? '<span style="color:#10b981; font-weight:700; font-size:11px; background:rgba(16,185,129,0.15); padding:3px 8px; border-radius:9999px;">✓ محدد</span>'
          : '<span style="color:#64748b; font-size:11px; background:rgba(100,116,139,0.15); padding:3px 8px; border-radius:9999px;">✕ مستبعد</span>';

        html += '<tr id="manual-tr-' + escapeHtml(row.code) + '" class="' + (row.selected ? 'manual-row-selected' : '') + '">' +
          '<td style="text-align:center;">' +
            '<input type="checkbox" id="manual-row-chk-' + escapeHtml(row.code) + '" ' + (row.selected ? 'checked' : '') + ' onchange="toggleManualRow(' + jsArg(row.code) + ', this.checked)" style="accent-color:#10b981; width:18px; height:18px; cursor:pointer;">' +
          '</td>' +
          '<td>' +
            '<div style="display:flex; align-items:center; gap:8px;">' +
              '<span style="font-size:20px;">' + flagIcon + '</span>' +
              '<div>' +
                '<div style="font-size:13px; font-weight:700; color:#f8fafc;">' + escapeHtml(row.name) + '</div>' +
                '<div style="font-size:10px; color:#94a3b8; font-family:monospace;">' + escapeHtml(row.code) + '</div>' +
              '</div>' +
            '</div>' +
          '</td>' +
          '<td style="text-align:center;">' +
            '<span class="font-num" style="font-size:14px; font-weight:600; color:#cbd5e1;">' + (oldR > 0 ? oldR.toFixed(dec) : 'غير مسجل') + '</span> ' +
            '<span style="font-size:10px; color:#64748b;">د.ل</span>' +
          '</td>' +
          '<td style="text-align:center;">' +
            '<div style="display:inline-flex; align-items:center; gap:6px;">' +
              '<input type="number" step="any" id="manual-input-' + escapeHtml(row.code) + '" value="' + (newR > 0 ? newR : '') + '" placeholder="' + (oldR > 0 ? oldR.toFixed(dec) : '0.00') + '" class="manual-table-input font-num" oninput="onManualTablePriceChange(' + jsArg(row.code) + ', this.value)">' +
              '<span style="font-size:11px; color:#94a3b8;">د.ل</span>' +
            '</div>' +
          '</td>' +
          '<td style="text-align:center;" id="manual-diff-' + escapeHtml(row.code) + '">' +
            diffHtml +
          '</td>' +
          '<td style="text-align:center;" id="manual-status-' + escapeHtml(row.code) + '">' +
            statusHtml +
          '</td>' +
        '</tr>';
      }

      tbody.innerHTML = html;
    }

    async function submitManualTableRates() {
      const selectedItems = manualTableRows.filter(r => r.selected && r.newRate > 0);
      if (selectedItems.length === 0) {
        showToast('يرجى تحديد عنصر واحد على الأقل وإدخال سعر صحيح أكبر من الصفر في الجدول', true);
        return;
      }

      const autoBroadcast = Boolean(document.getElementById('manual-table-auto-broadcast')?.checked);
      const broadcastTarget = document.getElementById('manual-table-broadcast-target')?.value || 'all';
      const submitBtn = document.getElementById('btn-manual-table-submit');

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'جاري الحفظ والنشر...';
      }

      showToast('جاري حفظ الأسعار ومزامنة قاعدة البيانات والنشر...');

      try {
        const res = await fetch('/api/dashboard/manual-rates-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            category: manualCategory,
            items: selectedItems,
            autoBroadcast,
            broadcastTarget
          })
        });

        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم حفظ ونشر الأسعار بنجاح!');
          fetchDashboardData();
          loadManualTableData();
        } else {
          showToast(data.error || 'فشل تحديث الأسعار', true);
        }
      } catch (err) {
        showToast('خطأ أثناء إرسال البيانات: ' + err.message, true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = uiIcon('save', 15) + ' حفظ التعديلات ونشر النشرة الآن';
        }
      }
    }

    let queueCountdownTimer = null;
    let localRemainingSeconds = 0;
    let isCooldownActiveState = false;
    let isAggregatingState = false;
    let isQuietHoursActiveState = false;
    let quietHoursEndStr = '08:30';
    let queueItemsCount = 0;
    let currentQueueItems = [];
    let currentPreviewText = '';

    function formatTimeSeconds(totalSec) {
      if (totalSec <= 0) return '00:00';
      const m = Math.floor(totalSec / 60);
      const s = totalSec % 60;
      return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }

    function updateQueueTickerDisplay() {
      const clock = document.getElementById('queue-countdown-clock');
      const statusText = document.getElementById('queue-countdown-status-text');
      const badge = document.getElementById('queue-status-badge');
      const iconWrap = document.getElementById('queue-countdown-icon-wrap');
      const failedItems = currentQueueItems.filter(function(item) { return item.lastError; });
      if (failedItems.length) {
        const blocked = failedItems.some(function(item) {
          return (item.targets || []).some(function(platform) {
            return !item.delivered?.[platform] && (item.attempts?.[platform] || 0) > 3;
          });
        });
        if (clock) { clock.textContent = '—'; clock.style.color = '#fbbf24'; }
        if (iconWrap) { iconWrap.textContent = '!'; iconWrap.style.borderColor = '#fbbf24'; }
        if (statusText) statusText.textContent = blocked
          ? 'تعذر إكمال النشر. راجع الخطأ ثم أعد المحاولة يدويًا؛ المنصات الناجحة لن تتكرر.'
          : 'تعذر الإرسال لإحدى المنصات. إعادة المحاولة تلقائية ومحدودة، مع احترام ساعات الصمت.';
        if (badge) {
          badge.textContent = blocked ? 'يتطلب مراجعة (' + failedItems.length + ')' : 'بانتظار إعادة المحاولة';
          badge.style.color = '#fbbf24'; badge.style.background = 'rgba(251,191,36,0.15)';
        }
        return;
      }

      // إذا كانت ساعات الصمت الليلي نشطة
      if (isQuietHoursActiveState) {
        if (clock) {
          clock.textContent = quietHoursEndStr || '08:30';
          clock.style.color = '#fbbf24';
        }
        if (iconWrap) {
          iconWrap.innerHTML = uiIcon('moon', 18);
          iconWrap.style.borderColor = 'rgba(251, 191, 36, 0.4)';
          iconWrap.style.color = '#fbbf24';
        }
        if (statusText) statusText.textContent = '(وضع الصمت الليلي نشط حتى ' + (quietHoursEndStr || '08:30') + ' - النشر التلقائي محجوز للصباح لمنع الإزعاج)';
        if (badge) {
          badge.style.background = 'rgba(251, 191, 36, 0.15)';
          badge.style.color = '#fbbf24';
          badge.textContent = 'صمت ليلي (حتى ' + (quietHoursEndStr || '08:30') + ')';
        }
        return;
      }

      const timeFormatted = formatTimeSeconds(localRemainingSeconds);

      if (clock) {
        clock.textContent = timeFormatted;
        if (localRemainingSeconds > 0) {
          clock.style.color = '#38bdf8';
        } else {
          clock.style.color = '#34d399';
        }
      }

      if (localRemainingSeconds > 0) {
        if (iconWrap) {
          iconWrap.innerHTML = uiIcon('clock', 18);
          iconWrap.style.borderColor = 'rgba(56, 189, 248, 0.4)';
          iconWrap.style.color = '#38bdf8';
        }
        if (isCooldownActiveState) {
          if (statusText) statusText.textContent = '(فترة التهدئة نشطة لمنع الإزعاج - النشر التلقائي بعد ' + timeFormatted + ')';
          if (badge) {
            badge.style.background = 'rgba(245, 158, 11, 0.15)';
            badge.style.color = '#fbbf24';
            badge.textContent = 'متبقي ' + timeFormatted + ' للنشر';
          }
        } else if (isAggregatingState) {
          if (statusText) statusText.textContent = '(جاري تجميع التحديثات في الطابور - النشر خلال ' + timeFormatted + ')';
          if (badge) {
            badge.style.background = 'rgba(56, 189, 248, 0.15)';
            badge.style.color = '#38bdf8';
            badge.textContent = 'تجميع (' + timeFormatted + ')';
          }
        } else {
          if (statusText) statusText.textContent = '(موعد النشر بعد ' + timeFormatted + ')';
          if (badge) {
            badge.style.background = 'rgba(245, 158, 11, 0.15)';
            badge.style.color = '#fbbf24';
            badge.textContent = 'متبقي ' + timeFormatted;
          }
        }
      } else {
        if (iconWrap) {
          iconWrap.innerHTML = uiIcon('check', 18);
          iconWrap.style.borderColor = 'rgba(52, 211, 153, 0.4)';
          iconWrap.style.color = '#34d399';
        }
        if (queueItemsCount > 0) {
          if (statusText) statusText.textContent = '(فترة الانتظار انتهت - جاهز للنشر الفوري لـ ' + queueItemsCount + ' عملة)';
          if (badge) {
            badge.style.background = 'rgba(16, 185, 129, 0.15)';
            badge.style.color = '#34d399';
            badge.textContent = 'جاهز للنشر (' + queueItemsCount + ' عملة بالانتظار)';
          }
        } else {
          if (statusText) statusText.textContent = '(فترة الانتظار غير نشطة - جاهز للنشر فور ورود أي أسعار جديدة)';
          if (badge) {
            badge.style.background = 'rgba(56, 189, 248, 0.15)';
            badge.style.color = '#38bdf8';
            badge.textContent = 'جاهز للنشر (0 بالانتظار)';
          }
        }
      }
    }

    function startQueueCountdownLoop() {
      if (queueCountdownTimer) return;
      queueCountdownTimer = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        if (localRemainingSeconds > 0 && !isQuietHoursActiveState) {
          localRemainingSeconds--;
          updateQueueTickerDisplay();
          if (localRemainingSeconds === 0) {
            fetchBroadcastQueue();
          }
        }
      }, 1000);
    }

    function renderQueueUI(q) {
      const container = document.getElementById('queue-items-container');

      isCooldownActiveState = Boolean(q.isCooldownActive);
      isAggregatingState = Boolean(q.isAggregating);
      isQuietHoursActiveState = Boolean(q.quietHours?.isActive);
      quietHoursEndStr = q.quietHours?.quietEnd || '08:30';
      queueItemsCount = Number(q.queueSize || 0);
      currentQueueItems = q.items || [];

      if (q.nextBroadcastWaitSeconds !== undefined) {
        localRemainingSeconds = Number(q.nextBroadcastWaitSeconds);
      } else if (q.isCooldownActive && q.cooldownRemainingSeconds !== undefined) {
        localRemainingSeconds = Number(q.cooldownRemainingSeconds);
      } else if (q.isAggregating && q.aggregationRemainingSeconds !== undefined) {
        localRemainingSeconds = Number(q.aggregationRemainingSeconds);
      } else if (q.isCooldownActive && q.cooldownRemainingMinutes) {
        localRemainingSeconds = Number(q.cooldownRemainingMinutes) * 60;
      } else {
        localRemainingSeconds = 0;
      }

      updateQueueTickerDisplay();
      startQueueCountdownLoop();

      if (container) {
        let qHtml = '';
        if (!q.items || q.items.length === 0) {
          qHtml = '<div style="color:#64748b; font-size:12px; text-align:center;">طابور التحديثات فارغ حالياً (لا توجد عملات بانتظار النشر)</div>';
        } else {
          qHtml = '<div style="display:flex; flex-wrap:wrap; gap:8px;">';
          for (const item of q.items) {
            const isUp = item.diff > 0;
            const isDown = item.diff < 0;
            const color = isUp ? '#34d399' : isDown ? '#f87171' : '#cbd5e1';
            const sign = isUp ? '+' : '';
            const itemIdStr = escapeHtml(item.id || item.name || '');
            qHtml += '<div style="background:#162033; border:1px solid #334155; border-radius:8px; padding:8px 10px; font-size:12px; display:flex; flex-wrap:wrap; flex:1 1 260px; min-width:0; max-width:100%; align-items:center; gap:8px;">' +
              '<button type="button" data-id="' + itemIdStr + '" onclick="removeSingleQueueItem(this.dataset.id, event)" style="background:rgba(244,63,94,0.18); border:1px solid rgba(244,63,94,0.32); color:#fda4af; border-radius:6px; width:32px; height:32px; flex-shrink:0; display:inline-flex; align-items:center; justify-content:center; font-size:12px; cursor:pointer; padding:0; line-height:1;" aria-label="استبعاد العملة من الطابور" title="استبعاد هذه العملة من الطابور">' + uiIcon('x', 13) + '</button>' +
              '<span style="font-weight:700; color:#f1f5f9; flex:1 1 140px; min-width:0; overflow-wrap:anywhere;">' + escapeHtml(item.name) + '</span>' +
              '<span class="font-num" style="color:#cbd5e1;">' + Number(item.newVal).toFixed(2) + '</span>' +
              '<span class="font-num" style="color:' + color + '; font-weight:700;">(' + sign + Number(item.diff) + ')</span>' +
              '<span style="color:#94a3b8; font-size:12px;" class="font-num">(' + Number(item.ageSeconds || 0) + 'ث)</span>' +
              '<span style="font-size:12px; color:#e2e8f0; flex-basis:100%; min-width:0; line-height:1.6;">' +
                (item.targets || []).map(function(platform) {
                  var label = platform === 'telegram' ? 'Telegram' : 'Facebook';
                  var state = item.delivered && item.delivered[platform] ? 'تم الإرسال' :
                    item.attempts && item.attempts[platform] > 3 ? 'يتطلب إعادة محاولة يدوية' :
                    item.attempts && item.attempts[platform] > 0 ? 'بانتظار إعادة المحاولة' : 'بانتظار النشر';
                  return label + ': ' + state;
                }).join(' · ') + '</span>' +
              (item.lastError ? '<span style="color:#fda4af; font-size:12px; flex-basis:100%; min-width:0; overflow-wrap:anywhere;">' + escapeHtml(item.lastError) + '</span>' : '') +
            '</div>';
          }
          qHtml += '</div>';
        }
        if (container.dataset.snapshot !== qHtml) {
          container.innerHTML = qHtml;
          container.dataset.snapshot = qHtml;
        }
      }
    }

    async function removeSingleQueueItem(id, event) {
      if (event) {
        event.stopPropagation();
        event.preventDefault();
      }
      if (!confirm('هل تريد استبعاد هذه العملة من الطابور؟')) return;
      showToast('جاري استبعاد العملة من الطابور...');
      try {
        const res = await fetch('/api/dashboard/broadcast/queue/remove-item', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم استبعاد العملة من الطابور');
          fetchBroadcastQueue();
        } else {
          showToast('فشل الاستبعاد: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function openBroadcastPreviewModal() {
      const modal = document.getElementById('queue-preview-modal');
      const body = document.getElementById('preview-message-body');
      const countEl = document.getElementById('preview-stat-count');
      const charsEl = document.getElementById('preview-stat-chars');
      const linesEl = document.getElementById('preview-stat-lines');

      if (body) body.textContent = 'جاري توليد المعاينة الحية للمنشور الموحد...';
      if (modal) modal.classList.remove('hidden');

      try {
        const res = await fetch('/api/dashboard/broadcast/queue/preview');
        const data = await res.json();
        if (data.success) {
          currentPreviewText = data.message || '';
          if (body) body.textContent = currentPreviewText;
          if (countEl) countEl.textContent = 'العملات: ' + (data.itemCount || 0);
          if (charsEl) charsEl.textContent = 'الأحرف: ' + (data.charactersCount || currentPreviewText.length);
          if (linesEl) linesEl.textContent = 'الأسطر: ' + (data.linesCount || (currentPreviewText ? currentPreviewText.split(String.fromCharCode(10)).length : 0));
        } else {
          if (body) body.textContent = 'تعذر توليد المعاينة: ' + (data.error || 'خطأ غير معروف');
        }
      } catch (err) {
        if (body) body.textContent = 'خطأ بالاتصال: ' + err.message;
      }
    }

    function closeBroadcastPreviewModal() {
      const modal = document.getElementById('queue-preview-modal');
      if (modal) modal.classList.add('hidden');
    }

    async function copyPreviewMessageText() {
      if (!currentPreviewText) {
        showToast('لا يوجد نص لنسخه', true);
        return;
      }
      try {
        await navigator.clipboard.writeText(currentPreviewText);
        showToast('تم نسخ نص المنشور بنجاح إلى الحافظة');
      } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = currentPreviewText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast('تم نسخ نص المنشور بنجاح');
      }
    }

    async function flushQueueFromPreview() {
      closeBroadcastPreviewModal();
      await flushBroadcastQueue();
    }

    async function fetchBroadcastQueue() {
      try {
        const res = await fetch('/api/dashboard/broadcast/queue');
        const data = await res.json();
        if (data.success && data.queue) {
          renderQueueUI(data.queue);
        }
      } catch (err) {}
    }

    async function flushBroadcastQueue() {
      showToast('جاري تفريغ الطابور والنشر الموحد في القنوات...');
      try {
        const res = await fetch('/api/dashboard/broadcast/queue/flush', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          showToast(data.message || 'تم نشر الطابور بنجاح');
          fetchDashboardData();
        } else {
          showToast('فشل النشر: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function clearBroadcastQueueClient() {
      if (!confirm('هل أنت متأكد من مسح جميع العملات المنتظرة في الطابور وتصفير عداد الوقت للبدء من جديد؟')) return;
      showToast('جاري مسح الطابور وتصفير الوقت للبدء من جديد...');
      try {
        const res = await fetch('/api/dashboard/broadcast/queue/clear', { 
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resetTimer: true })
        });
        const data = await res.json();
        if (data.success) {
          queueItemsCount = 0;
          isCooldownActiveState = true;
          if (data.cooldownRemainingSeconds !== undefined) {
            localRemainingSeconds = Number(data.cooldownRemainingSeconds);
          } else {
            const intervalMins = parseInt(document.getElementById('setting-broadcast-interval')?.value || '20');
            localRemainingSeconds = intervalMins * 60;
          }
          updateQueueTickerDisplay();
          const container = document.getElementById('queue-items-container');
          if (container) {
            container.innerHTML = '<div style="color:#64748b; font-size:12px; text-align:center;">طابور التحديثات فارغ حالياً (تم مسح الطابور وتصفير الوقت)</div>';
          }
          showToast(data.message || 'تم مسح الطابور وتصفير عداد الوقت للبدء من جديد');
          fetchDashboardData();
        } else {
          showToast('فشل المسح: ' + (data.error || 'خطأ'), true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function resetBroadcastCooldownOnly() {
      showToast('جاري تصفير وإعادة تشغيل عداد الوقت للبدء من جديد...');
      try {
        const res = await fetch('/api/dashboard/broadcast/cooldown/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toZero: false })
        });
        const data = await res.json();
        if (data.success) {
          isCooldownActiveState = true;
          localRemainingSeconds = Number(data.cooldownRemainingSeconds || 1200);
          updateQueueTickerDisplay();
          showToast(data.message || 'تمت إعادة تشغيل عداد فترة الانتظار');
          fetchBroadcastQueue();
        } else {
          showToast('فشل إعادة تشغيل العداد', true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function bypassBroadcastCooldown() {
      if (!confirm('هل تريد تجاوز فترة الانتظار وإتاحة النشر التلقائي فوراً دون انتظار؟')) return;
      showToast('جاري إلغاء فترة الانتظار وإتاحة النشر...');
      try {
        const res = await fetch('/api/dashboard/broadcast/cooldown/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ toZero: true })
        });
        const data = await res.json();
        if (data.success) {
          isCooldownActiveState = false;
          localRemainingSeconds = 0;
          updateQueueTickerDisplay();
          showToast('تم إلغاء فترة الانتظار وأصبح النشر متاحاً فوراً');
          fetchBroadcastQueue();
        } else {
          showToast('فشل إلغاء فترة الانتظار', true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    async function saveBroadcastSettings() {
      const minBroadcastIntervalMinutes = parseInt(document.getElementById('setting-broadcast-interval')?.value || '20');
      const minPriceChangeThreshold = parseFloat(document.getElementById('setting-price-threshold')?.value || '0.015');
      const aggregationWindowSeconds = parseInt(document.getElementById('setting-agg-window')?.value || '45');
      const hourlyPostLimit = parseInt(document.getElementById('setting-hourly-cap')?.value || '4');
      const smartConsolidatedPost = Boolean(document.getElementById('setting-smart-consolidated')?.checked);
      const quietHoursEnabled = Boolean(document.getElementById('setting-quiet-hours-enabled')?.checked);
      const quietHoursStart = document.getElementById('setting-quiet-hours-start')?.value || '01:00';
      const quietHoursEnd = document.getElementById('setting-quiet-hours-end')?.value || '08:30';
      const reelsToggle = document.getElementById('setting-facebook-reels');
      const facebookPostTimes = [0, 1, 2].map(i => document.getElementById('setting-facebook-time-' + i).value);

      showToast('جاري حفظ شروط وإعدادات النشر التلقائي...');
      try {
        const res = await fetch('/api/dashboard/broadcast/settings/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            minBroadcastIntervalMinutes,
            minPriceChangeThreshold,
            aggregationWindowSeconds,
            hourlyPostLimit,
            smartConsolidatedPost,
            quietHoursEnabled,
            quietHoursStart,
            quietHoursEnd,
            facebookPostTimes,
            facebookReelsEnabled: reelsToggle.checked
          })
        });
        const data = await res.json();
        if (data.success) {
          delete reelsToggle.dataset.dirty;
          [0, 1, 2].forEach(i => { delete document.getElementById('setting-facebook-time-' + i).dataset.dirty; });
          showToast(data.message || 'تم حفظ الإعدادات بنجاح');
          fetchDashboardData();
        } else {
          showToast('فشل الحفظ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    const studioApi = '/api/dashboard/reel-studio';
    let studioDraft = null;
    const studioElement = id => document.getElementById('studio-' + id);
    function studioStatus(message) { studioElement('status').textContent = message; }
    async function studioRequest(path, body) {
      const response = await fetch(studioApi + path, body ? {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
      } : { cache: 'no-store' });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || 'تعذر الاتصال بالاستوديو.');
      return payload;
    }
    function studioCurrentIdea() {
      return studioDraft?.ideas.find(idea => idea.id === studioElement('idea').value);
    }
    function studioShowCaption() {
      const idea = studioCurrentIdea();
      studioElement('caption').value = idea?.captions[Number(studioElement('title').value)] || '';
    }
    function studioSelectIdea() {
      const idea = studioCurrentIdea();
      if (!idea) return;
      studioElement('title').replaceChildren(...idea.titles.map((title, index) => new Option(title, String(index))));
      studioElement('style').value = idea.style;
      studioElement('evidence').textContent = idea.evidence + ' ' + idea.period;
      studioShowCaption();
    }
    async function studioSuggest() {
      const button = studioElement('suggest');
      button.disabled = true;
      studioStatus('جارٍ تجهيز الأفكار من أحدث لقطة محفوظة…');
      try {
        studioDraft = await studioRequest('/ideas', { language: studioElement('language').value, period: studioElement('period').value });
        studioElement('controls').hidden = !studioDraft.ideas.length;
        studioElement('idea').replaceChildren(...studioDraft.ideas.map(idea => new Option(idea.titles[0], idea.id)));
        studioSelectIdea();
        const stamp = new Intl.DateTimeFormat('ar-LY-u-nu-latn', { timeZone: 'Africa/Tripoli', dateStyle: 'medium', timeStyle: 'short' })
          .format(new Date(studioDraft.quoteAt));
        studioStatus(studioDraft.ideas.length ? 'آخر سجل محفوظ ' + stamp + ' بتوقيت طرابلس. الأرقام مثبّتة لهذه المسودة.' :
          'لا توجد أفكار جديدة مدعومة لهذه اللقطة. جرّب فترة مختلفة أو انتظر بيانات جديدة.');
      } catch (error) { studioStatus(error.message); }
      finally { button.disabled = false; }
    }
    async function studioCopy() {
      try { await navigator.clipboard.writeText(studioElement('caption').value); showToast('تم نسخ الوصف.'); }
      catch { studioElement('caption').select(); }
    }
    async function studioRender() {
      const idea = studioCurrentIdea();
      if (!idea) return;
      const button = studioElement('render'), suggest = studioElement('suggest');
      button.disabled = true;
      suggest.disabled = true;
      const output = studioElement('output'), video = studioElement('video');
      output.hidden = true;
      video.removeAttribute('src');
      video.load();
      studioStatus('بدأ تجهيز الفيديو. تظهر المعاينة هنا بعد اكتمال المعالجة.');
      try {
        let job = await studioRequest('/render', { draftId: studioDraft.draftId, ideaId: idea.id,
          title: Number(studioElement('title').value), style: studioElement('style').value, music: studioElement('music').value });
        const jobUrl = '/jobs/' + job.id;
        for (let i = 0; i < 65 && job.state === 'rendering'; i++) {
          await new Promise(resolve => setTimeout(resolve, 4000));
          job = await studioRequest(jobUrl);
          if (job.state === 'rendering') studioStatus('جارٍ التصيير · ' + job.progress + '%');
        }
        if (job.state !== 'ready') throw new Error(job.error || 'لم تكتمل المعاينة خلال المهلة.');
        const url = studioApi + jobUrl + '/';
        video.src = url + 'preview.mp4';
        video.poster = url + 'cover.jpg';
        studioElement('download').href = url + 'reel.mp4?download=1';
        studioElement('cover').href = url + 'cover.jpg?download=1';
        studioElement('text').href = url + 'caption.txt?download=1';
        output.hidden = false;
        studioStatus('المعاينة جاهزة. تبقى الملفات 30 دقيقة أو حتى تبدأ تصديرًا جديدًا.');
      } catch (error) { studioStatus(error.message); }
      finally { button.disabled = false; suggest.disabled = false; }
    }

    function renderFacebookReelStatus(state) {
      const button = document.getElementById('facebook-reel-now');
      button.disabled = Boolean(state.busy || state.delivery === 'uncertain' || state.delivery === 'sending');
      document.getElementById('facebook-reel-preview').disabled = Boolean(state.busy);
      document.getElementById('facebook-reel-status').textContent = state.message || '';
    }

    async function publishFacebookReelNow(preview = false) {
      if (!preview && !confirm('سيُنشر الريلز على صفحة فيسبوك بعد اكتمال توليده. متابعة؟')) return;
      const button = document.getElementById(preview ? 'facebook-reel-preview' : 'facebook-reel-now');
      button.disabled = true;
      try {
        const url = '/api/dashboard/broadcast/reel';
        const res = await fetch(preview ? url + '/preview' : url, { method: 'POST' });
        let state = await res.json();
        if (!res.ok) {
          if (typeof state.busy === 'boolean') renderFacebookReelStatus(state);
          else button.disabled = false;
          showToast(state.error || state.message || 'تعذر بدء الريلز', true);
          return;
        }
        renderFacebookReelStatus(state);
        for (let i = 0; state.busy && i < 64; i++) {
          await new Promise(resolve => setTimeout(resolve, 5000));
          const check = await fetch(url, { cache: 'no-store' });
          if (!check.ok) throw new Error('تعذر قراءة حالة الريلز');
          state = await check.json();
          renderFacebookReelStatus(state);
        }
      } catch {
        showToast('تعذر متابعة حالة الريلز. راجع الحالة قبل إعادة الطلب.', true);
        button.disabled = false;
      }
    }

    function updateBroadcastCount() {
      document.getElementById('broadcast-char-count').textContent =
        document.getElementById('broadcast-input').value.length + ' / 4000';
    }

    function setBroadcastText(type) {
      const input = document.getElementById('broadcast-input');
      const rates = currentRates?.parallel || {};
      const currencies = type === 'rates'
        ? [['USD', 'دولار كاش'], ['USD_CHECKS', 'دولار صكوك'], ['EUR', 'يورو']]
        : [['GOLD_SCRAP_18', 'ذهب كسر 18']];
      const lines = currencies.flatMap(([id, label]) => {
        const price = Number(rates[id] ?? rates[id.toLowerCase()]);
        if (!Number.isFinite(price) || price <= 0) return [];
        return [label + ': ' + price.toFixed(2) + (type === 'gold' ? ' د.ل للجرام' : ' د.ل لكل وحدة')];
      });
      if (!lines.length) return showToast('لا توجد أسعار محفوظة لهذا القالب', true);
      input.value = [type === 'rates' ? 'أسعار السوق الموازي' : 'أسعار الذهب', '', ...lines, '', 'أسعار استرشادية.'].join('\\n');
      updateBroadcastCount();
    }

    async function submitBroadcast() {
      const input = document.getElementById('broadcast-input');
      const message = input ? input.value.trim() : '';
      const check = document.getElementById('broadcast-test-check');
      const isTest = check ? check.checked : false;

      if (!message) {
        showToast('اكتب نص الرسالة أولاً', true);
        return;
      }

      const button = document.getElementById('broadcast-send');
      const target = document.getElementById('broadcast-target').value;
      button.disabled = true;
      showToast('جاري الإرسال...');
      try {
        const res = await fetch('/api/dashboard/broadcast-custom', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, isTest, target })
        });
        const data = await res.json();
        if (data.success) {
          showToast('تم إرسال المنشور بنجاح');
        } else {
          showToast('فشل الإرسال: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      } finally { button.disabled = false; }
    }

    async function clearLiveLogs() {
      try {
        const response = await fetch('/api/dashboard/clear-logs', { method: 'POST' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        renderLiveLogs([]);
        showToast('تم مسح السجلات');
      } catch (e) { showToast('تعذر مسح السجلات: ' + e.message, true); }
    }

    // ─── Currency Terms & Extraction Settings ───
    let currentTerms = (function() {
      try {
        const el = document.getElementById('initial-dashboard-state');
        if (el) {
          const state = JSON.parse(el.textContent || '{}');
          if (Array.isArray(state.terms)) return state.terms;
        }
      } catch (e) {}
      return [];
    })();
    let activeTestTerm = null;

    const FLAG_EMOJIS = {
      us: '🇺🇸', eu: '🇪🇺', gb: '🇬🇧', tr: '🇹🇷', tn: '🇹🇳', eg: '🇪🇬',
      ae: '🇦🇪', sa: '🇸🇦', qa: '🇶🇦', kw: '🇰🇼', jo: '🇯🇴', bh: '🇧🇭',
      cn: '🇨🇳', ca: '🇨🇦', ch: '🇨🇭', gold: '🪙', silver: '🥈', ly: '🇱🇾'
    };

    function getFlagEmoji(code) {
      if (!code) return '💵';
      return FLAG_EMOJIS[code.toLowerCase()] || '💵';
    }

    function renderTermsCards(termsToRender) {
      const container = document.getElementById('terms-cards-container');
      const badgeCount = document.getElementById('terms-count-badge');
      if (!container) return;

      const terms = termsToRender || currentTerms || [];
      if (badgeCount) badgeCount.textContent = String(terms.length);

      if (!terms || terms.length === 0) {
        container.innerHTML = '<div style="grid-column: 1/-1; text-align:center; padding:30px 16px; background:#0f172a; border-radius:12px; border:1px dashed #334155; color:#94a3b8;">' +
          '<div style="color:#fbbf24; margin-bottom:8px; display:flex; justify-content:center;">' + uiIcon('coins', 24) + '</div>' +
          '<div style="font-size:14px; font-weight:700; color:#f1f5f9; margin-bottom:4px;">لا توجد شروط عملات مضافة</div>' +
          '<div style="font-size:12px; margin-bottom:12px;">أضف عملة جديدة أو قم بالمزامنة من قاعدة البيانات</div>' +
          '<button class="btn btn-primary btn-sm" onclick="openTermModal()">' + uiIcon('plus', 14) + ' إضافة عملة جديدة</button>' +
        '</div>';
        return;
      }

      let html = '';
      for (const t of terms) {
        const flagEmoji = getFlagEmoji(t.flag);
        const minVal = Number(t.min).toFixed(2);
        const maxVal = Number(t.max).toFixed(2);
        const safeRegex = escapeHtml(t.regex || '');

        html += '<div class="term-card" id="term-card-' + escapeHtml(t.id) + '">' +
          '<div>' +
            '<div class="term-header">' +
              '<div class="term-title">' +
                '<span style="font-size:18px;">' + flagEmoji + '</span>' +
                '<span>' + escapeHtml(t.name) + '</span>' +
              '</div>' +
              '<span class="term-badge">' + escapeHtml(t.id) + '</span>' +
            '</div>' +
            '<div style="margin: 8px 0 6px 0;">' +
              '<div style="font-size:10px; color:#94a3b8; margin-bottom:2px;">شرط قبول السعر (نطاق المطابقة):</div>' +
              '<div class="term-range-badge">' +
                '<span>من </span>' +
                '<span class="font-num" style="color:#ffffff;">' + minVal + '</span>' +
                '<span> إلى </span>' +
                '<span class="font-num" style="color:#ffffff;">' + maxVal + ' د.ل</span>' +
                (t.isInverse ? '<span style="color:#f59e0b; font-size:10px; margin-right:4px;">(معكوس 1/x)</span>' : '') +
              '</div>' +
            '</div>' +
            '<div>' +
              '<div style="font-size:10px; color:#64748b; margin-bottom:2px;">نمط المطابقة (Regex):</div>' +
              '<div class="term-regex-box">' + safeRegex + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex; gap:4px; margin-top:4px; border-top:1px solid #334155; padding-top:8px;">' +
            '<button class="btn btn-secondary btn-sm" style="flex:1; font-size:11px;" onclick="openTermModal(' + jsArg(t.id) + ')">' + uiIcon('edit', 12) + ' تعديل</button>' +
            '<button class="btn btn-secondary btn-sm" style="flex:1; font-size:11px;" onclick="openTestTermModal(' + jsArg(t.id) + ')">' + uiIcon('flask', 12) + ' تجربة</button>' +
            '<button class="btn btn-danger btn-sm" style="padding:4px 8px; font-size:11px;" onclick="deleteTerm(' + jsArg(t.id) + ')" aria-label="حذف العملة" title="حذف العملة">' + uiIcon('trash', 12) + '</button>' +
          '</div>' +
        '</div>';
      }
      container.innerHTML = html;
    }

    function filterTermsCards() {
      const q = (document.getElementById('terms-search-input')?.value || '').trim().toLowerCase();
      if (!q) {
        renderTermsCards(currentTerms);
        return;
      }
      const filtered = currentTerms.filter(t => 
        t.name.toLowerCase().includes(q) || 
        t.id.toLowerCase().includes(q) ||
        (t.regex && t.regex.toLowerCase().includes(q))
      );
      renderTermsCards(filtered);
    }

    function openTermModal(termId) {
      const modal = document.getElementById('term-modal');
      const isEditInput = document.getElementById('term-modal-is-edit');
      const idInput = document.getElementById('term-modal-id');
      const nameInput = document.getElementById('term-modal-name');
      const flagInput = document.getElementById('term-modal-flag');
      const minInput = document.getElementById('term-modal-min');
      const maxInput = document.getElementById('term-modal-max');
      const keywordsInput = document.getElementById('term-modal-keywords');
      const regexInput = document.getElementById('term-modal-regex');
      const inverseInput = document.getElementById('term-modal-inverse');
      const titleEl = document.getElementById('term-modal-title');

      if (!modal) return;

      if (termId) {
        const term = currentTerms.find(t => t.id === termId);
        if (!term) return;
        if (titleEl) titleEl.textContent = 'تعديل شروط: ' + term.name + ' (' + term.id + ')';
        if (isEditInput) isEditInput.value = '1';
        if (idInput) {
          idInput.value = term.id;
          idInput.disabled = true;
        }
        if (nameInput) nameInput.value = term.name;
        if (flagInput) flagInput.value = term.flag || 'ly';
        if (minInput) minInput.value = term.min;
        if (maxInput) maxInput.value = term.max;
        if (regexInput) regexInput.value = term.regex;
        if (inverseInput) inverseInput.checked = Boolean(term.isInverse);
        if (keywordsInput) {
          const matchWords = term.regex.match(/\(\?:([^\)]+)\)/);
          if (matchWords && matchWords[1]) {
            keywordsInput.value = matchWords[1].split('|').slice(0, 5).join(', ');
          } else {
            keywordsInput.value = '';
          }
        }
      } else {
        if (titleEl) titleEl.textContent = 'إضافة عملة جديدة وشروط الاستخراج';
        if (isEditInput) isEditInput.value = '0';
        if (idInput) {
          idInput.value = '';
          idInput.disabled = false;
        }
        if (nameInput) nameInput.value = '';
        if (flagInput) flagInput.value = 'us';
        if (minInput) minInput.value = '9.00';
        if (maxInput) maxInput.value = '12.00';
        if (keywordsInput) keywordsInput.value = '';
        if (regexInput) regexInput.value = '(?:كود_العملة|الاسم)[^\\d]{0,40}(\\d{1,3}(?:[\\.,]\\d{1,4})?)(?:\\s+(?:بيع|شراء)?[^\\d]{0,15}(\\d{1,3}(?:[\\.,]\\d{1,4})?))?';
        if (inverseInput) inverseInput.checked = false;
      }

      modal.classList.remove('hidden');
    }

    function closeTermModal() {
      const modal = document.getElementById('term-modal');
      if (modal) modal.classList.add('hidden');
    }

    function autoGenerateRegexFromKeywords() {
      const keywordsRaw = document.getElementById('term-modal-keywords')?.value.trim();
      const code = document.getElementById('term-modal-id')?.value.trim();
      const name = document.getElementById('term-modal-name')?.value.trim();

      const wordsSet = new Set();
      if (code) wordsSet.add(code);
      if (name) wordsSet.add(name);

      if (keywordsRaw) {
        keywordsRaw.split(/[,،]+/).map(w => w.trim()).filter(Boolean).forEach(w => wordsSet.add(w));
      }

      if (wordsSet.size === 0) {
        showToast('اكتب بعض الكلمات الدلالية أولاً', true);
        return;
      }

      const specialChars = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', String.fromCharCode(92), '/'];
      const escapedWords = Array.from(wordsSet).map(w => {
        let res = '';
        for (let i = 0; i < w.length; i++) {
          const ch = w[i];
          if (specialChars.indexOf(ch) !== -1) res += String.fromCharCode(92) + ch;
          else res += ch;
        }
        return res;
      });
      const pattern = '(?:' + escapedWords.join('|') + ')[^0-9]{0,40}([0-9]+(?:[.,][0-9]+)?)(?:\\s+(?:بيع|شراء)?[^0-9]{0,15}([0-9]+(?:[.,][0-9]+)?))?';
      
      const regexInput = document.getElementById('term-modal-regex');
      if (regexInput) regexInput.value = pattern;
      showToast('تم توليد نمط Regex بنجاح');
    }

    async function saveTermModal() {
      const id = document.getElementById('term-modal-id')?.value.trim().toUpperCase();
      const name = document.getElementById('term-modal-name')?.value.trim();
      const flag = document.getElementById('term-modal-flag')?.value.trim() || 'ly';
      const min = parseFloat(document.getElementById('term-modal-min')?.value);
      const max = parseFloat(document.getElementById('term-modal-max')?.value);
      const regex = document.getElementById('term-modal-regex')?.value.trim();
      const isInverse = Boolean(document.getElementById('term-modal-inverse')?.checked);

      if (!id) {
        showToast('يرجى إدخال كود العملة الفريد (ID)', true);
        return;
      }
      if (!name) {
        showToast('يرجى إدخال اسم العملة', true);
        return;
      }
      if (isNaN(min) || isNaN(max)) {
        showToast('الحد الأدنى والأقصى يجب أن يكونا أرقاماً صحيحة', true);
        return;
      }
      if (min > max) {
        showToast('الحد الأدنى لا يمكن أن يتجاوز الحد الأقصى', true);
        return;
      }
      if (!regex) {
        showToast('يرجى كتابة أو توليد نمط المطابقة (Regex)', true);
        return;
      }

      showToast('جاري حفظ العملة في قاعدة البيانات...');
      try {
        const res = await fetch('/api/dashboard/settings/terms/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, name, flag, min, max, regex, isInverse })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          currentTerms = data.terms;
          renderTermsCards(currentTerms);
          closeTermModal();
        } else {
          showToast('فشل الحفظ: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function deleteTerm(termId) {
      const term = currentTerms.find(t => t.id === termId);
      const label = term ? term.name + ' (' + term.id + ')' : termId;
      if (!confirm('هل أنت متأكد من حذف العملة [' + label + '] من شروط الاستخراج؟')) {
        return;
      }

      showToast('جاري حذف العملة ' + termId + '...');
      try {
        const res = await fetch('/api/dashboard/settings/terms/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: termId })
        });
        const data = await res.json();
        if (data.success) {
          showToast(data.message);
          currentTerms = data.terms;
          renderTermsCards(currentTerms);
        } else {
          showToast('فشل الحذف: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ: ' + err.message, true);
      }
    }

    async function syncTermsFromDB() {
      showToast('جاري مزامنة شروط العملات من جدول قاعدة البيانات...');
      try {
        const res = await fetch('/api/dashboard/settings/terms/sync-db', { method: 'POST' });
        const data = await res.json();
        if (data.success) {
          currentTerms = data.terms;
          renderTermsCards(currentTerms);
          showToast('تمت مزامنة ' + currentTerms.length + ' عملة من قاعدة البيانات بنجاح');
        } else {
          showToast('فشل المزامنة: ' + data.error, true);
        }
      } catch (err) {
        showToast('خطأ بالاتصال: ' + err.message, true);
      }
    }

    function openTestTermModal(termId) {
      activeTestTerm = currentTerms.find(t => t.id === termId);
      if (!activeTestTerm) return;

      const modal = document.getElementById('test-term-modal');
      const infoEl = document.getElementById('test-term-info');
      const textInput = document.getElementById('test-term-text');
      const resultBox = document.getElementById('test-term-result');

      if (infoEl) {
        infoEl.innerHTML = 'اختبار عملة: <strong>' + escapeHtml(activeTestTerm.name) + ' (' + escapeHtml(activeTestTerm.id) + ')</strong> | ' +
          'النطاق المشروط: <strong style="color:#34d399;">[' + activeTestTerm.min + ' - ' + activeTestTerm.max + '] د.ل</strong>';
      }
      if (textInput) {
        textInput.value = 'سعر ' + activeTestTerm.name + ' كاش اليوم 9.60 بيع و 9.58 شراء في طرابلس';
      }
      if (resultBox) {
        resultBox.classList.add('hidden');
        resultBox.textContent = '';
      }
      if (modal) modal.classList.remove('hidden');
    }

    function closeTestTermModal() {
      const modal = document.getElementById('test-term-modal');
      if (modal) modal.classList.add('hidden');
      activeTestTerm = null;
    }

    async function executeTermTest() {
      if (!activeTestTerm) return;
      const text = document.getElementById('test-term-text')?.value.trim();
      const resultBox = document.getElementById('test-term-result');

      if (!text) {
        showToast('ألصق نصاً للاختبار أولاً', true);
        return;
      }

      if (resultBox) {
        resultBox.classList.remove('hidden');
        resultBox.style.background = '#0f172a';
        resultBox.style.border = '1px solid #334155';
        resultBox.innerHTML = '<span style="color:#38bdf8;">جاري فحص النص وتطبيق شروط الاستخراج...</span>';
      }

      try {
        const res = await fetch('/api/dashboard/settings/terms/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            regex: activeTestTerm.regex,
            min: activeTestTerm.min,
            max: activeTestTerm.max,
            isInverse: activeTestTerm.isInverse,
            text: text
          })
        });
        const data = await res.json();
        if (data.success && resultBox) {
          if (data.matched) {
            resultBox.style.background = data.withinRange ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)';
            resultBox.style.border = data.withinRange ? '1px solid #10b981' : '1px solid #f43f5e';
            resultBox.innerHTML = '<div style="font-weight:700; margin-bottom:4px; color:' + (data.withinRange ? '#34d399' : '#fda4af') + '">' + escapeHtml(data.message) + '</div>' +
              '<div style="font-size:11px; color:#cbd5e1;">النص المطابق: <code>' + escapeHtml(data.fullMatch || '') + '</code></div>' +
              '<div style="font-size:11px; color:#cbd5e1;">السعر المستخرج: <strong>' + Number(data.capturedValue) + '</strong> د.ل</div>' +
              '<div style="font-size:11px; color:#94a3b8;">شروط النطاق: [' + activeTestTerm.min + ' - ' + activeTestTerm.max + ']</div>';
          } else {
            resultBox.style.background = 'rgba(245, 158, 11, 0.15)';
            resultBox.style.border = '1px solid #f59e0b';
            resultBox.innerHTML = '<div style="color:#fbbf24; font-weight:700;">لم يتم التعرف على هذه العملة في النص المدخل</div>' +
              '<div style="font-size:11px; color:#94a3b8; margin-top:2px;">تأكد من أن النص يحتوي على إحدى الكلمات الدلالية المحددة في النمط.</div>';
          }
        }
      } catch (err) {
        if (resultBox) {
          resultBox.innerHTML = '<span style="color:#fda4af;">خطأ: ' + escapeHtml(err.message) + '</span>';
        }
      }
    }

    function startPolling() {
      if (pollTimer || document.visibilityState === 'hidden') return;
      pollTimer = setInterval(fetchDashboardData, pollInterval);
    }

    function stopPolling() {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }

    function closeAllModals() {
      closeRateModal();
      closeBroadcastPreviewModal();
      closeManualBatchModal();
      closeTermModal();
      closeTestTermModal();
    }

    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') closeAllModals();
    });

    document.addEventListener('click', function(e) {
      if (e.target && e.target.classList && e.target.classList.contains('modal-overlay')) {
        e.target.classList.add('hidden');
        if (e.target.id === 'test-term-modal') activeTestTerm = null;
      }
    });

    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'hidden') {
        stopPolling();
        stopFastWaPoll();
      } else {
        startPolling();
        fetchDashboardData(false);
        if (lastWaStatus === 'connecting' || lastWaStatus === 'scan_qr') {
          scheduleFastWaPoll();
        }
      }
    });

    // Load initial state
    try {
      const stateEl = document.getElementById('initial-dashboard-state');
      if (stateEl && stateEl.textContent) {
        const parsed = JSON.parse(stateEl.textContent.trim());
        if (parsed && parsed.rates) {
          currentRates = parsed.rates;
          renderUI(parsed);
        }
      }
    } catch (e) {}

    // Background fetch & visibility-aware polling
    fetchDashboardData();
    renderTermsCards(currentTerms);
    startPolling();
  </script>
</body>
</html>`;
}
