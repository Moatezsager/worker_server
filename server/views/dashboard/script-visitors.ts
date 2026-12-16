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
      const statusLabels = { new: 'جديدة', read: 'مقروءة', replied: 'تم الرد' };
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
    const visNum = value => visIsNum(value) ? Number(value).toLocaleString('ar-LY') : '—';
    const visGrowth = value => !visIsNum(value)
      ? 'المقارنة غير متاحة'
      : '<span class="' + (Number(value) >= 0 ? 'up' : 'down') + '">' + (Number(value) > 0 ? '+' : '') + visNum(value) + '%</span> عن الفترة السابقة';
    function setVisitorDays(days) {
      visitorDays = days;
      [1, 7, 30].forEach(d => document.getElementById('vis-days-' + d).classList.toggle('active', d === days));
      loadVisitorAnalytics().then(() => { if (visitorDays === days) visitorsError(''); }).catch(e => visitorsError(e.message));
    }
    function visBreakdown(title, values, names) {
      // Percentages are shares of the full distribution, not of the
      // eight rows that fit: the tail collapses into one "أخرى" row.
      const all = Object.entries(values).filter(([, v]) => Number(v) > 0).sort((a, b) => Number(b[1]) - Number(a[1]));
      const total = all.reduce((sum, [, v]) => sum + Number(v), 0);
      if (!all.length) return '<div class="vis-break"><h4>' + title + '</h4><div class="vis-empty">لا بيانات مسجلة بعد.</div></div>';
      const entries = all.slice(0, 8);
      const rest = all.slice(8).reduce((sum, [, v]) => sum + Number(v), 0);
      if (rest > 0) entries.push(['__other__', rest]);
      return '<div class="vis-break"><h4>' + title + '</h4>' + entries.map(([name, count]) => {
        const pct = Math.round(Number(count) / total * 100);
        const label = name === '__other__' ? 'أخرى' : (names && names[name]) || name;
        return '<div class="vis-break-row"><div class="vis-break-head"><span dir="auto" title="' + escapeHtml(label) + '">' + escapeHtml(label) +
          '</span><strong>' + visNum(count) + ' · ' + visNum(pct) + '%</strong></div>' +
          '<div class="vis-break-track" role="img" aria-label="' + escapeHtml(label) + ' ' + pct + '%">' +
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
        visRequire(visIsObject(data) && visIsObject(data.summary) && Array.isArray(data.trend) &&
          data.trend.every(d => visIsObject(d) && typeof d.date === 'string' && visIsNum(d.pageviews) && visIsNum(d.visitors)) &&
          breakdowns.every(key => visIsObject(data[key]) &&
            Object.values(data[key]).every(v => visIsNum(v) && Number(v) >= 0)));
        const s = data.summary;
        const set = (id, value) => { document.getElementById(id).textContent = value; };
        set('kpi-views', visNum(s.totalPageviews));
        set('kpi-visitors', visNum(s.totalVisitors));
        set('kpi-sessions', visNum(s.sessions));
        set('kpi-returning', visNum(s.returningVisitors));
        document.getElementById('kpi-views-sub').innerHTML = visGrowth(s.pageviewGrowth);
        document.getElementById('kpi-visitors-sub').innerHTML = visGrowth(s.visitorGrowth);
        const warn = [];
        if (data.trackingEnabled === false) warn.push('تسجيل الزيارات متوقف من إعدادات الموقع؛ المعروض بيانات سابقة فقط.');
        const health = data.writeHealth;
        if (visIsObject(health) && visIsNum(health.localOnly) && Number(health.localOnly) > 0) {
          const since = visDate(health.since);
          warn.push('تعذر تأكيد الحفظ البعيد لـ ' + visNum(health.localOnly) + ' مشاهدة حُفظت محلياً' +
            (since !== 'غير متاح' ? ' منذ بدء تشغيل موقع الزوار (' + since + ')' : ' منذ بدء تشغيل موقع الزوار') +
            '؛ هذا العدد تراكمي منذ التشغيل وليس خاصاً بالفترة المعروضة، وقد تنقص تلك المشاهدات من التقرير.');
        }
        if (data.source === 'local' || data.truncated) warn.push('الأرقام قد تكون غير مكتملة، ومقارنة النمو معطلة لهذه النتيجة.');
        document.getElementById('visitors-analytics-warn').innerHTML = warn.map(w => '<div class="vis-warn">' + escapeHtml(w) + '</div>').join('');
        const trend = data.trend;
        const max = Math.max(1, ...trend.map(d => Math.max(Number(d.pageviews), Number(d.visitors))));
        const trendViews = trend.reduce((sum, d) => sum + Number(d.pageviews), 0);
        document.getElementById('visitors-trend').innerHTML = !trend.length || !trendViews
          ? '<div class="vis-empty">لا مشاهدات مسجلة لهذه الفترة بعد.</div>'
          : '<div class="vis-trend" role="img" aria-label="رسم الحركة اليومية للمشاهدات والزوار">' + trend.map(d => {
              const views = Number(d.pageviews), visitors = Number(d.visitors);
              const label = d.date.slice(5);
              return '<div class="vis-trend-day" title="' + escapeHtml(d.date) + ': ' + visNum(views) + ' مشاهدة، ' + visNum(visitors) + ' زائر">' +
                '<div class="vis-trend-bars">' +
                '<div class="vis-trend-bar views" style="height:' + Math.max(2, Math.round(views / max * 96)) + 'px"></div>' +
                '<div class="vis-trend-bar visitors" style="height:' + Math.max(2, Math.round(visitors / max * 96)) + 'px"></div></div>' +
                '<div class="vis-trend-label">' + escapeHtml(label) + '</div></div>';
            }).join('') + '</div>';
        const pageNames = { '/': 'الأسعار (الرئيسية)', '/api': 'بوابة المطورين', '/contact': 'اتصل بنا', '/about': 'عن المنصة', '/privacy': 'الخصوصية', '/terms': 'شروط الاستخدام' };
        const deviceNames = { Mobile: 'هاتف', Tablet: 'جهاز لوحي', Desktop: 'كمبيوتر', Bot: 'أداة آلية', Other: 'جهاز آخر', Unknown: 'غير محدد' };
        document.getElementById('visitors-breakdowns').innerHTML =
          visBreakdown('أكثر الصفحات زيارة', data.pages, pageNames) +
          visBreakdown('مصادر الزيارة', data.sources, { direct: 'دخول مباشر', Direct: 'دخول مباشر' }) +
          visBreakdown('أنواع الأجهزة', data.deviceTypes, deviceNames) +
          visBreakdown('المتصفحات', data.browsers, {}) +
          visBreakdown('أنظمة التشغيل', data.os, {});
      } catch (e) {
        if (seq !== visitorAnalyticsSeq) return;
        document.getElementById('visitors-analytics-warn').innerHTML =
          '<div class="vis-warn">تعذر تحديث تحليلات الفترة المحددة؛ الأرقام الظاهرة قديمة ولا تخص بالضرورة هذه الفترة.</div>';
        throw e;
      }
    }
    let visitorLogs = [], visitorTrackingEnabled = null, visitorLogsStamp = '';
    let visitorTrackingSeq = 0, visitorTrackingStale = false;
    const visDate = value => {
      // Missing values must not become 1970: new Date(null) is the epoch.
      if (value === null || value === undefined || value === '' || value === false) return 'غير متاح';
      const parsed = typeof value === 'number' || /^\d+$/.test(String(value).trim())
        ? new Date(Number(value)) : new Date(value);
      const time = parsed.getTime();
      return Number.isFinite(time) && time > 0
        ? parsed.toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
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
    function renderVisitorTracking() {
      const box = document.getElementById('visitors-tracking');
      if (!box) return;
      const deviceNames = { Mobile: 'هاتف', Tablet: 'جهاز لوحي', Desktop: 'كمبيوتر', Bot: 'أداة آلية', Other: 'جهاز آخر', Unknown: 'غير محدد' };
      const search = (document.getElementById('vis-search').value || '').trim().toLowerCase();
      const status = document.getElementById('vis-status-filter').value;
      const sortBy = document.getElementById('vis-sort').value;
      // One merged record per device: this counts devices, unlike the
      // Socket-connection KPI above it.
      const online = visitorLogs.filter(l => l.isOnline).length;
      document.getElementById('visitors-tracking-count').textContent = visNum(online) + ' جهاز متصل الآن · ' + visNum(visitorLogs.length) + ' جهاز في السجل' +
        (visitorTrackingStale ? ' · قديم، تعذر التحديث' : '');
      const trackingWarn = [];
      if (visitorTrackingStale) trackingWarn.push('تعذر تحديث سجل الزوار؛ الظاهر آخر نسخة وصلت وقد لا تعكس المتصلين الآن.');
      if (visitorTrackingEnabled === false) trackingWarn.push('جمع سجل الزوار متوقف حالياً؛ البيانات الظاهرة سابقة لإيقافه.');
      document.getElementById('visitors-tracking-warn').innerHTML =
        trackingWarn.map(w => '<div class="vis-warn">' + escapeHtml(w) + '</div>').join('');
      const toggleBtn = document.getElementById('vis-tracking-toggle');
      toggleBtn.textContent = visitorTrackingEnabled === null ? 'حالة التتبع غير معروفة — حدّث'
        : visitorTrackingEnabled ? 'إيقاف تتبع الزوار' : 'تفعيل تتبع الزوار';
      const filtered = visitorLogs.filter(l =>
        (status === 'all' || Boolean(l.isOnline) === (status === 'online')) &&
        [l.location, l.locationCity, l.locationRegion, l.locationCountry, l.networkProvider,
          l.deviceName, l.deviceModel, l.deviceVendor, l.browser, l.os, l.ip, l.currentPage, deviceNames[l.deviceType]]
          .some(v => String(v || '').toLowerCase().includes(search)));
      const time = l => {
        const value = l.last_active || l.timestamp;
        const t = value ? new Date(value).getTime() : NaN;
        return Number.isFinite(t) && t > 0 ? t : 0;
      };
      const visitsOf = l => visIsNum(l.visits) ? Number(l.visits) : -1;
      filtered.sort((a, b) => sortBy === 'visits'
        ? visitsOf(b) - visitsOf(a) || time(b) - time(a)
        : sortBy === 'recent' ? time(b) - time(a)
        : Boolean(a.isOnline) !== Boolean(b.isOnline) ? (a.isOnline ? -1 : 1) : time(b) - time(a));
      if (!filtered.length) {
        box.innerHTML = '<div class="vis-empty">' + (visitorLogs.length ? 'لا زوار مطابقين للبحث أو التصفية.' : visitorTrackingStale ? 'تعذر جلب سجل الزوار.' : 'لا أجهزة زوار مسجلة بعد.') + '</div>';
        return;
      }
      const accuracyNames = { city: 'مدينة تقريبية من الشبكة (ليست GPS)', country: 'بلد تقريبي من الشبكة',
        local: 'شبكة محلية', unavailable: 'غير متاح', limited: 'مؤجل بسبب حد الطلبات', pending: 'جارٍ التحديد' };
      const pageNames = { '/': 'الرئيسية', '/api': 'المطورون', '/contact': 'تواصل', '/about': 'حول', '/privacy': 'الخصوصية', '/terms': 'الشروط' };
      box.innerHTML = filtered.slice(0, 100).map(l => {
        const name = l.deviceName || deviceNames[l.deviceType] || 'جهاز غير محدد';
        const place = [l.locationCity, l.locationRegion, l.locationCountry].filter(Boolean).join('، ') || l.location || 'الموقع غير متاح';
        const meta = [place, deviceNames[l.deviceType] || '', l.os || '', l.browser || '']
          .filter(Boolean).map(escapeHtml).join(' · ');
        const pages = Array.isArray(l.pages) && l.pages.length
          ? l.pages.map(p => (pageNames[p.path] || p.path || 'صفحة غير محددة') + ' ×' + visNum(p.views)).join('، ') : 'غير متاح';
        const row = (label, value) => '<div><dt>' + label + '</dt><dd dir="auto">' + escapeHtml(value || 'غير متاح') + '</dd></div>';
        return '<article class="vis-visitor"><div class="vis-visitor-top"><div style="min-width:0;">' +
          '<div class="vis-visitor-name" dir="auto">' + escapeHtml(name) + '</div>' +
          '<div class="vis-visitor-meta">' + meta + '<br>آخر نشاط: ' + escapeHtml(visDate(l.last_active || l.timestamp)) +
          ' · زيارات: ' + visNum(l.visits) + ' · اتصالات: ' + visNum(l.connections) +
          (l.currentPage ? ' · الصفحة الحالية: ' + escapeHtml(pageNames[l.currentPage] || l.currentPage) : '') + '</div></div>' +
          '<span class="vis-status ' + (l.isOnline ? 'on' : 'off') + '">' + (l.isOnline ? 'متصل الآن' : 'غير متصل') + '</span></div>' +
          '<details><summary>تفاصيل الجهاز والشبكة</summary><dl>' +
          row('الشركة / الطراز', [l.deviceVendor, l.deviceModel].filter(Boolean).join(' ')) +
          row('نوع الجهاز', deviceNames[l.deviceType] || l.deviceType) +
          row('نظام التشغيل', l.os) +
          row('المتصفح', l.browserVersion ? (l.browserName || l.browser) + ' ' + l.browserVersion : l.browser) +
          row('اللغة', l.language) +
          row('حجم الشاشة', visIsNum(l.screenWidth) && visIsNum(l.screenHeight) && Number(l.screenWidth) > 0 && Number(l.screenHeight) > 0 ? l.screenWidth + '×' + l.screenHeight : '') +
          row('المدينة / المنطقة / البلد', place) +
          row('دقة الموقع', accuracyNames[l.locationAccuracy] || (l.locationStatus === 'approximate' ? accuracyNames.city : '')) +
          row('مزود الشبكة', [l.networkProvider, l.networkAsn].filter(Boolean).join(' ')) +
          '<div><dt>عنوان الشبكة IP</dt><dd dir="ltr" style="text-align:right;">' + escapeHtml(l.ip || 'غير متاح') + '</dd></div>' +
          row('الصفحات', pages) +
          row('مشاهدات الصفحات', visNum(l.pageViews)) +
          '<div><dt>أول زيارة مسجلة</dt><dd>' + escapeHtml(visDate(l.firstVisit)) + '</dd></div>' +
          '<div><dt>آخر زيارة</dt><dd>' + escapeHtml(visDate(l.lastVisit || l.timestamp)) + '</dd></div>' +
          '<div><dt>آخر نشاط / انقطاع</dt><dd>' + escapeHtml(visDate(l.last_active || l.timestamp)) + '</dd></div>' +
          row('اتصالات نشطة الآن', l.isOnline ? visNum(l.activeSockets) : '0') +
          '</dl></details></article>';
      }).join('') + (filtered.length > 100 ? '<div class="vis-empty">تُعرض أحدث 100 نتيجة؛ ضيّق البحث لعرض غيرها.</div>' : '');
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
      box.textContent = 'المشتركون: ' + visNum(data.subscribers) + (data.sending ? ' · يوجد إرسال جارٍ الآن' : '');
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
      visRequire(visIsObject(summary) && visIsObject(page) && Array.isArray(page.rows));
      summaryBox.textContent = 'آخر 24 ساعة: ' + visNum(summary.successful24h) + ' ناجح من ' + visNum(summary.total24h) +
        (visIsNum(summary.successRate24h) ? ' (' + visNum(summary.successRate24h) + '%)' : '') +
        ' · فاشل: ' + visNum(summary.failed24h);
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
