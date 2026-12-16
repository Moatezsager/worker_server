// Guards lazy GramJS loading: importing the loader (as boot does through
// telegramClient/telegramAuth/telegramSession) must not load the heavy
// telegram package; first real need loads it once, shared by concurrent
// callers. No network: the package is mocked.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { fixture, root } = require('./fixtures.cjs');

// No top-level runtime telegram import may creep back into the consumers.
for (const file of ['telegramClient.ts', 'server/services/telegramAuth.service.ts', 'server/services/telegramSession.service.ts']) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  assert.ok(!/^import\s+(?!type)[^;]*from\s+['"]telegram/m.test(source), file + ' must not import telegram at top level');
}

let mainAccesses = 0;
const main = new Proxy({ TelegramClient: class {}, Api: {} }, {
  get(target, prop) { if (prop === 'TelegramClient') mainAccesses++; return target[prop]; }
});
const mocks = {
  telegram: main,
  'telegram/sessions': { StringSession: class {} },
  'telegram/client/uploads': { CustomFile: class {} },
  'telegram/Password': { computeCheck: async () => {} },
};

(async () => {
  const gramjs = fixture().load('server/services/gramjs.ts', mocks);
  assert.equal(gramjs.isGramJsLoaded(), false, 'not loaded at import/boot');
  assert.equal(mainAccesses, 0, 'telegram package untouched before first need');

  const [a, b, c] = await Promise.all([gramjs.loadGramJs(), gramjs.loadGramJs(), gramjs.loadGramJs()]);
  assert.ok(a === b && b === c, 'concurrent callers share one module');
  assert.equal(gramjs.isGramJsLoaded(), true);
  assert.equal(mainAccesses, 1, 'loaded exactly once');
  assert.ok(a.TelegramClient && a.Api && a.StringSession && a.CustomFile && a.computeCheck, 'all pieces present');

  const again = await gramjs.loadGramJs();
  assert.ok(again === a && mainAccesses === 1, 'cached after first load');
  console.log('PASS gramjs-lazy: not loaded at boot, loaded once on first need');
})().catch(err => { console.error(err); process.exit(1); });
