import { escapeHtml, svgIcon } from './icons';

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
