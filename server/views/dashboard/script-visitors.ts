// Dashboard client script: visitors tab analytics.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_VISITORS = `    // ─── Visitors tab: Web data through /api/dashboard/web/* proxy ───
    let visitorsLoaded = false;
    async function webAdminFetch(path, options) {
      const res = await fetch('/api/dashboard/web/' + path, Object.assign({ cache: 'no-store' }, options || {}));
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && (data.error || data.message)) || 'تعذر الوصول إلى موقع الزوار حالياً.');
      // A 200 with an unparseable body is a broken reply, not empty data.
      if (data === null) throw new Error('وصل رد غير صالح من موقع الزوار؛ لم تُعرض بيانات فارغة بدلاً منه.');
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
      const results = await Promise.allSettled([loadVisitorMessages(), loadVisitorAnalytics(), loadVisitorTracking(), loadVisitorPush(), loadVisitorBroadcast(), loadVisitorRecords(), loadVisitorChanges(), loadVisitorErrorLogs(), loadWeeklyHarvest(), loadBotStatus(), loadApiStats(), loadWebOverview(), loadCblStatus(), loadWebReport(), loadLiveFeed(), loadAdminDevices()]);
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
    let visitorLiveRefreshing = false;
    async function refreshVisitorLive(manual) {
      // A slow stats reply must not stack overlapping refreshes on the timer.
      if (visitorLiveRefreshing) { if (manual) showToast('التحديث جارٍ الآن.'); return; }
      visitorLiveRefreshing = true;
      try {
        const results = await Promise.allSettled([loadWebOverview(), loadVisitorTracking()]);
        const failed = results.find(r => r.status === 'rejected');
        if (failed) {
          // Never fail silently: the values on screen are now stale.
          visitorsError('تعذر تحديث مؤشرات الزوار؛ القيم الظاهرة قديمة وليست لحظية.');
          if (manual) showToast('تعذر تحديث بعض مؤشرات الزوار.', true);
        } else {
          // Clear only this refresh's own stale banner, not another section's error.
          const box = document.getElementById('visitors-error');
          if (box.textContent.includes('تعذر تحديث مؤشرات الزوار')) visitorsError('');
          if (manual) showToast('حُدّثت مؤشرات الزوار.');
        }
      } finally { visitorLiveRefreshing = false; }
    }
    function visRequire(condition) {
      if (!condition) throw new Error('وصل رد غير صالح من موقع الزوار؛ لم تُعرض بيانات فارغة بدلاً منه.');
    }
    const visIsObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
    async function loadVisitorMessages() {
      const box = document.getElementById('visitors-messages');
      const messages = await webAdminFetch('messages?limit=50');
      visRequire(Array.isArray(messages));
      if (!messages.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا رسائل زوار بعد.</div>'; return; }
      const statusLabels = { new: 'جديدة', read: 'مقروءة', replied: 'تم الرد', sent_to_telegram: 'وصلت تلغرام', telegram_failed: 'تعذر إرسالها لتلغرام' };
      box.innerHTML = messages.map(m =>
        '<div style="border:1px solid #1e293b; border-radius:8px; padding:10px; margin-bottom:8px; font-size:12.5px;">' +
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;"><strong style="color:#e2e8f0;">' + escapeHtml(m.name || 'زائر') + '</strong>' +
        '<span style="color:#94a3b8;">' + escapeHtml(visDate(m.created_at)) + ' · ' + escapeHtml(statusLabels[m.status] || m.status || 'غير متاح') + '</span></div>' +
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
    // Only real numbers render as numbers: null/''/false must stay "—",
    // never collapse into an invented zero.
    const visIsNum = value => (typeof value === 'number' && Number.isFinite(value)) ||
      (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value)));
    const visNum = value => visIsNum(value) && Number(value) >= 0 ? Number(value).toLocaleString('ar-LY', { maximumFractionDigits: 1 }) : '—';
    // Counts are whole and non-negative. A fractional, negative or
    // non-finite "count" is a broken reply, not a number to round/truncate.
    const visIsCount = value => visIsNum(value) && Number.isInteger(Number(value)) && Number(value) >= 0;
    const visCount = value => visIsCount(value) ? Number(value).toLocaleString('ar-LY') : '—';
    const visPctText = (count, total) => {
      if (!visIsCount(count) || !visIsCount(total) || Number(total) <= 0 || Number(count) <= 0) return '0٪';
      const pct = Number(count) / Number(total) * 100;
      return pct < 1 ? 'أقل من 1٪' : Math.round(pct).toLocaleString('ar-LY') + '٪';
    };
    const visGrowth = value => !visIsNum(value)
      ? 'المقارنة غير متاحة'
      : '<span class="' + (Number(value) >= 0 ? 'up' : 'down') + '">' + (Number(value) > 0 ? '+' : Number(value) < 0 ? '−' : '') +
        Math.abs(Number(value)).toLocaleString('ar-LY', { maximumFractionDigits: 1 }) + '٪</span> عن الفترة السابقة';
    const visText = value => typeof value === 'string' ? value.trim() : '';
    // Join a composed label with its version once: the server may send
    // browser="Chrome 120" together with browserVersion="120.0.…".
    function visVersioned(base, version) {
      const label = visText(base), ver = visText(version);
      if (!label) return ver;
      if (!ver || label === ver) return label;
      const tokens = label.split(' ').filter(Boolean);
      if (tokens.includes(ver)) return label;
      const last = tokens[tokens.length - 1];
      if (ver.startsWith(last + '.')) return tokens.slice(0, -1).concat(ver).join(' ');
      return label + ' ' + ver;
    }
    const visDeviceType = raw => ({ mobile: 'هاتف', tablet: 'جهاز لوحي', desktop: 'كمبيوتر', computer: 'كمبيوتر',
      bot: 'أداة آلية', other: 'جهاز آخر', unknown: 'نوع غير محدد' })[visText(raw).toLowerCase()] || 'نوع غير محدد';
    // Location is shown only at the precision the server declares.
    // Country/unavailable/unknown precision must never resurrect a city
    // from legacy fields or from the composed location string, which may
    // carry a random IP-city. Unknown precision downgrades to country.
    function visLocation(l) {
      const declared = visText(l.locationAccuracy || l.locationPrecision || l.locationLevel || l.locationScope).toLowerCase();
      const status = visText(l.locationStatus).toLowerCase();
      const country = visText(l.locationCountry) || visText(l.locationCountryCode);
      if (['city', 'approximate_city', 'city_approximate'].includes(declared)) {
        const parts = [l.locationCity, l.locationRegion, l.locationCountry].map(visText).filter(Boolean).join('، ');
        return { place: visText(l.location) || parts || country || 'الموقع غير متاح', level: 'city',
          accuracy: 'مدينة تقريبية من الشبكة (ليست GPS)' };
      }
      if (['country', 'country_only', 'approximate_country'].includes(declared)) {
        return { place: country || 'الموقع غير متاح', accuracy: 'بلد تقريبي فقط من الشبكة؛ لا مدينة موثوقة' };
      }
      if (['local', 'private', 'lan'].includes(declared) || status === 'local') {
        return { place: 'شبكة محلية', accuracy: 'عنوان غير عام؛ لا موقع جغرافي' };
      }
      if (['pending', 'resolving', 'loading'].includes(declared) || status === 'pending') {
        return { place: 'الموقع غير متاح بعد', accuracy: 'جارٍ تحديد البلد من الشبكة' };
      }
      if (['limited', 'rate_limited', 'rate-limited'].includes(declared) || status === 'limited') {
        return { place: 'الموقع غير متاح بعد', accuracy: 'تحديد الموقع مؤجل بسبب حد الطلبات' };
      }
      if (['unavailable', 'none', 'unknown', 'missing'].includes(declared) ||
          ['unavailable', 'none', 'unknown', 'missing'].includes(status)) {
        return { place: 'الموقع غير متاح', accuracy: 'غير متاح من الشبكة' };
      }
      // No declared precision (including a bare legacy "approximate"):
      // a city in the payload is unproven, so show country only.
      return { place: country || 'الموقع غير متاح',
        accuracy: 'دقة الموقع غير معلنة؛ يُعرض البلد فقط إن توفر' };
    }
    function setVisitorDays(days) {
      visitorDays = days;
      [1, 7, 30].forEach(d => document.getElementById('vis-days-' + d).classList.toggle('active', d === days));
      loadVisitorAnalytics().then(() => { if (visitorDays === days) visitorsError(''); }).catch(e => visitorsError(e.message));
    }
    function visBreakdown(title, values, names) {
      // Percentages are shares of this classification's own total, not
      // silently of all pageviews: if classification is incomplete the
      // denominator differs from the views KPI and must be visible.
      // Synonym keys (direct/Direct) merge under one label; the tail
      // collapses into one "بقية التصنيفات" row.
      const merged = new Map();
      Object.entries(values).forEach(([name, value]) => {
        if (!visIsCount(value) || Number(value) <= 0) return;
        const label = (names && names[name]) || name;
        merged.set(label, (merged.get(label) || 0) + Number(value));
      });
      const all = [...merged.entries()].sort((a, b) => b[1] - a[1]);
      const total = all.reduce((sum, [, v]) => sum + v, 0);
      if (!all.length) return '<div class="vis-break"><h4>' + title + '</h4><div class="vis-empty">لا قيم مصنفة مسجلة في هذه الفترة.</div></div>';
      const entries = all.slice(0, 8);
      const rest = all.slice(8).reduce((sum, [, v]) => sum + v, 0);
      if (rest > 0) entries.push(['بقية التصنيفات', rest]);
      return '<div class="vis-break"><h4>' + title + '</h4>' +
        '<div class="vis-empty" style="margin-bottom:6px;">النسب من مجموع هذا التصنيف في الفترة: ' + visCount(total) + '</div>' +
        entries.map(([label, count]) => {
          const pct = count / total * 100;
          return '<div class="vis-break-row"><div class="vis-break-head"><span dir="auto" title="' + escapeHtml(label) + '">' + escapeHtml(label) +
            '</span><strong>' + visCount(count) + ' · ' + visPctText(count, total) + '</strong></div>' +
            '<div class="vis-break-track" role="img" aria-label="' + escapeHtml(label) + ' ' + visPctText(count, total) + '">' +
            '<div class="vis-break-fill" style="width:' + pct + '%"></div></div></div>';
        }).join('') + '</div>';
    }
    let visitorAnalyticsSeq = 0;
    async function loadVisitorAnalytics() {
      // Period switches race: only the newest request may render, and a
      // failure marks the numbers on screen as stale instead of passing
      // the previous period off as the selected one.
      const seq = ++visitorAnalyticsSeq;
      const days = visitorDays;
      try {
        const data = await webAdminFetch('analytics?days=' + days);
        if (seq !== visitorAnalyticsSeq) return;
        const breakdowns = ['pages', 'sources', 'deviceTypes', 'browsers', 'os'];
        const countFields = ['totalPageviews', 'totalVisitors', 'sessions', 'returningVisitors'];
        // A reply for a different period than selected, fractional or
        // negative counts, duplicate trend dates, or a multi-session
        // count above the visitor count cannot be displayed as fact.
        visRequire(visIsObject(data) && visIsObject(data.summary) && Array.isArray(data.trend) &&
          (data.days === undefined || (visIsCount(data.days) && Number(data.days) === days)) &&
          countFields.every(key => data.summary[key] === undefined || data.summary[key] === null || visIsCount(data.summary[key])) &&
          ['pageviewGrowth', 'visitorGrowth'].every(key =>
            data.summary[key] === undefined || data.summary[key] === null || visIsNum(data.summary[key])) &&
          data.trend.every(d => visIsObject(d) && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d.date || '') &&
            visIsCount(d.pageviews) && visIsCount(d.visitors)) &&
          new Set(data.trend.map(d => d.date)).size === data.trend.length &&
          breakdowns.every(key => visIsObject(data[key]) &&
            Object.values(data[key]).every(v => visIsCount(v))) &&
          !(visIsCount(data.summary.returningVisitors) && visIsCount(data.summary.totalVisitors) &&
            Number(data.summary.returningVisitors) > Number(data.summary.totalVisitors)));
        const s = data.summary;
        const incomplete = data.source === 'local' || data.truncated === true;
        const set = (id, value) => { document.getElementById(id).textContent = value; };
        set('kpi-views', visCount(s.totalPageviews));
        set('kpi-visitors', visCount(s.totalVisitors));
        set('kpi-sessions', visCount(s.sessions));
        set('kpi-returning', visCount(s.returningVisitors));
        // Growth from an incomplete/local result is not a comparison.
        document.getElementById('kpi-views-sub').innerHTML = incomplete ? 'المقارنة غير متاحة لنتيجة غير مكتملة' : visGrowth(s.pageviewGrowth);
        document.getElementById('kpi-visitors-sub').innerHTML = incomplete ? 'المقارنة غير متاحة لنتيجة غير مكتملة' : visGrowth(s.visitorGrowth);
        const warn = [];
        if (data.trackingEnabled === false) warn.push('تسجيل الزيارات متوقف من إعدادات الموقع؛ المعروض بيانات سابقة فقط.');
        const health = data.writeHealth;
        if (visIsObject(health) && visIsCount(health.localOnly) && Number(health.localOnly) > 0) {
          const since = visDate(health.since);
          warn.push('تعذر تأكيد الحفظ البعيد لـ ' + visCount(health.localOnly) + ' مشاهدة حُفظت محلياً' +
            (since !== 'غير متاح' ? ' منذ بدء تشغيل موقع الزوار (' + since + ')' : ' منذ بدء تشغيل موقع الزوار') +
            '؛ هذا العدد تراكمي منذ التشغيل وليس خاصاً بالفترة المعروضة، وقد تنقص تلك المشاهدات من التقرير.');
        }
        if (incomplete) warn.push('الأرقام قد تكون غير مكتملة، ومقارنة النمو معطلة لهذه النتيجة.');
        const trend = [...data.trend].sort((a, b) => a.date.localeCompare(b.date));
        const trendViews = trend.reduce((sum, d) => sum + Number(d.pageviews), 0);
        if (visIsCount(s.totalPageviews) && trend.length && trendViews !== Number(s.totalPageviews)) {
          warn.push('مجموع مشاهدات الرسم اليومي (' + visCount(trendViews) + ') لا يساوي مشاهدات الفترة (' +
            visCount(s.totalPageviews) + ')؛ أحد الرقمين غير مكتمل فلا يُجمعان ولا يُقارنان كأنهما شيء واحد.');
        }
        if (visIsCount(s.totalPageviews) && breakdowns.some(key =>
            Object.values(data[key]).reduce((sum, v) => sum + Number(v), 0) !== Number(s.totalPageviews))) {
          warn.push('مجموع قيم بعض التصنيفات لا يساوي مشاهدات الفترة؛ نسب كل تصنيف محسوبة من مجموع قيمه المصنفة فقط كما هو مكتوب فوقه.');
        }
        const fetchedAt = new Date().toLocaleTimeString('ar-LY', { timeZone: 'Africa/Tripoli', hour: '2-digit', minute: '2-digit' });
        document.getElementById('visitors-analytics-warn').innerHTML =
          warn.map(w => '<div class="vis-warn">' + escapeHtml(w) + '</div>').join('') +
          '<div class="vis-empty" style="margin-top:6px;">أرقام الفترة كما وصلت عند ' + fetchedAt +
          ' بتوقيت طرابلس؛ لا تتحدث تلقائياً مع مؤشر الاتصالات.</div>';
        const trendTitle = document.getElementById('visitors-trend-title');
        if (trendTitle) trendTitle.textContent = trend.length
          ? 'الحركة اليومية من ' + trend[0].date + ' إلى ' + trend[trend.length - 1].date + ' (معرّفات زوار كل يوم لا تُجمع عبر الأيام)'
          : 'الحركة اليومية';
        const max = Math.max(1, ...trend.map(d => Math.max(Number(d.pageviews), Number(d.visitors))));
        const trendAny = trend.some(d => Number(d.pageviews) > 0 || Number(d.visitors) > 0);
        document.getElementById('visitors-trend').innerHTML = !trend.length || !trendAny
          ? '<div class="vis-empty">لا مشاهدات مسجلة لهذه الفترة بعد.</div>'
          : '<div class="vis-trend" role="img" aria-label="رسم الحركة اليومية للمشاهدات والزوار">' + trend.map(d => {
              const views = Number(d.pageviews), visitors = Number(d.visitors);
              const label = d.date.slice(5);
              const bar = value => value > 0 ? Math.max(2, Math.round(value / max * 96)) : 0;
              return '<div class="vis-trend-day" title="' + escapeHtml(d.date) + ': ' + visCount(views) + ' مشاهدة، ' + visCount(visitors) + ' معرّف زائر في ذلك اليوم">' +
                '<div class="vis-trend-bars">' +
                '<div class="vis-trend-bar views" style="height:' + bar(views) + 'px"></div>' +
                '<div class="vis-trend-bar visitors" style="height:' + bar(visitors) + 'px"></div></div>' +
                '<div class="vis-trend-label">' + escapeHtml(label) + '</div></div>';
            }).join('') + '</div>';
        const pageNames = { '/': 'الأسعار (الرئيسية)', '/api': 'بوابة المطورين', '/contact': 'اتصل بنا', '/about': 'عن المنصة', '/privacy': 'الخصوصية', '/terms': 'شروط الاستخدام' };
        const deviceNames = { Mobile: 'هاتف', mobile: 'هاتف', Tablet: 'جهاز لوحي', tablet: 'جهاز لوحي', Desktop: 'كمبيوتر', desktop: 'كمبيوتر', Bot: 'أداة آلية', bot: 'أداة آلية', Other: 'جهاز آخر', other: 'جهاز آخر', Unknown: 'غير محدد', unknown: 'غير محدد' };
        document.getElementById('visitors-breakdowns').innerHTML =
          visBreakdown('أكثر الصفحات زيارة', data.pages, pageNames) +
          visBreakdown('مصادر الزيارة', data.sources, { direct: 'دخول مباشر', Direct: 'دخول مباشر', DIRECT: 'دخول مباشر', unknown: 'غير محدد', Unknown: 'غير محدد' }) +
          visBreakdown('أنواع الأجهزة', data.deviceTypes, deviceNames) +
          visBreakdown('المتصفحات', data.browsers, { unknown: 'غير محدد', Unknown: 'غير محدد', other: 'أخرى', Other: 'أخرى' }) +
          visBreakdown('أنظمة التشغيل', data.os, { unknown: 'غير محدد', Unknown: 'غير محدد', other: 'أخرى', Other: 'أخرى' });
      } catch (e) {
        if (seq !== visitorAnalyticsSeq) return;
        document.getElementById('visitors-analytics-warn').innerHTML =
          '<div class="vis-warn">تعذر تحديث تحليلات الفترة المحددة؛ الأرقام الظاهرة قديمة ولا تخص بالضرورة هذه الفترة.</div>';
        throw e;
      }
    }
    let visitorLogs = [], visitorTrackingEnabled = null, visitorLogsStamp = '';
    let visitorTrackingSeq = 0, visitorTrackingStale = false;
    const visParseTime = value => {
      if (value === null || value === undefined || value === '' || value === false) return NaN;
      if (typeof value === 'number' || /^[0-9]+$/.test(String(value).trim())) {
        const n = Number(value);
        if (!Number.isFinite(n) || n <= 0) return NaN;
        // Epoch seconds vs milliseconds: treating seconds as ms rendered 1970.
        return n < 1000000000000 ? n * 1000 : n;
      }
      const text = String(value).trim();
      // SQLite CURRENT_TIMESTAMP and naive ISO strings are UTC here;
      // parsing them as the viewer's local time shifted every reading.
      const normalized = /^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]+)?)?$/.test(text)
        ? text.replace(' ', 'T') + 'Z' : text;
      const time = new Date(normalized).getTime();
      return Number.isFinite(time) && time > 0 ? time : NaN;
    };
    const visDate = value => {
      const time = visParseTime(value);
      return Number.isFinite(time)
        ? new Date(time).toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
        : 'غير متاح';
    };
    async function loadVisitorTracking() {
      const seq = ++visitorTrackingSeq;
      try {
        const data = await webAdminFetch('tracking/logs');
        if (seq !== visitorTrackingSeq) return;
        visRequire(visIsObject(data) && Array.isArray(data.logs) && data.logs.every(visIsObject));
        visitorTrackingEnabled = typeof data.trackingEnabled === 'boolean' ? data.trackingEnabled : null;
        const wasStale = visitorTrackingStale;
        visitorTrackingStale = false;
        const stamp = JSON.stringify(data.logs) + '|' + visitorTrackingEnabled;
        if (stamp === visitorLogsStamp) { if (wasStale) renderVisitorTracking(); return; }
        visitorLogsStamp = stamp;
        visitorLogs = data.logs;
        renderVisitorTracking();
      } catch (e) {
        if (seq !== visitorTrackingSeq) return;
        if (!visitorTrackingStale) { visitorTrackingStale = true; renderVisitorTracking(); }
        throw e;
      }
    }
    // One card per stable device id, as in the Android app: counting
    // raw rows as devices inflated both the online and total counts
    // whenever the log carried duplicate rows for one device. Rows
    // without an id stay separate; exact duplicate snapshots drop out
    // before counters sum; an invalid counter stays unknown.
    function visMergeDevices(logs) {
      const seen = new Set();
      const unique = logs.filter(l => {
        const key = Object.keys(l).sort().map(k => k + '=' + JSON.stringify(l[k])).join('|');
        if (seen.has(key)) return false;
        seen.add(key); return true;
      });
      const groups = new Map();
      unique.forEach((l, index) => {
        const id = visText(l.deviceId) || visText(l.id);
        const key = id ? 'id:' + id : 'row:' + index;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(l);
      });
      const counter = (rows, field) => {
        const present = rows.filter(r => Object.prototype.hasOwnProperty.call(r, field) && r[field] !== null && r[field] !== undefined);
        if (!present.length || present.some(r => !visIsCount(r[field]))) return null;
        return present.reduce((sum, r) => sum + Number(r[field]), 0);
      };
      const timeOf = (rows, fields) => {
        const times = rows.flatMap(r => fields.map(f => visParseTime(r[f]))).filter(Number.isFinite);
        return times.length ? Math.max(...times) : NaN;
      };
      return [...groups.entries()].map(([key, rows]) => {
        const sorted = [...rows].sort((a, b) =>
          (visParseTime(b.last_active || b.timestamp) || 0) - (visParseTime(a.last_active || a.timestamp) || 0));
        const pageMap = new Map();
        rows.forEach(r => {
          if (Array.isArray(r.pages)) r.pages.forEach(pg => {
            const path = visText(pg && pg.path) || (typeof pg === 'string' ? pg : '');
            if (!path) return;
            const views = pg && visIsCount(pg.views) ? Number(pg.views) : null;
            const prev = pageMap.get(path);
            pageMap.set(path, prev === undefined ? views : (prev === null || views === null ? null : prev + views));
          });
          const current = visText(r.currentPage) || visText(r.page) || visText(r.lastPage);
          if (current && !pageMap.has(current)) pageMap.set(current, null);
        });
        const firstTimes = rows.flatMap(r => [visParseTime(r.firstVisit), visParseTime(r.firstSeenAt)]).filter(Number.isFinite);
        return {
          key, rows, latest: sorted[0],
          online: rows.some(r => r.isOnline === true),
          visits: counter(rows, 'visits'), connections: counter(rows, 'connections'),
          pageViews: counter(rows, 'pageViews'), activeSockets: counter(rows, 'activeSockets'),
          firstSeen: firstTimes.length ? Math.min(...firstTimes) : NaN,
          lastActive: timeOf(rows, ['last_active', 'timestamp']),
          lastVisit: timeOf(rows, ['lastVisit']),
          pages: [...pageMap.entries()].map(([path, views]) => ({ path, views })),
        };
      });
    }
    function renderVisitorTracking() {
      const box = document.getElementById('visitors-tracking');
      if (!box) return;
      const search = (document.getElementById('vis-search').value || '').trim().toLowerCase();
      const status = document.getElementById('vis-status-filter').value;
      const sortBy = document.getElementById('vis-sort').value;
      const devices = visMergeDevices(visitorLogs);
      const online = devices.filter(d => d.online).length;
      const mergedAway = visitorLogs.length - devices.length;
      document.getElementById('visitors-tracking-count').textContent =
        visCount(online) + ' جهاز متصل الآن · ' + visCount(devices.length) + ' جهاز في السجل المؤقت' +
        (mergedAway > 0 ? ' · دُمجت ' + visCount(mergedAway) + ' صفوف إضافية لنفس الأجهزة' : '') +
        (visitorTrackingStale ? ' · قديم، تعذر التحديث' : '');
      const trackingWarn = [];
      if (visitorTrackingStale) trackingWarn.push('تعذر تحديث سجل الزوار؛ الظاهر آخر نسخة وصلت وقد لا تعكس المتصلين الآن.');
      if (visitorTrackingEnabled === false) trackingWarn.push('جمع سجل الزوار متوقف حالياً؛ البيانات الظاهرة سابقة لإيقافه.');
      document.getElementById('visitors-tracking-warn').innerHTML =
        trackingWarn.map(w => '<div class="vis-warn">' + escapeHtml(w) + '</div>').join('');
      const toggleBtn = document.getElementById('vis-tracking-toggle');
      toggleBtn.textContent = visitorTrackingEnabled === null ? 'حالة التتبع غير معروفة — حدّث'
        : visitorTrackingEnabled ? 'إيقاف تتبع الزوار' : 'تفعيل تتبع الزوار';
      const pageNames = { '/': 'الرئيسية', '/api': 'المطورون', '/contact': 'تواصل', '/about': 'حول', '/privacy': 'الخصوصية', '/terms': 'الشروط' };
      const searchText = d => {
        const loc = visLocation(d.latest);
        const parts = [loc.place, loc.accuracy, d.online ? 'متصل الآن' : 'غير متصل',
          d.visits, d.connections, d.pageViews];
        if (loc.level === 'city') parts.push(d.latest.locationCity, d.latest.locationRegion, d.latest.locationCountry);
        d.rows.forEach(l => {
          // Raw location fields are deliberately excluded: a suppressed
          // city must not be findable (or leak) through search.
          parts.push(l.deviceName, l.deviceModel, l.deviceVendor, visDeviceType(l.deviceType),
            visVersioned(l.os || l.osName, l.osVersion),
            visVersioned(l.browser || l.browserName, l.browserVersion),
            l.networkProvider, l.networkAsn, l.language, l.ip, l.currentPage);
        });
        d.pages.forEach(pg => parts.push(pg.path, pageNames[pg.path] || ''));
        return parts.filter(v => v !== null && v !== undefined).join(' ').toLowerCase();
      };
      const filtered = devices.filter(d =>
        (status === 'all' || d.online === (status === 'online')) &&
        (!search || searchText(d).includes(search)));
      filtered.sort((a, b) => sortBy === 'visits'
        ? (b.visits ?? -1) - (a.visits ?? -1) || (b.lastActive || 0) - (a.lastActive || 0)
        : sortBy === 'recent' ? (b.lastActive || 0) - (a.lastActive || 0)
        : a.online !== b.online ? (a.online ? -1 : 1) : (b.lastActive || 0) - (a.lastActive || 0));
      if (!filtered.length) {
        box.innerHTML = '<div class="vis-empty">' + (devices.length ? 'لا أجهزة مطابقة للبحث أو التصفية.' : visitorTrackingStale ? 'تعذر جلب سجل الزوار.' : 'لا أجهزة زوار مسجلة في السجل المؤقت بعد.') + '</div>';
        return;
      }
      box.innerHTML = filtered.slice(0, 100).map(d => {
        const l = d.latest;
        const loc = visLocation(l);
        const typeLabel = visDeviceType(l.deviceType);
        const name = visText(l.deviceName) || visText(l.deviceModel) || typeLabel;
        const osLabel = visVersioned(l.os || l.osName, l.osVersion) || 'نظام غير محدد';
        const browserLabel = visVersioned(l.browser || l.browserName, l.browserVersion) || 'متصفح غير محدد';
        const meta = [loc.place, typeLabel, osLabel, browserLabel].map(escapeHtml).join(' · ');
        const pages = d.pages.length
          ? d.pages.map(pg => (pageNames[pg.path] || pg.path) + (pg.views === null ? '' : ' ×' + visCount(pg.views))).join('، ')
          : 'غير متاح';
        const row = (label, value) => '<div><dt>' + label + '</dt><dd dir="auto">' + escapeHtml(value || 'غير متاح') + '</dd></div>';
        const screen = visIsCount(l.screenWidth) && visIsCount(l.screenHeight) &&
          Number(l.screenWidth) > 0 && Number(l.screenHeight) > 0 ? l.screenWidth + '×' + l.screenHeight : '';
        return '<article class="vis-visitor"><div class="vis-visitor-top"><div style="min-width:0;">' +
          '<div class="vis-visitor-name" dir="auto">' + escapeHtml(name) + '</div>' +
          '<div class="vis-visitor-meta">' + meta + '<br>آخر نشاط: ' + escapeHtml(visDate(d.lastActive)) +
          ' · زيارات في السجل: ' + visCount(d.visits) + ' · اتصالات في السجل: ' + visCount(d.connections) +
          (l.currentPage ? ' · الصفحة الحالية: ' + escapeHtml(pageNames[l.currentPage] || l.currentPage) : '') + '</div></div>' +
          '<span class="vis-status ' + (d.online ? 'on' : 'off') + '">' + (d.online ? 'متصل الآن' : 'غير متصل') + '</span></div>' +
          '<details><summary>تفاصيل الجهاز والشبكة</summary><dl>' +
          row('الشركة / الطراز', [l.deviceVendor, l.deviceModel].map(visText).filter(Boolean).join(' ')) +
          row('نوع الجهاز', typeLabel) +
          row('نظام التشغيل', osLabel) +
          row('المتصفح', browserLabel) +
          row('اللغة', l.language) +
          row('حجم الشاشة', screen) +
          row('الموقع المعروض', loc.place) +
          row('دقة الموقع', loc.accuracy) +
          row('مزود الشبكة', [l.networkProvider, l.networkAsn].map(visText).filter(Boolean).join(' ')) +
          '<div><dt>عنوان الشبكة IP</dt><dd dir="ltr" style="text-align:right;">' + escapeHtml(l.ip || 'غير متاح') + '</dd></div>' +
          row('الصفحات', pages) +
          row('مشاهدات الصفحات في السجل', visCount(d.pageViews)) +
          '<div><dt>أول زيارة مسجلة</dt><dd>' + escapeHtml(visDate(d.firstSeen)) + '</dd></div>' +
          '<div><dt>آخر زيارة مسجلة</dt><dd>' + escapeHtml(visDate(d.lastVisit)) + '</dd></div>' +
          '<div><dt>آخر نشاط</dt><dd>' + escapeHtml(visDate(d.lastActive)) + '</dd></div>' +
          row('اتصالات نشطة الآن', d.online ? visCount(d.activeSockets) : '0') +
          '</dl></details></article>';
      }).join('') + (filtered.length > 100 ? '<div class="vis-empty">تُعرض أول 100 بطاقة من ' + visCount(filtered.length) + ' مطابقة؛ ضيّق البحث لعرض غيرها.</div>' : '');
    }
    let visitorTrackingBusy = false;
    async function toggleVisitorTracking() {
      // The Web endpoint flips blindly, so never flip from a stale view:
      // re-read the real state first, abort if it moved since display,
      // send the intended target, and verify what actually landed.
      if (visitorTrackingBusy) return;
      if (visitorTrackingEnabled === null) {
        try { await loadVisitorTracking(); showToast('حُدّثت حالة التتبع؛ راجعها ثم اضغط من جديد.'); }
        catch (e) { showToast(e.message, true); }
        return;
      }
      visitorTrackingBusy = true;
      const toggleBtn = document.getElementById('vis-tracking-toggle');
      toggleBtn.disabled = true;
      try {
        const assumed = visitorTrackingEnabled;
        await loadVisitorTracking();
        if (visitorTrackingEnabled !== assumed) {
          showToast('تغيّرت حالة التتبع منذ آخر عرض؛ حدّثنا الحالة ولم نغيّر شيئاً.', true);
          return;
        }
        const target = !assumed;
        if (!confirm(target ? 'تفعيل جمع سجل الزوار من جديد؟' : 'إيقاف جمع سجل الزوار؟ ستتوقف بيانات الموقع والجهاز الجديدة.')) return;
        const data = await webAdminFetch('tracking/toggle', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: target }) });
        visRequire(visIsObject(data) && typeof data.enabled === 'boolean');
        visitorTrackingEnabled = data.enabled;
        visitorLogsStamp = '';
        if (data.enabled !== target) {
          showToast('لم تصل الحالة المطلوبة؛ الحالة الفعلية الآن: ' + (data.enabled ? 'مفعّل' : 'متوقف') + '.', true);
        } else {
          showToast(data.enabled ? 'فُعّل تتبع الزوار.' : 'أُوقف تتبع الزوار.');
        }
        await loadVisitorTracking();
      } catch (e) { showToast(e.message, true); }
      finally { visitorTrackingBusy = false; toggleBtn.disabled = false; }
    }
    async function clearVisitorTracking() {
      if (!confirm('مسح سجل الزوار الحالي كله؟ لا يمكن التراجع.')) return;
      try {
        const cleared = await webAdminFetch('tracking/clear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        visRequire(visIsObject(cleared) && cleared.success !== false);
        visitorLogsStamp = '';
        showToast('مُسح سجل الزوار.');
        await loadVisitorTracking();
      } catch (e) { showToast(e.message, true); }
    }
    async function loadVisitorPush() {
      const box = document.getElementById('visitors-push-status');
      const data = await webAdminFetch('push/status');
      visRequire(visIsObject(data));
      box.textContent = (data.degraded === true
        ? 'تعذرت قراءة اشتراكات Push من قاعدة البيانات؛ العدد غير مؤكد والإرسال موقوف حتى تعود القراءة'
        : 'اشتراكات Push مسجلة: ' + visCount(data.subscribers) + ' (اشتراكات متصفح، ليست أشخاصاً مؤكدين)') +
        (data.sending === true ? ' · يوجد إرسال جارٍ الآن' : data.sending === false ? '' : ' · حالة الإرسال غير معروفة');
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
      // Publishing and its log live in Worker; Dollar's local copy is stale.
      const workerFetch = async path => {
        const res = await fetch('/api/dashboard/' + path, { cache: 'no-store' });
        const data = await res.json().catch(() => null);
        if (!res.ok || data === null) throw new Error('تعذر جلب سجل النشر من Worker.');
        return data;
      };
      const [summary, page] = await Promise.all([workerFetch('broadcast-log/summary'), workerFetch('broadcast-log?limit=25')]);
      visRequire(visIsObject(summary) && visIsObject(page) && Array.isArray(page.rows));
      summaryBox.textContent = 'آخر 24 ساعة: ' + visCount(summary.successful24h) + ' ناجح من ' + visCount(summary.total24h) +
        (visIsNum(summary.successRate24h) && Number(summary.successRate24h) >= 0 && Number(summary.successRate24h) <= 100
          ? ' (' + visNum(summary.successRate24h) + '٪)' : '') +
        ' · فاشل: ' + visCount(summary.failed24h);
      const rows = page.rows;
      if (!rows.length) { logBox.innerHTML = '<div style="color:#64748b; font-size:12px;">لا سجلات نشر بعد.</div>'; return; }
      const statusLabels = { success: 'نجح', success_after_retry: 'نجح بعد إعادة', failed: 'فشل' };
      logBox.innerHTML = rows.map(r =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<span style="color:#e2e8f0;">' + escapeHtml(r.platform || 'غير متاح') + ' · ' + escapeHtml(r.currency_ids || 'غير متاح') + '</span>' +
        '<span style="color:' + (r.status === 'failed' ? '#fda4af' : '#6ee7b7') + ';">' + escapeHtml(statusLabels[r.status] || r.status || 'غير متاح') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(visDate(r.created_at)) + '</span></div>' +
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
      visRequire(visIsObject(data) && Array.isArray(data.records));
      const records = data.records;
      if (!records.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا سجلات لهذه العملة بعد.</div>'; return; }
      box.innerHTML = records.slice(0, 100).map(r =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center; border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<span style="color:#94a3b8;">' + escapeHtml(visDate(r.recorded_at)) + '</span>' +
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
      visRequire(Array.isArray(changes));
      if (!changes.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا تغيرات مسجلة حالياً.</div>'; return; }
      box.innerHTML = changes.slice(0, 50).map(c =>
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<span style="color:#e2e8f0;">' + escapeHtml(c.currencyName || c.currencyCode || 'غير متاح') + '</span>' +
        '<span style="color:#cbd5e1;">' + escapeHtml(c.oldPrice ?? '—') + ' ← ' + escapeHtml(c.newPrice ?? '—') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(c.source || 'غير متاح') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(visDate(c.timestamp)) + '</span></div>'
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
      visRequire(visIsObject(data) && Array.isArray(data.logs));
      const logs = data.logs;
      if (!logs.length) { box.innerHTML = '<div style="color:#64748b; font-size:12px;">لا سجلات أخطاء حالياً.</div>'; return; }
      box.innerHTML = logs.map(l =>
        '<div style="border-bottom:1px solid #1e293b; padding:7px 0; font-size:12.5px;">' +
        '<div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">' +
        '<span style="color:#fda4af;">' + escapeHtml(l.message || 'خطأ غير معروف') + '</span>' +
        '<span style="color:#94a3b8;">' + escapeHtml(visDate(l.created_at)) + '</span></div>' +
        '<div style="color:#94a3b8; font-size:11.5px;">' + escapeHtml([l.context, l.url].filter(Boolean).join(' · ')) + '</div></div>'
      ).join('');
    }
    async function clearVisitorErrorLogs() {
      if (!confirm('مسح جميع سجلات الأخطاء؟')) return;
      try { await webAdminFetch('error-logs', { method: 'DELETE' }); showToast('تم تنظيف سجل الأخطاء.'); await loadVisitorErrorLogs(); }
      catch (e) { showToast(e.message, true); }
    }
`;
