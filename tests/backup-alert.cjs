const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { build } = require('esbuild');
const { loadBackup, apply: applyRestore } = require('../scripts/restore-backup.cjs');

const SECRET = '123456789:AAFakeSecretTokenValueForTestsOnly123';
const SESSION = 'FAKE_TELEGRAM_SESSION_STRING_VALUE';

async function loadService() {
  const stubs = {
    config: 'export const appConfig = {};',
    db: 'export const supabase = null;',
    state: 'export const rates = {};',
    social: 'export const getBroadcastQueueStatus = () => ({ items: [] }); export const markWeeklyEditionDelivered = async () => true;',
    scraper: 'export const getTelegramFetchWindow = () => ({ active: true, openedAt: 0 }); export const isTelegramFetchEnabled = true; export const sourceHealth = { telegram: {}, whatsapp: {} };',
    dbservice: 'export const pipelineStatus = {};',
    logger: 'export const addLog = () => {}; export const sanitizeErrorMessage = e => String(e && e.message || e);',
    helpers: `export const getLibyaTimeInfo = (d = new Date()) => {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tripoli', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d);
      const get = t => parts.find(p => p.type === t).value;
      return { dateStr: get('year') + '-' + get('month') + '-' + get('day'), hour: Number(get('hour')), minute: Number(get('minute')) };
    };`
  };
  const result = await build({
    entryPoints: [path.join(process.cwd(), 'server/services/backup-alert.service.ts')],
    bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
    plugins: [{
      name: 'backup-alert-stubs',
      setup(plugin) {
        plugin.onResolve({ filter: /.*/ }, args => {
          const map = {
            '../config': 'config', '../db': 'db', '../state': 'state',
            './social.service': 'social', './scraper.service': 'scraper',
            './db.service': 'dbservice', '../utils/logger': 'logger', '../utils/helpers': 'helpers'
          };
          if (map[args.path]) return { path: map[args.path], namespace: 'stub' };
          return null;
        });
        plugin.onLoad({ filter: /.*/, namespace: 'stub' }, args => ({ contents: stubs[args.path], loader: 'js' }));
      }
    }]
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', result.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
}

function fakeClient(rowsByTable, latestRecordedAt) {
  const writes = [];
  return {
    writes,
    from(table) {
      const query = { table, op: 'select', filters: {} };
      const chain = {};
      for (const method of ['select', 'insert', 'upsert', 'eq', 'gte', 'in', 'order', 'limit', 'range', 'maybeSingle', 'abortSignal']) {
        chain[method] = (...args) => {
          if (method === 'eq') query.filters[args[0]] = args[1];
          if (method === 'range') query.range = args;
          if (method === 'limit') query.limit = args[0];
          if (['insert', 'upsert'].includes(method)) { query.op = method; query.payload = args[0]; }
          return chain;
        };
      }
      chain.then = (ok, bad) => Promise.resolve().then(() => {
        if (query.op === 'upsert') { writes.push({ table, payload: query.payload }); return { data: null, error: null }; }
        if (table === 'server_config' && query.filters.key) return { data: null, error: null };
        if (table === 'app_config') return { data: { config: rowsByTable.__config }, error: null };
        if (table === 'server_config') return { data: rowsByTable.__serverConfig, error: null };
        if (table === 'parallel_rates' && latestRecordedAt && !rowsByTable.__fullParallel) {
          return { data: [{ recorded_at: latestRecordedAt }], error: null };
        }
        let rows = rowsByTable[table] || [];
        if (query.range) rows = rows.slice(query.range[0], query.range[1] + 1);
        else if (query.limit) rows = rows.slice(0, query.limit);
        return { data: rows, error: null };
      }).then(ok, bad);
      return chain;
    }
  };
}

async function main() {
  const svc = await loadService();
  const now = Date.parse('2026-12-16T10:00:00Z'); // 12:00 Tripoli, inside market window

  // 1) Payload: allowlist + scrubbing removes planted secrets everywhere.
  const tables = {};
  for (const spec of svc.BACKUP_TABLES) {
    tables[spec.table] = [{ usd: 11.7, rates: { USD: 11.7 }, recorded_at: '2026-12-16T09:00:00Z', telegramSessionString: SESSION, note: SECRET }];
  }
  const payload = svc.buildBackupPayload({
    createdAt: new Date(now).toISOString(), tables,
    appConfig: {
      channels: ['@chan'], telegramBotToken: SECRET, telegramAdminChatId: '987654321',
      facebookAccessToken: 'FB_SECRET', adminPassword: 'hunter2', telegramAutoPost: true,
      terms: [{ code: 'USD', apiHash: 'HASH_SECRET' }]
    },
    serverConfig: [
      { key: 'cbl_fetch_enabled', value: 'true' },
      { key: 'telegram_fetch_enabled', value: 'false' },
      { key: 'telegram_manual_hold', value: 'true' },
      { key: 'worker_telegram_auth', value: SESSION },
      { key: 'worker_whatsapp_auth', value: SESSION }
    ]
  });
  const encoded = svc.encodeBackup(payload);
  const text = zlib.gunzipSync(encoded).toString('utf8');
  for (const planted of [SECRET, SESSION, 'FB_SECRET', 'hunter2', 'HASH_SECRET', '987654321']) {
    assert.ok(!text.includes(planted), 'secret leaked into backup: ' + planted);
  }
  assert.deepEqual(Object.keys(payload.tables).sort(), svc.BACKUP_TABLES.map(s => s.table).sort());
  assert.equal(payload.serverConfig.length, 3, 'fetch switches + manual hold backed up, sessions excluded');
  assert.deepEqual(payload.serverConfig.map(r => [r.key, r.value]),
    [['cbl_fetch_enabled', 'true'], ['telegram_fetch_enabled', 'false'], ['telegram_manual_hold', 'true']]);
  assert.equal(payload.appConfig.telegramAutoPost, true);
  const decoded = svc.decodeBackup(encoded);
  assert.equal(decoded.counts.parallel_rates, 1);

  // Restore script dry-run verification on the same bytes.
  const tmp = path.join(os.tmpdir(), 'lyd-backup-test.json.gz');
  fs.writeFileSync(tmp, encoded);
  assert.equal(loadBackup(tmp).checksum, payload.checksum);
  fs.unlinkSync(tmp);

  // 2) Monitor evaluation: stale inside window alerts, outside does not.
  const base = {
    now, marketActive: true, marketOpenedAt: now - 5 * 3600000, fetchEnabled: true,
    lastPriceAt: now - 5 * 3600000, supabaseOk: true, queueItems: []
  };
  assert.ok(svc.evaluateMonitor(base).some(i => i.code === 'stale_price'));
  assert.ok(!svc.evaluateMonitor({ ...base, marketActive: false }).some(i => i.code === 'stale_price'));
  assert.ok(!svc.evaluateMonitor({ ...base, lastPriceAt: now - 600000 }).some(i => i.code === 'stale_price'));
  assert.ok(svc.evaluateMonitor({ ...base, lastPriceAt: now, supabaseOk: false }).some(i => i.code === 'supabase_down'));
  // WhatsApp activity must not mask a Telegram outage (old watchdog rule).
  const masked = svc.evaluateMonitor({ ...base, lastPriceAt: now, telegramLastValidAt: now - 5 * 3600000 });
  assert.ok(masked.some(i => i.code === 'telegram_stale') && !masked.some(i => i.code === 'stale_price'));
  assert.ok(svc.evaluateMonitor({
    ...base, lastPriceAt: now,
    queueItems: [{ ageSeconds: 3 * 3600, attempts: { telegram: 4 }, lastError: 'boom' }]
  }).some(i => i.code === 'publish_stuck'));

  // 3) Dedupe + reminder + recovery state machine.
  const issue = [{ code: 'stale_price', title: 't', detail: 'd', firstStep: 's' }];
  let state = { lastCheckAt: 0, lastPriceAt: 0, lastBackupAt: 0, lastBackupDate: '', lastBackupSize: 0, lastBackupError: '', issues: {} };
  let decision = svc.decideAlerts(state, issue, now);
  assert.equal(decision.send.length, 1);
  state = decision.state;
  decision = svc.decideAlerts(state, issue, now + 15 * 60000);
  assert.equal(decision.send.length, 0, 'repeat within reminder window must be suppressed');
  decision = svc.decideAlerts(state, issue, now + svc.REMINDER_MS + 1);
  assert.equal(decision.send.length, 1, 'reminder after 6h');
  state = decision.state;
  decision = svc.decideAlerts(state, [], now + svc.REMINDER_MS + 2);
  assert.deepEqual(decision.recovered, ['stale_price']);
  decision = svc.decideAlerts(decision.state, [], now + svc.REMINDER_MS + 3);
  assert.deepEqual(decision.recovered, [], 'recovery sent once only');

  // 3b) Developer API alerts: parse, dedupe, hourly aggregate cooldown.
  const parsed = svc.parseApiAlertsPayload({ alerts: [
    { id: 'a1', title: 'مسح', ip: '203.0.113.7' },
    { id: 'a2', type: 'auth_fail', acknowledgedAt: '2026-12-19T00:00:00Z' },
    { title: 'بلا معرف' }, 'junk'
  ] });
  assert.deepEqual(parsed.map(a => a.id), ['a1'], 'acked/id-less alerts are skipped');
  assert.equal(svc.parseApiAlertsPayload({ nope: true }), null);
  assert.deepEqual(svc.parseApiAlertsPayload([{ id: 7, message: 'm' }]).map(a => a.id), ['7']);
  // Exact Dollar shape: {alerts:[{id,type,message,createdAt,acknowledged}]}
  const exact = svc.parseApiAlertsPayload({ success: true, alerts: [
    { id: 'x1', type: 'auth_failure_wave', message: 'موجة فشل', createdAt: '2026-12-19T00:00:00Z', acknowledged: false },
    { id: 'x2', type: 'quota_exceeded', message: 'حصة', createdAt: '2026-12-19T00:00:00Z', acknowledged: true },
  ], config: { enabled: true, authFailureThreshold: 20, quotaThreshold: 10, expiryWarningDays: 7 } });
  assert.deepEqual(exact.map(a => [a.id, a.title]), [['x1', 'موجة فشل']], 'Dollar alert shape parsed, acked skipped');
  let selection = svc.selectNewApiAlerts(parsed, [], now, 0);
  assert.equal(selection.send.length, 1);
  selection = svc.selectNewApiAlerts(parsed, ['a1'], now, 0);
  assert.equal(selection.send.length, 0, 'seen alerts never repeat');
  selection = svc.selectNewApiAlerts(parsed, [], now, now - 30 * 60000);
  assert.deepEqual(selection, { send: [], held: true }, 'cooldown holds alerts unseen for aggregation');
  selection = svc.selectNewApiAlerts(parsed, [], now, now - svc.API_ALERT_COOLDOWN_MS - 1);
  assert.equal(selection.send.length, 1, 'held alerts go out after the cooldown');
  assert.equal(svc.mergeSeenApiAlertIds(Array.from({ length: 250 }, (_, i) => 'x' + i), parsed).length, 200);

  // 4) Full backup run against fakes: document sent, no real network.
  const sent = [];
  const rows = { __config: { channels: ['@chan'], telegramBotToken: SECRET }, __serverConfig: [{ key: 'cbl_fetch_enabled', value: 'true' }], __fullParallel: true };
  for (const spec of svc.BACKUP_TABLES) rows[spec.table] = tables[spec.table];
  const client = fakeClient(rows);
  const service = svc.createBackupAlertService({
    client,
    config: { telegramBotToken: SECRET, telegramAdminChatId: '424242' },
    fetchImpl: async (url, options) => {
      sent.push({ url, body: options.body });
      return { json: async () => ({ ok: true }) };
    },
    now: () => now,
    marketWindow: () => ({ active: true, openedAt: now - 3 * 3600000, dateStr: '2026-12-16', hour: 12, minute: 0 }),
    fetchEnabled: () => true,
    lastActivityAt: () => now,
    queueStatus: () => ({ items: [] }),
    log: () => {}
  });
  const result = await service.runBackup('manual');
  assert.equal(result.ok, true);
  assert.ok(result.size > 0 && result.size < 200 * 1024, 'typical fake backup stays small: ' + result.size);
  assert.equal(sent.length, 1);
  assert.ok(sent[0].url.includes('/sendDocument'));
  const document = sent[0].body.get('document');
  const bytes = Buffer.from(await document.arrayBuffer());
  assert.ok(!zlib.gunzipSync(bytes).toString('utf8').includes(SECRET));
  assert.equal(service.status().botConfigured, true);
  assert.ok(service.status().lastBackupAt);

  // 5) Health check alert + suppression + recovery through fake fetch.
  const alerts = [];
  let activity = now - 5 * 3600000;
  const monitor = svc.createBackupAlertService({
    client: fakeClient({}, new Date(now - 5 * 3600000).toISOString()),
    config: { telegramBotToken: SECRET, telegramAdminChatId: '424242' },
    fetchImpl: async (url, options) => { alerts.push(JSON.parse(options.body).text); return { json: async () => ({ ok: true }) }; },
    now: () => now,
    marketWindow: () => ({ active: true, openedAt: now - 5 * 3600000, dateStr: '2026-12-16', hour: 12, minute: 0 }),
    fetchEnabled: () => true,
    lastActivityAt: () => activity,
    queueStatus: () => ({ items: [] }),
    log: () => {}
  });
  // Prevent the daily-backup branch from firing in this scenario.
  monitor._state().lastBackupDate = '2026-12-16';
  let check = await monitor.checkHealth();
  assert.equal(check.alerted, 1);
  check = await monitor.checkHealth();
  assert.equal(check.alerted, 0, 'second check suppressed');
  activity = now;
  check = await monitor.checkHealth();
  assert.deepEqual(check.recovered, ['stale_price']);
  assert.equal(alerts.length, 2, 'one alert + one recovery');
  assert.ok(alerts[0].includes('تنبيه') && alerts[1].includes('تعافى'));

  // 6) Mutual watch: Web down alerts only after 2 consecutive failures.
  const peerAlerts = [];
  let peerUp = false;
  const peerMonitor = svc.createBackupAlertService({
    client: fakeClient({}, new Date(now).toISOString()),
    config: { telegramBotToken: SECRET, telegramAdminChatId: '424242' },
    fetchImpl: async (url, options) => {
      if (String(url).includes('api.telegram.org')) { peerAlerts.push(JSON.parse(options.body).text); return { ok: true, json: async () => ({ ok: true }) }; }
      if (!peerUp) throw new Error('connect ECONNREFUSED');
      return { ok: true, status: 200, body: { cancel: async () => {} }, json: async () => ({ status: 'online' }) };
    },
    now: () => now,
    marketWindow: () => ({ active: true, openedAt: now - 3600000, dateStr: '2026-12-16', hour: 12, minute: 0 }),
    fetchEnabled: () => true,
    lastActivityAt: () => now,
    queueStatus: () => ({ items: [] }),
    peerUrl: () => 'https://web.example',
    log: () => {}
  });
  peerMonitor._state().lastBackupDate = '2026-12-16';
  let peerCheck = await peerMonitor.checkHealth();
  assert.equal(peerCheck.alerted, 0, 'single peer failure must not alert');
  peerCheck = await peerMonitor.checkHealth();
  assert.equal(peerCheck.alerted, 1, 'second consecutive peer failure alerts');
  assert.ok(peerAlerts[0].includes('موقع الزوار'));
  peerCheck = await peerMonitor.checkHealth();
  assert.equal(peerCheck.alerted, 0, 'peer alert suppressed until reminder');
  peerUp = true;
  peerCheck = await peerMonitor.checkHealth();
  assert.deepEqual(peerCheck.recovered, ['web_down']);
  assert.equal(peerAlerts.length, 2, 'one down alert + one recovery');
  assert.equal(peerMonitor.status().peerOk, true);

  // 7) Pagination: 2,500 rows are read fully across 1,000-row pages, and
  // a table beyond its cap reports truncation instead of silent loss.
  for (const [rows, expectWarning] of [[2500, false], [3001, true]]) {
    const bigTables = { __config: {}, __serverConfig: [], parallel_rates: Array.from({ length: rows }, (_, i) => ({ id: i, recorded_at: '2026-12-16T09:00:00Z' })) };
    const captions = [];
    const bigService = svc.createBackupAlertService({
      client: fakeClient(bigTables, null),
      config: { telegramBotToken: SECRET, telegramAdminChatId: '424242' },
      fetchImpl: async (url, options) => { captions.push(options.body.get('caption')); return { json: async () => ({ ok: true }) }; },
      now: () => now, log: () => {}
    });
    const big = await bigService.runBackup('manual');
    assert.equal(big.ok, true);
    assert.equal(big.counts.parallel_rates, Math.min(rows, 3000));
    assert.equal(captions[0].includes('تحذير'), expectWarning, 'truncation warning surfaces in the caption');
  }

  // 8) currency_terms is not read from Supabase (missing in production;
  // terms live in app_config), and a full restore apply against a fake
  // PostgREST server writes every table without touching it.
  assert.ok(!svc.BACKUP_TABLES.some(s => s.table === 'currency_terms'),
    'currency_terms must not be read from Supabase: false daily warning');
  assert.deepEqual(payload.appConfig.terms, [{ code: 'USD' }], 'terms survive via app_config, scrubbed');
  const requests = [];
  const realFetch = global.fetch;
  process.env.SUPABASE_URL = 'https://fake.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'fake-service-key';
  global.fetch = async (url, options = {}) => {
    requests.push({ url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null });
    const body = String(url).includes('app_config?select') ? [{ config: { telegramBotToken: 'KEEP_ME' } }] : null;
    return { ok: true, status: 200, text: async () => (body ? JSON.stringify(body) : '') };
  };
  try {
    const legacy = { ...payload, tables: { ...payload.tables, currency_terms: [{ id: 'USD' }] } };
    await applyRestore(legacy);
  } finally { global.fetch = realFetch; delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY; }
  assert.ok(!requests.some(r => r.url.includes('currency_terms')), 'restore never writes the missing table');
  const configWrite = requests.find(r => r.url.includes('app_config?on_conflict'));
  assert.equal(configWrite.body[0].config.telegramBotToken, 'KEEP_ME', 'existing secrets preserved on restore');
  assert.deepEqual(configWrite.body[0].config.terms, [{ code: 'USD' }], 'terms restored through app_config');
  for (const table of ['server_config', 'broadcast_state', 'rate_history_daily', 'official_rates', 'parallel_rates', 'metal_rates', 'price_changes_log']) {
    assert.ok(requests.some(r => r.method === 'POST' && r.url.includes('/' + table)), 'restore writes ' + table);
  }

  // Rich table sample: real table markup, live values, change arrows, and
  // missing items omitted rather than invented.
  const richHtml = svc.buildRichTableSampleHtml({
    parallel: { USD: 11.46, USD_CHECKS: 11.73, EUR: 12.35, GOLD_SCRAP_21: 1201 },
    previousParallel: { USD: 11.47, USD_CHECKS: 11.73, EUR: 12.30 }
  }, now);
  assert.ok(richHtml.includes('<table bordered striped compact>'), 'rich sample is a real Telegram table');
  assert.ok(richHtml.includes('الدولار كاش') && richHtml.includes('<b>11.46</b>'), 'cash row with live value');
  assert.ok(richHtml.includes('▼ 0.01') && richHtml.includes('▲ 0.05'), 'change arrows from previous values');
  assert.ok(!richHtml.includes('الإسترليني'), 'missing items omitted, never invented');
  assert.equal(svc.buildRichTableSampleHtml({ parallel: {} }, now), null, 'no prices, no sample');

  console.log(`backup-alert: PASS (fake backup ${result.size} bytes, monitor 96 checks/day)`);
}

main().catch(error => { console.error(error); process.exit(1); });
