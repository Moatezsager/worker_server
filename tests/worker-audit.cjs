// Regression tests for the Worker dashboard audit: extraction-term test
// fidelity, telegram fetch persistence + manual disconnect hold, ingestion
// caps/cleanup cost, and the jobs registry shown in the dashboard.
const assert = require('node:assert/strict');
const { fixture, noopDb } = require('./fixtures.cjs');

async function main() {
  // ── Extraction term test matches live extraction ──
  {
    const f = fixture();
    const saved = [];
    const scraper = f.load('server/services/scraper.service.ts', {
      '../state': { rates: f.rates, history: {} },
      '../config': { appConfig: f.config, refreshExtractionTerms: async () => {} },
      '../db': { db: noopDb, supabase: null },
      './db.service': {
        logErrorArabic: async () => {}, logPriceChange: async () => {},
        saveToSupabase: async () => {}, syncCheckRates: async () => {},
        saveWorkerStateToSupabase: async (key, value) => { saved.push([key, value]); return true; },
        commitParallelRates: async () => {}
      },
      './ai.service': { extractRatesWithAI: async () => [] },
      './social.service': {
        broadcastOfficialRates: async () => {}, broadcastRateChanges: async () => {},
        getOrInitTelegramManager: () => null, lastBroadcastState: {}, lastOfficialBroadcastDate: ''
      },
      '../../telegramClient': { fetchPublicChannelMessages: async () => [], registerTelegramManualHoldPersister: () => {} },
      '../utils/helpers': f.helper,
      './reporting.service': { updateStats: () => {} },
      './ingestion.service': { recordIngestion: () => {} }
    });
    const usd = { id: 'USD', regex: 'دولار[^\\d]*(\\d+[.,]\\d+)(?:[^\\d]+(\\d+[.,]\\d+))?', min: 5, max: 20 };
    const buySell = scraper.testExtractionTerm(usd, 'سعر الدولار 9.60 بيع و 9.58 شراء');
    assert.equal(buySell.value, 9.58, 'term test picks the second (buy) capture like live extraction');
    const arabic = scraper.testExtractionTerm(usd, 'سعر الدولار ٩٫٦٠ بيع و ٩٫٥٨ شراء');
    assert.equal(arabic.value, 9.58, 'term test normalizes Arabic digits');
    const egp = { id: 'EGP', regex: 'جنيه مصري[^\\d]*(\\d+[.,]\\d+)', min: 0.05, max: 1 };
    assert.equal(scraper.testExtractionTerm(egp, 'جنيه مصري 14.50').value, 0.145,
      'term test applies EGP per-hundred scaling');
    const out = scraper.testExtractionTerm(usd, 'سعر الدولار 99.10');
    assert.equal(out.value, null, 'out-of-range value rejected');
    assert.equal(out.rawValue, 99.1, 'raw converted value still reported honestly');
    assert.equal(scraper.testExtractionTerm(usd, 'لا أسعار هنا').matched, false);

    // Telegram fetch switch persists like WhatsApp/CBL.
    assert.equal(await scraper.setTelegramFetchEnabled(false), true);
    assert.deepEqual(saved, [['telegram_fetch_enabled', false]]);
    assert.equal(await scraper.setTelegramFetchEnabled(false), true);
    assert.equal(saved.length, 2, 'explicit re-set rewrites so a failed save can be retried');
  }

  // ── Ingestion: raw text capped, dedup does not sweep SQLite ──
  {
    const f = fixture();
    let deletes = 0;
    const db = {
      exec() {},
      prepare(sql) {
        if (/DELETE/.test(sql)) deletes++;
        return { get: () => undefined, all: () => [], run: () => ({ changes: 0 }) };
      }
    };
    const ingestion = f.load('server/services/ingestion.service.ts', { '../db': { db } });
    const entry = {
      source: 'chan', platform: 'telegram', timestamp: new Date().toISOString(),
      rawText: 'x'.repeat(5000), status: 'ignored'
    };
    const first = ingestion.recordIngestion(entry);
    assert.equal(first.rawText.length, 2001, 'stored raw text capped at 2000 + ellipsis');
    const afterFirst = deletes;
    ingestion.recordIngestion(entry);
    assert.equal(deletes, afterFirst, 'duplicate message triggers no DELETE sweep');
    const recent = ingestion.getRecentIngestedRecords(5);
    assert.equal(recent.length, 1);
    recent[0].rawText = 'mutated';
    assert.notEqual(ingestion.getRecentIngestedRecords(5)[0].rawText, 'mutated',
      'callers cannot mutate the buffer');
  }

  // ── Telegram manual disconnect hold ──
  {
    const f = fixture();
    const tg = f.load('telegramClient.ts', {
      './server/services/gramjs': { loadGramJs: async () => { throw new Error('must not load under hold'); } },
      './server/services/telegramSession.service': {
        getTelegramCredentials: () => ({ apiId: 0, apiHash: '', sessionString: '' }),
        restoreTelegramSession: async () => {}
      },
      './server/services/accountLease.service': { ensureAccountLease: async () => true }
    });
    await tg.disconnectTelegram(true);
    assert.equal(tg.isTelegramManualHold(), true);
    assert.equal(await tg.initializeTelegram(), null,
      'connection monitor cannot reconnect after manual disconnect');
    assert.equal(await tg.initializeTelegram(true), null, 'manual reconnect clears hold (no creds here)');
    assert.equal(tg.isTelegramManualHold(), false);
    const manager = new tg.TelegramManager(1, 'hash', 'session');
    await manager.disconnect(true);
    assert.equal(await manager.getClient(), null, 'source fetching cannot reconnect under hold');
  }

  // ── Jobs registry: known jobs listed before first run, plain copies ──
  {
    const f = fixture();
    const scheduler = f.load('server/schedulers/tasks.scheduler.ts', {
      '../services/maintenance.service': { monitorMemory() {}, cleanupUserLogs() {} },
      '../services/db.service': { cleanupOldData: async () => {}, logErrorArabic: async () => {} },
      '../services/scraper.service': {
        fetchOfficialRates: async () => false, fetchAutomaticTelegramRates: async () => false,
        getCblStatusInfo: () => null, clearLiveFeed() {}
      },
      '../state': { rates: f.rates },
      '../services/backup-alert.service': { backupAlertService: { checkHealth: async () => {} } },
      '../../telegramClient': { initializeTelegram: async () => null, activeClient: null },
      '../services/whatsapp.service': {
        whatsappManager: { reconnectSavedSession: async () => {} }, hasSavedSession: () => false
      }
    });
    scheduler.registerKnownJobs();
    const jobs = scheduler.getWorkerJobsStatus();
    const ids = jobs.map(j => j.id);
    for (const id of ['connection_monitor', 'rates_auto_refresh', 'health_monitor',
      'weekly_harvest', 'local_db_cleanup', 'telegram_morning_open']) {
      assert.ok(ids.includes(id), 'job listed before first run: ' + id);
    }
    assert.ok(jobs.every(j => !('activeController' in j)), 'no live AbortController leaked');
    jobs[0].status = 'mutated';
    assert.notEqual(scheduler.getWorkerJobsStatus()[0].status, 'mutated', 'status rows are copies');
    assert.equal(await scheduler.runConnectionMonitorJob(), true);
    assert.equal(await scheduler.runRatesAutoRefreshJob(), false,
      'rates refresh reports no change honestly');
  }

  console.log('PASS worker-audit: term test, telegram hold/persistence, ingestion, jobs registry');
}

main().catch(err => { console.error(err); process.exit(1); });
