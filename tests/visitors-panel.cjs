// Regression tests for the Worker visitors panel display fixes:
// breakdown shares, Socket-vs-device wording, invalid replies, period
// races, silent refresh failure, blind tracking toggle, invented
// zeros/1970 dates, cumulative write-health and returning-visitor labels.
// Runs the real dashboard client scripts against a stub DOM/fetch.
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { fixture } = require('./fixtures.cjs');

const fx = fixture();
const visitors = fx.load('server/views/dashboard/script-visitors.ts').SCRIPT_VISITORS;
const paste = fx.load('server/views/dashboard/script-paste-extract.ts').SCRIPT_PASTE_EXTRACT;
const html = fx.load('server/views/dashboard.html.ts').renderDashboardHtml({});

function makePanel() {
  const elements = new Map();
  const el = id => {
    if (!elements.has(id)) {
      const classes = new Set(id === 'visitors-error' ? ['hidden'] : []);
      elements.set(id, {
        id, textContent: '', innerHTML: '', value: '', checked: false, disabled: false,
        options: [], dataset: {},
        classList: {
          toggle: (name, force) => { if (force) classes.add(name); else classes.delete(name); },
          contains: name => classes.has(name),
          add: name => classes.add(name), remove: name => classes.delete(name),
        },
      });
    }
    return elements.get(id);
  };
  el('vis-status-filter').value = 'all';
  el('vis-sort').value = 'smart';
  el('records-market').value = 'parallel';
  el('records-currency').value = 'USD';
  const toasts = [];
  const calls = [];
  let handler = async () => { throw new Error('no handler'); };
  const context = vm.createContext({
    console, setInterval: () => 0, clearInterval() {}, setTimeout, clearTimeout,
    document: { getElementById: el, visibilityState: 'visible', createElement: () => ({}) },
    confirm: () => true,
    // NAMES is injected by script-core in the real dashboard.
    NAMES: { usd: 'الدولار الأمريكي (كاش)', eur: 'اليورو الأوروبي', usd_checks: 'دولار الصكوك (طرابلس)', gold_scrap_18: 'ذهب كسر 18' },
    currentTerms: [], currentRates: null,
    escapeHtml: v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    jsArg: v => JSON.stringify(String(v)),
    __recordToast: (message, isError) => toasts.push({ message, isError: !!isError }),
    uiIcon: () => '',
    fetch: async (url, options) => {
      calls.push({ url: String(url), options });
      const body = await handler(String(url), options);
      return { ok: true, status: 200, json: async () => body };
    },
  });
  vm.runInContext(visitors + paste + `
    showToast = (message, isError) => __recordToast(message, isError);
    globalThis.__panel = { visNum, visCount, visPctText, visLocation, visMergeDevices, visParseTime, visDate, visBreakdown, loadVisitorAnalytics, setVisitorDays, renderVisitorTracking,
      loadVisitorTracking, toggleVisitorTracking, loadWebOverview, refreshVisitorLive,
      loadVisitorMessages, loadVisitorBroadcast,
      setDays: d => { visitorDays = d; }, getEnabled: () => visitorTrackingEnabled };
  `, context);
  return { panel: context.__panel, el, toasts, calls, setHandler: fn => { handler = fn; } };
}

const analytics = (views, extra = {}) => ({
  summary: { totalPageviews: views, totalVisitors: 3, sessions: 4, returningVisitors: 1, pageviewGrowth: null, visitorGrowth: null },
  trend: [{ date: '2026-12-16', pageviews: views, visitors: 3 }],
  pages: { '/': views }, sources: {}, deviceTypes: {}, browsers: {}, os: {},
  trackingEnabled: true, ...extra,
});

