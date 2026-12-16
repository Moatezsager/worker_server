// Guards lazy loading of heavy optional modules: Gemini, Resvg, QRCode and
// pino must not load at boot, only on first real use. No network: mocked.
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { fixture, root } = require('./fixtures.cjs');

// No top-level runtime import of a heavy module may creep back in.
const guards = [
  ['server/services/ai.service.ts', '@google/genai'],
  ['server/services/facebook-card.service.ts', '@resvg/resvg-js'],
  ['server/services/whatsapp.service.ts', 'qrcode'],
  ['server/services/whatsapp.service.ts', 'pino'],
];
for (const [file, pkg] of guards) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const pattern = new RegExp("^import\\s+(?!type)[^;]*from\\s+['\"]" + pkg.replace('/', '\\/') + "['\"]", 'm');
  assert.ok(!pattern.test(source), file + ' must not import ' + pkg + ' at top level');
}

// The extraction-terms refresh reads only the terms array, not the whole
// app_config JSON row, on every scrape cycle.
const configSource = fs.readFileSync(path.join(root, 'server/config.ts'), 'utf8');
const refresh = configSource.slice(configSource.indexOf('export function refreshExtractionTerms'));
assert.ok(refresh.includes("select('terms:config->terms')"), 'terms refresh selects only terms');
assert.ok(!refresh.slice(0, refresh.indexOf('syncTermsToDatabase')).includes("select('config')"),
  'terms refresh must not fetch the whole config row');

(async () => {
  const f = fixture();
  let genAiAccesses = 0;
  class GoogleGenAI {
    models = { generateContent: async () => ({ text: '[{"code":"USD","value":9.8}]' }) };
  }
  const genAiMock = new Proxy({ GoogleGenAI, Type: { ARRAY: 'ARRAY', OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER' } }, {
    get(target, prop) { if (prop === 'GoogleGenAI') genAiAccesses++; return target[prop]; }
  });
  const ai = f.load('server/services/ai.service.ts', {
    '@google/genai': genAiMock, '../config': { appConfig: f.config }, '../utils/helpers': f.helper
  }, { process: { env: { GEMINI_API_KEY: 'fixture-only' } } });
  assert.equal(genAiAccesses, 0, 'Gemini SDK untouched at import/boot');
  const result = await ai.extractRatesWithAI('Latest cash dollar market bulletin: 9.80', 'fixture');
  assert.equal(result.length, 1, 'lazy-loaded Gemini still extracts');
  assert.ok(genAiAccesses >= 1, 'Gemini SDK loaded on first real use');
  console.log('PASS lazy-heavy-modules: Gemini/Resvg/QRCode/pino load on first use only, terms refresh is slim');
})().catch(err => { console.error(err); process.exit(1); });
