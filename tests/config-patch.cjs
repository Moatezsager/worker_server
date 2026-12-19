// Atomic app_config patching: two services editing different top-level keys
// concurrently must not erase each other (simulated patch_app_config merge).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

function fakeRemote(initial) {
  const state = { row: structuredClone(initial), rpcCalls: [], upserts: [], rpcError: null };
  const supabase = {
    from(table) {
      const q = { table, op: 'select', args: {} };
      const chain = {};
      for (const m of ['select', 'eq', 'insert', 'upsert', 'single']) {
        chain[m] = (...a) => { q.args[m] = a; if (m === 'insert' || m === 'upsert') q.op = m; return chain; };
      }
      chain.then = (ok, bad) => Promise.resolve().then(() => {
        if (q.op === 'upsert') { state.upserts.push(structuredClone(q.args.upsert[0].config)); state.row = structuredClone(q.args.upsert[0].config); return { error: null }; }
        if (q.op === 'insert') { state.row = structuredClone(q.args.insert[0].config); return { error: null }; }
        if (table === 'app_config') return { data: { config: structuredClone(state.row) }, error: null };
        return { data: null, error: { code: 'PGRST116', message: 'no rows' } };
      }).then(ok, bad);
      return chain;
    },
    async rpc(name, args) {
      state.rpcCalls.push({ name, args: structuredClone(args) });
      if (state.rpcError) return { error: state.rpcError };
      assert.equal(name, 'patch_app_config');
      const merged = { ...(state.row || {}) };
      for (const key of args.delete_keys) delete merged[key];
      Object.assign(merged, structuredClone(args.patch));
      state.row = merged;
      return { error: null };
    },
  };
  return { state, supabase };
}

function loadService(remote, warnings) {
  const file = path.join(__dirname, '..', 'server', 'config.ts');
  const code = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'node20' }).code;
  const mod = { exports: {} };
  const db = { prepare: () => ({ get: () => undefined, all: () => [], run: () => ({ changes: 0 }) }), transaction: fn => fn, exec() {} };
  vm.runInNewContext(code, {
    module: mod, exports: mod.exports, structuredClone, process: { env: { CREDENTIAL_ENCRYPTION_KEY: 'fixture-encryption-key-0123456789abcdef' } },
    console: { log() {}, warn: (...a) => warnings.push(a.join(' ')), error() {} },
    require(name) {
      if (name === './db') return { db, supabase: remote.supabase, supabaseAnonKey: 'fixture', supabaseKey: 'fixture' };
      if (name === '../telegramClient') return {};
      if (name === './utils/helpers') return { getFacebookPostTimes: v => Array.isArray(v) && v.length === 3 ? v : ['14:00', '18:00', '22:00'], normalizeQuietHours: (s,e) => ({ start: s === '11:00' ? '23:00' : (s || '23:00'), end: e || '09:30' }) };
      if (name === 'crypto') return require('node:crypto');
      if (name === './services/secret-store') {
        const f = path.join(__dirname, '..', 'server', 'services', 'secret-store.ts');
        const m = { exports: {} };
        vm.runInNewContext(transformSync(fs.readFileSync(f, 'utf8'), { loader: 'ts', format: 'cjs', target: 'node20' }).code, {
          module: m, exports: m.exports, Buffer, process: { env: { CREDENTIAL_ENCRYPTION_KEY: 'fixture-encryption-key-0123456789abcdef' } },
          console: { warn() {}, log() {}, error() {} },
          require: n => { if (n === 'crypto') return require('node:crypto'); throw Error('Unexpected dependency: ' + n); },
        }, { filename: f });
        return m.exports;
      }
      throw Error('Unexpected dependency: ' + name);
    },
  }, { filename: file });
  return mod.exports;
}

