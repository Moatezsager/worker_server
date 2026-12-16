// Dashboard client script: visitors tab analytics.
// Extracted verbatim; concatenated in order by dashboard.html.ts.
export const SCRIPT_VISITORS = `    // ─── Visitors tab: Web data through /api/dashboard/web/* proxy ───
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
        [l.location, l.locationCity, l.locationRegion, l.locationCountry, l.networkProvider,
          l.deviceName, l.deviceModel, l.deviceVendor, l.browser, l.os, l.ip, l.currentPage, deviceNames[l.deviceType]]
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
      const accuracyNames = { city: 'مدينة تقريبية من الشبكة (ليست GPS)', country: 'بلد تقريبي من الشبكة',
        local: 'شبكة محلية', unavailable: 'غير متاح', limited: 'مؤجل بسبب حد الطلبات', pending: 'جارٍ التحديد' };
      const pageNames = { '/': 'الرئيسية', '/api': 'المطورون', '/contact': 'تواصل', '/about': 'حول', '/privacy': 'الخصوصية', '/terms': 'الشروط' };
      box.innerHTML = filtered.slice(0, 100).map(l => {
        const name = l.deviceName || deviceNames[l.deviceType] || 'جهاز غير محدد';
        const place = [l.locationCity, l.locationRegion, l.locationCountry].filter(Boolean).join('، ') || l.location || 'الموقع غير متاح';
        const meta = [place, deviceNames[l.deviceType] || '', l.os || '', l.browser || '']
          .filter(Boolean).map(escapeHtml).join(' · ');
        const pages = Array.isArray(l.pages) && l.pages.length
          ? l.pages.map(p => (pageNames[p.path] || p.path) + ' ×' + visNum(p.views)).join('، ') : 'غير متاح';
        const row = (label, value) => '<div><dt>' + label + '</dt><dd dir="auto">' + escapeHtml(value || 'غير متاح') + '</dd></div>';
        return '<article class="vis-visitor"><div class="vis-visitor-top"><div style="min-width:0;">' +
          '<div class="vis-visitor-name" dir="auto">' + escapeHtml(name) + '</div>' +
          '<div class="vis-visitor-meta">' + meta + '<br>آخر نشاط: ' + escapeHtml(visDate(l.last_active || l.timestamp)) +
          ' · زيارات: ' + visNum(l.visits) + ' · اتصالات: ' + visNum(l.connections ?? l.visits) +
          (l.currentPage ? ' · الصفحة الحالية: ' + escapeHtml(pageNames[l.currentPage] || l.currentPage) : '') + '</div></div>' +
          '<span class="vis-status ' + (l.isOnline ? 'on' : 'off') + '">' + (l.isOnline ? 'متصل الآن' : 'غير متصل') + '</span></div>' +
          '<details><summary>تفاصيل الجهاز والشبكة</summary><dl>' +
          row('الشركة / الطراز', [l.deviceVendor, l.deviceModel].filter(Boolean).join(' ')) +
          row('نوع الجهاز', deviceNames[l.deviceType] || l.deviceType) +
          row('نظام التشغيل', l.os) +
          row('المتصفح', l.browserVersion ? (l.browserName || l.browser) + ' ' + l.browserVersion : l.browser) +
          row('اللغة', l.language) +
          row('حجم الشاشة', l.screenWidth && l.screenHeight ? l.screenWidth + '×' + l.screenHeight : '') +
          row('المدينة / المنطقة / البلد', place) +
          row('دقة الموقع', accuracyNames[l.locationAccuracy] || (l.locationStatus === 'approximate' ? accuracyNames.city : '')) +
          row('مزود الشبكة', [l.networkProvider, l.networkAsn].filter(Boolean).join(' ')) +
          '<div><dt>عنوان الشبكة IP</dt><dd dir="ltr" style="text-align:right;">' + escapeHtml(l.ip || 'غير متاح') + '</dd></div>' +
          row('الصفحات', pages) +
          row('مشاهدات الصفحات', l.pageViews ? String(visNum(l.pageViews)) : '') +
          '<div><dt>أول زيارة مسجلة</dt><dd>' + escapeHtml(visDate(l.firstVisit)) + '</dd></div>' +
          '<div><dt>آخر زيارة</dt><dd>' + escapeHtml(visDate(l.lastVisit || l.timestamp)) + '</dd></div>' +
          '<div><dt>آخر نشاط / انقطاع</dt><dd>' + escapeHtml(visDate(l.last_active || l.timestamp)) + '</dd></div>' +
          row('اتصالات نشطة الآن', l.isOnline ? String(visNum(l.activeSockets || 1)) : '0') +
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
`;
