const assert = require('node:assert/strict');
const Database = require('better-sqlite3');
const { fixture, fakeSupabase, noopDb, cblHtml } = require('./fixtures.cjs');
const tests = [];
const test = (name, run) => tests.push({ name, run });
function dbService(f, perform = () => ({ data: [], error: null }), extra = {}) {
  return f.load('server/services/db.service.ts', {
    '../db': { db: noopDb, supabase: fakeSupabase(perform), supabaseKey: 'fixture' },
    '../state': { rates: f.rates, history: [] }, '../config': { appConfig: f.config },
    '../utils/helpers': f.helper, './reporting.service': { updateStats() {} }, '../utils/logger': f.logger
  }, extra);
}
function scraper(f, db, social = {}, fetch = async () => { throw Error('Unexpected fetch'); }, storage = { db: noopDb, supabase: null }, config = { appConfig: f.config, refreshExtractionTerms: async () => {} }, extra = {}) {
  return f.load('server/services/scraper.service.ts', {
    '../state': { rates: f.rates, history: [] }, '../config': config,
    '../db': storage, './db.service': db,
    './ai.service': { extractRatesWithAI: async () => [] },
    './social.service': { broadcastOfficialRates: async () => true, broadcastRateChanges: async () => {},
      lastBroadcastState: {}, getOrInitTelegramManager: () => null, lastOfficialBroadcastDate: '', ...social },
    '../../telegramClient': { fetchPublicChannelMessages: async () => [], registerTelegramManualHoldPersister: () => {} },
    '../utils/helpers': f.helper, './reporting.service': { updateStats() {} }, './ingestion.service': { recordIngestion() {} }
  }, { fetch, ...extra });
}
function socialFixture(f, options = {}) {
  const counts = { telegram: 0, facebook: 0 };
  let failFB = true, failTG = false, delayed, webReady = true;
  const checkpoints = new Map();
  const db = { ...noopDb, prepare: sql => ({
    run: (key, value) => { if (sql.includes('server_config')) checkpoints.set(key, value); },
    get: key => checkpoints.has(key) ? { value: checkpoints.get(key) } : undefined, all: () => []
  }) };
  const mocks = {
    './facebook-card.service': { requestFacebookMarketCard: options.requestCard || (async () => { throw new Error('Unexpected card request'); }) },
    './facebook-reel.service': options.reel || {},
    './accountLease.service': options.lease || { ensureAccountLease: async () => true, ownsAccountLease: () => true, getAccountLeaseGeneration: () => 1 },
    '../../telegramClient': { getTelegramManager: () => ({
      sendMessage: async (...args) => { options.onTelegram?.(...args); counts.telegram++; return delayed ? await delayed : !failTG; },
      sendFile: async (...args) => { options.onTelegramFile?.(...args); counts.telegram++; return !failTG; }, lastError: 'Fixture TG failure'
    }) },
    './telegramSession.service': { getTelegramCredentials: () => ({ apiId: 1, apiHash: 'fixture', sessionString: 'fixture' }) },
    './db.service': options.dbService || { ensureWebRatesReady: async () => webReady, getWebRatesSyncError: () => 'Fixture Web sync failure' },
    '../config': { appConfig: f.config, setTelegramManager() {} }, '../state': { rates: f.rates },
    '../db': { db, supabase: options.supabase || null, supabaseKey: options.supabase ? 'fixture' : '' }, './broadcastLog.service': { addBroadcastLog() {} },
    '../utils/logger': f.logger,
    '../utils/helpers': { ...f.helper, delay: async () => {} }
  };
  f.config.facebookReelsEnabled = options.reelsEnabled ?? !!options.reel;
  const extra = { fetch: async (url, request) => {
    assert.ok(url.startsWith('https://graph.facebook.com/'));
    if (url.endsWith('/v24.0/')) return { ok: !failFB, json: async () => failFB
      ? { error: { code: 190 } } : { og_object: { title: `دولار: ${f.rates.parallel.USD.toFixed(2)} | يورو: ${f.rates.parallel.EUR.toFixed(2)}` } } };
    if (url.endsWith('/comments')) {
      options.onComment?.(JSON.parse(request.body));
      return { ok: !options.failComment, status: options.failComment ? 403 : 200,
        json: async () => options.failComment ? { error: { message: 'Fixture comment rejected' } } : { id: 'fixture-comment' } };
    }
    if (String(url).includes('/photos') && request.body instanceof FormData) options.onFacebookPhoto?.(request.body);
    else options.onFacebook?.(JSON.parse(request.body));
    counts.facebook++;
    return { ok: !failFB, status: failFB ? 500 : 200, json: async () => failFB ? { error: { code: 190, message: 'Fixture FB failure' } } : { id: 'fixture-post' } };
  } };
  return { social: f.load('server/services/social.service.ts', mocks, extra), counts, checkpoints,
    restore: () => f.load('server/services/social.service.ts', mocks, extra),
    failFB: v => { failFB = v; }, failTG: v => { failTG = v; }, delayTG: p => { delayed = p; },
    webReady: v => { webReady = v; } };
}
const update = { id: 'USD', name: 'Dollar', flag: 'us', oldVal: 9.7, newVal: 9.8 };
test('Legacy quiet start 11:00 means 23:00 and silence ends 09:30 Tripoli', () => {
  const f = fixture();
  Object.assign(f.config, { quietHoursEnabled: true, quietHoursStart: '11:00', quietHoursEnd: '09:30' });
  const social = socialFixture(f).social;
  const normalized = f.helper.normalizeQuietHours('11:00', '09:30');
  assert.equal(normalized.start, '23:00'); assert.equal(normalized.end, '09:30');
  assert.equal(social.isQuietHoursActive().isActive, false, '11:22 Tripoli is outside 23:00-09:30');
  f.advance(11 * 3600000);
  assert.equal(social.isQuietHoursActive().isActive, true, '23:00 Tripoli starts silence');
  f.advance(10.5 * 3600000);
  assert.equal(social.isQuietHoursActive().isActive, false, '09:30 Tripoli ends silence');
});
const weeklyPng = 'data:image/png;base64,' + Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]), Buffer.alloc(248)]).toString('base64');
test('AI cache distinguishes full messages, reuses results and permits retries after transient failures', async () => {
  const f = fixture(); let calls = 0, fail = false, clients = 0;
  class GoogleGenAI {
    constructor(options) { clients++; assert.equal(options.httpOptions.timeout, 20000); }
    models = { generateContent: async request => {
      assert.ok(request.config.abortSignal, 'Gemini calls carry an explicit timeout signal');
      calls++; if (fail) throw Error('503 temporary');
      return { text: '[{"code":"USD","value":9.8}]' };
    } };
  }
  const ai = f.load('server/services/ai.service.ts', {
    '@google/genai': { GoogleGenAI, Type: {} }, '../config': { appConfig: f.config }, '../utils/helpers': f.helper
  }, { process: { env: { GEMINI_API_KEY: 'fixture-only' } } });
  const prefix = 'Latest cash dollar market bulletin: ';
  assert.equal((await ai.extractRatesWithAI(prefix + '9.80', 'fixture')).length, 1);
  assert.equal((await ai.extractRatesWithAI(prefix + '9.90', 'fixture')).length, 1);
  assert.equal(calls, 2);
  assert.equal((await ai.extractRatesWithAI(prefix + '9.80', 'fixture')).length, 1); assert.equal(calls, 2);
  fail = true; assert.equal((await ai.extractRatesWithAI(prefix + '9.85', 'fixture')).length, 0);
  fail = false; assert.equal((await ai.extractRatesWithAI(prefix + '9.85', 'fixture')).length, 1); assert.equal(calls, 4);
  assert.equal(clients, 1, 'One Gemini client is reused across calls');
  f.config.terms[0].regex = 'CHANGED\\\\s+(\\\\d+)';
  assert.equal((await ai.extractRatesWithAI(prefix + '9.80', 'fixture')).length, 1);
  assert.equal(calls, 4, 'A regex-only rule change reuses the AI cache (codes/bounds unchanged)');
  f.config.terms[0].max = 9.0;
  assert.equal((await ai.extractRatesWithAI(prefix + '9.80', 'fixture')).length, 0);
  assert.equal(calls, 5, 'A bounds change misses the cache and revalidates acceptance');
  f.config.terms = [];
  assert.equal((await ai.extractRatesWithAI(prefix + '9.80', 'fixture')).length, 0);
  assert.equal(clients, 1);
});

test('Telegram falls back from a bad quote without rolling prices back or marking empty fetches successful', async () => {
  const f = fixture(); f.rates.parallel.USD = 10;
  const db = dbService(f);
  let messages = [{ text: 'USD 10.62', date: f.now() }, { text: 'USD 10.20', date: f.now() - 60000 }];
  const source = scraper(f, db, { getOrInitTelegramManager: () => ({ fetchMessages: async () => messages }) }, undefined, undefined, undefined,
    { process: { env: {}, memoryUsage: () => ({ rss: 0, heapUsed: 0 }) }, setTimeout: (fn, ms) => { if (ms === 250) queueMicrotask(fn); return {}; } });
  await source.fetchParallelRatesFromTelegram();
  assert.equal(f.rates.parallel.USD, 10.2);
  f.advance(180000); messages = [{ text: 'USD 10.80', date: f.now() }, { text: 'USD 10.10', date: f.now() - 300000 }];
  await source.fetchParallelRatesFromTelegram(); assert.equal(f.rates.parallel.USD, 10.2);
  const success = source.lastSuccessfulFetchTime;
  f.advance(180000); messages = [];
  await source.fetchParallelRatesFromTelegram(); assert.equal(source.lastSuccessfulFetchTime, success);
});

test('Multiline cash-dollar quotes use saved rules without mixing currencies, dates or checks', async () => {
  const f = fixture();
  const defaults = f.load('server/config.ts', { '../telegramClient': {}, './db': { db: noopDb, supabase: null, supabaseKey: '' } });
  f.config.terms = defaults.appConfig.terms;
  const originalRules = JSON.stringify(f.config.terms);
  const db = dbService(f);
  let publications = 0;
  const source = scraper(f, db, { broadcastRateChanges: async () => { publications++; } });
  const message = '🇺🇲دولار كاش ارضة الآن💲🇺🇲\n\nمطلوق 10.24\n\n🇺🇲الغرفة الرئيسية سوق المشير 🇺🇲';
  const userMessage = '🇺🇲دولار كاش ارضة الآن💲🇺🇲\n\nمطلوق 10.19\n\n🇺🇲الغرفة الرئيسية سوق المشير 🇺🇲';
  const usd = text => source.extractRatesFromText(text).find(rate => rate.code === 'USD');
  for (const text of [message, userMessage, message.replaceAll('\n', '\r\n'), message.replace('10.24', '١٠٫٢٤'), message.replace('10.24', '۱۰,۲۴'), 'دولار كاش\nمطلوب 10.24', 'دولار كاش\n💲10.24']) {
    const expected = text.includes('10.19') ? 10.19 : 10.24;
    assert.equal(usd(text)?.value, expected, text);
  }
  const eur = text => source.extractRatesFromText(text).find(rate => rate.code === 'EUR');
  for (const text of [
    'الدولار \n10.23',
    'الدولار\n10.23',
    'الدولار\n: 10.23',
    'الدولار\n١٠٫٢٣',
    'الدولار\nمطلوب 10.23',
    'الدولار\nمطلوق 10.23'
  ]) {
    assert.equal(usd(text)?.value, 10.23, text);
  }
  for (const text of [
    'يورو\n11.15',
    'اليورو\n11.15',
    'EUR\n11.15',
    'يورو\n: 11.15'
  ]) {
    assert.equal(eur(text)?.value, 11.15, text);
  }
  const multiBoth = source.extractRatesFromText('الدولار\n10.23\nيورو\n11.15');
  assert.equal(multiBoth.find(rate => rate.code === 'USD')?.value, 10.23);
  assert.equal(multiBoth.find(rate => rate.code === 'EUR')?.value, 11.15);

  const mixed = source.extractRatesFromText(message + '\nيورو 11.17');
  assert.equal(mixed.find(rate => rate.code === 'USD').value, 10.24);
  assert.equal(mixed.find(rate => rate.code === 'EUR').value, 11.17);
  for (const text of ['دولار كاش\nيورو 11.17', 'دولار كاش\nالساعة 10:24', 'دولار كاش\nمطلوق 10.24%',
    'دولار كاش وصكوك\nمطلوق 10.24', 'دولار كاش حوالة\nمطلوق 10.24', 'دولار كاش\n1000 دولار\nمطلوق 10.24', 'دولار كاش\nمطلوق 99.99',
    'الدولار وصكوك\n10.23', 'الدولار حوالة\n10.23']) {
    assert.equal(usd(text), undefined, text);
  }
  assert.equal(JSON.stringify(f.config.terms), originalRules, 'Do not rewrite configured extraction settings');
  f.rates.parallel.USD = 10.20;
  assert.equal((await source.processWhatsAppMessage('fixture', message, f.now())).processed, true);
  assert.equal(f.rates.parallel.USD, 10.24); assert.equal(publications, 1);
  const rule = f.config.terms.find(term => term.id === 'USD');
  f.config.terms = [{ ...rule, max: 10 }]; assert.equal(usd(message), undefined, 'Saved maximum is authoritative');
  f.config.terms = [{ ...rule, regex: 'CUSTOM\\s+(\\d+\\.\\d+)' }]; assert.equal(usd(message), undefined, 'No bypass of custom regex');
  f.config.terms = [{ ...rule, isInverse: true, min: 0.09, max: 0.1 }]; assert.equal(usd(message).value, 1 / 10.24);
  f.config.terms = []; assert.equal(source.extractRatesFromText(message).length, 0, 'Deleted rules remain deleted');
});
test('Database failure cannot commit RAM, history or publish; same price can retry', async () => {
  const f = fixture(); let fail = true, inserts = 0, publications = 0;
  const db = dbService(f, query => {
    if (query.table === 'parallel_rates' && query.op === 'insert') { inserts++; return { error: fail ? { message: 'fixture failure' } : null }; }
    return { data: [], error: null };
  });
  const source = scraper(f, db, { broadcastRateChanges: async () => { publications++; } });
  assert.equal((await source.processWhatsAppMessage('fixture', 'USD 9.80', f.now())).processed, false);
  assert.equal(f.rates.parallel.USD, 9.7); assert.equal(publications, 0);
  fail = false;
  assert.equal((await source.processWhatsAppMessage('fixture', 'USD 9.80', f.now())).processed, true);
  assert.equal(f.rates.parallel.USD, 9.8); assert.equal(publications, 1); assert.equal(inserts, 2);
  await source.processWhatsAppMessage('fixture', 'USD 9.80', f.now()); assert.equal(inserts, 2);
});
test('Older, invalid, future and anomalous source prices cannot overwrite newer prices', async () => {
  const f = fixture(), db = dbService(f);
  const entry = (value, time) => [{ code: 'USD', value, time, source: 'fixture' }];
  await db.commitParallelRates(entry(9.8, f.now()));
  await db.commitParallelRates(entry(9.7, f.now() - 1)); assert.equal(f.rates.parallel.USD, 9.8);
  f.advance(60000); await db.commitParallelRates(entry(9.8, f.now()));
  await db.commitParallelRates(entry(9.7, f.now() - 30000)); assert.equal(f.rates.parallel.USD, 9.8);
  for (const value of [NaN, Infinity, -1, 19]) await db.commitParallelRates(entry(value, f.now()));
  await db.commitParallelRates(entry(9.9, f.now() + 3600000)); assert.equal(f.rates.parallel.USD, 9.8);
  await db.commitParallelRates(entry(19, f.now()), true); assert.equal(f.rates.parallel.USD, 19);
});
test('Automatic liquid-currency jumps are rejected before writes and publishing; manual approval remains available', async () => {
  for (const code of ['USD', 'EUR', 'USD_CHECKS', 'USD_JBANK', 'USD_NCB']) {
    const f = fixture(); let inserts = 0, publications = 0;
    if (!f.config.terms.some(term => term.id === code)) f.config.terms.push({ id: code, name: code, min: 5.5, max: 20 });
    f.rates.parallel[code] = 10;
    const db = dbService(f, query => {
      if (query.op === 'insert') inserts++;
      return { data: [], error: null };
    });
    const before = JSON.stringify(f.rates);
    for (const value of [10.31, 9.69, 10.62]) {
      assert.equal((await db.commitParallelRates([{ code, value, time: f.now(), source: 'fixture' }])).length, 0);
    }
    assert.equal(JSON.stringify(f.rates), before); assert.equal(inserts, 0);
    const log = f.logger.getRecentLogs(1)[0];
    assert.equal(log.category, 'حماية الأسعار');
    assert.equal(JSON.parse(log.details).limitPercent, 3);
    if (code === 'USD') {
      const source = scraper(f, db, { broadcastRateChanges: async () => { publications++; } });
      await source.processWhatsAppMessage('fixture', 'USD 10.62', f.now());
      assert.equal(publications, 0); assert.equal(inserts, 0);
    }
    await db.commitParallelRates([{ code, value: 10.3, time: f.now() - 1000, source: 'fixture' }]);
    assert.equal(f.rates.parallel[code], 10.3, 'Boundary accepted; rejection must not advance observation time');
    await db.commitParallelRates([{ code, value: 10.2, time: f.now(), source: 'fixture' }]);
    assert.equal(f.rates.parallel[code], 10.2);
    await db.commitParallelRates([{ code, value: 12, time: f.now(), source: 'manual' }], true);
    assert.equal(f.rates.parallel[code], 12);
  }
});

