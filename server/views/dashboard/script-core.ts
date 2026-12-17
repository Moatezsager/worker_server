// Dashboard client script: helpers, authenticated fetch, polling.
// Concatenated in order by dashboard.html.ts. Item names are injected
// from dashboard/names.ts, the same source the server pre-render uses.
import { DASHBOARD_NAMES } from './names';
export const SCRIPT_CORE = `    function escapeHtml(value) {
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

    const NAMES = ${JSON.stringify(DASHBOARD_NAMES)};

    // Typo guard, mirroring server/utils/price-sanity.ts thresholds:
    // 2% dollar-linked, 2.5% metals, 3% other currencies. The server
    // re-checks and answers 409 until confirmSuspicious is sent.
    function suspiciousManualPrices(updates) {
      const parallel = (currentRates && currentRates.parallel) || {};
      const tight = ['USD', 'USD_CHECKS', 'USD_JBANK', 'USD_BCD', 'USD_NCB', 'USD_AB', 'USD_WB', 'USD_TR', 'USD_AE', 'USD_CN', 'EUR', 'GBP'];
      const found = [];
      for (const code of Object.keys(updates || {})) {
        const id = code.toUpperCase() === 'GOLD' ? 'GOLD_SCRAP_18' : code.toUpperCase();
        const current = Number(parallel[id] ?? parallel[id.toLowerCase()]);
        const proposed = Number(updates[code]);
        if (!Number.isFinite(current) || current <= 0 || !Number.isFinite(proposed) || proposed <= 0) continue;
        const threshold = tight.includes(id) ? 2 : (id.startsWith('GOLD') || id.startsWith('SILVER')) ? 2.5 : 3;
        const change = Math.abs(proposed - current) / current * 100;
        if (change > threshold) found.push({ code: id, name: NAMES[id.toLowerCase()] || id, current, proposed, change, threshold });
      }
      return found;
    }
    // Returns true when there is nothing suspicious or the admin confirms
    // the listed jumps explicitly; false means do not save.
    function confirmSuspiciousManualPrices(updates) {
      const found = suspiciousManualPrices(updates);
      if (!found.length) return true;
      const lines = found.map(item => item.name + ': الحالي ' + item.current + ' ← الجديد ' + item.proposed +
        ' (تغير ' + item.change.toFixed(2) + '٪، حد التنبيه ' + item.threshold + '٪)');
      return confirm('تنبيه: سعر شاذ مقارنة بالحالي، قد يكون خطأ مطبعياً. لم يُحفظ شيء بعد.\\n' +
        lines.join('\\n') + '\\nإن كان السعر صحيحاً اضغط موافق للحفظ.');
    }
`;
