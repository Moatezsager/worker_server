// Application-level credential encryption: fake values only, no production access.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

function load(env, warnings) {
  const file = path.join(__dirname, '..', 'server', 'services', 'secret-store.ts');
  const code = transformSync(fs.readFileSync(file, 'utf8'), { loader: 'ts', format: 'cjs', target: 'node20' }).code;
  const mod = { exports: {} };
  vm.runInNewContext(code, {
    module: mod, exports: mod.exports, Buffer, process: { env },
    console: { warn: (...a) => warnings.push(a.join(' ')), log() {}, error() {} },
    require: name => { if (name === 'crypto') return require('node:crypto'); throw Error('Unexpected dependency: ' + name); },
  }, { filename: file });
  return mod.exports;
}

const KEY = 'fixture-encryption-key-0123456789abcdef';
const warnings = [];
const s = load({ CREDENTIAL_ENCRYPTION_KEY: KEY }, warnings);

// Round-trip for strings and objects; ciphertext never contains the secret.
const enc = s.encryptSecretValue('fake-bot-token-value');
assert.ok(enc.startsWith('enc:v1:') && !enc.includes('fake-bot-token'));
assert.equal(s.decryptSecretValue(enc), 'fake-bot-token-value');
assert.equal(JSON.stringify(s.decryptSecretValue(s.encryptSecretValue({ 'creds.json': '{"fake":1}' }))), JSON.stringify({ 'creds.json': '{"fake":1}' }));

// Legacy plaintext passes through and converts on encode; unchanged reuses ciphertext.
const legacy = { channels: ['x'], telegramBotToken: 'fake-legacy', whatsappAuth: { 'creds.json': '{}' } };
assert.equal(s.decodeConfigSecrets(legacy).telegramBotToken, 'fake-legacy');
const encoded = s.encodeConfigSecrets(legacy);
assert.ok(encoded.telegramBotToken.startsWith('enc:v1:') && !JSON.stringify(encoded).includes('fake-legacy'));
assert.equal(s.decodeConfigSecrets(encoded).telegramBotToken, 'fake-legacy');
assert.equal(s.encodeConfigSecrets(legacy, encoded).telegramBotToken, encoded.telegramBotToken, 'unchanged secret reuses ciphertext');

// Whole-string values (session bundles / VAPID), tombstone stays plain.
const bundle = s.encodeSecretString('{"creds.json":"fake"}');
assert.ok(!bundle.includes('fake') && s.decodeSecretString(bundle) === '{"creds.json":"fake"}');
assert.equal(s.encodeSecretString('{}'), '{}');
assert.equal(s.decodeSecretString('{"legacy":true}'), '{"legacy":true}');

// Missing key: plaintext fallback with a clear warning, system keeps working.
const noKeyWarnings = [];
const noKey = load({}, noKeyWarnings);
assert.equal(noKey.encodeSecretString('fake'), 'fake');
assert.equal(noKey.encodeConfigSecrets(legacy).telegramBotToken, 'fake-legacy');
assert.ok(noKeyWarnings.some(w => w.includes('CREDENTIAL_ENCRYPTION_KEY')), 'missing key must warn clearly');

// Encrypted value without / with wrong key: generic error, secret never in message.
for (const env of [{}, { CREDENTIAL_ENCRYPTION_KEY: 'wrong-fixture-key-0123456789abcdef00' }]) {
  const bad = load(env, []);
  assert.throws(() => bad.decryptSecretValue(enc), e => !e.message.includes('fake-bot-token'));
  assert.throws(() => bad.decodeConfigSecrets(encoded), /CREDENTIAL_ENCRYPTION_KEY/);
}
console.log('PASS secret-store credential encryption');