test('Check aliases and incremental entries cannot bypass the persisted-price guard', async () => {
  const f = fixture();
  for (const id of ['USD_CHECKS', 'USD_JBANK', 'USD_NCB']) f.config.terms.push({ id, name: id, min: 5.5, max: 20 });
  f.rates.parallel.USD_CHECKS = 12;
  f.rates.parallel.USD = 10;
  const db = dbService(f);
  assert.equal((await db.commitParallelRates([{ code: 'USD_NCB', value: 15, time: f.now(), source: 'fixture' }])).length, 0);
  assert.equal(f.rates.parallel.USD_NCB, undefined);
  await db.commitParallelRates([
    { code: 'USD', value: 10.2, time: f.now(), source: 'fixture' },
    { code: 'USD', value: 10.4, time: f.now(), source: 'fixture' },
    { code: 'EUR', value: 10.6, time: f.now(), source: 'fixture' }
  ]);
  assert.equal(f.rates.parallel.USD, 10.2); assert.equal(f.rates.parallel.EUR, 10.6);
  await db.commitParallelRates([{ code: 'USD_NCB', value: 12.1, time: f.now(), source: 'fixture' }]);
  assert.equal(f.rates.parallel.USD_CHECKS, 12.1, 'Checks must not be compared against cash USD');
  const later = f.now() + 1000;
  const matching = await db.commitParallelRates([
    { code: 'USD_CHECKS', value: 10.29, time: later, source: 'fixture' },
    { code: 'USD', value: 10.29, time: later, source: 'fixture' }
  ]);
  assert.deepEqual(Array.from(matching, change => change.id), ['USD']);
  assert.equal(f.rates.parallel.USD_CHECKS, 12.1, 'Cash-only observation cannot overwrite check quote');
  const fresh = fixture(); fresh.rates.parallel = {};
  await dbService(fresh).commitParallelRates([{ code: 'USD', value: 10.24, time: fresh.now(), source: 'fixture' }]);
  assert.equal(fresh.rates.parallel.USD, 10.24, 'No invented baseline on first collection');
});

test('Primary save stays successful if compatibility history copy fails', async () => {
  const f = fixture();
  const db = dbService(f, q => ({ error: q.table === 'exchange_rates' ? { message: 'fixture auxiliary failure' } : null }));
  assert.equal(await db.saveToSupabase('parallel'), true);
});
test('A cash update preserves newer Web prices from the saved snapshot', async () => {
  const f = fixture();
  const at = new f.Clock().toISOString();
  const saved = { usd: 9.7, rates: { USD: 9.7, EUR: 10.7, GBP: 14.75 },
    recorded_at: at, last_changed: { EUR: at, GBP: at } };
  let inserted;
  const service = dbService(f, query => {
    if (query.table === 'parallel_rates' && query.op === 'select') return { data: [saved], error: null };
    if (query.table === 'parallel_rates' && query.op === 'insert') inserted = query.args.insert[0][0];
    return { data: [], error: null };
  });
  f.advance(1000);
  await service.commitParallelRates([{ code: 'USD', value: 9.75, time: f.now(), source: 'fixture' }]);
  assert.equal(inserted.rates.EUR, 10.7);
  assert.equal(inserted.rates.GBP, 14.75);
  assert.equal(inserted.last_changed.EUR, at);
  assert.equal(f.rates.parallel.GBP, 14.75);
});

test('Concurrent price writes serialize and preserve both currencies', async () => {
  const f = fixture(), db = dbService(f);
  await Promise.all(['USD', 'EUR'].map((code, i) => db.commitParallelRates([{
    code, value: i ? 10.6 : 9.8, time: f.now(), source: 'fixture'
  }])));
  assert.equal(f.rates.parallel.USD, 9.8); assert.equal(f.rates.parallel.EUR, 10.6);
});
test('Source saves prices before waiting for Web synchronization, then queues publishing', async () => {
  const f = fixture(), steps = [];
  let saved, release, notificationStarted = false;
  const pending = new Promise(resolve => { release = resolve; });
  const db = dbService(f, q => {
    if (q.table === 'parallel_rates' && q.op === 'insert') {
      saved = q.args.insert[0][0]; steps.push('saved');
    }
    return { data: [], error: null };
  }, { process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
    fetch: async url => {
      assert.ok(saved); assert.ok(url.endsWith('?wait=true')); notificationStarted = true;
      await pending; steps.push('Web synchronized');
      return { ok: true, json: async () => ({ status: 'synchronized', lastUpdated: saved.recorded_at,
        parallel: { USD: saved.rates.USD, EUR: saved.rates.EUR }, official: { USD: f.rates.official.USD, EUR: f.rates.official.EUR } }) };
    } });
  const source = scraper(f, db, { broadcastRateChanges: async () => { steps.push('queued'); } });
  const extraction = source.processWhatsAppMessage('fixture', 'USD 9.80', f.now());
  for (let i = 0; i < 100 && !notificationStarted; i++) await Promise.resolve();
  assert.ok(notificationStarted); assert.deepEqual(steps, ['saved']);
  release(); assert.equal((await extraction).processed, true);
  assert.deepEqual(steps, ['saved', 'Web synchronized', 'queued']);
  assert.equal(await db.ensureWebRatesReady(), true);
});
test('Web failure cannot undo saved prices or send a queued post; recovery preserves delivery', async () => {
  const f = fixture(), env = socialFixture(f);
  env.webReady(false); env.failFB(false);
  let requests = 0;
  const db = dbService(f, () => ({ data: [], error: null }), {
    process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
    setTimeout: fn => { queueMicrotask(fn); return {}; },
    fetch: async () => { requests++; return { ok: false, status: 503 }; }
  });
  const source = scraper(f, db, env.social);
  assert.equal((await source.processWhatsAppMessage('fixture', 'USD 9.80', f.now())).processed, true);
  assert.equal(f.rates.parallel.USD, 9.8); assert.equal(requests, 3);
  assert.equal((await env.social.flushBroadcastQueueImmediately('all', true)).success, false);
  assert.equal(env.social.smartBroadcastQueue.size, 1);
  assert.deepEqual(env.counts, { telegram: 0, facebook: 0 });
  env.webReady(true);
  assert.equal((await env.social.flushBroadcastQueueImmediately('all', true)).success, true);
  assert.equal(env.social.smartBroadcastQueue.size, 0);
  assert.deepEqual(env.counts, { telegram: 1, facebook: 1 });
});
test('Publishing readiness rejects old acknowledgements and stale EUR, with bounded cached retries', async () => {
  const f = fixture(); let requests = 0, mode = 'accepted';
  const db = dbService(f, undefined, {
    process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
    setTimeout: fn => { queueMicrotask(fn); return {}; },
    fetch: async () => { requests++; return { ok: true, json: async () => ({ status: mode === 'stale' ? 'synchronized' : mode,
      lastUpdated: f.rates.lastUpdated, parallel: { USD: 9.7, EUR: mode === 'stale' ? 10.4 : 10.5 },
      official: { USD: 6.4, EUR: 7.1 } }) }; }
  });
  assert.equal(await db.ensureWebRatesReady(), false); assert.equal(requests, 3);
  assert.equal(await db.ensureWebRatesReady(), false); assert.equal(requests, 3);
  f.advance(30001); mode = 'stale';
  assert.equal(await db.ensureWebRatesReady(), false); assert.equal(requests, 6);
  f.advance(30001); mode = 'synchronized';
  assert.equal(await db.ensureWebRatesReady(), true); assert.equal(requests, 7);
  assert.equal(await db.ensureWebRatesReady(), true); assert.equal(requests, 7);
});

test('Web HTTP 401 records the authentication cause, blocks delivery and recovers without losing the queue', async () => {
  const f = fixture(); f.config.facebookAutoPost = false;
  let unauthorized = true, requests = 0;
  const db = dbService(f, undefined, {
    process: { env: { WEB_SERVER_URL: 'https://fixture.invalid/', WORKER_INTERNAL_SECRET: 'fixture-private-secret' } },
    fetch: async (url, options) => {
      requests++; assert.equal(options.redirect, 'error');
      assert.equal(options.headers['x-worker-secret'], 'fixture-private-secret');
      return { ok: !unauthorized, status: unauthorized ? 401 : 200, json: async () => unauthorized
        ? { status: 'failed', error: 'Missing authentication' } : { status: 'synchronized', ...f.rates } };
    }
  });
  const env = socialFixture(f, { dbService: db }), social = env.social;
  await social.broadcastRateChanges([update]);
  assert.equal((await social.flushBroadcastQueueImmediately('telegram', true)).success, false);
  assert.equal(requests, 1, 'Authentication errors are not blindly retried');
  assert.equal(env.counts.telegram, 0); assert.equal(social.smartBroadcastQueue.size, 1);
  assert.match(social.smartBroadcastQueue.get('USD').lastError, /HTTP 401.*WORKER_INTERNAL_SECRET/);
  const failure = f.logger.getRecentLogs().find(log => log.level === 'error' && log.category === 'مزامنة Web');
  const details = JSON.parse(failure.details);
  assert.equal(details.httpStatus, 401); assert.equal(details.stage, 'web-sync');
  assert.equal(details.responseError, 'Missing authentication');
  assert(!JSON.stringify(f.logger.getRecentLogs()).includes('fixture-private-secret'));
  await social.flushBroadcastQueueImmediately('telegram', true); assert.equal(requests, 1, 'Reuse bounded failure cache');
  unauthorized = false; f.advance(30001);
  assert.equal((await social.flushBroadcastQueueImmediately('telegram', true)).success, true);
  assert.equal(social.smartBroadcastQueue.size, 0); assert.equal(env.counts.telegram, 1);
});

test('Web failures report HTTP, timeouts and mismatched EUR with bounded attempts and safe detail', async () => {
  for (const mode of [403, 404, 503, 'timeout', 'stale']) {
    const f = fixture(); let requests = 0;
    const db = dbService(f, undefined, {
      process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
      setTimeout: fn => { queueMicrotask(fn); return {}; },
      fetch: async () => {
        requests++;
        if (mode === 'timeout') throw Object.assign(Error('fixture timeout'), { name: 'TimeoutError' });
        return { ok: mode === 'stale', status: mode === 'stale' ? 200 : mode, json: async () => mode === 'stale'
          ? { status: 'synchronized', ...f.rates, parallel: { USD: 9.7, EUR: 10.4 } } : { error: 'Fixture rejected' } };
      }
    });
    assert.equal(await db.ensureWebRatesReady('parallel'), false);
    assert.equal(requests, mode === 403 || mode === 404 ? 1 : 3);
    const failure = f.logger.getRecentLogs().find(log => log.level === 'error' && log.category === 'مزامنة Web');
    assert.ok(failure);
    const details = JSON.parse(failure.details);
    if (typeof mode === 'number') assert.match(db.getWebRatesSyncError('parallel'), new RegExp('HTTP ' + mode));
    if (mode === 'timeout') assert.match(failure.message, /مهلة/);
    if (mode === 'stale') { assert.equal(details.expected.parallel.EUR, 10.5); assert.equal(details.received.parallel.EUR, 10.4); }
  }
  const f = fixture(), db = dbService(f);
  assert.equal(await db.ensureWebRatesReady(), false);
  assert.match(db.getWebRatesSyncError(), /WEB_SERVER_URL/);
});

test('Official confirmation never authorizes a stale parallel price; in-flight price changes cannot pass readiness', async () => {
  const f = fixture(); let mode = 'official', release, requests = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const db = dbService(f, undefined, {
    process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
    setTimeout: fn => { queueMicrotask(fn); return {}; },
    fetch: async () => {
      requests++; const reply = structuredClone(f.rates);
      if (mode === 'official') reply.parallel.USD = 9.8;
      if (mode === 'pending') await gate;
      return { ok: true, status: 200, json: async () => ({ status: 'synchronized', ...reply }) };
    }
  });
  assert.equal(await db.ensureWebRatesReady('official'), true);
  assert.equal(await db.ensureWebRatesReady('both'), false); assert.equal(requests, 4);
  mode = 'pending';
  const readiness = db.ensureWebRatesReady('parallel');
  await Promise.resolve(); f.rates.parallel.USD = 9.9; release();
  assert.equal(await readiness, false, 'Never authorize a price changed during confirmation');
  mode = 'ready'; assert.equal(await db.ensureWebRatesReady('parallel'), true);
});

test('Live logs retain safe error details, redact secrets and remain bounded even with circular objects', () => {
  const f = fixture(), secret = 'fixture-private-secret-long', session = 'fixture-session-long';
  const logger = f.load('server/utils/logger.ts', {}, { process: { env: { WORKER_INTERNAL_SECRET: secret, TG_SESSION_V2: session } } });
  const details = { stage: 'web-sync', httpStatus: 401, password: 'not-in-env', authorization: 'Bearer arbitrary',
    failure: Object.assign(Error('fixture network'), { code: 'ECONNRESET' }), nested: { text: session } };
  details.self = details;
  const row = logger.addLog('error', 'مزامنة Web', 'Failure ' + secret, details);
  const serialized = JSON.stringify(row);
  for (const value of [secret, session, 'not-in-env', 'Bearer arbitrary']) assert(!serialized.includes(value));
  assert(serialized.includes('ECONNRESET')); assert(serialized.includes('[Circular]'));
  const entry = logger.addLog('info', 'Test', 'x'.repeat(4000), 'y'.repeat(12000));
  assert.equal(entry.message.length, 2000); assert.equal(entry.details.length, 8000);
  for (let i = 0; i < 250; i++) logger.addLog('info', 'Test', String(i));
  assert.equal(logger.getRecentLogs(300).length, 200);
  const service = f.load('server/services/broadcastLog.service.ts', {
    '../db': { db: noopDb, supabase: null }, '../utils/logger': logger
  });
  assert.equal(service.sanitizeErrorMessage(secret), '[REDACTED]', 'Preserve the existing sanitizer export');
  service.addBroadcastLog({ platform: 'telegram', currency_ids: ['USD'], status: 'failed', attempts: 2, error_message: secret });
  assert.equal(JSON.parse(logger.getRecentLogs(1)[0].details).error, '[REDACTED]');
});
test('Concurrent official/parallel notifications verify their own saved market before final publishing readiness', async () => {
  const f = fixture(); let requests = 0, release;
  const pending = new Promise(resolve => { release = resolve; });
  const db = dbService(f, undefined, {
    process: { env: { WEB_SERVER_URL: 'https://fixture.invalid', WORKER_INTERNAL_SECRET: 'fixture-only' } },
    setTimeout: fn => { queueMicrotask(fn); return {}; },
    fetch: async () => {
      requests++; await pending;
      return { ok: true, json: async () => ({ status: 'synchronized', lastUpdated: f.rates.lastUpdated,
        parallel: { USD: 9.8, EUR: 10.5 }, official: { USD: 6.45, EUR: 7.1 } }) };
    }
  });
  const parallel = structuredClone(f.rates), official = structuredClone(f.rates);
  parallel.parallel.USD = 9.8; official.official.USD = 6.45;
  const first = db.notifyWebServers(parallel, 'parallel');
  const second = db.notifyWebServers(official, 'official');
  release(); assert.equal(await first, true); assert.equal(await second, true); assert.equal(requests, 2);
  f.rates.parallel.USD = 9.8; f.rates.official.USD = 6.45;
  assert.equal(await db.ensureWebRatesReady(), true); assert.equal(requests, 3);
});
test('Partial delivery retains failed platform, survives restore, never repeats Telegram', async () => {
  const f = fixture(), env = socialFixture(f), s = env.social;
  await assert.rejects(s.broadcastRateChanges([update], false, 'all', true));
  assert.equal(s.smartBroadcastQueue.size, 1);
  assert.equal(s.smartBroadcastQueue.get('USD').delivered.telegram, true);
  assert.ok(s.smartBroadcastQueue.get('USD').lastError);
  const restored = env.restore(); await restored.loadBroadcastQueueState();
  env.failFB(false);
  assert.equal((await restored.flushBroadcastQueueImmediately('all', true)).success, true);
  assert.equal(restored.smartBroadcastQueue.size, 0); assert.equal(env.counts.telegram, 1);
});
test('Price queued during in-flight publishing is retained and sent later', async () => {
  const f = fixture(), env = socialFixture(f), s = env.social;
  f.config.facebookAutoPost = false;
  await s.broadcastRateChanges([update]);
  let release; env.delayTG(new Promise(resolve => { release = resolve; }));
  const send = s.flushBroadcastQueueImmediately('telegram', true);
  for (let i = 0; i < 100 && env.counts.telegram === 0; i++) await Promise.resolve();
  assert.equal(env.counts.telegram, 1, 'Queue a newer price only after the older delivery has actually started');
  await s.broadcastRateChanges([{ ...update, newVal: 9.9 }]);
  release(true); await send;
  assert.equal(s.smartBroadcastQueue.get('USD').newVal, 9.9);
  env.delayTG(null); await s.flushBroadcastQueueImmediately('telegram', true);
  assert.equal(s.smartBroadcastQueue.size, 0); assert.equal(env.counts.telegram, 2);
});
test('Exhausted retries retain failed items but do not block unrelated new currencies', async () => {
  const f = fixture(), env = socialFixture(f), s = env.social;
  f.config.facebookAutoPost = false;
  s.smartBroadcastQueue.set('USD', { ...update, firstSeenAt: f.now(), lastSeenAt: f.now(),
    targets: ['telegram'], lastError: 'fixture blocked', attempts: { telegram: 4 } });
  await s.broadcastRateChanges([{ id: 'EUR', name: 'Euro', flag: 'eu', oldVal: 10.5, newVal: 10.7 }]);
  await s.processSmartBroadcastQueue();
  assert.equal(s.smartBroadcastQueue.has('USD'), true); assert.equal(s.smartBroadcastQueue.has('EUR'), false);
  assert.equal(env.counts.telegram, 1);
});

