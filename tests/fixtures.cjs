const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const silent = { log() {}, warn() {}, error() {} };
const noopDb = { prepare: () => ({ get() {}, all: () => [], run: () => ({ changes: 0 }) }), transaction: fn => fn, exec() {}, pragma() {} };
function fixture() {
  let clock = Date.parse('2026-10-12T10:00:00Z');
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [clock])); }
    static now() { return clock; }
  }
  const config = {
    terms: [
      { id: 'USD', name: 'Dollar', regex: 'USD\\s+(\\d+\\.\\d+)', min: 5.5, max: 20, flag: 'us' },
      { id: 'EUR', name: 'Euro', regex: 'EUR\\s+(\\d+\\.\\d+)', min: 5.5, max: 20, flag: 'eu' }
    ],
    channels: ['fixture'], whatsappSources: [{ jid: 'allowed@g.us', enabled: true }, { jid: 'disabled@g.us', enabled: false }],
    telegramAutoPost: true, facebookAutoPost: true, telegramPostChannel: 'fixture',
    facebookPageId: 'fixture', facebookAccessToken: 'fake-only', quietHoursEnabled: false,
    aggregationWindowSeconds: 45, hourlyPostLimit: 4
  };
  const rates = { parallel: { USD: 9.7, EUR: 10.5 }, previousParallel: { USD: 9.6, EUR: 10.4 },
    official: { USD: 6.4, EUR: 7.1 }, previousOfficial: { USD: 6.3, EUR: 7 },
    lastUpdated: new Clock().toISOString(), lastChanged: { parallel: {}, official: {} } };
  function load(relative, mocks = {}, extra = {}) {
    const filename = path.isAbsolute(relative) ? relative : path.join(root, relative);
    const source = esbuild.transformSync(fs.readFileSync(filename, 'utf8'), { loader: 'ts', format: 'cjs', target: 'node20' }).code;
    const mod = { exports: {} };
    const context = vm.createContext({
      module: mod, exports: mod.exports, console: silent, Date: Clock, structuredClone, URL,
      process: { env: {}, cwd: () => root }, global: {}, Buffer, Blob, FormData, AbortController, AbortSignal,
      setTimeout: () => ({ unref() {} }), setInterval: () => ({ unref() {} }), clearTimeout() {}, clearInterval() {},
      require(name) {
        if (Object.hasOwn(mocks, name)) return mocks[name];
        // GramJS loads lazily through one loader requiring all subpaths;
        // tests mock only the pieces they exercise.
        if (name === 'telegram' || name.startsWith('telegram/')) return {};
        // tasks.scheduler (job registry) transitively imports db.ts; fixtures
        // never touch a real database, so a no-op constructor suffices.
        if (name === 'better-sqlite3') return class { constructor() { return noopDb; } };
        if (name === '@supabase/supabase-js') return { createClient: () => fakeSupabase(() => ({ data: [], error: null })) };
        if (name === '../utils/logger') return logger;
        if (name === './utils/helpers') return load('server/utils/helpers.ts');
        if (name === './rate-history-archive.service') return { archiveOldRateHistory: async () => ({ summarized_days: 0, removed: {} }) };
        if (name === './facebook-api-version') return load('server/services/facebook-api-version.ts');
        if (name === './facebook-reel.service') return {};
        if (name === './web-admin-proxy') return load('server/routes/web-admin-proxy.ts');
        if (name === '../services/device-token.service') return {
          createDeviceToken: async () => null, verifyDeviceToken: async () => false,
          parseDeviceToken: () => null, listDevices: async () => [], revokeDevice: async () => false
        };
        if (name === '../services/backup-alert.service') return { backupAlertService: {
          status: () => ({ botConfigured: false, lastCheckAt: null, lastPriceAt: null, lastBackupAt: null, lastBackupSize: 0, lastBackupError: '', activeIssues: [] }),
          runBackup: async () => ({ ok: true, size: 1, counts: {} }),
          sendTestAlert: async () => true,
          checkHealth: async () => ({ issues: [], alerted: 0, recovered: [] })
        } };
        if (['crypto', 'net', 'path', 'fs', 'os', 'util', 'events', 'stream', 'buffer', 'url', 'zlib',
             'node:crypto', 'node:net', 'node:path', 'node:fs', 'node:os', 'node:util', 'node:events',
             'node:stream', 'node:buffer', 'node:url', 'node:zlib'].includes(name)) return require(name);
        if (name.startsWith('./') || name.startsWith('../')) {
          const resolved = path.resolve(path.dirname(filename), name);
          for (const candidate of [resolved + '.ts', resolved + '/index.ts']) {
            if (fs.existsSync(candidate)) return load(candidate, mocks, extra);
          }
        }
        throw new Error('Unmocked dependency: ' + name);
      },
      fetch: async () => { throw new Error('Unexpected external network'); }, ...extra
    });
    vm.runInContext(source, context, { filename, timeout: 5000 });
    return mod.exports;
  }
  const helper = load('server/utils/helpers.ts');
  const logger = load('server/utils/logger.ts');
  return { config, rates, load, helper, logger, Clock, now: () => clock, advance: ms => { clock += ms; } };
}
function fakeSupabase(perform) {
  return { rpc(name, args) {
    const query = { table: 'rpc:' + name, op: 'rpc', args: { rpc: [name, args] }, filters: {} };
    return Promise.resolve().then(() => perform(query));
  }, from(table) {
    const query = { table, op: 'select', args: {}, filters: {} };
    const chain = {};
    for (const method of ['select', 'insert', 'upsert', 'update', 'delete', 'eq', 'lt', 'gte', 'lte', 'range', 'in', 'order', 'limit', 'single', 'maybeSingle', 'abortSignal']) {
      chain[method] = (...args) => {
        query.args[method] = args;
        if (method === 'eq') query.filters[args[0]] = args[1];
        if (['insert', 'upsert', 'update', 'delete'].includes(method)) query.op = method;
        return chain;
      };
    }
    chain.then = (ok, bad) => Promise.resolve().then(() => perform(query)).then(ok, bad);
    return chain;
  } };
}
function cblHtml(date, usd = 6.45) {
  return '<table class="currency-rates-table"><thead><tr><th>التاريخ</th><th>العملة</th><th>الرمز</th><th>شراء</th><th>بيع</th><th>متوسط</th></tr></thead><tbody>' +
    [['USD', usd], ['EUR', 7.1], ['GBP', 8]].map(([code, value]) =>
      '<tr><td>' + (date || 'No date') + '</td><td>' + code + '</td><td>' + code + '</td><td>' +
      (value - .02).toFixed(4) + '</td><td>' + value.toFixed(4) + '</td><td>' + (value - .01).toFixed(4) + '</td></tr>'
    ).join('') + '</tbody></table>';
}
module.exports = { fixture, fakeSupabase, noopDb, cblHtml, root, silent };
