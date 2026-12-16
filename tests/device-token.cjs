// Android admin device tokens: create, verify, tamper, revoke.
// Fully isolated: in-memory SQLite stand-in, no Supabase, no network.
const assert = require('node:assert');
const { fixture } = require('./fixtures.cjs');

const store = new Map();
const fakeDb = {
  prepare(sql) {
    return {
      get(key) { return store.has(key) ? { value: store.get(key) } : undefined; },
      run(key, value) { store.set(key, value); return { changes: 1 }; },
    };
  },
};

(async () => {
  const svc = fixture().load('server/services/device-token.service.ts',
    { '../db': { db: fakeDb, supabase: null, supabaseKey: '' } },
    { process: { env: { WORKER_INTERNAL_SECRET: 'test-secret-only' }, cwd: () => process.cwd() } });

  const created = await svc.createDeviceToken('هاتف معتز');
  assert.ok(created && created.token.startsWith('lyddev.'), 'token issued');
  assert.equal(await svc.verifyDeviceToken(created.token), true, 'fresh token verifies');

  const tampered = created.token.slice(0, -2) + 'ff';
  assert.equal(await svc.verifyDeviceToken(tampered), false, 'tampered token rejected');
  assert.equal(await svc.verifyDeviceToken('lyddev.nope'), false, 'garbage rejected');
  assert.equal(await svc.verifyDeviceToken(''), false, 'empty rejected');

  const devices = await svc.listDevices();
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, 'هاتف معتز');
  assert.ok(!('hash' in devices[0]), 'hash never leaves the server');

  // Only the hash is persisted, never the token itself.
  const persisted = [...store.values()].join(' ');
  assert.ok(!persisted.includes(created.token), 'raw token not persisted');

  assert.equal(await svc.revokeDevice(created.deviceId), true, 'revoke succeeds');
  assert.equal(await svc.verifyDeviceToken(created.token), false, 'revoked token rejected');
  assert.equal((await svc.listDevices()).length, 1, 'revoked device stays listed for audit');

  // Remote registry is authoritative: an empty remote must not resurrect
  // the stale local copy, and a failed remote save must not issue a token.
  const remoteEmpty = {
    from() { const q = { select: () => q, eq: () => q, abortSignal: () => q, maybeSingle: () => q,
      upsert: () => q,
      then: (ok, bad) => Promise.resolve(q.__upsert ? { error: { message: 'fixture failure' } } : { data: { value: '[]' }, error: null }).then(ok, bad) };
      const up = q.upsert; q.upsert = () => { q.__upsert = true; return q; }; return q; }
  };
  const svc2 = fixture().load('server/services/device-token.service.ts',
    { '../db': { db: fakeDb, supabase: remoteEmpty, supabaseKey: 'fixture' } },
    { process: { env: { WORKER_INTERNAL_SECRET: 'test-secret-only' }, cwd: () => process.cwd() } });
  assert.equal((await svc2.listDevices()).length, 0, 'empty remote registry wins over stale local copy');
  assert.equal(await svc2.createDeviceToken('هاتف آخر'), null, 'failed remote save issues no token');

  console.log('PASS device-token: create, verify, tamper, hash-only storage, revoke');
})().catch(err => { console.error(err); process.exit(1); });