test('Queue watchdog does no empty dispatch, Web check or checkpoint after retry exhaustion or before backoff expires', async () => {
  const f = fixture(); f.config.facebookAutoPost = false;
  let webChecks = 0;
  const env = socialFixture(f, { dbService: { ensureWebRatesReady: async () => { webChecks++; return true; } } }), s = env.social;
  s.smartBroadcastQueue.set('USD', { ...update, firstSeenAt: f.now(), lastSeenAt: f.now(), updateCount: 1,
    targets: ['telegram'], lastError: 'fixture blocked', attempts: { telegram: 4 }, retryAt: { telegram: f.now() - 1 } });
  const initialLogs = f.logger.getRecentLogs().length;
  for (let i = 0; i < 5; i++) { f.advance(30000); assert.equal(await s.processSmartBroadcastQueue(), false); }
  assert.equal(webChecks, 0); assert.equal(env.checkpoints.size, 0); assert.equal(env.counts.telegram, 0);
  assert.equal(f.logger.getRecentLogs().length, initialLogs);
  const item = s.smartBroadcastQueue.get('USD'); item.attempts.telegram = 1; item.retryAt.telegram = f.now() + 60000;
  assert.equal(await s.processSmartBroadcastQueue(), false); assert.equal(webChecks, 0);
  assert.equal((await s.flushBroadcastQueueImmediately('telegram', true)).success, true, 'Administrator can explicitly retry');
  assert.equal(env.counts.telegram, 1); assert.equal(s.smartBroadcastQueue.size, 0);
});
test('Official bulletin is concise, grouped and uses genuine prior daily readings at four-decimal precision', async () => {
  const f = fixture(), env = socialFixture(f), format = env.social.formatOfficialBulletin;
  const prices = { USD: 6.4228, EUR: 7.2243, GBP: 8.6104, TND: 2.1479, EGP: .1246,
    AED: 1.7487, SAR: 1.7122, KWD: 20.5178, QAR: 1.7418, JOD: 8.9422, BHD: 16.8617,
    TRY: .1294, CNY: .9623, CHF: 7.826, CAD: 5, AUD: 5, JPY: 5, SEK: 5, NOK: 5, DKK: 5, OFFICIAL_USD: 99 };
  const date = new Date('2026-10-22T07:29:00Z');
  const previous = { recordedAt: '2026-10-21T07:30:00Z', prices: { ...prices, EUR: 7.2242, GBP: 8.6103, EGP: .1247 } };
  const { message, currencyIds } = format(prices, date, previous);
  assert(message.startsWith('🏦 نشرة مصرف ليبيا المركزي الرسمية\n📅 الخميس'));
  assert(message.includes('22 أكتوبر 2026')); assert(message.includes('09:29 ص'));
  assert(message.includes('دولار أمريكي  6.4228 د.ل  ━'));
  assert(message.includes('يورو أوروبي  7.2243 د.ل  ↑')); assert(message.includes('جنيه مصري  0.1246 د.ل  ↓'));
  assert(message.includes('فرنك سويسري  7.8260 د.ل')); assert(message.includes('الدولار ثابت مقارنة بالأمس'));
  assert.deepEqual(Array.from(currencyIds), ['USD','EUR','GBP','TND','EGP','AED','SAR','KWD','QAR','BHD','JOD','TRY','CNY','CHF'].map(id=>'OFFICIAL_'+id));
  assert(message.indexOf('دول الخليج') < message.indexOf('درهم إماراتي'));
  assert(message.indexOf('دينار أردني') > message.indexOf('عملات أخرى'), 'Jordan is not a Gulf state');
  for(const name of ['كندي','أسترالي','ياباني','سويدية','نرويجية','دنماركية']) assert(!message.includes(name));
  for(const [price,word] of [[6.4229,'ارتفع 0.0001'],[6.4227,'انخفض 0.0001']]) {
    assert(format({...prices,USD:price},date,previous).message.includes(word));
  }
  const weekend=format(prices,date,{...previous,recordedAt:'2026-10-19T08:00:00Z'}).message;
  assert(weekend.includes('بنشرة 19/10/2026'));assert(!weekend.includes('بالأمس'));
  for(const prior of [undefined,{...previous,recordedAt:'bad'},{...previous,recordedAt:'2026-10-22T06:00:00Z'},
    {...previous,recordedAt:'2026-10-23T06:00:00Z'}, {...previous,prices:{USD:NaN}}]) {
    const missing=format(prices,date,prior).message;
    assert(missing.includes('لم تتوفر قراءة سابقة موثوقة للدولار'));assert(!missing.includes('الدولار ثابت'));
  }
  const sparse=format({USD:6.4,AED:NaN,SAR:0,KWD:Infinity,CHF:-1},date).message;
  assert(!sparse.includes('دول الخليج'));assert(!sparse.includes('عملات أخرى'));assert(!sparse.includes('NaN'));
});

test('Official sends preserve Telegram preview and put Facebook links only in its comment', async () => {
  const f=fixture(); f.advance(-3600000); f.rates.official={USD:6.4228,EUR:7.2243};f.rates.previousOfficial={USD:1,EUR:1};
  const queries=[], messages=[], posts=[];
  const latest={usd:6.4228,rates:{USD:6.4228,EUR:7.2243},recorded_at:'2026-10-11T08:00:00Z'};
  const prior={usd:6.4228,rates:{USD:6.4228,EUR:7.2242},recorded_at:'2026-10-10T08:00:00Z'};
  const env=socialFixture(f,{supabase:fakeSupabase(q=>{
    if(q.table==='official_rates'){queries.push(q);return {data:[q.args.lt?prior:latest],error:null};}
    return {data:null,error:null};
  }),onTelegram:(_channel,text,opts)=>messages.push({text,opts}),onFacebook:payload=>posts.push(payload)});
  env.failFB(false);assert.equal(await env.social.broadcastOfficialRates(false),true);
  assert.equal(queries.length,2);
  assert(queries.every(q=>q.args.limit[0]===1 && q.args.abortSignal[0]),'Each bounded lookup reads at most one row with a deadline');
  assert.equal(queries[1].args.lt[1],'2026-10-10T22:00:00.000Z','Prior bulletin is before saved quote day, not publication day');
  assert(messages[0].text.includes('11 أكتوبر 2026'),'A delayed post never dates yesterday\'s quote as today');
  assert(messages[0].text.includes('الدولار ثابت مقارنة بالأمس'),'Do not compare the stale last-different RAM price');
  assert.equal(messages[0].opts.parseMode,'html');
  assert.match(messages[0].text,/<a href="https:\/\/dollar-price-qp14\.onrender\.com\/\?r=\d{6,32}">tinyurl\.com\/2j7667u2<\/a>/);
  const {HTMLParser}=require('telegram/extensions/html');
  const [visible,entities]=HTMLParser.parse(messages[0].text);
  assert(visible.includes('tinyurl.com/2j7667u2'));assert(!visible.includes('onrender.com'));
  assert(entities.some(entity=>entity.className==='MessageEntityTextUrl' && /^https:\/\/dollar-price-qp14\.onrender\.com\/\?r=\d{6,32}$/.test(entity.url)),
    'The real account parser makes the short caption clickable without losing the cache-busted preview destination');
  const post=posts[0];
  assert.equal(post.link,undefined);assert(!post.message.includes('http'));assert(post.message.includes('أول تعليق'));
  const broken=fixture(), fails=socialFixture(broken,{supabase:fakeSupabase(q=>q.table==='official_rates'
    ? {data:null,error:{message:'Fixture unavailable'}}:{data:null,error:null}),onTelegram:(_channel,text)=>messages.push({text})});
  broken.config.facebookAutoPost=false;
  assert.equal(await fails.social.broadcastOfficialRates(false),true,'Missing comparison must not block a valid price publication');
  assert(messages.at(-1).text.includes('لم تتوفر قراءة سابقة موثوقة للدولار'));
  assert(messages.at(-1).text.includes('وقت إعداد النشرة:'),'An unknown saved quote date is never presented as the CBL bulletin date');
  assert(broken.logger.getRecentLogs().some(row=>row.category==='النشر الرسمي'&&row.level==='warn'));
});

test('Official bulletin only completes when all enabled platforms deliver; Facebook-only works', async () => {
  const f = fixture(), env = socialFixture(f), s = env.social;
  f.advance(-3600000);
  assert.equal(await s.broadcastOfficialRates(false), false); assert.equal(s.lastOfficialBroadcastDate, '');
  env.failFB(false); f.advance(60001);
  assert.equal(await s.broadcastOfficialRates(false), true); assert.equal(env.counts.telegram, 1);
  assert.equal(s.lastOfficialBroadcastDate, '2026-10-12');
  const another = fixture(); another.advance(-3600000); another.config.telegramAutoPost = false;
  const fb = socialFixture(another); fb.failFB(false);
  assert.equal(await fb.social.broadcastOfficialRates(false), true); assert.equal(fb.counts.telegram, 0);
});
test('WhatsApp channels and groups are automatic, private chats stay opt-in and the global stop is respected', async () => {
  const { normalizeMessageContent } = await import('@whiskeysockets/baileys');
  const f = fixture(); let calls = 0, enabled = true;
  f.config.whatsappSources.push({ jid: 'old@newsletter', enabled: false }, { jid: 'enabled@s.whatsapp.net', enabled: true });
  const source = { get isWhatsAppFetchEnabled() { return enabled; },
    setWhatsAppFetchEnabled: v => { enabled = v; },
    processWhatsAppMessage: async () => { calls++; return { processed: true, extractedCount: 1 }; } };
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': { normalizeMessageContent }, qrcode: {}, pino: () => ({}), fs: { existsSync: () => true },
    '../db': { db: noopDb, supabase: null }, '../config': { appConfig: f.config },
    './scraper.service': source, './db.service': { logErrorArabic: async () => {} }
  });
  for (const jid of ['allowed@g.us', 'disabled@g.us', 'new@g.us', 'old@newsletter', 'new@newsletter',
    'enabled@s.whatsapp.net', 'unknown@s.whatsapp.net', 'spoof@g.us.invalid']) {
    await wa.whatsappManager.handleIncomingMessage({ key: { remoteJid: jid, fromMe: false },
      message: { conversation: 'USD 9.80' }, messageTimestamp: f.now() / 1000 });
  }
  assert.equal(calls, 6);
  const sources = wa.whatsappManager.getSources();
  assert.equal(sources.find(source => source.jid === 'disabled@g.us').enabled, true);
  assert.equal(sources.find(source => source.jid === 'new@newsletter').enabled, true);
  assert.equal(sources.find(source => source.jid === 'unknown@s.whatsapp.net').enabled, false);
  assert.equal(f.config.whatsappSources.find(source => source.jid === 'disabled@g.us').enabled, false, 'Discovery must not rewrite shared settings');
  assert.equal(wa.isAutomaticWhatsAppSource('spoof@g.us.invalid'), false);
  wa.whatsappManager.setAutoProcess(false); assert.equal(wa.whatsappManager.getStatus().autoProcessEnabled, false);
  await wa.whatsappManager.handleIncomingMessage({ key: { remoteJid: 'new@newsletter' },
    message: { conversation: 'USD 9.80' }, messageTimestamp: f.now() / 1000 });
  assert.equal(calls, 6);
});

test('Automatic WhatsApp messages use saved extraction rules, normalize captions and preserve real source timestamps', async () => {
  const { normalizeMessageContent } = await import('@whiskeysockets/baileys');
  const f = fixture(), writes = []; let ruleReads = 0;
  f.config.terms = [{ id: 'USD', name: 'Custom USD', regex: 'CASH\\s+(\\d+\\.\\d+)', min: 9.7, max: 9.9, isInverse: false }];
  const source = scraper(f, { commitParallelRates: async entries => { writes.push(...entries); return []; }, logErrorArabic: async () => {} },
    {}, undefined, undefined, { appConfig: f.config, refreshExtractionTerms: async () => { ruleReads++; } });
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': { normalizeMessageContent }, qrcode: {}, pino: () => ({}), fs: { existsSync: () => true },
    '../db': { db: noopDb, supabase: null }, '../config': { appConfig: f.config },
    './scraper.service': source, './db.service': { logErrorArabic: async () => {} }
  });
  const message = (jid, text, timestamp = f.now() / 1000) => ({ key: { remoteJid: jid }, message: { conversation: text }, messageTimestamp: timestamp });
  await wa.whatsappManager.handleIncomingMessage(message('new@g.us', 'CASH 9.80', (f.now() - 1000) / 1000));
  await wa.whatsappManager.handleIncomingMessage({ key: { remoteJid: 'new@newsletter' },
    message: { ephemeralMessage: { message: { imageMessage: { caption: 'CASH 9.85' } } } },
    messageTimestamp: String(f.now() / 1000) });
  assert.deepEqual(writes.map(entry => [entry.code, entry.value, entry.time]), [['USD', 9.8, f.now() - 1000], ['USD', 9.85, f.now()]]);
  await wa.whatsappManager.handleIncomingMessage(message('new@g.us', 'CASH 9.60'));
  await wa.whatsappManager.handleIncomingMessage(message('new@newsletter', 'نشرة اليوم دون أسعار'));
  await wa.whatsappManager.handleIncomingMessage(message('old@newsletter', 'CASH 9.80', (f.now() - 86400000) / 1000));
  await wa.whatsappManager.handleIncomingMessage(message('future@newsletter', 'CASH 9.80', f.now() / 1000 + 301));
  await wa.whatsappManager.handleIncomingMessage(message('invalid@newsletter', 'CASH 9.80', 'not-a-date'));
  const noTime = message('missing@newsletter', 'CASH 9.80'); delete noTime.messageTimestamp;
  await wa.whatsappManager.handleIncomingMessage(noTime);
  await wa.whatsappManager.handleIncomingMessage(message('private@s.whatsapp.net', 'CASH 9.80'));
  await wa.whatsappManager.handleIncomingMessage({ ...message('new@g.us', 'CASH 9.80'), key: { remoteJid: 'new@g.us', fromMe: true } });
  assert.equal(writes.length, 2, 'Out-of-range, non-price, stale, future, undated and private messages must not save a quote');
  assert.equal(ruleReads, 4, 'Invalid/stale/private messages must not fetch extraction settings');
  assert.equal(wa.whatsappManager.getStatus().ratesExtractedCount, 2);
});
test('WhatsApp SDK events discover auto sources at connection/restart without processing history or retired socket messages', async () => {
  const { normalizeMessageContent } = await import('@whiskeysockets/baileys');
  const f = fixture(), processed = []; let handlers, groupReads = 0, duringProcess, enabled = true;
  const load = () => f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': { normalizeMessageContent, DisconnectReason: {},
      fetchLatestBaileysVersion: async () => ({ version: [2, 3000, 1] }),
      useMultiFileAuthState: async () => ({ state: { creds: { registered: true }, keys: { set: async () => {} } }, saveCreds: async () => {} }),
      default: () => {
        handlers = {};
        return { ev: { on: (name, fn) => { handlers[name] = fn; } }, end() {},
          groupFetchAllParticipating: async () => { groupReads++; return { 'joined@g.us': { subject: 'Joined Group', participants: [] } }; } };
      }
    }, qrcode: {}, pino: () => ({}),
    fs: { existsSync: () => true, readFileSync: () => '{"registered":true}', readdirSync: () => [] },
    '../db': { db: noopDb, supabase: null }, '../config': { appConfig: f.config },
    './scraper.service': { get isWhatsAppFetchEnabled() { return enabled; }, processWhatsAppMessage: async (...args) => { processed.push(args); duringProcess?.(); return { processed: true, extractedCount: 1 }; } },
    './db.service': { logErrorArabic: async () => {} }
  });
  let wa = load(); await wa.whatsappManager.initClient();
  await handlers['connection.update']({ connection: 'open' });
  assert.equal(groupReads, 1, 'Group metadata loads once at connection, not for each message');
  assert.equal(wa.whatsappManager.getSources().find(source => source.jid === 'joined@g.us').enabled, true);
  const message = jid => ({ key: { remoteJid: jid }, message: { conversation: 'USD 9.80' }, messageTimestamp: f.now() / 1000 });
  handlers['messaging-history.set']({ chats: [{ id: 'prices@newsletter', name: 'Prices Channel' }, { id: 'private@s.whatsapp.net', name: 'Private' }],
    messages: [message('prices@newsletter')] });
  handlers['groups.upsert']([{ id: 'other@g.us', subject: 'Other Group' }]);
  handlers['chats.update']([{ id: 'prices@newsletter', name: 'Renamed Channel' }]);
  assert.equal(processed.length, 0, 'History sync discovers sources without replaying historical prices');
  assert.equal(wa.whatsappManager.getSources().some(source => source.jid === 'private@s.whatsapp.net'), false);
  await handlers['messages.upsert']({ messages: [
    { ...message('prices@newsletter'), messageTimestamp: String(f.now() / 1000), pushName: 'Publisher Alias' },
    { ...message('other@g.us'), messageTimestamp: { toNumber: () => f.now() / 1000 } }, message('private@s.whatsapp.net')
  ] });
  assert.equal(processed.length, 2); assert.equal(processed[0][0], 'Renamed Channel');
  assert.equal(processed[1][0], 'Other Group'); assert.equal(groupReads, 1);
  enabled = false;
  await handlers['messages.upsert']({ type: 'notify', messages: [message('other@g.us')] });
  assert.equal(processed.length, 2, 'Global extraction stop must apply to SDK events');
  enabled = true;
  await handlers['messages.upsert']({ type: 'notify', messages: [
    { ...message('other@g.us'), messageTimestamp: undefined },
    { ...message('other@g.us'), messageTimestamp: (f.now() + 600000) / 1000 }
  ] });
  assert.equal(processed.length, 2, 'Live notify does not make undated or future quotes current');
  const retired = handlers; wa.whatsappManager.closeOnly();
  await retired['messages.upsert']({ messages: [message('prices@newsletter')] });
  retired['chats.upsert']([{ id: 'late@g.us', name: 'Late Event' }]);
  assert.equal(processed.length, 2);
  assert.equal(wa.whatsappManager.getSources().some(source => source.jid === 'late@g.us'), false);
  wa = load(); await wa.whatsappManager.initClient(); await handlers['connection.update']({ connection: 'open' });
  await handlers['messages.upsert']({ messages: [message('prices@newsletter')] });
  assert.equal(processed.length, 3, 'An unseen channel still extracts after an ephemeral restart without a saved manual selection');
  assert.equal(f.config.whatsappSources.some(source => source.jid === 'prices@newsletter'), false);
  duringProcess = () => wa.whatsappManager.closeOnly();
  await handlers['messages.upsert']({ messages: [message('prices@newsletter'), message('other@g.us')] });
  assert.equal(processed.length, 4, 'Closing during a batch must stop its remaining messages');
  wa.whatsappManager.closeOnly();
});