async function main() {
  // Honest labels in the static panel.
  assert.ok(html.includes('اتصالات مباشرة الآن'), 'online KPI counts Socket connections');
  assert.ok(!html.includes('زوار عائدون'), 'returning label replaced');
  assert.ok(html.includes('زوار بأكثر من جلسة'), 'multi-session label present');
  assert.ok(html.includes('أكثر من جلسة داخل الفترة فقط'), 'multi-session scope stated');
  assert.ok(html.includes('أحداث تثبيت مُسجلة اليوم'), 'installs are recorded events');
  assert.ok(html.includes('معرّفات زوار مميزة'), 'visitors are identifiers, not confirmed people');
  assert.ok(!html.includes('تتجدد بعد 30 دقيقة'), 'unverified session timeout claim removed');

  { // Missing values never become zero or 1970.
    const { panel } = makePanel();
    for (const missing of [null, undefined, '', false, NaN, 'abc']) {
      assert.equal(panel.visNum(missing), '—', 'visNum(' + String(missing) + ')');
      assert.equal(panel.visDate(missing), 'غير متاح', 'visDate(' + String(missing) + ')');
    }
    assert.equal(panel.visDate(0), 'غير متاح');
    assert.notEqual(panel.visNum(0), '—', 'a real zero still renders');
    assert.ok(!panel.visDate('2026-12-16T10:00:00Z').includes('1970'));
  }

  { // Breakdown percentages use the full distribution; tail is "أخرى".
    const { panel } = makePanel();
    const values = { a: 40, b: 10, c: 10, d: 10, e: 10, f: 5, g: 5, h: 4, i: 3, j: 3 }; // total 100
    const out = panel.visBreakdown('x', values, {});
    assert.match(out, /a<\/span><strong>[^<]*40٪/, 'top share is of the full total, not top-8');
    assert.ok(out.includes('بقية التصنيفات'), 'tail collapsed');
    assert.match(out, /بقية التصنيفات<\/span><strong>[^<]*6٪/, 'tail share included');
  }

  { // Invalid analytics reply errors and marks stale instead of fake empty.
    const ctx = makePanel();
    ctx.el('visitors-trend').innerHTML = 'SENTINEL';
    ctx.setHandler(async () => ({ success: false }));
    await assert.rejects(ctx.panel.loadVisitorAnalytics(), /رد غير صالح/);
    assert.equal(ctx.el('visitors-trend').innerHTML, 'SENTINEL', 'old data kept, not fake-empty');
    assert.match(ctx.el('visitors-analytics-warn').innerHTML, /قديمة/, 'stale warning shown');
  }

  { // Cumulative write-health is labelled as since-start, not per-period.
    const ctx = makePanel();
    ctx.setHandler(async () => analytics(10, { writeHealth: { localOnly: 5, since: '2026-12-16T08:00:00Z' } }));
    await ctx.panel.loadVisitorAnalytics();
    const warn = ctx.el('visitors-analytics-warn').innerHTML;
    assert.match(warn, /تراكمي منذ التشغيل/);
    assert.match(warn, /ليس خاصاً بالفترة المعروضة/);
  }

  { // Period race: a slow older reply must not overwrite the newer period.
    const ctx = makePanel();
    const pending = new Map();
    ctx.setHandler(url => new Promise(resolve => pending.set(url, resolve)));
    ctx.panel.setDays(30);
    const slow = ctx.panel.loadVisitorAnalytics();
    ctx.panel.setDays(1);
    const fast = ctx.panel.loadVisitorAnalytics();
    pending.get('/api/dashboard/web/analytics?days=1')(analytics(111));
    await fast;
    pending.get('/api/dashboard/web/analytics?days=30')(analytics(999));
    await slow;
    assert.ok(ctx.el('kpi-views').textContent.includes('111'), 'newest period wins, got ' + ctx.el('kpi-views').textContent);
  }

  { // Tracking: invalid reply errors; devices counted; nothing invented.
    const ctx = makePanel();
    ctx.setHandler(async () => ({ logs: 'nope' }));
    await assert.rejects(ctx.panel.loadVisitorTracking(), /رد غير صالح/);
    assert.match(ctx.el('visitors-tracking').innerHTML, /تعذر جلب سجل الزوار/, 'error state, not fake empty');

    ctx.setHandler(async () => ({
      trackingEnabled: true,
      logs: [{ isOnline: true, deviceType: 'Mobile' }, { isOnline: false, deviceType: 'Desktop', visits: 2, connections: 3 }],
    }));
    await ctx.panel.loadVisitorTracking();
    assert.match(ctx.el('visitors-tracking-count').textContent, /جهاز متصل الآن/);
    assert.match(ctx.el('visitors-tracking-count').textContent, /جهاز في السجل/);
    const list = ctx.el('visitors-tracking').innerHTML;
    assert.match(list, /زيارات في السجل: —/, 'missing visits not invented');
    assert.match(list, /اتصالات في السجل: —/, 'missing connections not copied from visits');
    assert.match(list, /اتصالات نشطة الآن<\/dt><dd dir="auto">—/, 'missing activeSockets not invented as 1');
    assert.ok(!list.includes('1970'), 'missing dates never render 1970');
  }

  { // Toggle never flips from a stale view; sends and verifies the target.
    const ctx = makePanel();
    let enabled = true;
    ctx.setHandler(async (url, options) => {
      if (url.endsWith('tracking/logs')) return { trackingEnabled: enabled, logs: [] };
      if (url.endsWith('tracking/toggle')) { enabled = !enabled; return { success: true, enabled }; }
      throw new Error(url);
    });
    await ctx.panel.loadVisitorTracking(); // panel now shows enabled=true
    enabled = false; // changed elsewhere since display
    await ctx.panel.toggleVisitorTracking();
    assert.equal(ctx.calls.filter(c => c.url.endsWith('tracking/toggle')).length, 0, 'no blind flip');
    assert.ok(ctx.toasts.some(x => x.isError && /تغيّرت حالة التتبع/.test(x.message)), 'stale change reported');
    assert.equal(ctx.panel.getEnabled(), false, 'display refreshed to real state');

    await ctx.panel.toggleVisitorTracking(); // fresh state matches: flips to true
    const post = ctx.calls.find(c => c.url.endsWith('tracking/toggle'));
    assert.ok(post, 'toggle sent after fresh read');
    assert.deepEqual(JSON.parse(post.options.body), { enabled: true }, 'intended target sent');
    assert.equal(ctx.panel.getEnabled(), true);
  }

  { // Overview: Socket wording, invalid reply, silent-refresh failure surfaced.
    const ctx = makePanel();
    ctx.setHandler(async url => url.endsWith('stats')
      ? { onlineUsers: 7, installs: { today: 1, total: 9 }, dbConnected: true, termsCount: 12 }
      : { trackingEnabled: true, logs: [] });
    await ctx.panel.loadWebOverview();
    assert.match(ctx.el('kpi-online-sub').textContent, /Socket/);
    assert.match(ctx.el('kpi-online-sub').textContent, /تتعدد للجهاز الواحد/);

    ctx.setHandler(async () => { throw new Error('down'); });
    await ctx.panel.refreshVisitorLive(false); // automatic refresh
    assert.match(ctx.el('visitors-error').textContent, /قديمة/, 'auto refresh failure is not silent');
    assert.match(ctx.el('kpi-online-sub').textContent, /قديمة/, 'online KPI marked stale');

    ctx.setHandler(async () => 'garbage');
    await assert.rejects(ctx.panel.loadWebOverview(), /رد غير صالح/);
  }

  { // Other sections: invalid replies error; missing counters stay dashes.
    const ctx = makePanel();
    ctx.setHandler(async () => ({ nope: true }));
    await assert.rejects(ctx.panel.loadVisitorMessages(), /رد غير صالح/);
    ctx.setHandler(async url => url.includes('summary') ? {} : { rows: [{ platform: 'telegram', status: 'success', created_at: null }] });
    await ctx.panel.loadVisitorBroadcast();
    assert.ok(!ctx.el('visitors-broadcast-summary').textContent.includes('0'), 'missing broadcast counters not zero');
    assert.match(ctx.el('visitors-broadcast-summary').textContent, /—/);
    assert.ok(!ctx.el('visitors-broadcast-log').innerHTML.includes('1970'), 'missing broadcast date not 1970');
  }


  { // Counts, percentages and dates never invent or shift values.
    const { panel } = makePanel();
    for (const bad of [-1, 1.5, NaN, Infinity, true, '1.5']) {
      assert.equal(panel.visCount(bad), '—', 'visCount(' + String(bad) + ')');
    }
    assert.equal(panel.visPctText(1, 1000), 'أقل من 1٪');
    assert.equal(panel.visParseTime(1700000000), 1700000000000, 'epoch seconds');
    assert.equal(panel.visParseTime('2026-12-16 08:00:00'), Date.UTC(2026, 11, 16, 8), 'SQLite UTC');
    const merged = panel.visBreakdown('x', { direct: 30, Direct: 10, other: 60 }, { direct: 'دخول مباشر', Direct: 'دخول مباشر' });
    assert.equal((merged.match(/دخول مباشر/g) || []).length >= 1, true);
    assert.ok(!merged.includes('>Direct<'), 'synonym keys merged under one label');
    assert.match(merged, /مجموع هذا التصنيف في الفترة/);
  }

  { // Location never exceeds declared precision; suppressed city unsearchable.
    const { panel, el, setHandler } = makePanel();
    const base = { location: 'طرابلس، ليبيا', locationCity: 'Tripoli', locationRegion: 'Tripoli District', locationCountry: 'Libya' };
    assert.match(panel.visLocation({ ...base, locationAccuracy: 'city' }).place, /طرابلس/);
    const country = panel.visLocation({ ...base, locationAccuracy: 'country' });
    assert.equal(country.place, 'Libya');
    assert.ok(!country.place.includes('Tripoli'));
    assert.equal(panel.visLocation({ ...base, locationAccuracy: 'unavailable' }).place, 'الموقع غير متاح');
    assert.equal(panel.visLocation({ ...base }).place, 'Libya', 'unknown precision downgrades to country');
    assert.equal(panel.visLocation({ ...base, locationStatus: 'approximate' }).place, 'Libya');
    setHandler(async () => ({ trackingEnabled: true, logs: [
      { deviceId: 'a', deviceType: 'mobile', isOnline: true, visits: 2, connections: 3, ...base, locationAccuracy: 'country' },
      { deviceId: 'a', deviceType: 'mobile', isOnline: true, visits: 1, connections: 1, ...base, locationAccuracy: 'country' },
      { deviceId: 'b', deviceType: 'desktop', isOnline: false, visits: 1, locationCountry: 'Egypt', locationAccuracy: 'country' },
    ] }));
    await panel.loadVisitorTracking();
    assert.match(el('visitors-tracking-count').textContent, /١ جهاز متصل|1 جهاز متصل/);
    assert.match(el('visitors-tracking-count').textContent, /٢ جهاز في السجل|2 جهاز في السجل/, 'rows merged into devices');
    const list = el('visitors-tracking').innerHTML;
    assert.ok(!list.includes('Tripoli'), 'random city suppressed at country precision');
    assert.ok(!list.includes('طرابلس'), 'composed city string suppressed too');
    el('vis-search').value = 'Tripoli';
    panel.renderVisitorTracking();
    assert.match(el('visitors-tracking').innerHTML, /لا أجهزة مطابقة/, 'suppressed city not searchable');
  }

  { // Analytics contract guards: wrong period, impossible returning,
    // truncated growth, zero bars, denominator mismatches.
    const ctx = makePanel();
    ctx.setHandler(async () => analytics(10, { days: 30 }));
    ctx.panel.setDays(7);
    await assert.rejects(ctx.panel.loadVisitorAnalytics(), /رد غير صالح/);
    ctx.setHandler(async () => ({ ...analytics(10), summary: { totalPageviews: 10, totalVisitors: 2, sessions: 3, returningVisitors: 5 } }));
    await assert.rejects(ctx.panel.loadVisitorAnalytics(), /رد غير صالح/);
    ctx.setHandler(async () => ({
      summary: { totalPageviews: 10, totalVisitors: 3, sessions: 4, returningVisitors: 1, pageviewGrowth: 50, visitorGrowth: 20 },
      trend: [{ date: '2026-12-15', pageviews: 0, visitors: 0 }, { date: '2026-12-16', pageviews: 4, visitors: 3 }],
      pages: { '/': 4 }, sources: {}, deviceTypes: {}, browsers: {}, os: {},
      trackingEnabled: true, truncated: true, days: 7,
    }));
    await ctx.panel.loadVisitorAnalytics();
    assert.match(ctx.el('kpi-views-sub').innerHTML, /غير متاحة لنتيجة غير مكتملة/);
    assert.ok(ctx.el('visitors-trend').innerHTML.includes('height:0px'), 'zero day has zero-height bar');
    assert.match(ctx.el('visitors-analytics-warn').innerHTML, /لا يساوي مشاهدات الفترة/);
    assert.match(ctx.el('visitors-trend-title').textContent, /لا تُجمع عبر الأيام/);
  }

  { // Expanded tracking contract: sections first, items, interactions,
    // peak charts, entry pages, session cards, definitions. Interaction
    // totals never compare against pageviews.
    const ctx = makePanel();
    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, pageviews: 20, visitors: 8 }));
    hourly[14] = { hour: 14, pageviews: 540, visitors: 200 }; // sum = 23*20+540 = 1000
    const weekdays = [300, 150, 130, 120, 110, 90, 100].map((pageviews, day) => ({ day, pageviews, visitors: 50 }));
    ctx.setHandler(async () => ({
      summary: { totalPageviews: 1000, totalVisitors: 400, sessions: 550, returningVisitors: 120,
        pageviewGrowth: 5, visitorGrowth: 3, avgPagesPerSession: 1.8, singlePageSessionPct: 42.5,
        medianSessionMinutes: 3.4, newVisitors: 260, peakHour: 14, peakWeekday: 0 },
      trend: [{ date: '2026-12-16', pageviews: 1000, visitors: 400 }],
      pages: { '/': 600, '/gold': 150, '/charts': 100, '/converter': 80, '/more': 40,
        '/api': 10, '/contact': 8, '/about': 6, '/privacy': 3, '/terms': 3 },
      sources: { direct: 1000 }, deviceTypes: { mobile: 1000 }, browsers: { Chrome: 1000 }, os: { Android: 1000 },
      interactions: { total: 9999, items: { USD: 300, EUR: 120, USD_CHECKS: 90, GOLD_SCRAP_18: 45, USD_CN: 20 },
        actions: { search: 80, share: 35, converter_use: 140, 'link:telegram': 60, 'link:facebook': 25 } },
      hourly, weekdays,
      entryPages: { '/': 500, '/gold': 30, '/charts': 12, '/more': 8 },
      definitions: { avgPagesPerSession: 'متوسط المشاهدات في الجلسة.', peakHour: 'أكثر ساعة مشاهدات.',
        evil: '<img src=x onerror=alert(1)>' },
      trackingEnabled: true, days: 7,
    }));
    await ctx.panel.loadVisitorAnalytics();
    const out = ctx.el('visitors-expanded').innerHTML;
    const order = ['أكثر شيء مشاهدة', 'أكثر الأصناف فتحاً', 'التفاعلات', 'ساعات الذروة', 'أيام الأسبوع',
      'صفحات الدخول', 'ملخص الجلسات والزوار', 'كيف تُقرأ هذه الأرقام'].map(t => out.indexOf(t));
    assert.ok(order.every(i => i >= 0), 'all expanded sections render: ' + order.join(','));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), 'sections in the agreed order');
    for (const name of ['الرئيسة', 'الذهب', 'الرسوم والتحليل', 'المحول', 'المزيد', 'بوابة المطورين']) {
      assert.ok(out.includes(name), 'Arabic section name ' + name);
    }
    assert.match(out, /النسب من مجموع مشاهدات الأقسام والصفحات المصنفة/, 'written denominator');
    assert.match(out, /٦٠٪|60٪/, 'home share of classified pageviews');
    assert.ok(out.includes('الدولار الأمريكي (كاش)'), 'item Arabic name from NAMES');
    assert.ok(out.includes('دولار حوالات الصين'), 'item name beyond NAMES map');
    assert.match(out, /مرة واحدة لكل جلسة وصنف كل 30 ثانية/, 'interaction cap stated');
    assert.ok(out.includes('استخدام المحول') && out.includes('رابط تلغرام') && out.includes('رابط فيسبوك'), 'action names');
    assert.equal((out.match(/vis-hour-bar views/g) || []).length, 31, '24 hour bars + 7 weekday bars');
    assert.match(out, /بتوقيت طرابلس/, 'hour chart timezone stated');
    assert.ok(out.includes('vis-hour peak'), 'peak bucket highlighted');
    assert.match(out, /أول قسم أو صفحة شُوهدت في الجلسة/, 'entry page definition');
    assert.match(out, /صفحات لكل جلسة/);
    assert.match(out, /جلسات صفحة واحدة/);
    assert.match(out, /مدة الجلسة الوسيطة/);
    assert.match(out, /٢٦٠ جدد|260 جدد/, 'new visitors card');
    assert.match(out, /عائدون\): ١٤٠|عائدون\): 140/, 'returning derived from total minus new');
    assert.match(out, /ساعة الذروة/);
    assert.match(out, /\(١٤:٠٠\)|\(14:00\)/, 'peak hour value');
    assert.match(out, /يوم الذروة/);
    assert.ok(out.includes('الأحد'), 'peak weekday name');
    assert.ok(!out.includes('<img src=x'), 'definitions escaped');
    assert.ok(out.includes('&lt;img'), 'definition text shown escaped');
    assert.ok(!ctx.el('visitors-analytics-warn').innerHTML.includes('لا يساوي'),
      'interactions/entry totals are not compared against pageviews');
    assert.ok(!ctx.el('visitors-breakdowns').innerHTML.includes('أكثر الصفحات زيارة'),
      'pages moved into the expanded display, not duplicated');
  }

  { // Older server without the new fields: most-viewed still renders
    // from pages, nothing else appears and no zeros are invented.
    const ctx = makePanel();
    ctx.setHandler(async () => analytics(10));
    await ctx.panel.loadVisitorAnalytics();
    const out = ctx.el('visitors-expanded').innerHTML;
    assert.ok(out.includes('أكثر شيء مشاهدة') && out.includes('الرئيسة'), 'old pages still shown');
    for (const absent of ['أكثر الأصناف', 'ساعات الذروة', 'أيام الأسبوع', 'صفحات الدخول',
      'ملخص الجلسات', 'كيف تُقرأ', 'غير متاحة']) {
      assert.ok(!out.includes(absent), 'absent field renders nothing: ' + absent);
    }
  }

  { // Null summary fields say "not computable yet", never zero; broken
    // new fields reject the reply like the existing contract guards.
    const ctx = makePanel();
    const base = analytics(10);
    ctx.setHandler(async () => ({ ...base, summary: { ...base.summary, avgPagesPerSession: null,
      singlePageSessionPct: null, medianSessionMinutes: null, newVisitors: null, peakHour: null, peakWeekday: null } }));
    await ctx.panel.loadVisitorAnalytics();
    const out = ctx.el('visitors-expanded').innerHTML;
    assert.match(out, /مدة الجلسة الوسيطة<\/div><div class="vis-kpi-value">غير متاحة/, 'null median is unavailable');
    assert.match(out, /لا جلسات متعددة المشاهدات بعد/, 'null median explained');
    assert.match(out, /ساعة الذروة<\/div><div class="vis-kpi-value">غير متاحة/, 'null peak hour is unavailable');
    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, pageviews: 0, visitors: 0 }));
    const broken = [
      { hourly: hourly.slice(0, 23) },
      { hourly: [...hourly.slice(0, 23), { hour: 0, pageviews: 0, visitors: 0 }] },
      { weekdays: [{ day: 0, pageviews: 0, visitors: 0 }] },
      { interactions: { total: 1, items: { USD: 1.5 }, actions: {} } },
      { interactions: { total: -1, items: {}, actions: {} } },
      { entryPages: { '/': 'many' } },
      { summary: { ...base.summary, peakHour: 24 } },
      { summary: { ...base.summary, peakWeekday: 7 } },
      { summary: { ...base.summary, singlePageSessionPct: 101 } },
      { summary: { ...base.summary, newVisitors: 99 } },
      { summary: { ...base.summary, medianSessionMinutes: -2 } },
    ];
    for (const extra of broken) {
      ctx.setHandler(async () => ({ ...analytics(10), ...extra }));
      await assert.rejects(ctx.panel.loadVisitorAnalytics(), /رد غير صالح/,
        'broken expanded field rejected: ' + JSON.stringify(Object.keys(extra)));
    }
  }

  console.log('PASS visitors-panel: shares, labels, invalid replies, races, stale refresh, toggle, missing values, expanded tracking');
}
main().catch(error => { console.error(error); process.exit(1); });
