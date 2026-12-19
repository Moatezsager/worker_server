const assert = require('node:assert/strict');
const express = require('express');
const path = require('node:path');
const { fixture, fakeSupabase, noopDb } = require('./fixtures.cjs');
async function listen(app) {
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  return { url: 'http://127.0.0.1:' + server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
}
async function main() {
  const f = fixture(), source = { fetchOfficialRates: async () => true, fetchParallelRatesFromTelegram: async () => false };
  let jobStateWrites = 0;
  const scheduler = f.load('server/schedulers/tasks.scheduler.ts', {
    '../services/maintenance.service': { monitorMemory() {}, cleanupUserLogs() {} },
    '../services/db.service': { cleanupOldData() {}, logErrorArabic: async () => {}, saveWorkerStateToSupabase: async () => { jobStateWrites++; } },
    '../services/scraper.service': source, '../state': { rates: f.rates },
    '../services/social.service': { broadcastRateChanges: async (updates, _test, _target, manual) => queuedManual.push({ updates, manual }) }, '../../telegramClient': {},
    '../services/whatsapp.service': {}, '../utils/logger': f.logger
  }, { setTimeout, clearTimeout });
  let release, executions = 0;
  const waiting = new Promise(resolve => { release = resolve; });
  const job = scheduler.runJobSafely('fixture', 'fixture', async () => { executions++; return await waiting; }, { timeoutMs: 20 });
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(scheduler.isJobRunning('fixture'), true);
  assert.equal(await scheduler.runJobSafely('fixture', 'fixture', async () => { executions++; }), null);
  release(true); await job; await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(scheduler.isJobRunning('fixture'), false); assert.equal(executions, 1);
  console.log('PASS actual scheduler keeps underlying lock after timeout and releases on completion');
  for (let i = 0; i < 30; i++) {
    await scheduler.runJobSafely('connection_monitor', 'fixture', async () => {});
    f.advance(60000);
  }
  await scheduler.runJobSafely('connection_monitor', 'fixture', async () => {});
  await scheduler.runJobSafely('connection_monitor', 'fixture', async () => { throw Error('Bearer private-fixture'); });
  assert(!scheduler.getWorkerJobsStatus().find(j => j.id === 'connection_monitor').lastError.includes('private-fixture'));
  await scheduler.runJobSafely('connection_monitor', 'fixture', async () => {});
  assert.equal(jobStateWrites, 0, 'Scheduler status never writes an unused Supabase checkpoint');
  console.log('PASS job status and sanitized errors remain available without Supabase writes');

  const beforeWatchdogTest = f.now();
  const callbacks = new Map();
  let alerts = 0, automatic = 0, official = 0, checkOfficial = false;
  const health = { telegram: { lastValidAt: 0 }, whatsapp: { lastValidAt: 0 } };
  const nightSource = {
    ...source, isTelegramFetchEnabled: true, sourceHealth: health,
    getTelegramFetchWindow(now = new f.Clock()) {
      const { dateStr, hour } = f.helper.getLibyaTimeInfo(now);
      return { active: hour >= 9 && hour < 23, openedAt: Date.parse(dateStr + 'T09:00:00+02:00') };
    },
    getCblStatusInfo: () => ({ enabled: true, isInActiveWindow: checkOfficial, isTodayFetched: false }),
    fetchOfficialRates: async () => { official++; return false; }
  };
  nightSource.fetchAutomaticTelegramRates = async () => { if (nightSource.getTelegramFetchWindow().active) automatic++; return null; };
  const night = f.load('server/schedulers/tasks.scheduler.ts', {
    '../services/maintenance.service': { monitorMemory() {}, cleanupUserLogs() {} },
    '../services/db.service': { cleanupOldData: async () => {}, logErrorArabic: async () => {} },
    '../services/scraper.service': nightSource, '../state': { rates: f.rates },
    '../services/social.service': {},
    '../services/backup-alert.service': { backupAlertService: { checkHealth: async () => { alerts++; return { issues: [], alerted: 0, recovered: [] }; } } },
    '../../telegramClient': {}, '../services/whatsapp.service': {}, '../utils/logger': f.logger
  }, { setInterval(fn, ms) { callbacks.set(ms, fn); return {}; }, setTimeout, clearTimeout });
  night.initBackgroundTasks(3000);
  const tick = time => f.advance(Date.parse(time) - f.now());
  const watchdog = callbacks.get(15 * 60000);
  const refresh = callbacks.get(10 * 60000);
  tick('2026-10-12T22:30:00Z');
  await watchdog(); await refresh();
  assert.equal(alerts, 1); assert.equal(automatic, 0);
  tick('2026-10-13T07:00:00Z'); checkOfficial = true;
  await watchdog(); await refresh();
  assert.equal(alerts, 2); assert.equal(automatic, 1); assert.equal(official, 1);
  tick('2026-10-13T11:05:00Z'); health.whatsapp.lastValidAt = f.now();
  await watchdog(); await watchdog();
  assert.equal(alerts, 4, 'Health monitor runs every 15 minutes; alert semantics are covered in backup-alert tests');
  health.telegram.lastValidAt = f.now();
  tick('2026-10-13T15:10:00Z');
  await watchdog();
  assert.equal(alerts, 5);
  night.stopBackgroundTasks();
  f.advance(beforeWatchdogTest - f.now());
  console.log('PASS health monitor interval and independent official schedule');

  const internal = f.load('server/routes/internal.routes.ts', {
    express, 'express-rate-limit': require('express-rate-limit'),
    '../schedulers/tasks.scheduler': scheduler, '../services/scraper.service': source,
    '../services/db.service': { cleanupOldData() {} }, '../services/maintenance.service': {},
    '../services/ai.service': {}, '../../telegramClient': {}, '../services/whatsapp.service': {}
  }, { process: { env: { WORKER_INTERNAL_SECRET: 'fixture-only-secret' } } }).default;
  let published = 0, queued = 0, enabled = true;
  const manual = f.load('server/routes/manual.routes.ts', {
    express, '../services/social.service': { broadcastRateChanges: async (_updates, _test, _target, manual) => { if (manual) published++; else queued++; } },
    '../services/db.service': { refreshSavedParallelRates: async items => items.every(item => item.newVal === 9.8) },
    '../services/whatsapp.service': { whatsappManager: {
      setAutoProcess: v => { enabled = v; }, getStatus: () => ({ autoProcessEnabled: enabled })
    } }
  }, { process: { env: { WORKER_INTERNAL_SECRET: 'fixture-only-secret' } } }).default;
  const app = express(); app.use(express.json()); app.use('/internal', internal); app.use('/api', manual);
  const http = await listen(app);
  const post = (url, body, headers = {}) => fetch(http.url + url, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body)
  });
  const auth = { 'x-worker-secret': 'fixture-only-secret' };
  try {
    assert.equal((await post('/internal/jobs/refresh', {})).status, 401);
    assert.equal((await post('/internal/jobs/refresh', {}, { 'x-worker-secret': 'wrong' })).status, 403);
    assert.equal((await post('/internal/jobs/unknown', {}, auth)).status, 400);
    assert.equal((await post('/internal/jobs/refresh', {}, auth)).status, 202);
    assert.equal((await post('/api/whatsapp/toggle-auto', { enabled: 'false' }, auth)).status, 400);
    assert.equal((await post('/api/whatsapp/toggle-auto', { enabled: false }, auth)).status, 200); assert.equal(enabled, false);
    assert.equal((await post('/api/manual-broadcast', { updates: [] }, auth)).status, 400);
    const u = { id: 'USD', name: 'Dollar', oldVal: 9.7, newVal: 9.8, flag: 'us' };
    assert.equal((await post('/api/manual-broadcast', { updates: [u], target: 'invalid' }, auth)).status, 400);
    assert.equal((await post('/api/manual-broadcast', { updates: [u], target: 'telegram' }, auth)).status, 200);
    assert.equal(published, 1);
    assert.equal((await post('/api/queue-saved-rates', { updates: [u] }, auth)).status, 202);
    assert.equal(queued, 1);
    assert.equal((await post('/api/queue-saved-rates', { updates: [{ ...u, newVal: 9.9 }] }, auth)).status, 409);
    assert.equal(queued, 1);

  } finally { await http.close(); }
  console.log('PASS real internal HTTP routes: authentication, allowlist, dispatch, toggle and broadcast validation');

  for (const root of [process.cwd(), ...(process.env.WEB_PROJECT_PATH ? [process.env.WEB_PROJECT_PATH] : [])]) {
    const mocks = { express, 'express-rate-limit': require('express-rate-limit'), helmet: require('helmet'), '../config': { appConfig: f.config } };
    if (root === process.env.WEB_PROJECT_PATH) mocks['../../shared/developerApi'] = f.load(path.join(root, 'shared/developerApi.ts'));
    const security = f.load(path.join(root, 'server/middleware/security.ts'), mocks,
      { process: { env: { CRON_SECRET: 'fixture-cleanup-only-secret' } } });
    let cleanups = 0, fails = false, telegramReads = 0;
    const cronSource = { ...source, getTelegramFetchWindow: () => ({ active: false }),
      fetchAutomaticTelegramRates: async () => { telegramReads++; return false; } };
    const cron = f.load(path.join(root, 'server/routes/cron.routes.ts'), {
      express, '../middleware/security': security, '../state': { rates: f.rates }, '../services/scraper.service': cronSource,
      '../services/worker-maintenance.service': { requestWorkerMaintenance: async () => { cleanups++; if (fails) throw Error('Fixture Worker dispatch failed'); } },
      '../services/db.service': { cleanupOldData: async () => { cleanups++; if (fails) throw Error('Fixture boundary read failed'); return { total_removed_rates: 2 }; } }
    }).default;
    const app = express(); app.use('/api', cron);
    const http = await listen(app);
    try {
      assert.equal((await fetch(http.url + '/api/cleanup-db')).status, 403); assert.equal(cleanups, 0);
      assert.equal((await fetch(http.url + '/api/cleanup-db?key=fixture-cleanup-only-secret')).status, 403); assert.equal(cleanups, 0);
      const options = { headers: { 'x-cron-key': 'fixture-cleanup-only-secret' } };
      if (root === process.cwd()) {
        const quiet = await fetch(http.url + '/api/refresh-parallel', options);
        assert.equal(quiet.status, 200);
        assert.equal((await quiet.json()).skipped, 'telegram_quiet_hours');
        assert.equal(telegramReads, 0);
      }
      const response = await fetch(http.url + '/api/cleanup-db', options);
      if (root === process.env.WEB_PROJECT_PATH) { assert.equal(response.status, 202); assert.equal((await response.json()).success, true); }
      else { assert.equal(response.status, 200); assert.equal((await response.json()).details.total_removed_rates, 2); }
      fails = true;
      assert.equal((await fetch(http.url + '/api/cleanup-db', options)).status, 500);
      assert.equal(cleanups, 2);
    } finally { await http.close(); }
  }
  console.log('PASS paired authenticated cleanup routes share retention logic and report failed cleanup honestly');

  let saveFails = true, sessionSaveFails = false, configSaveFails = false, privateSessionSaves = 0, settingsWrites = 0;
  const db = f.load('server/services/db.service.ts', {
    '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q =>
      ({ error: saveFails && q.table === 'parallel_rates' ? { message: 'fixture failure' } : null })) },
    '../state': { rates: f.rates, history: [] }, '../config': { appConfig: f.config },
    '../utils/helpers': f.helper, './reporting.service': { updateStats() {} }, '../utils/logger': f.logger
  });
  const adminAuth = f.load('server/middleware/auth.ts', { express, '../config': { appConfig: f.config } });
  assert.equal(adminAuth.validateAdminPassword('admin'), false);
  const token = adminAuth.createAdminSession('fixture', 'fixture').token;
  assert.equal(adminAuth.extractAdminToken({ headers: {}, query: { token } }), '', 'Admin token in the query string is not accepted');
  const systemRoutes = f.load('server/routes/system.routes.ts', {
    express, '../state': { rates: f.rates }, '../config': { appConfig: f.config },
    '../utils/version': { serverStartTime: new f.Clock() }, '../../telegramClient': {},
    '../services/social.service': { getOrInitTelegramManager: () => ({ lastError: 'Bearer fixture-private' }) },
    '../middleware/auth': adminAuth, '../utils/logger': f.logger
  }).default;
  const pass = (req, res, next) => next();
  const securityFixture = Object.fromEntries(['clientIpMiddleware', 'ipBanMiddleware', 'suspiciousActivityMiddleware', 'userAgentMiddleware',
    'timeoutMiddleware', 'helmetMiddleware', 'permissionsPolicyMiddleware', 'apiLimiter'].map(key => [key, pass]));
  const workerDependencies = {
    dotenv: { config() {} }, fs: {}, http: {}, express, compression: () => pass,
    './schedulers/cron.scheduler': {}, './schedulers/tasks.scheduler': scheduler,
    './services/maintenance.service': {}, './services/db.service': {}, './config': {},
    './services/social.service': {}, './services/reporting.service': {}, './services/scraper.service': {},
    './services/whatsapp.service': {}, '../telegramClient': {}, './services/telegramSession.service': {},
    './services/telegramAuth.service': {}, './services/accountLease.service': {}, './state': { rates: f.rates }, './db': {},
    './middleware/security': securityFixture, './middleware/auth': adminAuth,
    './routes/cron.routes': { default: express.Router(), __esModule: true },
    './routes/system.routes': { default: systemRoutes, __esModule: true },
    './routes/internal.routes': { default: express.Router(), __esModule: true },
    './routes/dashboard.routes': { default: express.Router(), __esModule: true },
    './routes/reel-studio.routes': { default: express.Router(), __esModule: true },
    './routes/manual.routes': { default: express.Router(), __esModule: true }
  };
  const workerApp = f.load('server/worker.ts', workerDependencies,
    { process: { env: {}, on() {}, uptime: () => 1 } }).createWorkerApp();
  const healthHttp = await listen(workerApp);
  try {
    const health = await (await fetch(healthHttp.url + '/health')).json();
    assert.equal(health.status, 'online'); assert.equal(health.activeJobs, undefined); assert.equal(health.memory, undefined);
    for (const route of ['/api/worker/jobs', '/api/telegram/status']) {
      assert.equal((await fetch(healthHttp.url + route)).status, 401);
      const authorized = await fetch(healthHttp.url + route, { headers: { Authorization: 'Bearer ' + token } });
      assert.equal(authorized.status, 200);
      assert(!(await authorized.text()).includes('fixture-private'));
    }
  } finally { await healthHttp.close(); }
  console.log('PASS public health omits private telemetry; jobs and Telegram details require a real admin session');
  for (const pendingFlush of [false, true]) {
    const steps = []; let release;
    const flush = pendingFlush ? new Promise(resolve => { release = resolve; }) : Promise.resolve();
    const shutdown = f.load('server/worker.ts', { ...workerDependencies,
      './schedulers/tasks.scheduler': { stopBackgroundTasks: () => steps.push('stop jobs'), getWorkerJobsStatus: () => [] },
      './schedulers/cron.scheduler': { stopCronSchedulers() {} },
      './services/social.service': { stopSocialPublishing: () => steps.push('stop publishing'),
        flushBroadcastQueueState: () => { steps.push('flush'); return flush; } },
      './services/whatsapp.service': { whatsappManager: { closeOnly() {} }, backupAuthToStorage: async () => {} },
      '../telegramClient': { disconnectTelegram: async () => {} },
      './services/telegramAuth.service': { closeTelegramLogin: async () => {} },
      './services/accountLease.service': { stopAccountLease() {}, releaseAccountLease: async () => { steps.push('release'); } }
    }, { process: { env: {}, on() {}, exit: code => steps.push('exit ' + code) },
      setTimeout: (fn, ms) => { if (ms === 5000) queueMicrotask(fn); return { unref() {} }; } });
    await shutdown.gracefulShutdown();
    assert(steps.indexOf('stop publishing') < steps.indexOf('flush'));
    assert.equal(steps.includes('release'), !pendingFlush, 'Keep ownership until a pending old checkpoint has settled');
    if (!pendingFlush) assert(steps.indexOf('flush') < steps.indexOf('release'));
    assert(steps.includes('exit 0'));
    release?.();
  }
  console.log('PASS shutdown stops publication and preserves ownership until queue writes settle');
  const waSources = f.load('server/services/whatsapp.service.ts', {
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}), fs: { existsSync: () => true },
    './accountLease.service': {}, '../db': { db: noopDb, supabase: null }, '../config': { appConfig: f.config },
    './scraper.service': {}, './db.service': {}
  });
  waSources.whatsappManager.rememberChats([{ id: 'found@newsletter', name: 'Found Channel' }]);
  const queuedManual = [];
  const dashboard = f.load('server/routes/dashboard.routes.ts', {
    express, '../state': { rates: f.rates }, '../config': { appConfig: f.config, saveConfigToSupabase: async () => { settingsWrites++; return !configSaveFails; } },
    '../db': { db: noopDb }, '../utils/version': { serverStartTime: new f.Clock() },
    '../schedulers/tasks.scheduler': scheduler, '../services/scraper.service': source,
    '../services/db.service': db, '../services/maintenance.service': {}, '../services/ai.service': {},
    '../services/social.service': { broadcastRateChanges: async (updates, _test, _target, manual) => queuedManual.push({ updates, manual }) }, '../../telegramClient': { initializeTelegram: async () => null }, '../services/whatsapp.service': waSources,
    '../services/facebook-card.service': {},
    '../services/telegramAuth.service': {},
    '../services/telegramSession.service': { getTelegramCredentials: () => ({ apiId: 123, apiHash: 'fixture' }),
      saveTelegramSession: async () => { if (sessionSaveFails) throw new Error('Private checkpoint failed'); privateSessionSaves++; } },
    '../utils/logger': { addLog() {} }, '../views/dashboard.html': {}, '../services/ingestion.service': {},
    '../middleware/security': { loginLimiter: (req, res, next) => next() }, '../middleware/auth': adminAuth
  }).default;
  const adminApp = express(); adminApp.use(express.json()); adminApp.use(dashboard);
  const adminHttp = await listen(adminApp);
  const adminPost = (suffix, body, authenticated = true) => fetch(adminHttp.url + '/api/dashboard/' + suffix, {
    method: 'POST', headers: { 'content-type': 'application/json', ...(authenticated ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body)
  });
  try {
    assert.equal((await fetch(adminHttp.url + '/api/dashboard/sources')).status, 401);
    const sourceList = await (await fetch(adminHttp.url + '/api/dashboard/sources', { headers: { Authorization: 'Bearer ' + token } })).json();
    assert.equal(sourceList.whatsappSources.find(source => source.jid === 'disabled@g.us').enabled, true);
    assert.equal(sourceList.whatsappSources.find(source => source.jid === 'found@newsletter').enabled, true);
    const beforeSourceRefresh = settingsWrites;
    // Disconnected WhatsApp must not claim a live sync from cache.
    assert.equal((await adminPost('sources/whatsapp/refresh', {})).status, 409);
    assert.equal(settingsWrites, beforeSourceRefresh, 'Source discovery must not overwrite shared app_config');
    assert.equal((await adminPost('sources/whatsapp/toggle', { jid: 'disabled@g.us', enabled: false })).status, 409);
    assert.equal((await adminPost('sources/whatsapp/toggle', { jid: 'found@newsletter', enabled: true })).status, 200);
    assert.equal((await adminPost('sources/whatsapp/toggle', { jid: 'found@newsletter', enabled: 'false' })).status, 400);
    assert.equal((await adminPost('sources/whatsapp/delete', { jid: 'found@newsletter' })).status, 409);
    assert.equal(settingsWrites, beforeSourceRefresh);
    assert.equal((await adminPost('sources/whatsapp/toggle', { jid: 'private@s.whatsapp.net', enabled: true })).status, 200);
    assert.equal(f.config.whatsappSources.find(source => source.jid === 'private@s.whatsapp.net').enabled, true);
    assert.equal((await adminPost('accounts/telegram/save', { sessionString: 'fixture' }, false)).status, 401);
    assert.equal((await adminPost('accounts/telegram/save', { sessionString: 123 })).status, 400);
    assert.equal((await adminPost('accounts/telegram/save', { sessionString: ' ' })).status, 200);
    assert.equal(privateSessionSaves, 0, 'A blank form field must not erase the saved account');
    sessionSaveFails = true;
    assert.equal((await adminPost('accounts/telegram/save', { sessionString: 'fixture' })).status, 503);
    assert.equal(f.config.telegramSessionString, undefined, 'Never copy the new Worker session into shared config');
    sessionSaveFails = false; configSaveFails = true;
    assert.equal((await adminPost('accounts/telegram/save', { botToken: '123456789:AAFixtureTokenForTestsOnly1234567' })).status, 503);
    configSaveFails = false;
    assert.equal((await adminPost('accounts/telegram/save', { sessionString: 'fixture' })).status, 200);
    assert.equal(privateSessionSaves, 1);
    assert.equal((await adminPost('update-rate', { code: 'USD', rate: 9.8 }, false)).status, 401);
    assert.equal((await adminPost('update-rate', { code: 'USD', rate: 9.8 })).status, 500);
    assert.equal(f.rates.parallel.USD, 9.7);
    assert.equal((await adminPost('manual-rates-batch', { items: [{ code: 'USD', selected: true, newRate: 9.8 }] })).status, 500);
    assert.equal(f.rates.parallel.USD, 9.7);
    saveFails = false;
    const originalInterval = f.config.minBroadcastIntervalMinutes;
    assert.equal((await adminPost('broadcast/settings/save', { minBroadcastIntervalMinutes: 30 }, false)).status, 401);
    for (const body of [{ telegramAutoPost: 'false' }, { aggregationWindowSeconds: 'Infinity' },
      { hourlyPostLimit: 1.5 }, { quietHoursStart: '25:00' }, { aggregationWindowSeconds: 301 },
      { facebookPostTimes: ['14:00', '14:00', '22:00'] }, { facebookPostTimes: ['14:00', '14:30', '22:00'] },
      { facebookPostTimes: ['14:00', '18:00', '99:00'] }, { facebookPostTimes: ['14:00'] }]) {
      assert.equal((await adminPost('broadcast/settings/save', body)).status, 400);
    }
    configSaveFails = true;
    const originalFacebookTimes = f.config.facebookPostTimes;
    const failedSettings = await adminPost('broadcast/settings/save', { minBroadcastIntervalMinutes: 30, facebookPostTimes: ['13:00', '17:00', '21:00'] });
    assert.equal(failedSettings.status, 503); assert.equal(f.config.minBroadcastIntervalMinutes, originalInterval);
    assert.equal(f.config.facebookPostTimes, originalFacebookTimes);
    for (const [route, body] of [
      ['accounts/facebook/save', { pageId: '123456789012345' }],
      ['sources/telegram/add', { channel: 'fixture_channel' }]
    ]) {
      const failed = await adminPost(route, body);
      assert.equal(failed.status, 503, 'Never announce successful remote persistence on ' + route);
    }
    configSaveFails = false;
    assert.equal((await adminPost('broadcast/settings/save', { minBroadcastIntervalMinutes: 30, telegramAutoPost: false, facebookPostTimes: ['13:00', '17:00', '21:00'] })).status, 200);
    assert.deepEqual(Array.from(f.config.facebookPostTimes), ['13:00', '17:00', '21:00']);
    assert.equal(f.config.minBroadcastIntervalMinutes, 30); assert.equal(f.config.telegramAutoPost, false);
    const response = await adminPost('update-rate', { code: 'USD', rate: 9.8 });
    assert.equal(response.status, 200); assert.equal((await response.json()).success, true);
    assert.equal(f.rates.parallel.USD, 9.8);
    assert.equal(queuedManual.length, 1); assert.equal(queuedManual[0].manual, false, 'manual save merges into automatic queue');
    assert.equal((await adminPost('update-rate', { code: 'UNKNOWN', rate: 9.8 })).status, 400);
    assert.equal((await fetch(adminHttp.url + '/api/dashboard/logs')).status, 401);
    const logsRes = await fetch(adminHttp.url + '/api/dashboard/logs?source=persisted', { headers: { Authorization: 'Bearer ' + token } });
    assert.equal(logsRes.status, 200);
    assert.equal((await logsRes.json()).source, 'persisted');
  } finally { await adminHttp.close(); }
  console.log('PASS actual manual admin route commits only saved prices, with authorization and validation');

  const securityCron = f.load('server/middleware/security.ts', {
    express, 'express-rate-limit': require('express-rate-limit'), helmet: require('helmet'), '../config': { appConfig: f.config }
  }, { process: { env: { CRON_SECRET: 'fixture-cron-only-secret', WORKER_INTERNAL_SECRET: 'fixture-worker-only', API_HMAC_SECRET: 'fixture-hmac-only' } } });
  const failingCron = f.load('server/routes/cron.routes.ts', {
    express, '../middleware/security': securityCron, '../state': { rates: f.rates },
    '../services/scraper.service': { fetchOfficialRates: async () => { throw new Error('Bearer secret-leak-test'); }, fetchParallelRatesFromTelegram: async () => false },
    '../services/db.service': { cleanupOldData: async () => ({}) }, '../utils/logger': f.logger
  }).default;
  const cronApp = express(); cronApp.use('/api', failingCron);
  const cronHttp = await listen(cronApp);
  try {
    const cronUrl = cronHttp.url + '/api/refresh-official';
    assert.equal((await fetch(cronUrl + '?key=fixture-cron-only-secret')).status, 403);
    for (const key of ['fixture-hmac-only', 'fixture-worker-only']) {
      assert.equal((await fetch(cronUrl, { headers: { 'x-cron-key': key } })).status, 403);
    }
    const res = await fetch(cronUrl, { headers: { 'x-cron-key': 'fixture-cron-only-secret' } });
    assert.equal(res.status, 500);
    const payload = await res.json();
    assert.equal(payload.stack, undefined);
    assert.equal(payload.details, undefined);
  } finally { await cronHttp.close(); }

  const recordedLimits = [];
  const recordedErrors = [];
  const boundedDb = f.load('server/services/db.service.ts', {
    '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      if (q.op === 'select' && (q.table === 'parallel_rates' || q.table === 'official_rates')) recordedLimits.push(q.args.limit?.[0]);
      if (q.op === 'insert' && q.table === 'error_logs') recordedErrors.push(q.args.insert?.[0]?.[0]);
      return { data: [], error: null };
    }) },
    '../state': { rates: f.rates, history: [] }, '../config': { appConfig: f.config },
    '../utils/helpers': f.helper, './reporting.service': {}, '../utils/logger': f.logger
  });
  await boundedDb.initializeRatesFromDB(true);
  assert.deepEqual(recordedLimits, [60, 60]);
  await boundedDb.logErrorArabic('Token Bearer super-secret-fixture', 'اختبار', 'stack Bearer super-secret-fixture');
  assert(!JSON.stringify(recordedErrors).includes('super-secret-fixture'));
  console.log('PASS bounded boot rate reads and sanitized error responses/logs');

  const pkg = JSON.parse(require('node:fs').readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
  const buildExternals = Array.from(pkg.scripts.build.matchAll(/--external:([^\s]+)/g), m => m[1]);
  const baileys = await import('@whiskeysockets/baileys');
  assert.equal(typeof baileys.default, 'function');
  assert.equal(typeof baileys.useMultiFileAuthState, 'function');
  const bundleResult = require('esbuild').buildSync({
    entryPoints: [path.join(__dirname, '../src/worker.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: buildExternals,
    write: false,
    logLevel: 'silent'
  });
  const bundleCode = bundleResult.outputFiles[0].text;
  assert.ok(!bundleCode.includes('require("baileys-core")'), 'Bundle must not require a package absent from the lockfile');
  console.log('PASS locked WhatsApp SDK imports without connecting and the Worker bundle compiles');

  let attempts = 0;
  const notificationRequests = [];
  const notify = f.load('server/services/db.service.ts', {
    '../db': { db: noopDb, supabase: null, supabaseKey: '' }, '../state': { rates: f.rates, history: [] },
    '../config': { appConfig: f.config }, '../utils/helpers': f.helper,
    './reporting.service': {}, '../utils/logger': f.logger
  }, { process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
    setTimeout: fn => { queueMicrotask(fn); return {}; },
    fetch: async (url, init) => {
      attempts++; notificationRequests.push(init);
      if (attempts < 3) throw Error('fixture timeout');
      return { ok: true };
    }
  });
  await notify.notifyWebServers(); assert.equal(attempts, 3);
  for (const init of notificationRequests) {
    assert.equal(init.headers['x-worker-secret'], 'fixture-only'); assert.ok(init.signal);
    assert.equal(init.headers['User-Agent'], 'Dollar-Price-Worker/1.0');
  }
  console.log('PASS bounded Web notification retries and existing secret/header contract');

  const webRoot = process.env.WEB_PROJECT_PATH;
  if (webRoot) {
    const w = fixture(); let row = { usd: 9.8, rates: { USD: 9.8 }, recorded_at: '2026-10-12T10:01:00Z',
      last_changed: { USD: '2026-10-12T10:00:30Z' } };
    const cold = w.load(path.join(webRoot, 'server/state.ts'));
    assert.equal(Object.keys(cold.rates.parallel).length, 0); assert.equal(cold.history.length, 0);
    const webDb = w.load(path.join(webRoot, 'server/services/db.service.ts'), {
      '../db': { db: noopDb, supabaseAnonKey: 'fixture', supabase: fakeSupabase(q => ({
        data: [q.table === 'parallel_rates' ? row : { usd: 6.4, rates: { USD: 6.4 }, recorded_at: '2026-10-12T09:00:00Z' }], error: null
      })) }, '../state': { rates: w.rates, history: [] }, '../config': { appConfig: w.config },
      '../utils/helpers': w.helper, './reporting.service': { updateStats() {} },
      './alert.service': { checkAndAlertIfCritical: async () => {} }
    });
    await webDb.loadLatestRatesFromSupabase(); assert.equal(w.rates.previousParallel.USD, 9.7);
    assert.equal(w.rates.lastChanged.parallel.USD, row.last_changed.USD); assert.equal(w.rates.parallel.USD, 9.8);
    row = { ...row, usd: 9.6, recorded_at: '2026-10-12T09:59:00Z' };
    await webDb.loadLatestRatesFromSupabase(); assert.equal(w.rates.parallel.USD, 9.8);
    assert.equal(webDb.lastRatesFetchTime, w.now());
    console.log('PASS paired Web loader updates previous price/source time/cache and rejects older snapshots');
    let calls = 0, active = 0, maxActive = 0, broadcasts = 0, alwaysFail = false, release, syncGate;
    const retryTimers = [], waiting = new Promise(resolve => { release = resolve; });
    const pass = (_req, _res, next) => next(), empty = () => express.Router();
    const security = Object.fromEntries(['clientIpMiddleware', 'ipBanMiddleware', 'suspiciousActivityMiddleware', 'userAgentMiddleware',
      'timeoutMiddleware', 'helmetMiddleware', 'permissionsPolicyMiddleware', 'apiLimiter', 'publicApiLimiter', 'developerApiHeaders'].map(key => [key, pass]));
    const developerApi = w.load(path.join(webRoot, 'shared/developerApi.ts'));
    const webSecurity = w.load(path.join(webRoot, 'server/middleware/security.ts'), {
      express, 'express-rate-limit': require('express-rate-limit'), helmet: require('helmet'), '../config': { appConfig: w.config },
      '../../shared/developerApi': developerApi
    });
    security.userAgentMiddleware = webSecurity.userAgentMiddleware;
    assert.equal(webSecurity.isValidCronSecret('fixture-cron-only-token'), false);
    assert.ok(/const knownKeys = \[\s*process\.env\.CRON_SECRET\s*\]/.test(webSecurity.isValidCronSecret.toString()),
      'Cron authentication has no embedded fallback credential');
    const configuredSecurity = w.load(path.join(webRoot, 'server/middleware/security.ts'), {
      express, 'express-rate-limit': require('express-rate-limit'), helmet: require('helmet'), '../config': { appConfig: w.config },
      '../../shared/developerApi': developerApi
    }, { process: { env: { CRON_SECRET: 'fixture-cron-only-token' } } });
    assert.equal(configuredSecurity.isValidCronSecret('fixture-cron-only-token'), true);
    assert.equal(configuredSecurity.isValidCronSecret('  fixture-cron-only-token  '), true);
    assert.equal(configuredSecurity.isValidCronSecret('wrong-fixture-token'), false);
    assert.equal(configuredSecurity.isValidCronSecret(undefined), false);
    const timeoutLimits = [];
    for (const [path, query] of [['/api/internal/notify-rates-updated', { wait: 'true' }],
      ['/api/internal/notify-rates-updated', {}], ['/api/rates', {}]]) {
      webSecurity.timeoutMiddleware({ path, query }, { setTimeout: limit => timeoutLimits.push(limit) }, () => {});
    }
    assert.deepEqual(timeoutLimits, [20000, 5000, 5000]);
    const webEnvironment = { NODE_ENV: 'test', WORKER_INTERNAL_SECRET: 'fixture-only' };
    const webAppModule = w.load(path.join(webRoot, 'server/app.ts'), {
      express, compression: require('compression'), fs: {}, vite: { createServer: async () => ({ middlewares: pass }) },
      './middleware/security': { ...security, apiStats: {} }, './routes/rates.routes': empty(),
      './routes/cron.routes': empty(), './routes/push.routes': { __esModule: true, default: empty(), handlePushSwRoute() {} },
      './routes/tracking.routes': { __esModule: true, default: empty(), handleTelegramPageRoute() {}, handleTelegramBannerRoute() {} },
      './routes/system.routes': empty(), './routes/facebook-card.routes': empty(), './routes/admin.routes': { createAdminRouter: empty },
      './state': { rates: w.rates }, './services/maintenance.service': {},
      './services/weekly-harvest.service': {}, './services/weekly-harvest-image.service': {},
      '../shared/weeklyHarvest': {}, './utils/helpers': w.helper,
      './services/db.service': { loadLatestRatesFromSupabase: async () => {
        calls++; active++; maxActive = Math.max(maxActive, active);
        try {
          if (alwaysFail || calls === 1) throw Error('Fixture database unavailable');
          if (calls === 2) await waiting;
          if (syncGate) await syncGate;
        } finally { active--; }
      } }, './socket/socket.service': { broadcastRatesUpdate: () => { broadcasts++; } }
    }, { process: { env: webEnvironment, cwd: () => webRoot },
      setTimeout: fn => { retryTimers.push(fn); return {}; } });
    const notifiedWeb = await listen(await webAppModule.createApp({}));
    const sendNotify = secret => fetch(notifiedWeb.url + '/api/internal/notify-rates-updated', {
      method: 'POST', headers: { 'User-Agent': 'Dollar-Price-Worker/1.0', ...(secret ? { 'x-worker-secret': secret } : {}) }
    });
    async function waitFor(check) {
      for (let i = 0; i < 100 && !check(); i++) await new Promise(resolve => setTimeout(resolve, 5));
      assert.ok(check(), 'Fixture notification operation completed');
    }
    try {
      assert.equal((await fetch(notifiedWeb.url + '/api/internal/notify-rates-updated', {
        method: 'POST', headers: { 'User-Agent': 'node', 'x-worker-secret': 'fixture-only' }
      })).status, 403); assert.equal(calls, 0);
      assert.equal((await sendNotify()).status, 401);
      assert.equal((await sendNotify('wrong')).status, 403); assert.equal(calls, 0);
      webEnvironment.WORKER_INTERNAL_SECRET = '';
      const missingWebSecret = await sendNotify('fixture-only');
      assert.equal(missingWebSecret.status, 401); assert.equal((await missingWebSecret.json()).error, 'Missing authentication');
      assert.equal(calls, 0, 'Missing Web environment secret blocks before database access');
      webEnvironment.WORKER_INTERNAL_SECRET = 'fixture-only';
      const pairedNotify = f.load('server/services/db.service.ts', {
        '../db': { db: noopDb, supabase: null, supabaseKey: '' }, '../state': { rates: f.rates, history: [] },
        '../config': { appConfig: f.config }, '../utils/helpers': f.helper, './reporting.service': {}, '../utils/logger': f.logger
      }, { process: { env: { WEB_SERVER_URL: notifiedWeb.url, WORKER_INTERNAL_SECRET: 'fixture-only' } }, fetch });
      await pairedNotify.notifyWebServers(); assert.equal(calls, 1);
      await waitFor(() => retryTimers.length === 1); assert.equal(broadcasts, 0);
      for (let i = 0; i < 3; i++) assert.equal((await sendNotify('fixture-only')).status, 200);
      retryTimers.shift()(); await waitFor(() => calls === 2);
      release(); await waitFor(() => broadcasts === 2);
      assert.equal(calls, 3); assert.equal(maxActive, 1);
      alwaysFail = true;
      assert.equal((await sendNotify('fixture-only')).status, 200);
      for (let i = 0; i < 2; i++) { await waitFor(() => retryTimers.length === 1); retryTimers.shift()(); }
      await waitFor(() => calls === 6 && active === 0);
      assert.equal(broadcasts, 2); assert.equal(retryTimers.length, 0);

      alwaysFail = false;
      let finishSync, completed = false;
      syncGate = new Promise(resolve => { finishSync = resolve; });
      const completion = pairedNotify.notifyWebServers(w.rates).then(value => { completed = true; return value; });
      await waitFor(() => calls === 7 && active === 1);
      assert.equal(completed, false); assert.equal(broadcasts, 2, 'Completion cannot precede DB load and Socket.IO');
      syncGate = undefined; finishSync();
      assert.equal(await completion, true); assert.equal(broadcasts, 3);

      alwaysFail = true;
      const failedCompletion = fetch(notifiedWeb.url + '/api/internal/notify-rates-updated?wait=true', {
        method: 'POST', headers: { 'User-Agent': 'Dollar-Price-Worker/1.0', 'x-worker-secret': 'fixture-only' }
      });
      for (let i = 0; i < 2; i++) { await waitFor(() => retryTimers.length === 1); retryTimers.shift()(); }
      const failedResponse = await failedCompletion;
      assert.equal(failedResponse.status, 503); assert.equal((await failedResponse.json()).status, 'failed');
      assert.equal(broadcasts, 3);
    } finally { await notifiedWeb.close(); }
    console.log('PASS paired Web notification HTTP: legacy acknowledgement, completed synchronization before publishing, timeouts and bounded failed DB retries');
    const workerSecurity = f.load('server/middleware/security.ts', {
      express, 'express-rate-limit': require('express-rate-limit'), helmet: require('helmet'), '../config': { appConfig: f.config }
    });
    const workerApi = express(); workerApi.use(express.json()); workerApi.use(workerSecurity.userAgentMiddleware); workerApi.use('/api', manual);
    const workerTarget = await listen(workerApi);
    const proxy = w.load(path.join(webRoot, 'server/routes/admin/whatsapp.routes.ts'), { express }, {
      process: { env: { WORKER_SERVER_URL: workerTarget.url, WORKER_INTERNAL_SECRET: 'fixture-only-secret' } }, fetch
    }).default;
    const proxyApp = express(); proxyApp.use(express.json()); proxyApp.use('/api/admin', proxy);
    const proxyHttp = await listen(proxyApp);
    try {
      assert.equal((await fetch(workerTarget.url + '/api/whatsapp/status', {
        headers: { 'User-Agent': 'node', 'x-worker-secret': 'fixture-only-secret' }
      })).status, 403);
      const status = await fetch(proxyHttp.url + '/api/admin/whatsapp/status');
      assert.equal(status.status, 200); assert.equal((await status.json()).success, true);
      const toggle = await fetch(proxyHttp.url + '/api/admin/whatsapp/toggle-auto', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true })
      });
      assert.equal(toggle.status, 200); assert.equal(enabled, true);
      assert.equal((await fetch(proxyHttp.url + '/api/admin/whatsapp/toggle-auto', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: 'false' })
      })).status, 400); assert.equal(enabled, true);
    } finally { await proxyHttp.close(); await workerTarget.close(); }
    console.log('PASS actual Web WhatsApp proxy and Worker User-Agent protection: authenticated status/toggle requests and strict boolean validation');
  } else console.log('SKIP paired Web loader: set WEB_PROJECT_PATH to the separate checkout');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