test('SQLite ingestion stores real observations without synthetic startup prices', async () => {
  const f = fixture(), sqlite = new Database(':memory:');
  try {
    const ingestion = f.load('server/services/ingestion.service.ts', { '../db': { db: sqlite } });
    assert.equal(sqlite.prepare('SELECT count(*) n FROM ingested_messages').get().n, 0);
    ingestion.recordIngestion({ source: 'fixture', platform: 'whatsapp', timestamp: new f.Clock().toISOString(),
      rawText: 'USD 9.80', status: 'extracted', extractedRates: [{ code: 'USD', value: 9.8 }] });
    assert.equal(sqlite.prepare('SELECT count(*) n FROM ingested_messages').get().n, 1);
  } finally { sqlite.close(); }
});
test('Paired cleanup delegates archival and cannot prune source rows when archival fails', async () => {
  const path = require('node:path');
  for (const root of [process.cwd(), ...(process.env.WEB_PROJECT_PATH ? [process.env.WEB_PROJECT_PATH] : [])]) {
    const f = fixture();
    assert.equal(f.helper.getPriceHistoryCutoff(new f.Clock('2026-10-12T21:59:59Z')), '2026-09-11T22:00:00.000Z');
    assert.equal(f.helper.getPriceHistoryCutoff(new f.Clock('2026-10-12T22:00:00Z')), '2026-09-12T22:00:00.000Z');
    assert.equal(f.helper.getPriceHistoryCutoff(new f.Clock('2027-01-01T01:00:00Z')), '2026-12-01T22:00:00.000Z');
    assert.equal(f.helper.getPriceHistoryCutoff(new f.Clock('2028-03-01T01:00:00Z')), '2028-01-30T22:00:00.000Z');
    assert.equal(f.helper.getPriceHistoryCutoff(new f.Clock('2026-10-28T12:00:00Z'), 'six-months'), '2026-04-27T22:00:00.000Z');
    assert.equal(f.helper.getPriceHistoryCutoff(new f.Clock('2028-08-31T12:00:00Z'), 'six-months'), '2028-02-28T22:00:00.000Z');
    const daily = Array.from({ length: 10 }, (_, i) => ({ id: i, usd: i === 2 ? 12 : i === 4 ? 8 : 10,
      recorded_at: `2026-10-01T${String(i).padStart(2, '0')}:00:00Z`, rates: { EUR: i === 3 ? 13 : 11 } }));
    const before = [{ id: 'oldest', recorded_at: '2026-08-01T00:00:00Z' },
      { id: 'boundary', recorded_at: '2026-09-10T23:00:00Z' }];
    const tables = { parallel_rates: [...before, ...daily, { id: 'cutoff', recorded_at: '2026-09-11T22:00:00Z' }],
      official_rates: [{ id: 'only', recorded_at: '2026-08-01T00:00:00Z', usd: 6.4444, rates: { USD: 6.4444 } }],
      metal_rates: [...before, ...daily], exchange_rates: [], error_logs: [], price_changes_log: [] };
    let reads = 0, archiveRuns = 0, broken = false, optionalMissing = false;
    const supabase = fakeSupabase(q => {
      if (broken && q.table === 'official_rates') return { error: { message: 'Fixture read failed' } };
      if (optionalMissing && q.table === 'exchange_rates') return { error: { code: 'PGRST205' } };
      const [column, cutoff] = q.args.lt;
      const eligible = tables[q.table].filter(row => Date.parse(row[column]) < Date.parse(cutoff));
      if (q.op === 'select') {
        reads++; return { data: eligible.sort((a, b) => Date.parse(b.recorded_at) - Date.parse(a.recorded_at)).slice(0, 1), error: null };
      }
      tables[q.table] = tables[q.table].filter(row => !eligible.includes(row));
      return { count: eligible.length, error: null };
    });
    const db = f.load(path.join(root, 'server/services/db.service.ts'), {
      '../db': { db: noopDb, supabase, supabaseKey: 'fixture', supabaseAnonKey: 'fixture' },
      '../state': { rates: f.rates, history: [] }, '../config': { appConfig: f.config },
      '../utils/helpers': f.helper, '../utils/logger': f.logger,
      './reporting.service': { updateStats() {} }, './alert.service': { checkAndAlertIfCritical: async () => {} },
      './rate-history-archive.service': { archiveOldRateHistory: async () => {
        archiveRuns++; if (broken) throw Error('Fixture archive failure');
        return { summarized_days: 21, removed: { parallel_rates: 2, official_rates: 0, metal_rates: 0 } };
      } }
    });
    const [result, duplicate] = await Promise.all([db.cleanupOldData(), db.cleanupOldData()]);
    assert.equal(result, duplicate); assert.equal(archiveRuns, 1, 'Overlapping cleanup calls coalesce');
    assert.equal(result.total_removed_rates, 2);
    assert.equal(result.summarized_days, 21);
    assert.equal(tables.parallel_rates.length, 13); assert.equal(tables.metal_rates.length, 12);
    for (const row of daily) assert(tables.parallel_rates.includes(row), 'Source history is delegated to the archiver, not generic cleanup');
    assert.equal(tables.official_rates[0].usd, 6.4444, 'Stale last available official quote is never deleted or averaged');
    assert.equal((await db.cleanupOldData()).total_removed_rates, 2, 'Repeated cleanup is idempotent');
    broken = true; await assert.rejects(db.cleanupOldData(), /Cleanup incomplete: rate_history_daily/);
    assert.equal(tables.official_rates.length, 1, 'Failed archive prevents generic cleanup from deleting source history');
    broken = false; optionalMissing = true; await db.cleanupOldData();
  }
});
test('Actual CBL job rejects stale/missing dates and commits only after saving in the morning window', async () => {
  for (const date of [null, '2026-10-11', '2026-10-12']) {
    const f = fixture(); let saves = 0, publish = 0;
    f.advance(-3 * 3600000);
    const db = { logErrorArabic: async () => {}, saveWorkerStateToSupabase: async () => {},
      saveToSupabase: async () => { saves++; return date === '2026-10-12'; } };
    const s = scraper(f, db, { broadcastOfficialRates: async () => { publish++; return true; } },
      async () => ({ ok: true, text: async () => cblHtml(date) }));
    const result = await s.fetchOfficialRates();
    assert.equal(result, date === '2026-10-12');
    assert.equal(saves, date === '2026-10-12' ? 1 : 0); assert.equal(publish, date === '2026-10-12' ? 1 : 0);
  }
  const f = fixture();
  f.advance(-3 * 3600000);
  const s = scraper(f, { logErrorArabic: async () => {}, saveToSupabase: async () => false },
    {}, async () => ({ ok: true, text: async () => cblHtml('2026-10-12') }));
  assert.equal(await s.fetchOfficialRates(), false); assert.equal(f.rates.official.USD, 6.4);
  assert.equal(s.lastOfficialFetchDate, '');
});
test('CBL requests the bulletin for the current Tripoli date instead of the page default', async () => {
  const f = fixture(); f.advance(-3 * 3600000);
  let request;
  const s = scraper(f, { saveToSupabase: async () => true, saveWorkerStateToSupabase: async () => {} }, {},
    async (url, options) => {
      request = { url, options };
      return { ok: true, text: async () => cblHtml('2026-10-12') };
    });
  assert.equal(await s.fetchOfficialRates(), true);
  assert.equal(request.url, 'https://cbl.gov.ly/currency-exchange-rates/');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.body, 'pub_date=2026-10-12%20-%202026-10-12');
});
test('CBL enforces Tripoli 09:00 <= time < 11:00, even for forced manual requests', async () => {
  for (const [time, allowed] of [['06:59:59', false], ['07:00:00', true], ['08:59:59', true], ['09:00:00', false], ['10:00:00', false]]) {
    const f = fixture(); f.advance(Date.parse('2026-10-12T' + time + 'Z') - f.now());
    let fetches = 0;
    const s = scraper(f, { saveToSupabase: async () => true, saveWorkerStateToSupabase: async () => {} }, {},
      async () => { fetches++; return { ok: true, text: async () => cblHtml('2026-10-12') }; });
    assert.equal(s.getCblStatusInfo().isInActiveWindow, allowed);
    assert.equal(await s.fetchOfficialRates(true, true), allowed);
    assert.equal(fetches, allowed ? 1 : 0);
    if (allowed) { await s.fetchOfficialRates(true, true); assert.equal(fetches, 1, 'No same-day forced re-fetch'); }
  }
});
test('CBL stops retries and discards responses crossing the 11:00 boundary', async () => {
  const f = fixture(); f.advance(Date.parse('2026-10-12T08:59:59Z') - f.now());
  let fetches = 0, saves = 0;
  const s = scraper(f, { saveToSupabase: async () => { saves++; return true; } }, {},
    async () => { fetches++; f.advance(2000); return { ok: true, text: async () => cblHtml('2026-10-12') }; });
  assert.equal(await s.fetchOfficialRates(), false); assert.equal(fetches, 1); assert.equal(saves, 0);
  await s.fetchOfficialRates(); assert.equal(fetches, 1);
});
test('CBL restart consults saved official rows even when the daily marker is stale', async () => {
  const entry = require('node:fs').readFileSync(require('node:path').join(__dirname, '../server/worker.ts'), 'utf8');
  assert(!entry.includes('await fetchOfficialRates('), 'Startup must load saved official prices, not fetch CBL');
  const f = fixture(); f.advance(-3 * 3600000); let fetches = 0;
  const storage = { db: noopDb, supabase: fakeSupabase(q => ({ data: q.table === 'official_rates'
    ? [{ recorded_at: '2026-10-12T07:00:00Z' }]
    : q.args.eq?.[1] === 'last_official_fetch_date' ? { value: '2026-10-11' } : null, error: null })) };
  for (let restart = 0; restart < 2; restart++) {
    const s = scraper(f, {}, {}, async () => { fetches++; throw Error('CBL should not be called'); }, storage);
    await s.loadCblStateFromSupabase(); assert.equal(s.lastOfficialFetchDate, '2026-10-12');
    assert.equal(await s.fetchOfficialRates(true, true), false);
  }
  assert.equal(fetches, 0);
});
test('CBL cannot re-fetch when persisted daily state is temporarily unreadable', async () => {
  const f = fixture(); f.advance(-3 * 3600000); let fetches = 0;
  const s = scraper(f, {}, {}, async () => { fetches++; throw Error('Unexpected CBL request'); }, {
    db: noopDb, supabase: fakeSupabase(q => ({ data: null, error: q.table === 'official_rates' ? { message: 'Fixture database outage' } : null }))
  });
  assert.equal(await s.fetchOfficialRates(), false); assert.equal(fetches, 0);
});
test('Missing optional server_config never blocks CBL; saved official rows still prevent daily duplicates', async () => {
  for (const code of ['PGRST205', '42P01']) {
    for (const manual of [false, true]) {
      for (const savedToday of [false, true]) {
        const f = fixture(); f.advance(-3 * 3600000);
        let fetches = 0, saves = 0;
        const s = scraper(f, { saveToSupabase: async () => { saves++; return true; }, saveWorkerStateToSupabase: async () => {} }, {},
          async () => { fetches++; return { ok: true, text: async () => cblHtml('2026-10-12') }; }, {
            db: noopDb, supabase: fakeSupabase(q => q.table === 'official_rates'
              ? { data: [{ recorded_at: (savedToday ? '2026-10-12' : '2026-10-11') + 'T07:00:00Z' }], error: null }
              : { data: null, error: { code, message: 'Optional table missing' } })
          });
        assert.equal(await s.fetchOfficialRates(manual, manual), !savedToday);
        assert.equal(fetches, savedToday ? 0 : 1); assert.equal(saves, savedToday ? 0 : 1);
        await s.fetchOfficialRates(manual, manual);
        assert.equal(fetches, savedToday ? 0 : 1, 'Saved-row checkpoint prevents a second fetch');
      }
    }
  }
  const f = fixture(); f.advance(-3 * 3600000);
  const disabledDb = { ...noopDb, prepare: () => ({ get: key => key === 'cbl_fetch_enabled' ? { value: 'false' } : undefined }) };
  const s = scraper(f, {}, {}, async () => { throw new Error('Disabled CBL must not fetch'); }, {
    db: disabledDb, supabase: fakeSupabase(q => q.table === 'official_rates'
      ? { data: [], error: null } : { data: null, error: { code: 'PGRST205' } })
  });
  await s.loadCblStateFromSupabase();
  assert.equal(s.getCblStatusInfo().enabled, false); assert.equal(await s.fetchOfficialRates(), false);
});

test('Saved official prices use actual database save time', async () => {
  const f = fixture(); f.advance(-3 * 3600000); let saved;
  const db = dbService(f, q => { if (q.table === 'official_rates' && q.op === 'insert') saved = q.args.insert[0][0]; return { data: [], error: null }; });
  assert.equal(await db.saveToSupabase('official'), true);
  assert.equal(saved.recorded_at, new Date(f.now()).toISOString());
});
test('Web app_config extraction rules override defaults, preserve removals and update with bounded reads', async () => {
  const f = fixture(); let reads = 0, outage = false;
  let terms = [{ id: 'USD', name: 'Custom USD', regex: 'CUSTOM\\s+(\\d+\\.\\d+)', min: 9.7, max: 9.9, isInverse: false, flag: 'us' }];
  const config = f.load('server/config.ts', {
    '../telegramClient': {}, './db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      assert.equal(q.op, 'select', 'Loading rules must not write to shared configuration');
      if (q.table === 'app_config') { reads++; return { data: outage ? null : { config: { terms: structuredClone(terms), channels: ['fixture'] } }, error: outage ? { message: 'Fixture outage' } : null }; }
      return { data: null, error: null };
    }) }
  });
  await config.loadConfigFromSupabase();
  assert.equal(config.appConfig.terms.length, 1); assert.equal(config.appConfig.terms[0].regex, terms[0].regex);
  assert.equal(config.appConfig.terms[0].min, 9.7); assert.equal(config.appConfig.terms[0].max, 9.9);
  const extracted = [];
  const s = scraper(f, { commitParallelRates: async entries => { extracted.push(...entries); return []; }, logErrorArabic: async () => {} }, {}, undefined, undefined, config);
  assert.equal(s.extractRatesFromText('CUSTOM 9.80')[0].value, 9.8);
  assert.equal(s.extractRatesFromText('CUSTOM 9.60').length, 0);
  assert.equal(s.extractRatesFromText('USD 9.80').length, 0, 'No default regex silently restored');
  await s.processWhatsAppMessage('fixture', 'CUSTOM 9.80', f.now()); assert.equal(extracted[0].value, 9.8);
  await Promise.all([config.refreshExtractionTerms(), config.refreshExtractionTerms()]); assert.equal(reads, 1);
  terms[0].regex = 'NEW\\s+(\\d+\\.\\d+)'; terms[0].min = 10; terms[0].max = 11;
  f.advance(5 * 60000);
  await Promise.all([config.refreshExtractionTerms(), config.refreshExtractionTerms()]); assert.equal(reads, 2);
  assert.equal(s.extractRatesFromText('NEW 10.50')[0].value, 10.5);
  assert.equal(s.extractRatesFromText('CUSTOM 9.80').length, 0);
  const telegram = scraper(f, { commitParallelRates: async entries => { extracted.push(...entries); return []; }, logErrorArabic: async () => {} },
    { getOrInitTelegramManager: () => ({ fetchMessages: async () => [{ text: 'NEW 10.50', date: f.now() }] }) }, undefined, undefined, config,
    { process: { env: {}, memoryUsage: () => ({ rss: 0, heapUsed: 0 }) }, setTimeout: (fn, ms) => { if (ms === 250) queueMicrotask(fn); return {}; } });
  await telegram.fetchParallelRatesFromTelegram(); assert.equal(extracted.at(-1).value, 10.5);
  outage = true; f.advance(5 * 60000); await config.refreshExtractionTerms();
  assert.equal(s.extractRatesFromText('NEW 10.50')[0].value, 10.5, 'Keep the last loaded rules during a transient DB failure');
  const outageReads = reads; await config.refreshExtractionTerms(); assert.equal(reads, outageReads, 'Failed reads also obey the cooldown');
  outage = false;
  terms = []; f.advance(5 * 60000); await config.refreshExtractionTerms();
  assert.equal(config.appConfig.terms.length, 0, 'An empty configured list must stay empty');
  config.applyLoadedConfig({ ...config.appConfig, terms: [
    { id: 'USD', name: 'Inverse', regex: 'INV (\\d+)', min: 0.09, max: 0.11, isInverse: true },
    { id: 'BAD', regex: '[', min: 0, max: 1 }, { id: 'BAD_LIMIT', regex: '(1)', min: 5, max: 1 },
  ] }, 'fixture');
  assert.equal(config.appConfig.terms.length, 1); assert.equal(s.extractRatesFromText('INV 10')[0].value, 0.1);
});
test('Worker settings save only the authoritative app_config, never a missing currency_terms mirror', async () => {
  const f = fixture(), writes = [];
  const config = f.load('server/config.ts', {
    '../telegramClient': {}, './db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      assert.equal(q.op, 'rpc'); assert.equal(q.args.rpc[0], 'patch_app_config');
      writes.push(q.table); return { error: null };
    }) }
  });
  assert.equal(await config.saveConfigToSupabase(f.config), true);
  assert.deepEqual(writes, ['rpc:patch_app_config']);
});