async function main() {
  const remote = fakeRemote({
    terms: [{ id: 'USD', name: 'Dollar', regex: 'USD (\\d+)', min: 1, max: 99, isInverse: false, flag: 'us' }],
    channels: ['fixture'], telegramAutoPost: false, enableUserTracking: true,
    telegramPostChannel: 'old', customKey: 'keep', deletable: 'yes', telegramBotToken: 'fake-legacy-token',
  });
  const warnings = [];
  const a = loadService(remote, warnings);
  const b = loadService(remote, warnings);
  await a.loadConfigFromSupabase();
  await b.loadConfigFromSupabase();

  // Legacy plaintext secret is read in memory and migrates encrypted on first save.
  assert.equal(a.appConfig.telegramBotToken, 'fake-legacy-token');
  assert.equal(await a.saveConfigToSupabase(a.appConfig), true);
  assert.ok(remote.state.row.telegramBotToken.startsWith('enc:v1:'), 'legacy secret must encrypt on save');
  assert.ok(!JSON.stringify(remote.state.row).includes('fake-legacy-token'));
  const migratedCalls = remote.state.rpcCalls.length;
  assert.equal(await a.saveConfigToSupabase(a.appConfig), true);
  assert.equal(remote.state.rpcCalls.length, migratedCalls, 'unchanged encrypted secret must not re-patch');

  // Concurrent edits to different keys: both survive, patches carry one key each.
  a.appConfig.telegramAutoPost = true;
  b.appConfig.enableUserTracking = false;
  assert.deepEqual(await Promise.all([a.saveConfigToSupabase(a.appConfig), b.saveConfigToSupabase(b.appConfig)]), [true, true]);
  assert.equal(remote.state.row.telegramAutoPost, true);
  assert.equal(remote.state.row.enableUserTracking, false);
  assert.equal(remote.state.row.customKey, 'keep');
  const concurrent = remote.state.rpcCalls.slice(migratedCalls);
  assert.equal(concurrent[0].args.patch.telegramAutoPost, true);
  assert.equal(concurrent[1].args.patch.enableUserTracking, false);
  assert.deepEqual(concurrent.map(c => c.args.delete_keys), [[], []]);
  assert.equal(remote.state.upserts.length, 0);

  // No change: no remote request at all.
  const callsBefore = remote.state.rpcCalls.length;
  assert.equal(await a.saveConfigToSupabase(a.appConfig), true);
  assert.equal(remote.state.rpcCalls.length, callsBefore);
  assert.equal(remote.state.upserts.length, 0);

  // Deleting a key sends delete_keys and preserves the rest.
  delete a.appConfig.deletable;
  assert.equal(await a.saveConfigToSupabase(a.appConfig), true);
  assert.equal('deletable' in remote.state.row, false);
  assert.equal(remote.state.row.customKey, 'keep');
  assert.deepEqual(remote.state.rpcCalls.at(-1).args, { patch: {}, delete_keys: ['deletable'] });

  // Missing RPC (both codes) falls back to the full-row write with a warning.
  for (const code of ['PGRST202', '42883']) {
    remote.state.rpcError = { code, message: 'function missing' };
    b.appConfig.telegramPostChannel = 'chan-' + code;
    const upsertsBefore = remote.state.upserts.length;
    assert.equal(await b.saveConfigToSupabase(b.appConfig), true);
    assert.equal(remote.state.upserts.length, upsertsBefore + 1);
    assert.equal(remote.state.upserts.at(-1).telegramPostChannel, 'chan-' + code);
  }
  assert(warnings.some(w => w.includes('patch_app_config')), 'Fallback must warn clearly');

  // Other RPC errors fail without fallback, and the baseline stays put so a
  // retry re-sends the same patch.
  remote.state.rpcError = { code: '42501', message: 'permission denied' };
  b.appConfig.telegramPostChannel = 'retry-me';
  const upsertsBefore = remote.state.upserts.length;
  assert.equal(await b.saveConfigToSupabase(b.appConfig), false);
  assert.equal(remote.state.upserts.length, upsertsBefore);
  remote.state.rpcError = null;
  assert.equal(await b.saveConfigToSupabase(b.appConfig), true);
  assert.deepEqual(remote.state.rpcCalls.at(-1).args.patch, { telegramPostChannel: 'retry-me' });
  assert.equal(remote.state.row.telegramPostChannel, 'retry-me');

  console.log('PASS config-patch atomic settings merge');
}

main().catch(error => { console.error(error); process.exit(1); });
