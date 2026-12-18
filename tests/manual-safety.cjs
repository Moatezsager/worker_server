// Manual-entry typo guard, daily-post staleness, Telegram manual-stop
// persistence across restarts, and an actual backup-restore apply against
// a local fake PostgREST server with dummy data only.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { execFile } = require('node:child_process');
const { fixture, noopDb } = require('./fixtures.cjs');

const DAY = 24 * 60 * 60 * 1000;

function runNode(args, env) {
  return new Promise(resolve => {
    execFile(process.execPath, args, { env: { ...process.env, ...env } },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
  });
}

async function main() {
  // ── 1) Typo thresholds ──
  {
    const f = fixture();
    const sanity = f.load('server/utils/price-sanity.ts');
    assert.equal(sanity.manualConfirmThresholdPercent('USD'), 2);
    assert.equal(sanity.manualConfirmThresholdPercent('USD_TR'), 2);
    assert.equal(sanity.manualConfirmThresholdPercent('GOLD_SCRAP_21'), 2.5);
    assert.equal(sanity.manualConfirmThresholdPercent('EGP'), 3);
    const current = { USD: 9.8, EUR: 11.4, GOLD_SCRAP_21: 850, EGP: 0.17 };
    const check = entries => sanity.findSuspiciousManualPrices(entries, current);
    assert.equal(check([{ code: 'USD', proposed: 9.9 }]).length, 0, 'normal move passes');
    assert.equal(check([{ code: 'USD', proposed: 8.9 }]).length, 1, 'digit-swap typo flagged');
    assert.equal(check([{ code: 'GOLD_SCRAP_21', proposed: 860 }]).length, 0, 'gold +1.2% passes');
    assert.equal(check([{ code: 'GOLD_SCRAP_21', proposed: 580 }]).length, 1, 'gold typo flagged');
    assert.equal(check([{ code: 'EGP', proposed: 0.19 }]).length, 1, 'other currency >3% flagged');
    assert.equal(check([{ code: 'SAR', proposed: 99 }]).length, 0, 'first entry has no baseline');
    const msg = sanity.suspiciousManualPricesMessage(check([{ code: 'USD', name: 'دولار', proposed: 8.9 }]));
    assert.ok(msg.includes('9.8') && msg.includes('8.9') && msg.includes('لم يُحفظ'), 'clear confirm message');

    // ── 2) Daily-post staleness ──
    const now = Date.parse('2026-12-17T10:00:00Z');
    assert.equal(sanity.isStaleForDailyPost(new Date(now - 7 * DAY).toISOString(), now), false, 'exactly a week stays');
    assert.equal(sanity.isStaleForDailyPost(new Date(now - 7 * DAY - 1).toISOString(), now), true, 'over a week hides');
    const updates = [
      { id: 'USD', newVal: 9.8 },          // unchanged, 8 days -> hidden
      { id: 'EUR', newVal: 11.4 },         // unchanged, 6 days -> kept
      { id: 'GOLD_SCRAP_21', newVal: 850 },// manual gold, changed yesterday -> kept
      { id: 'GBP', newVal: 13.0 },         // genuinely changed value -> kept
      { id: 'TND', newVal: 3.1 }           // no timestamp -> kept (unknown is not stale)
    ];
    const kept = sanity.filterStaleDailyPostUpdates(updates,
      { USD: 9.8, EUR: 11.4, GOLD_SCRAP_21: 850, GBP: 12.5, TND: 3.1 },
      {
        USD: new Date(now - 8 * DAY).toISOString(),
        EUR: new Date(now - 6 * DAY).toISOString(),
        GOLD_SCRAP_21: new Date(now - DAY).toISOString(),
        GBP: new Date(now - 30 * DAY).toISOString()
      }, now).map(u => u.id);
    assert.deepEqual(kept, ['EUR', 'GOLD_SCRAP_21', 'GBP', 'TND']);
  }

  // ── 1b) Paste/extraction save guard in the Worker proxy ──
  {
    const f = fixture();
    const forwarded = [];
    const proxy = f.load('server/routes/web-admin-proxy.ts',
      { '../state': { rates: { parallel: { USD: 9.8 } } } },
      {
        URLSearchParams,
        process: { env: { WEB_SERVER_URL: 'https://web.example', WORKER_INTERNAL_SECRET: 'dummy' }, cwd: () => process.cwd() },
        fetch: async (url, options) => {
          forwarded.push(JSON.parse(options.body));
          return { status: 200, headers: { get: () => 'application/json' }, text: async () => '{"success":true}' };
        }
      });
    const call = async body => {
      const res = { statusCode: 0, payload: null,
        status(code) { this.statusCode = code; return this; },
        setHeader() {}, json(payload) { this.payload = payload; }, send(text) { this.payload = JSON.parse(text); } };
      await proxy.webAdminProxyHandler(
        { method: 'POST', params: ['rates'], query: {}, body }, res);
      return res;
    };
    const blocked = await call({ updates: { USD: 8.9 }, isManual: true });
    assert.equal(blocked.statusCode, 409);
    assert.equal(blocked.payload.requiresConfirmation, true);
    assert.equal(forwarded.length, 0, 'suspicious paste save not forwarded before confirmation');
    const ok = await call({ updates: { USD: 8.9 }, isManual: true, confirmSuspicious: true });
    assert.equal(ok.statusCode, 200);
    assert.equal(forwarded.length, 1);
    assert.ok(!('confirmSuspicious' in forwarded[0]), 'confirm flag stripped before Web');
    const normal = await call({ updates: { USD: 9.85 }, isManual: true });
    assert.equal(normal.statusCode, 200, 'normal paste save passes without confirmation');
  }

  // ── 2b) Reel omits a quote unchanged for over a week, keeps fresh gold ──
  {
    const f = fixture();
    const now = f.now();
    const iso = ms => new Date(ms).toISOString();
    const rows = [{
      usd: 9.8, recorded_at: iso(now),
      rates: { USD: 9.8, USD_CHECKS: 10.1, EUR: 11.4, GOLD_SCRAP_18: 720 },
      last_changed: {
        USD: iso(now - 3600000), USD_CHECKS: iso(now - 2 * 3600000),
        EUR: iso(now - 8 * DAY), GOLD_SCRAP_18: iso(now - DAY)
      }
    }];
    const chain = {};
    for (const m of ['select', 'gte', 'lte', 'order', 'limit', 'abortSignal']) chain[m] = () => chain;
    chain.then = (ok, bad) => Promise.resolve({ data: rows, error: null }).then(ok, bad);
    const reel = f.load('server/services/facebook-reel.service.ts', {
      '../db': { supabase: { from: () => chain } },
      'node:child_process': { execFile: () => {} },
      'node:fs/promises': {}, 'node:os': require('node:os'), 'node:path': require('node:path')
    });
    const snapshot = await reel.readReelSnapshot();
    assert.deepEqual(Array.from(snapshot.eligible, i => i.id), ['USD', 'USD_CHECKS', 'GOLD_SCRAP_18'],
      'stale EUR hidden from Reel, yesterday gold kept');
    assert.ok(!('EUR' in snapshot.rates.parallel), 'stale quote not handed to renderer');
    assert.ok(!snapshot.caption.includes('يورو'), 'stale quote not in caption');
  }

  // ── 3) Telegram fetch stop persists, retries once, explicit re-set rewrites ──
  {
    const f = fixture();
    const saved = [];
    let failNext = true;
    let retryFn = null;
    let holdPersister = null;
    const scraper = f.load('server/services/scraper.service.ts', {
      '../state': { rates: f.rates, history: {} },
      '../config': { appConfig: f.config, refreshExtractionTerms: async () => {} },
      '../db': { db: noopDb, supabase: null },
      './db.service': {
        logErrorArabic: async () => {}, logPriceChange: async () => {},
        saveToSupabase: async () => {}, syncCheckRates: async () => {},
        saveWorkerStateToSupabase: async (key, value) => {
          saved.push([key, value]);
          if (failNext) { failNext = false; return false; }
          return true;
        },
        commitParallelRates: async () => {}
      },
      './ai.service': { extractRatesWithAI: async () => [] },
      './social.service': {
        broadcastOfficialRates: async () => {}, broadcastRateChanges: async () => {},
        getOrInitTelegramManager: () => null, lastBroadcastState: {}, lastOfficialBroadcastDate: ''
      },
      '../../telegramClient': {
        fetchPublicChannelMessages: async () => [],
        registerTelegramManualHoldPersister: fn => { holdPersister = fn; }
      },
      '../utils/helpers': f.helper,
      './reporting.service': { updateStats: () => {} },
      './ingestion.service': { recordIngestion: () => {} }
    }, { setTimeout: fn => { retryFn = fn; return { unref() {} }; }, clearTimeout: () => {} });

    assert.equal(await scraper.setTelegramFetchEnabled(false), false, 'failed durable save reported');
    assert.equal(scraper.isTelegramFetchEnabled, false, 'stop applied in RAM immediately');
    assert.ok(retryFn, 'one bounded persist retry scheduled');
    retryFn();
    await new Promise(r => setImmediate(r));
    assert.deepEqual(saved, [['telegram_fetch_enabled', false], ['telegram_fetch_enabled', false]],
      'retry persisted the same stop');
    assert.equal(await scraper.setTelegramFetchEnabled(false), true);
    assert.equal(saved.length, 3, 'explicit re-set rewrites even when RAM already matches');
    assert.equal(await scraper.setTelegramFetchEnabled(true), true, 'admin can switch fetching back on');
    assert.ok(holdPersister, 'manual-disconnect persister registered');
    await holdPersister(true);
    assert.deepEqual(saved[saved.length - 1], ['telegram_manual_hold', true]);
  }

  // ── 3b) Manual disconnect hold survives a simulated restart ──
  {
    const mocks = {
      './server/services/gramjs': { loadGramJs: async () => { throw new Error('must not load under hold'); } },
      './server/services/telegramSession.service': {
        getTelegramCredentials: () => ({ apiId: 0, apiHash: '', sessionString: '' }),
        restoreTelegramSession: async () => {}
      },
      './server/services/accountLease.service': { ensureAccountLease: async () => true }
    };
    const persisted = [];
    const before = fixture().load('telegramClient.ts', mocks);
    before.registerTelegramManualHoldPersister(async hold => { persisted.push(hold); return true; });
    assert.equal(await before.disconnectTelegram(true), true, 'hold durably saved');
    assert.deepEqual(persisted, [true]);

    // Fresh module = restarted process; startup restores the persisted hold.
    const after = fixture().load('telegramClient.ts', mocks);
    after.registerTelegramManualHoldPersister(async hold => { persisted.push(hold); return true; });
    after.restoreTelegramManualHold(true);
    assert.equal(await after.initializeTelegram(), null, 'automatic reconnect blocked after restart');
    assert.equal(await after.initializeTelegram(true), null, 'manual reconnect clears hold (no creds here)');
    assert.equal(after.isTelegramManualHold(), false);
    await new Promise(r => setImmediate(r));
    assert.deepEqual(persisted, [true, false], 'manual reconnect clears the persisted hold');
  }

  // ── 4) Actual backup restore apply against a fake PostgREST ──
  {
    const tables = {
      parallel_rates: [{ usd: 9.8, rates: { USD: 9.8 }, last_changed: { USD: '2026-12-16T09:00:00Z' }, recorded_at: '2026-12-16T09:00:00Z' }],
      official_rates: [{ usd: 6.4, rates: { USD: 6.4 }, recorded_at: '2026-12-16T09:00:00Z' }],
      metal_rates: [{ rates: { GOLD_SCRAP_21: 850 }, last_changed: {}, recorded_at: '2026-12-16T09:00:00Z' }],
      rate_history_daily: [{ source_table: 'parallel_rates', local_date: '2026-12-15', mean_rates: { USD: 9.7 } }],
      price_changes_log: [{ id: 'dummy1', currency_code: 'USD', old_price: 9.7, new_price: 9.8 }],
      currency_terms: [{ id: 'USD', name: 'Dollar', regex: 'x', min: 5, max: 25 }],
      broadcast_state: [{ term_id: 'USD', last_price: 9.8, last_broadcast_time: 1 }]
    };
    const base = {
      format: 'lyd-index-backup', version: 1, createdAt: '2026-12-17T01:15:00Z',
      tables, appConfig: { channels: ['@dummy'], telegramAutoPost: true, terms: [{ id: 'USD', name: 'Dollar' }] },
      serverConfig: [
        { key: 'telegram_fetch_enabled', value: 'false' },
        { key: 'telegram_manual_hold', value: 'true' }
      ],
      counts: { ...Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length])), server_config: 2 },
      warnings: []
    };
    const payload = { ...base, checksum: crypto.createHash('sha256').update(JSON.stringify(base)).digest('hex') };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lyd-restore-test-'));
    const file = path.join(dir, 'backup.json.gz');
    fs.writeFileSync(file, zlib.gzipSync(JSON.stringify(payload)));

    const requests = [];
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', chunk => { body += chunk; });
      req.on('end', () => {
        requests.push({ method: req.method, url: req.url,
          body: body ? JSON.parse(body) : null,
          authOk: req.headers.authorization === 'Bearer dummy-service-key-for-test' });
        res.writeHead(req.method === 'GET' ? 200 : 201, { 'Content-Type': 'application/json' });
        res.end(req.method === 'GET'
          ? JSON.stringify([{ config: { telegramBotToken: 'DUMMY-EXISTING-SECRET', channels: ['@old'] } }])
          : '');
      });
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const env = {
      SUPABASE_URL: `http://127.0.0.1:${server.address().port}`,
      SUPABASE_SERVICE_ROLE_KEY: 'dummy-service-key-for-test'
    };
    const script = path.join(__dirname, '..', 'scripts', 'restore-backup.cjs');
    try {
      const dry = await runNode([script, file], env);
      assert.equal(dry.code, 0, dry.stderr);
      assert.equal(requests.length, 0, 'dry-run writes nothing');

      const applied = await runNode([script, file, '--apply', '--confirm', 'RESTORE'], env);
      assert.equal(applied.code, 0, applied.stderr);
      assert.ok(requests.every(r => r.authOk), 'service key sent as bearer only');
      const byTable = {};
      for (const r of requests) {
        const table = r.url.split('/rest/v1/')[1].split('?')[0];
        (byTable[table] = byTable[table] || []).push(r);
      }
      const merged = byTable.app_config.find(r => r.method === 'POST').body[0].config;
      assert.equal(merged.telegramBotToken, 'DUMMY-EXISTING-SECRET', 'existing secret preserved');
      assert.deepEqual(merged.channels, ['@dummy'], 'backup settings restored over existing');
      const serverRows = byTable.server_config[0].body;
      assert.deepEqual(serverRows.map(r => [r.key, r.value]),
        [['telegram_fetch_enabled', 'false'], ['telegram_manual_hold', 'true']],
        'manual Telegram stop restored');
      for (const [table, rows] of Object.entries(tables)) {
        if (table === 'currency_terms') continue; // missing in production; terms restore via app_config
        assert.deepEqual(byTable[table][0].body, rows, `rows restored into ${table}`);
      }
      assert.equal(byTable.currency_terms, undefined, 'legacy currency_terms ignored, never written');
      assert.deepEqual(merged.terms, [{ id: 'USD', name: 'Dollar' }], 'terms restored through app_config');

      // Tampered and secret-bearing backups are refused before any write.
      const tampered = path.join(dir, 'tampered.json.gz');
      fs.writeFileSync(tampered, zlib.gzipSync(JSON.stringify({ ...payload, createdAt: '2026-12-18T00:00:00Z' })));
      const beforeCount = requests.length;
      assert.notEqual((await runNode([script, tampered, '--apply', '--confirm', 'RESTORE'], env)).code, 0,
        'checksum mismatch refused');
      const secretBase = { ...base, appConfig: { telegramBotToken: 'DUMMY-SECRET' } };
      const secretPayload = { ...secretBase,
        checksum: crypto.createHash('sha256').update(JSON.stringify(secretBase)).digest('hex') };
      const secretFile = path.join(dir, 'secret.json.gz');
      fs.writeFileSync(secretFile, zlib.gzipSync(JSON.stringify(secretPayload)));
      assert.notEqual((await runNode([script, secretFile, '--apply', '--confirm', 'RESTORE'], env)).code, 0,
        'secret-bearing backup refused');
      assert.equal(requests.length, beforeCount, 'refused backups wrote nothing');
    } finally {
      server.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  console.log('PASS manual-safety: typo guard, stale daily post, telegram stop persistence, backup restore apply');
}

main().catch(err => { console.error(err); process.exit(1); });