test('Local extraction cache preserves configured removals across a Worker restart', async () => {
  const f = fixture(), sqlite = new Database(':memory:');
  sqlite.exec('CREATE TABLE server_config(key TEXT PRIMARY KEY, value TEXT); CREATE TABLE currency_terms(id TEXT PRIMARY KEY, name TEXT, regex TEXT, min REAL, max REAL, is_inverse INTEGER, flag TEXT, is_active INTEGER, updated_at TEXT);');
  const mocks = { '../telegramClient': {}, './db': { db: sqlite, supabase: null, supabaseKey: '' } };
  try {
    const config = f.load('server/config.ts', mocks);
    config.applyLoadedConfig({ ...config.appConfig, terms: [{ id: 'USD', name: 'Custom', regex: 'CUSTOM (\\d+)', min: 9, max: 10, isInverse: false, flag: 'us' }] }, 'fixture');
    config.syncTermsToDatabase(config.appConfig.terms);
    assert.equal(sqlite.prepare('SELECT COUNT(*) AS count FROM currency_terms WHERE is_active = 1').get().count, 1);
    sqlite.prepare('INSERT INTO server_config(key, value) VALUES (?, ?)').run('app_config', JSON.stringify(config.appConfig));
    sqlite.prepare("UPDATE currency_terms SET is_active = 1 WHERE id = 'EUR'").run();
    const restarted = f.load('server/config.ts', mocks);
    assert.equal(restarted.appConfig.terms.length, 1); assert.equal(restarted.appConfig.terms[0].regex, 'CUSTOM (\\d+)');
    assert.equal(sqlite.prepare('SELECT is_active FROM currency_terms WHERE id = ?').get('EUR').is_active, 0);
  } finally { sqlite.close(); }
});
test('Web loads and saves app_config without widening bounds, replacing regex or restoring removed currencies', async () => {
  if (!process.env.WEB_PROJECT_PATH) return;
  const f = fixture(); let saved;
  const terms = [{ id: 'USD', name: 'Custom dollar', regex: 'CUSTOM (\\d+)', min: 9.7, max: 9.9, isInverse: false, flag: 'us' },
    { id: 'GOLD_SCRAP_18', name: 'Custom gold', regex: 'METAL (\\d+)', min: 500, max: 600, isInverse: false, flag: 'gold' }];
  const config = f.load(require('node:path').join(process.env.WEB_PROJECT_PATH, 'server/config.ts'), {
    '../telegramClient': {}, './db': { db: noopDb, supabaseAnonKey: 'fixture', supabase: fakeSupabase(q => {
      if (q.op === 'rpc') saved = q.args.rpc[1].patch;
      return { data: { config: { terms: structuredClone(terms), channels: ['fixture'] } }, error: null };
    }) }
  });
  await config.loadConfigFromSupabase();
  assert.equal(config.appConfig.terms.length, 2);
  for (let i = 0; i < terms.length; i++) {
    assert.equal(config.appConfig.terms[i].regex, terms[i].regex);
    assert.equal(config.appConfig.terms[i].min, terms[i].min);
    assert.equal(config.appConfig.terms[i].max, terms[i].max);
    assert.equal(config.appConfig.terms[i].name, terms[i].name);
  }
  assert.equal(await config.saveConfigToSupabase(config.appConfig), true);
  assert.equal(saved, undefined, 'Unchanged config must not write remotely');
  config.appConfig.terms = structuredClone(terms);
  config.appConfig.terms[0].min = 9.8;
  assert.equal(await config.saveConfigToSupabase(config.appConfig), true);
  assert.deepEqual(Object.keys(saved), ['terms'], 'Only the changed top-level key is patched');
  assert.equal(saved.terms[0].regex, terms[0].regex); assert.equal(saved.terms.length, 2);
  assert.equal(saved.terms[0].min, 9.8); assert.equal(saved.terms[0].max, terms[0].max);
  config.applyLoadedConfig({ ...config.appConfig, terms: [] }, 'fixture'); assert.equal(config.appConfig.terms.length, 0);
});
test('Cold Worker starts without invented prices or history and accepts the first real source observation', async () => {
  const f = fixture(), state = f.load('server/state.ts');
  assert.equal(Object.keys(state.rates.parallel).length, 0); assert.equal(state.history.length, 0);
  Object.assign(f.rates, state.rates);
  const db = dbService(f);
  await db.commitParallelRates([{ code: 'USD', value: 9.8, time: f.now() - 60000, source: 'fixture' }]);
  assert.equal(f.rates.parallel.USD, 9.8); assert.equal(f.rates.parallel.EUR, undefined);
  const env = socialFixture(f); assert.equal(await env.social.broadcastOfficialRates(false), false);
});
test('WhatsApp backs up changed session keys privately; never overwrites newer local credentials', async () => {
  const f = fixture(), path = require('node:path');
  const files = { 'creds.json': '{"registered":true}', 'session-fixture.json': '{"key":"A"}', 'pre-key-old.json': '{}' };
  const uploads = [];
  const disk = { existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
    readdirSync: () => Object.keys(files), statSync: () => ({ isFile: () => true }),
    readFileSync: name => files[path.basename(name)], writeFileSync: (name, value) => { files[path.basename(name)] = value; },
    mkdirSync() {}, rmSync: () => { for (const name of Object.keys(files)) delete files[name]; }, unlinkSync: name => { delete files[path.basename(name)]; } };
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}), fs: disk,
    '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      assert.equal(q.table, 'server_config');
      if (q.op === 'upsert') uploads.push(q.args.upsert[0]);
      return { data: { value: '{}' }, error: null };
    }) }, '../config': { appConfig: f.config }, './scraper.service': {},
    './db.service': { logErrorArabic: async () => {} }
  });
  await wa.backupAuthToStorage(); files['session-fixture.json'] = '{"key":"B"}';
  await wa.backupAuthToStorage(); await wa.backupAuthToStorage();
  assert.equal(uploads.length, 2); assert.equal(uploads[0].key, 'worker_whatsapp_auth');
  assert.equal(JSON.parse(uploads[1].value)['session-fixture.json'], '{"key":"B"}');
  assert.ok(files['pre-key-old.json']); assert.equal(await wa.restoreAuthFromStorage(), true);
  assert.equal(files['session-fixture.json'], '{"key":"B"}');
  await wa.whatsappManager.disconnect();
  assert.equal(uploads.at(-1).value, '{}'); assert.equal(await wa.restoreAuthFromStorage(), false);
});
test('Invalid cloud session filenames cannot escape the Worker authentication folder', async () => {
  const f = fixture(), path = require('node:path'); let writes = 0;
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}),
    fs: { existsSync: name => path.basename(name) !== 'creds.json', writeFileSync: () => { writes++; } },
    '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(() => ({
      data: { value: JSON.stringify({ 'creds.json': '{}', '../escape.json': '{}' }) }, error: null
    })) }, '../config': { appConfig: f.config }, './scraper.service': {},
    './db.service': { logErrorArabic: async () => {} }
  });
  assert.equal(await wa.restoreAuthFromStorage(), false); assert.equal(writes, 0);
});
test('WhatsApp logout reports cloud cleanup failure, clears local keys and preserves a restart tombstone', async () => {
  const f = fixture(), path = require('node:path'), sqlite = new Database(':memory:');
  const files = { 'creds.json': '{}', 'session-fixture.json': '{}' };
  sqlite.exec('CREATE TABLE whatsapp_auth(filename TEXT PRIMARY KEY, content TEXT); CREATE TABLE server_config(key TEXT PRIMARY KEY, value TEXT);');
  const disk = { existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
    readdirSync: () => Object.keys(files), mkdirSync() {}, rmSync: () => { for (const name of Object.keys(files)) delete files[name]; }, unlinkSync: name => { delete files[path.basename(name)]; } };
  const mocks = {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}), fs: disk,
    '../db': { db: sqlite, supabaseKey: 'fixture', supabase: fakeSupabase(q => q.op === 'upsert' ?
      { error: { message: 'fixture cloud failure' } } : { data: { value: '{"creds.json":"{}"}' }, error: null }) },
    '../config': { appConfig: f.config }, './scraper.service': {}, './db.service': { logErrorArabic: async () => {} }
  };
  try {
    const wa = f.load('server/services/whatsapp.service.ts', mocks);
    await assert.rejects(wa.whatsappManager.disconnect(), /cleanup was not confirmed/);
    assert.equal(Object.keys(files).length, 0);
    assert.equal(sqlite.prepare('SELECT value FROM server_config WHERE key = ?').get('whatsapp_session_backup').value, '{}');
    assert.equal(await wa.restoreAuthFromStorage(), false);
    const restarted = f.load('server/services/whatsapp.service.ts', mocks);
    assert.equal(await restarted.restoreAuthFromStorage(), false);
    assert.ok(wa.whatsappManager.getStatus().lastError.includes('cleanup was not confirmed'));
  } finally { sqlite.close(); }
});
test('Private cloud session restoration never copies keys back into shared application configuration', async () => {
  const f = fixture(), path = require('node:path'), files = {};
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}),
    fs: { existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
      readFileSync: name => files[path.basename(name)],
      writeFileSync: (name, value) => { files[path.basename(name)] = value; } },
    '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(() => ({
      data: { value: JSON.stringify({ 'creds.json': '{"registered":true}', 'session-fixture.json': '{}' }) }, error: null
    })) }, '../config': { appConfig: f.config }, './scraper.service': {},
    './db.service': { logErrorArabic: async () => {} }
  });
  assert.equal(await wa.restoreAuthFromStorage(), true); assert.ok(files['creds.json']);
  assert.equal(f.config.whatsappAuth, undefined); assert.equal(wa.hasSavedSession(), true);
});
test('WhatsApp pairing persists immediately; ephemeral restart restores keys and reconnects without QR', async () => {
  const f = fixture(), path = require('node:path');
  let files = {}, cloud, uploads = 0, cloudFailure = false, socket, state, leased = true;
  const timers = new Map(); let nextTimer = 0;
  const disk = {
    existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
    readdirSync: () => Object.keys(files), statSync: () => ({ isFile: () => true }), mkdirSync() {},
    readFileSync: name => files[path.basename(name)],
    writeFileSync: (name, value) => { files[path.basename(name)] = value; },
    unlinkSync: name => { delete files[path.basename(name)]; }
  };
  const load = () => f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => leased, ownsAccountLease: () => leased },
    '@whiskeysockets/baileys': {
      default: options => {
        state = options.auth;
        const handlers = {};
        socket = { ev: { on: (name, fn) => { handlers[name] = fn; }, removeAllListeners: name => { delete handlers[name]; } },
          user: { id: 'fixture:1', name: 'Fixture' }, end: () => handlers['connection.update']?.({ connection: 'close' }),
          handlers, emit: async (name, value) => handlers[name]?.(value) };
        return socket;
      }, DisconnectReason: {}, fetchLatestBaileysVersion: async () => ({ version: [2, 3000, 1] }),
      useMultiFileAuthState: async () => {
        const creds = JSON.parse(files['creds.json'] || '{"registered":false}');
        return { state: { creds, keys: { get: async () => ({}), set: async data => {
          for (const [name, value] of Object.entries(data)) files[name + '.json'] = JSON.stringify(value);
        } } }, saveCreds: async () => { files['creds.json'] = JSON.stringify(creds); } };
      }
    }, qrcode: {}, pino: () => ({}), fs: disk,
    '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      if (cloudFailure) return { error: { code: 'UNAVAILABLE' } };
      if (q.op === 'upsert') { cloud = q.args.upsert[0].value; uploads++; return { error: null }; }
      return cloud ? { data: { value: cloud }, error: null } : { error: { code: 'PGRST116' } };
    }) }, '../config': { appConfig: f.config }, './scraper.service': {}, './db.service': { logErrorArabic: async () => {} }
  }, {
    setTimeout: (fn, ms) => { const timer = { id: ++nextTimer, unref() {} }; timers.set(timer, { fn, ms }); return timer; },
    clearTimeout: timer => timers.delete(timer)
  });
  let wa = load(); await wa.whatsappManager.initClient();
  assert.equal(state.creds.registered, false);
  state.creds.me = { id: 'fixture:1' };
  state.creds.account = { details: 'QR-paired-account' };
  await socket.emit('creds.update', {});
  assert.equal(uploads, 1, 'pairing must persist without waiting for the debounce');
  await socket.emit('connection.update', { connection: 'open' });
  await state.keys.set({ 'session-123@s.whatsapp.net': { key: 'new-key' } });
  const backupTimer = [...timers].find(([, value]) => value.ms === 30000);
  assert.ok(backupTimer);
  await state.keys.set({ 'session-123@s.whatsapp.net': { key: 'latest-key' } });
  assert.equal([...timers.values()].filter(value => value.ms === 30000).length, 1);
  assert.ok(timers.has(backupTimer[0]), 'continued activity must not replace the original timer');
  timers.delete(backupTimer[0]); backupTimer[1].fn(); await wa.backupAuthToStorage();
  assert.equal(JSON.parse(JSON.parse(cloud)['session-123@s.whatsapp.net.json']).key, 'latest-key');
  const beforeClosing = nextTimer;
  wa.whatsappManager.closeOnly();
  assert.equal(nextTimer, beforeClosing, 'shutdown must not schedule reconnect');
  files = { 'creds.json': '{"registered":false}' }; timers.clear();
  const closedSocket = socket;
  wa = load(); leased = false; await wa.whatsappManager.initClient();
  assert.equal(socket, closedSocket, 'Standby must not create a WhatsApp socket or QR');
  assert.equal(wa.whatsappManager.getStatus().status, 'disconnected');
  leased = true; await wa.whatsappManager.initClient();
  assert.equal(state.creds.me.id, 'fixture:1', 'QR credentials must restore even without registered=true');
  assert.equal(state.creds.registered, false);
  assert.equal(JSON.parse(files['session-123@s.whatsapp.net.json']).key, 'latest-key');
  await socket.emit('connection.update', { connection: 'open' });
  assert.equal(wa.whatsappManager.getStatus().status, 'connected');
  const beforeFailure = cloud;
  cloudFailure = true;
  await state.keys.set({ 'session-123@s.whatsapp.net': { key: 'pending' } });
  await wa.backupAuthToStorage();
  assert.equal(cloud, beforeFailure);
  assert.ok(wa.whatsappManager.getStatus().lastError);
  for (let attempt = 0; attempt < 3; attempt++) {
    const retry = [...timers].find(([, value]) => value.ms === 30000);
    assert.ok(retry); timers.delete(retry[0]); retry[1].fn();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    // Wait for the serialized backup without starting another retry attempt.
    for (let tick = 0; tick < 20; tick++) await Promise.resolve();
  }
  assert.equal([...timers.values()].filter(value => value.ms === 30000).length, 0, 'cloud retries must stop');
  cloudFailure = false; await wa.backupAuthToStorage();
  assert.equal(wa.whatsappManager.getStatus().lastError, null);
  assert.equal(JSON.parse(JSON.parse(cloud)['session-123@s.whatsapp.net.json']).key, 'pending');
  leased = false;
  await state.keys.set({ 'session-123@s.whatsapp.net': { key: 'standby-stale' } });
  const beforeStandby = cloud; await wa.backupAuthToStorage();
  assert.equal(cloud, beforeStandby, 'A standby shutdown cannot overwrite the active instance checkpoint');
  leased = true;
  await socket.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 408 } } } });
  const failedSocket = socket; await wa.whatsappManager.reconnectSavedSession();
  assert.equal(socket, failedSocket, 'The monitor must respect connection backoff');
  const retries = [...timers.values()].filter(value => value.ms === 15000).length;
  const failedHandler = failedSocket.handlers['connection.update'];
  await failedSocket.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 408 } } } });
  assert.equal([...timers.values()].filter(value => value.ms === 15000).length, retries, 'Duplicate close must not consume attempts or add retries');
  assert.match(wa.whatsappManager.getStatus().lastError, /408/);
  await wa.whatsappManager.initClient();
  const replacementStatus = wa.whatsappManager.getStatus().status;
  await failedHandler({ connection: 'close', lastDisconnect: { error: { output: { statusCode: 401 } } } });
  assert.equal(wa.whatsappManager.getStatus().status, replacementStatus, 'Retired socket cannot log out its replacement');
  await socket.emit('connection.update', { connection: 'close', lastDisconnect: { error: { output: { statusCode: 401 } } } });
  const loggedOut = socket; await wa.whatsappManager.reconnectSavedSession();
  assert.equal(socket, loggedOut, 'The monitor must not revive a provider-revoked WhatsApp session');
});

test('WhatsApp cloud outage never starts blank pairing or uploads unregistered credentials', async () => {
  const f = fixture(), path = require('node:path'); let sockets = 0, uploads = 0;
  const files = { 'creds.json': '{"registered":false}' };
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': { default: () => { sockets++; }, useMultiFileAuthState: async () => { throw new Error('Must not pair'); } },
    qrcode: {}, pino: () => ({}), fs: {
      existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
      readdirSync: () => Object.keys(files), statSync: () => ({ isFile: () => true }), readFileSync: name => files[path.basename(name)]
    }, '../db': { db: noopDb, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      if (q.op === 'upsert') uploads++;
      return { error: { code: 'UNAVAILABLE' } };
    }) }, '../config': { appConfig: f.config }, './scraper.service': {}, './db.service': { logErrorArabic: async () => {} }
  });
  await assert.rejects(wa.restoreAuthFromStorage(), /restore saved WhatsApp session safely/);
  await wa.whatsappManager.initClient();
  await wa.backupAuthToStorage();
  assert.equal(sockets, 0); assert.equal(uploads, 0);
  assert.equal(wa.whatsappManager.getStatus().status, 'error'); assert.equal(wa.hasSavedSession(), false);
});

test('WhatsApp logout tombstone overrides leftover files; failed restoration never commits registered credentials', async () => {
  const f = fixture(), path = require('node:path');
  let tombstone = true, writes = [];
  const files = { 'creds.json': '{"registered":true}' };
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}), fs: {
      existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
      readFileSync: name => files[path.basename(name)],
      writeFileSync: name => { writes.push(path.basename(name)); throw new Error('Fixture disk failure'); }
    }, '../db': { db: { ...noopDb, prepare: () => ({ get: () => tombstone ? { value: '{}' } : undefined }) },
      supabaseKey: 'fixture', supabase: fakeSupabase(() => ({ data: { value: JSON.stringify({
        'creds.json': '{"registered":true}', 'session-123@s.whatsapp.net.json': '{}'
      }) }, error: null })) }, '../config': { appConfig: f.config }, './scraper.service': {},
    './db.service': { logErrorArabic: async () => {} }
  });
  assert.equal(await wa.restoreAuthFromStorage(), false); assert.equal(wa.hasSavedSession(), false);
  assert.equal(writes.length, 0);
  tombstone = false; delete files['creds.json'];
  await assert.rejects(wa.restoreAuthFromStorage(), /restore saved WhatsApp session safely/);
  assert.deepEqual(writes, ['session-123@s.whatsapp.net.json']);
  assert.equal(files['creds.json'], undefined);
});

test('Queue restore skips malformed progress and preserves valid delivery flags', async () => {
  const f = fixture(), env = socialFixture(f);
  await env.social.broadcastRateChanges([update]);
  const saved = JSON.parse(env.checkpoints.get('worker_broadcast_queue'));
  const item = saved.items[0][1];
  saved.items.push(['bad-target', { ...item, id: 'bad-target', targets: 'telegram' }],
    ['bad-progress', { ...item, id: 'bad-progress', delivered: { telegram: 'yes' } }], null);
  env.checkpoints.set('worker_broadcast_queue', JSON.stringify(saved));
  const restored = env.restore(); await restored.loadBroadcastQueueState();
  assert.equal(restored.smartBroadcastQueue.size, 1);
  env.failFB(false); assert.equal((await restored.flushBroadcastQueueImmediately('all', true)).success, true);
  assert.equal(env.counts.telegram, 1); assert.equal(env.counts.facebook, 1);
});
test('Explicit manual flush honors all selected platforms even when automatic Facebook is disabled', async () => {
  const f = fixture(), env = socialFixture(f);
  f.config.facebookAutoPost = false; env.failFB(false);
  await env.social.broadcastRateChanges([update]);
  assert.deepEqual(Array.from(env.social.smartBroadcastQueue.get('USD').targets), ['telegram']);
  assert.equal((await env.social.flushBroadcastQueueImmediately('all', true)).success, true);
  assert.equal(env.counts.telegram, 1); assert.equal(env.counts.facebook, 1);
});
test('Check-trio publishing descriptors match the final persisted synchronized prices', async () => {
  const f = fixture();
  for (const id of ['USD_CHECKS', 'USD_JBANK', 'USD_NCB']) {
    f.config.terms.push({ id, name: id, min: 5.5, max: 20, flag: 'us' });
    f.rates.parallel[id] = 11.5;
  }
  const changes = await dbService(f).commitParallelRates([
    { code: 'USD_JBANK', value: 11.6, time: f.now() - 60000, source: 'fixture' },
    { code: 'USD_NCB', value: 11.7, time: f.now(), source: 'fixture' }
  ]);
  for (const id of ['USD_CHECKS', 'USD_JBANK', 'USD_NCB']) assert.equal(f.rates.parallel[id], 11.7);
  assert.ok(changes.every(change => change.newVal === f.rates.parallel[change.id]));
});
test('Explicit manual override cannot silently skip an older request timestamp or invalid currency', async () => {
  const f = fixture(), db = dbService(f);
  await db.commitParallelRates([{ code: 'USD', value: 9.8, time: f.now(), source: 'fixture' }]);
  await db.commitParallelRates([{ code: 'USD', value: 9.9, time: f.now() - 1000, source: 'manual' }], true);
  assert.equal(f.rates.parallel.USD, 9.9);
  await assert.rejects(db.commitParallelRates([{ code: 'UNKNOWN', value: 9.9, time: f.now(), source: 'manual' }], true));
});
test('Source health distinguishes old messages, failed saves and stable valid prices', async () => {
  for (const scenario of ['old', 'failed', 'stable']) {
    const f = fixture();
    const db = dbService(f, q => ({ data: [], error: scenario === 'failed' && q.table === 'parallel_rates' ? { message: 'fixture failure' } : null }));
    const source = scraper(f, db, { getOrInitTelegramManager: () => ({ fetchMessages: async () => [{
      text: scenario === 'stable' ? 'USD 9.70' : 'USD 9.80', date: scenario === 'old' ? f.now() - 86400000 : f.now()
    }] }) }, undefined, undefined, undefined,
    { process: { env: {}, memoryUsage: () => ({ rss: 0, heapUsed: 0 }) }, setTimeout: (fn, ms) => { if (ms === 250) queueMicrotask(fn); return {}; } });
    assert.equal(source.lastSuccessfulFetchTime, 0);
    if (scenario === 'failed') await assert.rejects(source.fetchParallelRatesFromTelegram());
    else await source.fetchParallelRatesFromTelegram();
    assert.equal(source.sourceHealth.telegram.lastReadAt, f.now());
    assert.equal(source.lastSuccessfulFetchTime, scenario === 'stable' ? f.now() : 0);
    assert.equal(f.rates.parallel.USD, 9.7);
    if (scenario === 'failed') assert(source.sourceHealth.telegram.lastError);
  }
});
test('IP bans use the trusted Express address, expire correctly and stay bounded', async () => {
  const f = fixture();
  const security = f.load('server/middleware/security.ts', { express: require('express'),
    'express-rate-limit': require('express-rate-limit'), helmet: require('helmet'), '../config': { appConfig: f.config } });
  const response = { statusCode: 0, status(code) { this.statusCode = code; return this; }, json() {} };
  const request = prefix => ({ path: '/.env', ip: '198.51.100.25', socket: { remoteAddress: '127.0.0.1' },
    headers: { 'x-forwarded-for': prefix + ', 198.51.100.25' } });
  security.suspiciousActivityMiddleware(request('203.0.113.1'), response, () => {});
  let passed = false;
  security.ipBanMiddleware(request('203.0.113.2'), response, () => { passed = true; });
  assert.equal(passed, false); assert.equal(response.statusCode, 403);
  for (let i = 0; i < 10000; i++) security.bannedIPs.set('fixture-' + i, f.now() + 60000);
  security.bannedIPs.delete('198.51.100.25');
  security.suspiciousActivityMiddleware(request('changed'), response, () => {});
  assert.equal(security.bannedIPs.size, 10000);
  f.advance(31 * 86400000);
  security.ipBanMiddleware(request('changed'), response, () => { passed = true; });
  assert.equal(passed, true);
});
test('Rejected jumps remain reviewable and disappear only after a successful manual save', async () => {
  const f = fixture(); let fails = false;
  const db = dbService(f, q => ({ data: [], error: fails && q.table === 'parallel_rates' ? { message: 'fixture failure' } : null }));
  await db.commitParallelRates([{ code: 'USD', value: 11, time: f.now(), source: 'fixture' }]);
  assert.equal(db.getRejectedRates()[0].proposed, 11); assert.equal(f.rates.parallel.USD, 9.7);
  fails = true;
  await assert.rejects(db.commitParallelRates([{ code: 'USD', value: 11, time: f.now(), source: 'manual' }], true));
  assert.equal(db.getRejectedRates().length, 1);
  fails = false;
  await db.commitParallelRates([{ code: 'USD', value: 11, time: f.now(), source: 'manual' }], true);
  assert.equal(db.getRejectedRates().length, 0);
});
test('Failed remote settings never replace the last saved local configuration', async () => {
  const f = fixture(); let failed = true, writes = 0;
  const config = f.load('server/config.ts', {
    '../telegramClient': {}, './db': { supabaseKey: 'fixture', supabase: fakeSupabase(() => ({ error: failed ? { message: 'fixture failure' } : null })),
      db: { ...noopDb, prepare: () => ({ get() {}, all: () => [], run: () => { writes++; } }) } }
  });
  const candidate = { ...config.appConfig, minBroadcastIntervalMinutes: 30 };
  const startupWrites = writes;
  assert.equal(await config.saveConfigToSupabase(candidate), false); assert.equal(writes, startupWrites);
  failed = false;
  assert.equal(await config.saveConfigToSupabase(candidate), true); assert(writes > startupWrites);
});
test('Only the owning Worker sends bot/Facebook publications; shutdown stops new sends', async () => {
  const f = fixture(); let owns = false;
  const env = socialFixture(f, { lease: { ensureAccountLease: async () => owns, ownsAccountLease: () => owns, getAccountLeaseGeneration: () => 1 } });
  env.failFB(false);
  await assert.rejects(env.social.broadcastToSocialMedia('fixture', false, 'all', true));
  assert.deepEqual(env.counts, { telegram: 0, facebook: 0 });
  owns = true; await env.social.broadcastToSocialMedia('fixture', false, 'all', true);
  assert.deepEqual(env.counts, { telegram: 1, facebook: 1 });
  env.social.stopSocialPublishing();
  await assert.rejects(env.social.broadcastToSocialMedia('fixture', false, 'all', true));
  assert.deepEqual(env.counts, { telegram: 1, facebook: 1 });
});
test('Ownership handoff reloads delivered cloud state instead of replaying an older local queue', async () => {
  const f = fixture(); let owns = false, checkpoint;
  const env = socialFixture(f, {
    lease: { ensureAccountLease: async () => owns, ownsAccountLease: () => owns, getAccountLeaseGeneration: () => 2 },
    supabase: fakeSupabase(q => q.op === 'select' ? { data: q.filters.key === 'worker_broadcast_queue' ? { value: checkpoint } : null, error: null }
      : { data: [], error: null })
  });
  await env.social.broadcastRateChanges([update]);
  f.advance(1000);
  checkpoint = JSON.stringify({ items: [], savedAt: f.now() });
  owns = true; await env.social.flushBroadcastQueueImmediately('all', true);
  assert.equal(env.social.smartBroadcastQueue.size, 0);
  assert.deepEqual(env.counts, { telegram: 0, facebook: 0 });
});
test('Cloud queue checkpoint failures are visible without losing in-memory items', async () => {
  const f = fixture(), env = socialFixture(f, { supabase: fakeSupabase(() => ({ error: { message: 'fixture checkpoint failure' } })) });
  await env.social.broadcastRateChanges([update]); await env.social.flushBroadcastQueueState();
  assert(env.social.getBroadcastQueueStatus().checkpoint.lastError.includes('fixture checkpoint failure'));
  assert.equal(env.social.smartBroadcastQueue.size, 1);
});
test('A price arriving during ownership restore survives the delayed cloud response', async () => {
  const f = fixture(); let release, reading = false;
  const blocked = new Promise(resolve => { release = resolve; });
  const env = socialFixture(f, { supabase: fakeSupabase(async q => {
    if (q.op === 'select' && q.filters.key === 'worker_broadcast_queue') {
      reading = true; await blocked;
      return { data: { value: JSON.stringify({ items: [], savedAt: f.now() }) }, error: null };
    }
    return { data: null, error: null };
  }) });
  await env.social.broadcastRateChanges([update]);
  const restoring = env.social.loadBroadcastQueueState(true);
  for (let i = 0; i < 100 && !reading; i++) await Promise.resolve();
  assert(reading);
  await env.social.broadcastRateChanges([{ ...update, newVal: 9.9 }]);
  release(); await restoring;
  assert.equal(env.social.smartBroadcastQueue.get('USD').newVal, 9.9);
});
test('Recent post recovery uses ISO for Supabase and milliseconds for SQLite', async () => {
  const f = fixture(); let filter;
  const env = socialFixture(f, { supabase: fakeSupabase(q => {
    if (q.table === 'broadcast_log') { filter = q.args.gte; return { data: [{ created_at: new f.Clock().toISOString() }], error: null }; }
    return { data: null, error: null };
  }) });
  await env.social.loadRecentBroadcastTimestamps();
  assert.equal(filter[0], 'created_at'); assert.equal(filter[1], new f.Clock(f.now() - 3600000).toISOString());
  assert.equal(env.social.getBroadcastQueueStatus().recentPostsThisHour, 1);
});
test('Automatic Telegram sleeps in Tripoli and opens once with only recent, newer quotes', async () => {
  const f = fixture();
  const move = value => f.advance(Date.parse(value) - f.now());
  const stamp = value => Date.parse(value);
  const writes = [];
  const db = dbService(f, query => {
    if (query.table === 'parallel_rates' && query.op === 'insert') writes.push(query.args.insert[0][0]);
    return { data: [], error: null };
  });
  f.rates.lastChanged.parallel = { USD: '2026-10-11T21:20:00Z', EUR: '2026-10-11T20:00:00Z' };
  let reads = 0, terms = 0, messages = [];
  const manager = { fetchMessages: async (_channel, limit) => { reads++; assert.equal(limit, 4); return messages; } };
  const source = scraper(f, db, { getOrInitTelegramManager: () => manager }, undefined, undefined, {
    appConfig: f.config, refreshExtractionTerms: async () => { terms++; }
  }, { process: { memoryUsage: () => ({ rss: 0, heapUsed: 0 }) }, setTimeout(fn, ms) { if (ms === 250) queueMicrotask(fn); } });

  move('2026-10-11T20:59:00Z');
  assert.equal(source.getTelegramFetchWindow().active, true, '22:59 Tripoli is still open');
  move('2026-10-11T21:00:00Z');
  assert.equal(await source.fetchAutomaticTelegramRates(), null);
  move('2026-10-12T06:55:00Z');
  assert.equal(await source.fetchAutomaticTelegramRates(), null);
  assert.equal(terms, 0); assert.equal(reads, 0, 'Night returns before config reads or Telegram I/O');
  assert.equal(await source.fetchParallelRatesFromTelegram(), false, 'The manual path still reads Telegram at night');
  assert.equal(reads, 1);

  move('2026-10-12T07:00:00Z');
  messages = [
    { text: 'USD 9.80', date: stamp('2026-10-11T21:20:00Z') },
    { text: 'EUR 10.51', date: stamp('2026-10-11T21:10:00Z') },
    { text: 'EUR 10.60', date: stamp('2026-10-11T20:59:00Z') },
    { text: 'EUR 10.80', date: stamp('2026-10-12T07:01:00Z') }
  ];
  assert.equal(await source.fetchAutomaticTelegramRates(), true);
  assert.equal(reads, 2);
  assert.equal(writes.length, 1);
  assert.equal(f.rates.parallel.EUR, 10.51, 'The opening round can save a newer observation from before midnight');
  assert.equal(f.rates.parallel.USD, 9.7, 'A quote at exactly the saved timestamp cannot replace the saved USD');
  move('2026-10-12T07:06:00Z');
  assert.equal(await source.fetchAutomaticTelegramRates(), null);
  assert.equal(reads, 2, 'Startup and interval cannot repeat the opening round');
  move('2026-10-12T07:10:00Z');
  messages = [{ text: 'EUR 10.56', date: stamp('2026-10-11T21:30:00Z') }];
  assert.equal(await source.fetchAutomaticTelegramRates(), false);
  assert.equal(f.rates.parallel.EUR, 10.51, 'Regular rounds keep the previous midnight cutoff');
  assert.equal(reads, 3);
});

test('Weekly scheduling waits until the complete Friday closes in Tripoli', async () => {
  const f = fixture(), scheduled = [], waits = []; let attempts = 0, openings = 0;
  const cron = f.load('server/schedulers/cron.scheduler.ts', {
    'node-cron': { schedule: (expression, work, options) => { scheduled.push({ expression, work, options }); return { stop() {}, destroy() {} }; } },
    '../services/reporting.service': { broadcastWeeklyReport: async () => { if (++attempts < 3) throw Error('Web temporarily unavailable'); } },
    '../utils/helpers': { delay: async ms => waits.push(ms) },
    '../services/maintenance.service': { cleanupLocalDatabase() {} },
    '../services/scraper.service': { fetchAutomaticTelegramRates: async () => { openings++; } },
    // Job registry only records status; mock it so the fixture does not drag
    // the whole tasks/ingestion/db import chain into this scheduling test.
    './tasks.scheduler': { registerKnownJobs() {}, runJobSafely: async (_id, _label, work) => { try { return await work(); } catch { return null; } } }
  });
  cron.initCronSchedulers(); cron.initCronSchedulers();
  assert.equal(scheduled.length, 3); assert.equal(scheduled[0].expression, '0 0 * * 6');
  assert.equal(scheduled[2].expression, '0 9 * * *');
  assert.equal(scheduled[2].options.timezone, 'Africa/Tripoli');
  await scheduled[2].work(); assert.equal(openings, 1);
  assert.equal(scheduled[0].options.timezone, 'Africa/Tripoli');
  await scheduled[0].work(); assert.equal(attempts, 3); assert.deepEqual(waits, [15000, 30000]);
  cron.stopCronSchedulers(); await scheduled[0].work(); assert.equal(attempts, 3, 'Shutdown prevents preparation retries');
});
test('Weekly report requests one canonical Web image/caption and keeps failures out of the queue', async () => {
  const f = fixture(); let queued = 0, saved = [], fail = false, request;
  f.config.telegramAutoPost = false; f.config.facebookAutoPost = false;
  const report = f.load('server/services/reporting.service.ts', {
    '../state': { rates: f.rates }, '../config': { appConfig: f.config }, '../utils/helpers': f.helper,
    '../db': { supabaseKey: 'fixture', supabase: fakeSupabase(() => ({ data: [], error: null })) },
    './social.service': { queueWeeklyReport: async (...args) => { queued++; saved = args; } }
  }, { process: { env: { WEB_SERVER_URL: 'https://web.fixture', WORKER_INTERNAL_SECRET: 'fixture-secret' } },
    fetch: async (url, options) => { request = { url, options }; return { ok: !fail, status: fail ? 503 : 200,
      json: async () => fail ? { success: false } : { success: true, week: '2026-10-28', caption: '📊 حصاد', imageBase64: 'data:image/png;base64,aVBORw==' } }; }
  });
  await report.broadcastWeeklyReport();
  assert.equal(queued, 1); assert.deepEqual(saved, ['📊 حصاد', '2026-10-28', 'data:image/png;base64,aVBORw==']);
  assert.equal(request.url, 'https://web.fixture/api/internal/weekly-harvest');
  assert.equal(request.options.headers['User-Agent'], 'Dollar-Price-Worker/1.0');
  assert.equal(request.options.headers['X-Worker-Secret'], 'fixture-secret');
  await report.broadcastWeeklyReport(true); assert.equal(queued, 1, 'A test reads the same canonical report without sending or queuing');
  fail = true; await assert.rejects(report.broadcastWeeklyReport()); assert.equal(queued, 1);
});
test('Weekly platform progress survives restart and never replays the successful target', async () => {
  const f = fixture(), env = socialFixture(f);
  await env.social.queueWeeklyReport('Weekly fixture https://tinyurl.com/2j7667u2', '2026-10-09', weeklyPng);
  assert.equal(env.counts.telegram, 1); assert.equal(env.social.getBroadcastQueueStatus().weekly.delivered.telegram, true);
  const restored = env.restore(); await restored.loadBroadcastQueueState();
  env.failFB(false); f.advance(1200000);
  assert.equal(await restored.processWeeklyBroadcastQueue(), true);
  assert.equal(env.counts.telegram, 1); assert.equal(restored.getBroadcastQueueStatus().weekly.delivered.facebook, true);
});
test('Weekly image and caption use the durable per-platform queue without replaying successful uploads', async () => {
  const f = fixture(); let telegramFile, facebookPhoto;
  const env = socialFixture(f, { onTelegramFile: (...args) => { telegramFile = args; }, onFacebookPhoto: form => { facebookPhoto = form; } });
  const image = Buffer.alloc(256); Buffer.from([137,80,78,71,13,10,26,10]).copy(image);
  const base64 = `data:image/png;base64,${image.toString('base64')}`;
  assert.equal(await env.social.queueWeeklyReport('📊 أسبوع ثابت https://web.fixture/report', '2026-10-09', base64), false);
  assert.equal(telegramFile[0], 'fixture'); assert(telegramFile[1] instanceof Buffer); assert.equal(telegramFile[2].parseMode, 'html');
  assert(facebookPhoto, 'Both platforms are attempted immediately, without a Facebook market slot');
  assert.equal(telegramFile[2].caption, '📊 أسبوع ثابت');
  assert.equal(facebookPhoto.get('caption'), '📊 أسبوع ثابت');
  assert(!facebookPhoto.get('alt_text_custom').includes('https'));
  assert.equal((await facebookPhoto.get('source').arrayBuffer()).byteLength, 256);
  env.failFB(false); f.advance(600000);
  assert.equal(await env.social.processWeeklyBroadcastQueue(), true);
  assert.equal(env.counts.telegram, 1); assert.equal(env.counts.facebook, 2);
});

test('Weekly images send at 00:00 Tripoli despite price switches, quiet hours, cooldown and hourly limits', async () => {
  const f = fixture(); f.advance(Date.parse('2026-10-09T21:59:00Z') - f.now());
  Object.assign(f.config, { telegramAutoPost: false, facebookAutoPost: false, quietHoursEnabled: true, quietHoursStart: '00:00', quietHoursEnd: '08:30', hourlyPostLimit: 1 });
  let comments = 0;
  const env = socialFixture(f, { onComment: () => comments++, dbService: { ensureWebRatesReady: async () => { throw Error('Weekly image must not wait for live-price synchronization'); } },
    supabase: fakeSupabase(q => q.table === 'broadcast_log' ? { data: [{ created_at: new f.Clock().toISOString() }], error: null } : { data: null, error: null }) });
  env.failFB(false);
  assert.equal(await env.social.queueWeeklyReport('أسبوع السوق\nتيليجرام: https://t.me/example\nhttps://example.test', '2026-10-09', weeklyPng), false);
  assert.deepEqual(env.counts, { telegram: 0, facebook: 0 }, 'No early sending');
  env.social.resetBroadcastCooldown();
  assert.equal(env.social.getBroadcastQueueStatus().recentPostsThisHour, 1);
  f.advance(60000);
  assert.equal(await env.social.processWeeklyBroadcastQueue(), true);
  assert.deepEqual(env.counts, { telegram: 1, facebook: 1 }); assert.equal(comments, 0, 'Weekly editions add no automatic link comment');
  assert.equal(env.social.getBroadcastQueueStatus().recentPostsThisHour, 1, 'Weekly delivery does not add to the in-memory price quota');
  assert.equal(await env.social.queueWeeklyReport('Repeated same edition', '2026-10-09', weeklyPng), false);
  assert.deepEqual(env.counts, { telegram: 1, facebook: 1 }, 'Repeated cron cannot duplicate the completed edition');
});

test('Weekly bypass retains image validation, ownership, retry budget and expiry', async () => {
  const f = fixture(), env = socialFixture(f);
  await assert.rejects(env.social.queueWeeklyReport('No image', '2026-10-09'));
  await env.social.queueWeeklyReport('Expired edition', '2026-10-02', weeklyPng);
  assert.deepEqual(env.counts, { telegram: 0, facebook: 0 });
  env.failTG(true);
  await env.social.queueWeeklyReport('Current edition', '2026-10-09', weeklyPng);
  for(let attempt=0;attempt<6;attempt++){f.advance(600000);await env.social.processWeeklyBroadcastQueue();}
  assert.deepEqual(env.counts, { telegram: 4, facebook: 4 }, 'Stop after initial attempt and three retries');
  const unowned = socialFixture(f, { lease: { ensureAccountLease: async () => false, ownsAccountLease: () => false, getAccountLeaseGeneration: () => 1 } });
  await assert.rejects(unowned.social.queueWeeklyReport('No ownership', '2026-10-09', weeklyPng));
  assert.deepEqual(unowned.counts, { telegram: 0, facebook: 0 });
  env.social.stopSocialPublishing();
  await assert.rejects(env.social.queueWeeklyReport('Stopped', '2026-10-16', weeklyPng));
});
test('Facebook schedule defaults and validation survive full config reloads', async () => {
  const f = fixture(), config = f.load('server/config.ts', { '../telegramClient': {}, './db': { db: noopDb, supabase: null, supabaseKey: '' } });
  for (const value of [undefined, ['99:00', '18:00', '22:00'], ['14:00', '14:00', '22:00'], ['14:00', '14:30', '22:00']]) {
    config.updateAppConfig({ terms: [], facebookPostTimes: value });
    assert.deepEqual(Array.from(config.appConfig.facebookPostTimes), ['14:00', '18:00', '22:00']);
  }
  config.updateAppConfig({ terms: [], facebookPostTimes: ['21:00', '13:00', '17:00'] });
  assert.deepEqual(Array.from(config.appConfig.facebookPostTimes), ['13:00', '17:00', '21:00']);
  assert(!f.helper.facebookPostText('سعر الدولار 10.24\n🌐 https://tinyurl.com/2j7667u2\nhttps://t.me/example').includes('http'));
});

test('Facebook comment failure never repeats the successful post; Telegram payload stays intact', async () => {
  const f = fixture(), posts = [], comments = [], telegram = [];
  const env = socialFixture(f, { failComment: true, onFacebook: value => posts.push(value), onComment: value => comments.push(value), onTelegram: (_channel, text) => telegram.push(text) });
  env.failFB(false);
  await env.social.broadcastToSocialMedia('دولار كاش 10.24\nhttps://tinyurl.com/2j7667u2', false, 'all', true);
  assert.equal(posts.length, 1); assert.equal(comments.length, 1);
  assert(!posts[0].link && !posts[0].message.includes('http'));
  assert(comments[0].message.includes('https://tinyurl.com/2j7667u2'));
  assert(telegram[0].includes('https://dollar-price-qp14.onrender.com/?r='));
  assert(f.logger.getRecentLogs().some(log => log.category === 'نشر فيسبوك' && log.level === 'warn'));
});

function scheduledFixture(f, options = {}) {
  let writesFail = false, reads = 0;
  const env = socialFixture(f, { ...options, requestCard: async () => {
    reads++;
    if (options.cardError) throw new Error('Fixture render unavailable');
    if (f.now() - Date.parse(f.rates.lastUpdated) > 12 * 3600000) throw new Error('Fixture missing fresh data');
    return { empty: !!options.empty, revision: JSON.stringify(f.rates.parallel), caption: 'تحديث السوق\nدولار كاش: ' + f.rates.parallel.USD, image: Buffer.from('fixture PNG') };
  }, supabase: fakeSupabase(q => {
    if (q.table === 'server_config') return { data: null, error: writesFail && q.op === 'upsert' ? { message: 'Fixture checkpoint unavailable' } : null };
    if (q.table === 'parallel_rates') { reads++; return { data: [{ rates: { ...f.rates.parallel }, recorded_at: f.rates.lastUpdated }], error: null }; }
    return { data: [], error: null };
  }) });
  env.failFB(false);
  return { ...env, reads: () => reads, failCheckpoint: value => { writesFail = value; } };
}

test('Facebook uses only fixed Tripoli slots, skips unchanged prices, and does not touch Telegram cooldown', async () => {
  const f = fixture(), env = scheduledFixture(f);
  assert.equal(await env.social.processFacebookSchedule(), false); assert.equal(env.reads(), 0);
  f.advance(2 * 3600000);
  assert.equal(await env.social.processFacebookSchedule(), true);
  assert.equal(env.counts.facebook, 1); assert.equal(env.counts.telegram, 0);
  assert.equal(env.social.lastSocialBroadcastTime, 0);
  assert.equal(await env.social.processFacebookSchedule(), false); assert.equal(env.reads(), 1);
  const restored = env.restore();
  assert.equal(await restored.processFacebookSchedule(), false); assert.equal(env.counts.facebook, 1);
  f.advance(4 * 3600000);
  assert.equal(await restored.processFacebookSchedule(), false);
  assert.equal(restored.getBroadcastQueueStatus().facebookSchedule.slots['18:00'], 'skipped');
  f.rates.parallel.USD = 9.8; f.rates.lastUpdated = new f.Clock().toISOString();
  f.config.quietHoursEnabled = true; f.config.quietHoursStart = '21:00'; f.config.quietHoursEnd = '08:00';
  f.advance(4 * 3600000);
  assert.equal(await restored.processFacebookSchedule(), true, '22:00 Facebook slot is independent of Telegram quiet hours');
  assert.equal(env.counts.facebook, 2); assert.equal(env.counts.telegram, 0);
});

test('Facebook scheduled publication uploads PNG and a link-free caption; links remain in first comment', async () => {
  const f = fixture(), photos = [], comments = [];
  const env = scheduledFixture(f, { onFacebookPhoto: form => photos.push(form), onComment: c => comments.push(c), failComment: true });
  f.advance(2 * 3600000);
  assert.equal(await env.social.processFacebookSchedule(), true);
  assert.equal(photos.length, 1); assert.equal(comments.length, 1);
  assert.equal(photos[0].get('source').type, 'image/png');
  assert(photos[0].get('caption').includes('دولار كاش'));
  assert(!photos[0].get('caption').includes('http'));
  assert(!photos[0].get('caption').includes('مقارنة بآخر نشرة'));
  assert(comments[0].message.includes('https://tinyurl.com/'));
  assert.equal(env.counts.telegram, 0);
  assert.equal(await env.restore().processFacebookSchedule(), false, 'Comment failure never duplicates the image');
});

test('Photos retain their slots and a separate Reel runs at 20:00 only once, including after restart', async () => {
  const settle = async social => {
    for (let i = 0; i < 25 && social.getFacebookReelStatus().busy; i++) await new Promise(resolve => setImmediate(resolve));
    assert.equal(social.getFacebookReelStatus().busy, false);
  };
  for (const ambiguous of [false, true]) {
    const f = fixture(), revision = 'a'.repeat(64);
    let sends = 0;
    const env = scheduledFixture(f, { reel: {
      prepareScheduledReel: async (_date, admit) => {
        admit(revision);
        return { video: Buffer.from('video fixture'), revision, caption: 'أسعار اليوم', credit: 'Music: Clean Soul' };
      },
      publishScheduledReel: async (_video, _page, _token, caption, canPublish, markPublishing) => {
        assert(caption.includes('Music: Clean Soul'));
        assert.equal(canPublish(), true);
        markPublishing();
        sends++;
        if (ambiguous) throw Error('Finish timed out');
        return { id: '123' };
      }
    } });
    f.advance(2 * 3600000);
    assert.equal(env.social.startFacebookReel(false), false);
    assert.equal(await env.social.processFacebookSchedule(), true);
    assert.equal(env.counts.facebook, 1);
    f.advance(6 * 3600000);
    assert.equal(env.social.startFacebookReel(false), true);
    assert.equal(env.social.startFacebookReel(true), false, 'Only one concurrent renderer');
    await settle(env.social);
    assert.equal(env.social.getFacebookReelStatus().delivery, ambiguous ? 'uncertain' : 'posted');
    assert.equal(env.counts.facebook, 1, 'Reel activity does not post photos');
    assert.equal(env.social.getBroadcastQueueStatus().facebookSchedule.slots['14:00'], 'posted');
    const restored = env.restore();
    if (restored.startFacebookReel(true)) await settle(restored);
    assert.equal(sends, 1, 'A restart cannot repeat identical prices or an uncertain upload');
    f.advance(2 * 3600000);
    f.rates.parallel.USD = 9.8;
    f.rates.lastUpdated = new f.Clock().toISOString();
    assert.equal(await restored.processFacebookSchedule(), true, 'The later photo slot is unaffected');
    assert.equal(env.counts.facebook, 2);
  }
});

test('Manual Reel can publish outside its window even when automatic Reels and automatic photos are off', async () => {
  const f = fixture(), revision = 'b'.repeat(64);
  let renders = 0, sends = 0;
  const env = scheduledFixture(f, { reelsEnabled: false, reel: {
    prepareScheduledReel: async (_date, admit) => { renders++; admit(revision); return { video: Buffer.from('video'), revision, caption: 'أسعار اليوم' }; },
    publishScheduledReel: async (_video, _page, _token, _caption, canPublish, markPublishing) => {
      assert(canPublish()); markPublishing(); sends++; return { id: '123' };
    }
  } });
  f.advance(8 * 3600000);
  assert.equal(env.social.startFacebookReel(false), false);
  assert.equal(renders, 0);
  f.config.facebookAutoPost = false;
  f.advance(3600000);
  assert.equal(env.social.startFacebookReelPreview(), true);
  assert.equal(env.social.startFacebookReel(true), false, 'Preview shares the publication renderer lock');
  for (let i = 0; i < 25 && env.social.getFacebookReelStatus().busy; i++) await new Promise(resolve => setImmediate(resolve));
  assert.match(env.social.getFacebookReelStatus().message, /نجح اختبار توليد/);
  assert.equal(env.social.getFacebookReelStatus().delivery, null);
  assert.equal(sends, 0);
  assert.equal(env.social.startFacebookReelPreview(), false, 'Preview has a bounded cooldown');
  assert.equal(env.social.startFacebookReel(true), true);
  for (let i = 0; i < 25 && env.social.getFacebookReelStatus().busy; i++) await new Promise(resolve => setImmediate(resolve));
  assert.equal(env.social.getFacebookReelStatus().delivery, 'posted');
  assert.equal(sends, 1);
  assert.equal(renders, 2);
  assert.equal(env.counts.facebook, 0);
});

test('Friday waits after 16:00 for fresh prices, then posts once even across restart', async () => {
  const f = fixture();
  f.advance(4 * 86400000 + 4 * 3600000 - 60000); // Friday 15:59 in Tripoli.
  f.rates.lastUpdated = new f.Clock().toISOString();
  let webReads = 0;
  const options = { empty: true, dbService: { ensureWebRatesReady: async () => { webReads++; return true; }, getWebRatesSyncError: () => 'Fixture failure' } };
  const env = scheduledFixture(f, options);
  assert.deepEqual(Array.from(env.social.getBroadcastQueueStatus().facebookSchedule.times), ['16:00']);
  assert.equal(await env.social.processFacebookSchedule(), false);
  assert.equal(env.reads(), 0, 'Friday ignores configured slots before 16:00');
  f.advance(60000);
  assert.equal(await env.social.processFacebookSchedule(), false);
  f.advance(2 * 3600000);
  assert.equal(await env.social.processFacebookSchedule(), false);
  assert.equal(webReads, 0, 'Waiting on absent prices never polls Web or the database');
  options.empty = false;
  f.rates.parallel.USD = 9.8; f.rates.lastUpdated = new f.Clock().toISOString();
  const attempts = await Promise.all(Array.from({ length: 8 }, () => env.social.processFacebookSchedule()));
  assert.equal(attempts.filter(Boolean).length, 1, 'Concurrent calls publish the first eligible update exactly once');
  assert.equal(env.counts.facebook, 1); assert.equal(env.counts.telegram, 0);
  const restored = env.restore();
  f.advance(4 * 3600000); f.rates.parallel.USD = 9.9;
  assert.equal(await restored.processFacebookSchedule(), false);
  assert.equal(env.counts.facebook, 1, 'Later Friday prices cannot produce a second post');
});

test('Friday can publish at 16:00 and counts older Friday slots toward its one-post limit', async () => {
  for (const previous of [undefined, 'posted', 'sending', 'uncertain', 'skipped']) {
    const f = fixture(); f.advance(4 * 86400000 + 4 * 3600000);
    f.rates.lastUpdated = new f.Clock().toISOString();
    const env = scheduledFixture(f);
    if (previous) env.checkpoints.set('worker_broadcast_queue', JSON.stringify({
      items: [], facebookSchedule: { date: '2026-10-16', slots: { [previous === 'skipped' ? '16:00' : '14:00']: previous }, revision: '', lastError: '' }
    }));
    const allowed = !previous || previous === 'skipped';
    assert.equal(await env.social.processFacebookSchedule(), allowed, `${previous || 'No'} previous slot`);
    assert.equal(env.counts.facebook, allowed ? 1 : 0);
  }
});

test('Friday ambiguous uploads are not retried and preparation cannot run into Saturday', async () => {
  const f = fixture(); f.advance(4 * 86400000 + 4 * 3600000);
  f.rates.lastUpdated = new f.Clock().toISOString();
  const env = scheduledFixture(f); env.failFB(true);
  assert.equal(await env.social.processFacebookSchedule(), false);
  assert.equal(env.counts.facebook, 1);
  f.advance(2 * 3600000); env.failFB(false);
  assert.equal(await env.restore().processFacebookSchedule(), false);
  assert.equal(env.counts.facebook, 1);

  const midnight = fixture(); midnight.advance(4 * 86400000 + 12 * 3600000 - 60000);
  midnight.rates.lastUpdated = new midnight.Clock().toISOString();
  const late = scheduledFixture(midnight, { dbService: {
    ensureWebRatesReady: async () => { midnight.advance(60000); return true; }, getWebRatesSyncError: () => 'Fixture failure'
  } });
  assert.equal(await late.social.processFacebookSchedule(), false);
  assert.equal(late.counts.facebook, 0, 'No Friday catch-up after Tripoli midnight');
});

test('Delayed weekly Facebook reports wait through Friday without blocking Telegram', async () => {
  const f = fixture(); f.advance(4 * 86400000 + 4 * 3600000);
  const env = socialFixture(f); env.failFB(false);
  await env.social.queueWeeklyReport('Delayed weekly report', '2026-10-10', weeklyPng);
  assert.equal(env.counts.facebook, 0, 'Friday is reserved for one fresh market post');
  assert.equal(env.counts.telegram, 1);
  f.advance(8 * 3600000);
  await env.social.processWeeklyBroadcastQueue();
  assert.equal(env.counts.facebook, 1, 'The pending report retains its existing retry and expiry policy on Saturday');
  assert.equal(env.counts.telegram, 1);
});

test('Facebook empty or failed card never falls back to stale text or sends Telegram', async () => {
  for (const options of [{ empty: true }, { cardError: true }]) {
    const f = fixture(), env = scheduledFixture(f, options); f.advance(2 * 3600000);
    assert.equal(await env.social.processFacebookSchedule(), false);
    assert.equal(env.counts.facebook, 0); assert.equal(env.counts.telegram, 0);
    if (options.empty) assert.equal(env.social.getBroadcastQueueStatus().facebookSchedule.slots['14:00'], 'skipped');
  }
});

test('Facebook card renders locally with valid PNG, dates, precision and bounded dimensions', async () => {
  await require('./facebook-card-layout.cjs').main();
});

test('Automatic price changes still reach Telegram but never immediately publish on Facebook', async () => {
  const f = fixture(), env = socialFixture(f); env.failFB(false);
  await env.social.broadcastRateChanges([update]);
  await env.social.processSmartBroadcastQueue();
  assert.equal(env.counts.telegram, 1); assert.equal(env.counts.facebook, 0);
  assert.equal(env.social.smartBroadcastQueue.size, 0);
});

test('Facebook schedule rejects stale data, Web failure and failed cloud checkpoint before sending', async () => {
  for (const failure of ['stale', 'web', 'checkpoint']) {
    const f = fixture(), env = scheduledFixture(f); f.advance(2 * 3600000);
    if (failure === 'stale') f.rates.lastUpdated = new f.Clock(f.now() - 13 * 3600000).toISOString();
    if (failure === 'web') env.webReady(false);
    if (failure === 'checkpoint') env.failCheckpoint(true);
    assert.equal(await env.social.processFacebookSchedule(), false); assert.equal(env.counts.facebook, 0);
    assert(env.social.getBroadcastQueueStatus().facebookSchedule.lastError);
  }
});

test('Facebook never catches up missed slots or blindly retries an ambiguous publication after restart', async () => {
  const f = fixture(), env = scheduledFixture(f); f.advance(2 * 3600000 + 31 * 60000);
  assert.equal(await env.social.processFacebookSchedule(), false); assert.equal(env.reads(), 0);
  f.advance(209 * 60000); env.failFB(true);
  assert.equal(await env.social.processFacebookSchedule(), false);
  assert.equal(env.counts.facebook, 1, 'Scheduled delivery has one provider attempt');
  assert.equal(env.social.getBroadcastQueueStatus().facebookSchedule.slots['18:00'], 'uncertain');
  env.failFB(false); const restored = env.restore(); f.advance(5 * 60000);
  assert.equal(await restored.processFacebookSchedule(), false); assert.equal(env.counts.facebook, 1);
});

test('Official Facebook morning bulletin respects Sunday-Thursday; Telegram keeps its existing policy', async () => {
  const f = fixture(), env = socialFixture(f); env.failFB(false);
  f.advance(4 * 86400000 - 2 * 3600000);
  assert.equal(await env.social.broadcastOfficialRates(), true);
  assert.equal(env.counts.telegram, 1); assert.equal(env.counts.facebook, 0);
});

test('Weekly image is cleared only after both deliveries and unchanged checkpoints are not rewritten', async () => {
  const f = fixture(); let cloudWrites = 0;
  const env = socialFixture(f, { supabase: fakeSupabase(q => {
    if (q.table === 'server_config' && q.op === 'upsert') { cloudWrites++; return { error: null }; }
    if (q.table === 'server_config') return { data: null, error: { code: 'PGRST116' } };
    return { data: [], error: null };
  }) });
  let localWrites = 0;
  const originalSet = env.checkpoints.set.bind(env.checkpoints);
  env.checkpoints.set = (key, value) => { localWrites++; return originalSet(key, value); };
  const savedWeekly = () => JSON.parse(env.checkpoints.get('worker_broadcast_queue')).weekly;

  // Facebook fails first: the image must stay for the bounded retry/restart.
  assert.equal(await env.social.queueWeeklyReport('Weekly fixture', '2026-10-09', weeklyPng), false);
  assert.equal(savedWeekly().imageBase64, weeklyPng);
  assert.equal(savedWeekly().delivered.telegram, true);
  const withImageBytes = env.checkpoints.get('worker_broadcast_queue').length;
  const writesAfterFailure = { localWrites, cloudWrites };
  await env.social.flushBroadcastQueueState();
  await env.social.flushBroadcastQueueState();
  assert.equal(await env.social.processWeeklyBroadcastQueue(), false);
  assert.deepEqual({ localWrites, cloudWrites }, writesAfterFailure,
    'Unchanged queue state rewrites neither SQLite nor the cloud checkpoint');

  env.failFB(false); f.advance(600000);
  assert.equal(await env.social.processWeeklyBroadcastQueue(), true);
  assert.equal(savedWeekly().imageBase64, undefined, 'Confirmed delivery drops the harvest image');
  assert.deepEqual(savedWeekly().delivered, { telegram: true, facebook: true });
  assert.ok(env.checkpoints.get('worker_broadcast_queue').length < withImageBytes);
  assert.deepEqual({ localWrites, cloudWrites }, { localWrites: 4, cloudWrites: 4 },
    'One local + one cloud write per actual state change in this scenario');

  await env.social.flushBroadcastQueueState();
  assert.equal(await env.social.processWeeklyBroadcastQueue(), false);
  assert.equal(await env.social.queueWeeklyReport('Weekly fixture', '2026-10-09', weeklyPng), false);
  assert.deepEqual({ localWrites, cloudWrites }, { localWrites: 4, cloudWrites: 4 });
  assert.deepEqual(env.counts, { telegram: 1, facebook: 2 }, 'Completed edition is never resent');
});

test('Broadcast state is recorded with one batched Supabase upsert', async () => {
  const f = fixture(); const upserts = [];
  const env = socialFixture(f, { supabase: fakeSupabase(q => {
    if (q.table === 'broadcast_state' && q.op === 'upsert') { upserts.push(q.args.upsert[0]); return { error: null }; }
    if (q.table === 'server_config') return { data: null, error: { code: 'PGRST116' } };
    return { data: [], error: null };
  }) });
  assert.equal(await env.social.executeBroadcast(
    [update, { id: 'EUR', name: 'Euro', flag: 'eu', oldVal: 10.5, newVal: 10.6 }],
    false, 'telegram', true, true), true);
  assert.equal(upserts.length, 1, 'One upsert for the whole broadcast, not one per currency');
  assert.deepEqual(Array.from(upserts[0], row => [row.term_id, row.last_price]), [['USD', 9.8], ['EUR', 10.6]]);
  assert.ok(upserts[0].every(row => row.last_broadcast_time === f.now()));
});

test('Saved WhatsApp session check is cached and invalidated by backup/restore', async () => {
  const f = fixture(), path = require('node:path');
  const files = { 'creds.json': '{"registered":true}' };
  let rowValue = JSON.stringify({ 'creds.json': '{"registered":true}' }), reads = 0;
  const wa = f.load('server/services/whatsapp.service.ts', {
    './accountLease.service': { ensureAccountLease: async () => true, ownsAccountLease: () => true },
    '@whiskeysockets/baileys': {}, qrcode: {}, pino: () => ({}),
    fs: { existsSync: name => path.basename(name) === 'whatsapp_auth' || Object.hasOwn(files, path.basename(name)),
      readdirSync: () => Object.keys(files), statSync: () => ({ isFile: () => true }),
      readFileSync: name => files[path.basename(name)],
      writeFileSync: (name, value) => { files[path.basename(name)] = value; }, mkdirSync() {} },
    '../db': { db: { prepare: () => ({ get: () => { reads++; return { value: rowValue }; }, run() {}, all: () => [] }),
        transaction: fn => fn },
      supabaseKey: 'fixture', supabase: fakeSupabase(() => ({ data: { value: '{}' }, error: null })) },
    '../config': { appConfig: f.config }, './scraper.service': {}, './db.service': { logErrorArabic: async () => {} }
  });
  assert.equal(wa.hasSavedSession(), true);
  assert.equal(wa.hasSavedSession(), true);
  assert.equal(reads, 1, 'Repeated polls reuse the cached result instead of parsing the bundle');
  files['creds.json'] = '{"registered":false}'; rowValue = '{}';
  assert.equal(wa.hasSavedSession(), true, 'Cache holds until an explicit invalidation point');
  await wa.backupAuthToStorage();
  assert.equal(wa.hasSavedSession(), false, 'Backup invalidates the cache');
  assert.equal(reads, 2);
  assert.equal(await wa.restoreAuthFromStorage(), false);
  assert.equal(wa.hasSavedSession(), false, 'Restore invalidates the cache');
  assert.equal(reads, 4, 'Restore itself reads once, then the invalidated check reads again');
});

test('Extraction-rule refresh skips SQLite writes while the rules fingerprint is unchanged', async () => {
  const f = fixture(); const writes = [];
  const db = { prepare: sql => ({ get: () => undefined, all: () => [], run: () => { writes.push(sql); } }),
    transaction: fn => items => fn(items) };
  let terms;
  const config = f.load('server/config.ts', {
    '../telegramClient': {}, './db': { db, supabaseKey: 'fixture', supabase: fakeSupabase(q => {
      assert.equal(q.table, 'app_config'); assert.equal(q.op, 'select');
      return { data: { config: { terms: structuredClone(terms), channels: ['fixture'] } }, error: null };
    }) }
  });
  terms = structuredClone(config.appConfig.terms);
  const configWrites = () => writes.filter(sql => sql.includes('INSERT INTO server_config')).length;
  writes.length = 0;
  await config.refreshExtractionTerms();
  assert.equal(configWrites(), 1, 'First refresh persists the rules');
  writes.length = 0; f.advance(5 * 60000);
  await config.refreshExtractionTerms();
  assert.equal(writes.length, 0, 'Unchanged rules: no app_config rewrite and no currency_terms sync');
  terms[0].max += 1; f.advance(5 * 60000);
  await config.refreshExtractionTerms();
  assert.equal(configWrites(), 1, 'Changed rules persist again');
  assert.equal(config.appConfig.terms[0].max, terms[0].max);
  writes.length = 0; f.advance(5 * 60000);
  await config.refreshExtractionTerms();
  assert.equal(writes.length, 0);
});

test('Last successful fetch time persists to Supabase at most once per five minutes', async () => {
  const f = fixture(); const writes = [];
  const source = scraper(f, {}, {}, undefined, { db: noopDb, supabase: fakeSupabase(q => {
    if (q.op === 'upsert') writes.push(q.args.upsert[0]);
    return { error: null };
  }) });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  source.setLastSuccessfulFetchTime(f.now()); await tick();
  assert.equal(writes.length, 1);
  f.advance(60000); source.setLastSuccessfulFetchTime(f.now()); await tick();
  assert.equal(source.lastSuccessfulFetchTime, f.now(), 'In-memory value stays exact');
  assert.equal(writes.length, 1, 'Cloud write throttled inside five minutes');
  f.advance(4 * 60000); source.setLastSuccessfulFetchTime(f.now()); await tick();
  assert.equal(writes.length, 2);
  assert.equal(writes[1].value, String(f.now()));
  f.advance(60000); source.setLastSuccessfulFetchTime(f.now()); await tick();
  assert.equal(writes.length, 2);
});

test('Login attempts and admin sessions are capped and swept when expired', async () => {
  const f = fixture();
  const auth = f.load('server/middleware/auth.ts', {
    express: require('express'), '../config': { appConfig: f.config }
  });
  const now = f.now();
  auth.loginAttempts.set('expired', { attempts: 2, firstAttemptAt: now - 16 * 60000, lockedUntil: 0 });
  auth.loginAttempts.set('locked', { attempts: 5, firstAttemptAt: now - 16 * 60000, lockedUntil: now + 60000 });
  auth.loginAttempts.set('recent', { attempts: 1, firstAttemptAt: now, lockedUntil: 0 });
  auth.pruneExpiredAuthState(now);
  assert.equal(auth.loginAttempts.has('expired'), false);
  assert.equal(auth.loginAttempts.has('locked'), true, 'Active lockouts survive the sweep');
  assert.equal(auth.loginAttempts.has('recent'), true);
  auth.loginAttempts.clear();
  for (let i = 0; i <= auth.MAX_LOGIN_ATTEMPT_ENTRIES; i++) auth.recordFailedLogin('10.0.0.' + i);
  assert.equal(auth.loginAttempts.size, auth.MAX_LOGIN_ATTEMPT_ENTRIES);
  assert.equal(auth.loginAttempts.has('10.0.0.0'), false, 'Oldest record evicted at the cap');
  assert.equal(auth.loginAttempts.has('10.0.0.' + auth.MAX_LOGIN_ATTEMPT_ENTRIES), true);
  auth.loginAttempts.clear();
  for (let i = 0; i <= auth.MAX_ACTIVE_SESSIONS; i++) auth.createAdminSession('127.0.0.1', 'fixture');
  assert.equal(auth.activeSessions.size, auth.MAX_ACTIVE_SESSIONS);
  const [token, session] = auth.activeSessions.entries().next().value;
  session.expiresAt = now - 1;
  auth.pruneExpiredAuthState(now);
  assert.equal(auth.activeSessions.has(token), false, 'Expired admin sessions are swept');
});

test('Dashboard HTML revalidates with ETag and polls stats every ten seconds', async () => {
  const f = fixture();
  const view = f.load('server/views/dashboard.html.ts');
  const html = view.renderDashboardHtml({});
  assert.ok(html.includes('let pollInterval = 10000'));
  assert.ok(html.includes("document.addEventListener('visibilitychange'"));
  assert.ok(html.includes('stopPolling();'), 'Polling still stops while the page is hidden');

  const express = require('express');
  const router = f.load('server/routes/dashboard.routes.ts', {
    express, '../state': { rates: f.rates },
    '../config': { appConfig: f.config, saveConfigToSupabase: async () => true, loadConfigFromSupabase: async () => {} },
    '../db': { db: noopDb },
    '../utils/version': { serverStartTime: new f.Clock(f.now() - 60000), getAppBuildSignature: () => 'fixture-build' },
    '../schedulers/tasks.scheduler': { getWorkerJobsStatus: () => [], runJobSafely: async () => {} },
    '../services/scraper.service': { fetchOfficialRates: async () => false, fetchParallelRatesFromTelegram: async () => false,
      isCblFetchEnabled: true, setCblFetchEnabled() {}, isTelegramFetchEnabled: true, setTelegramFetchEnabled() {},
      isWhatsAppFetchEnabled: true, setWhatsAppFetchEnabled() {}, sourceHealth: {} },
    '../services/db.service': { cleanupOldData: async () => ({}), commitParallelRates: async () => [], pipelineStatus: {},
      getRejectedRates: () => [], getRecentPersistedErrors: () => [] },
    '../services/maintenance.service': { cleanupUserLogs() {}, monitorMemory() {},
      getMemoryHealth: () => ({ heapUsedMb: 10, heapTotalMb: 20, rssMb: 30, pressure: 'normal' }) },
    '../services/ai.service': { extractRatesWithAI: async () => [] },
    '../services/social.service': { broadcastToSocialMedia: async () => {}, telegramBroadcastStatus: {}, facebookBroadcastStatus: {},
      broadcastRateChanges: async () => {}, broadcastOfficialRates: async () => true, getBroadcastDisplayRank: () => 0,
      getBroadcastQueueStatus: () => ({ queueSize: 0, items: [], cooldownRemainingSeconds: 42 }),
      getFacebookReelStatus: () => ({ enabled: false }), startFacebookReel: () => false, startFacebookReelPreview: () => false,
      flushBroadcastQueueImmediately: async () => ({ success: true }), clearBroadcastQueue: () => ({}),
      resetBroadcastCooldown: () => ({}), removeQueueItem: () => false, getBroadcastQueuePreview: () => ({}),
      isQuietHoursActive: () => ({ isActive: false }) },
    '../../telegramClient': { activeClient: null, initializeTelegram: async () => null, disconnectTelegram: async () => {} },
    '../services/whatsapp.service': { whatsappManager: { getStatus: () => ({ status: 'disconnected', hasSavedSession: false }) },
      isAutomaticWhatsAppSource: () => false },
    '../services/facebook-card.service': { requestFacebookMarketCard: async () => ({ empty: true }) },
    '../services/telegramSession.service': { getTelegramCredentials: () => ({ apiId: '', apiHash: '' }), saveTelegramSession: async () => {} },
    '../services/telegramAuth.service': { sendTelegramLoginCode: async () => {}, verifyTelegramLoginCode: async () => {},
      verifyTelegram2FAPassword: async () => {} },
    '../utils/logger': { addLog() {}, getRecentLogs: () => [], clearLogs() {},
      getLogSummary: () => ({ bufferedErrors: 0, bufferedWarnings: 0, totalBuffered: 0, totalErrorsSinceBoot: 0,
        totalWarningsSinceBoot: 0, lastError: null }),
      sanitizeErrorMessage: error => String(error?.message || error || '') },
    '../views/dashboard.html': { renderDashboardHtml: state => '<html>dashboard ' + state.rates.parallel.USD + '</html>',
      renderLoginHtml: () => '<html>login</html>' },
    '../services/ingestion.service': { getRecentIngestedRecords: () => [] },
    '../middleware/security': { loginLimiter: (req, res, next) => next() },
    '../middleware/auth': { requireAdmin: (req, res, next) => next(), validateAdminPassword: () => false,
      getIpLockoutStatus: () => ({ isLocked: false, remainingSeconds: 0, attemptsLeft: 5 }),
      recordFailedLogin: () => ({}), clearFailedLogins() {}, createAdminSession: () => ({ expiresAt: 0 }),
      revokeAdminSession() {}, extractAdminToken: req => req.headers.authorization || '',
      verifyAdminSessionFromReq: req => req.headers.authorization === 'Bearer fixture' }
  }).default;
  const app = express(); app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/dashboard';
  const authHeaders = { Accept: 'text/html', Authorization: 'Bearer fixture' };
  try {
    const first = await fetch(base, { headers: authHeaders });
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('cache-control'), 'private, no-cache');
    const etag = first.headers.get('etag');
    assert.ok(etag);
    assert.ok((await first.text()).includes('dashboard 9.7'));
    f.advance(60000);
    const revalidated = await fetch(base, { headers: { ...authHeaders, 'If-None-Match': etag } });
    assert.equal(revalidated.status, 304, 'Unchanged state revalidates without resending the HTML');
    assert.equal(await revalidated.text(), '');
    f.rates.parallel.USD = 9.9;
    const changed = await fetch(base, { headers: { ...authHeaders, 'If-None-Match': etag } });
    assert.equal(changed.status, 200, 'Changed initial state is never served stale');
    assert.ok((await changed.text()).includes('dashboard 9.9'));
    const loggedOut = await fetch(base, { headers: { Accept: 'text/html', 'If-None-Match': changed.headers.get('etag') } });
    assert.equal(loggedOut.status, 200, 'A logged-out request cannot reuse the cached dashboard');
    assert.ok((await loggedOut.text()).includes('login'));
  } finally { await new Promise(resolve => server.close(resolve)); }
});

(async () => {
  let failures = 0;
  for (const { name, run } of tests) {
    try { await run(); console.log('PASS ' + name); }
    catch (error) { failures++; console.error('FAIL ' + name, error); }
  }
  console.log(tests.length + ' isolated regression scenarios, ' + failures + ' failed.');
  if (failures) process.exitCode = 1;
})();
module.exports = { dbService, scraper, socialFixture };
