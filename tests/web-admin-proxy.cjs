const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { build } = require('esbuild');
const express = require('express');

async function main() {
  const result = await build({
    stdin: {
      contents: `
        export { requireAdmin, createAdminSession } from './server/middleware/auth';
        export { webAdminProxyHandler, isWebAdminPathAllowed, webAdminProxyTimeoutMs } from './server/routes/web-admin-proxy';
      `,
      resolveDir: process.cwd(), loader: 'ts',
    },
    bundle: true, platform: 'node', format: 'cjs', packages: 'external', write: false,
    plugins: [{
      name: 'isolated-proxy-dependencies',
      setup(plugin) {
        plugin.onResolve({ filter: /.*/ }, args => {
          if (args.path.endsWith('/config') || args.path === '../config') return { path: 'config', namespace: 'fixture' };
        });
        plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const appConfig = {};', loader: 'js' }));
      },
    }],
  });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', result.outputFiles[0].text)(mod, mod.exports, require);
  const { requireAdmin, createAdminSession, webAdminProxyHandler, isWebAdminPathAllowed, webAdminProxyTimeoutMs } = mod.exports;

  assert.equal(isWebAdminPathAllowed('GET', 'messages'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'push/send'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'push/test'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'config'), false);
  assert.equal(isWebAdminPathAllowed('DELETE', 'messages/abc'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'records/parallel/USD'), true);
  assert.equal(isWebAdminPathAllowed('PUT', 'records/official/123'), true);
  assert.equal(isWebAdminPathAllowed('DELETE', 'recent-changes'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'error-logs'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'cleanup'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'records/parallel/USD/extra'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'records/../config'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'weekly-harvest/data'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'weekly-harvest/send-telegram'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'weekly-harvest/image'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'weekly-harvest/image'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'extract'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'fetch-essale'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'rates'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'telegram/bot-status'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'telegram/test-contact'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'telegram/bot-config'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'api-stats'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-config'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'api-keys'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-keys'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-keys/abc-123/revoke'), true);
  assert.equal(isWebAdminPathAllowed('DELETE', 'api-keys/abc-123'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'api-keys/abc-123'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'api-keys/../config/revoke'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'api-bans'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-bans'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-bans/unban'), true);
  assert.equal(isWebAdminPathAllowed('DELETE', 'api-bans'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'api-alerts'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-alerts/config'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-alerts/ack'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'api-alerts'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'config'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'config'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'telegram/send-code'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'telegram/official-broadcast'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'facebook/test-broadcast'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'refresh'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'stats'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'cbl-status'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'cbl-toggle'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'refresh-official'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'system-report'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'diagnostics'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'clear-ram'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'clear-queue'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'live-feed'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'manual-extract'), true);
  assert.equal(isWebAdminPathAllowed('GET', 'refresh'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'stats'), false);
  assert.equal(isWebAdminPathAllowed('POST', 'telegram/test-broadcast'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'tracking/logs'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'tracking/toggle'), true);
  assert.equal(isWebAdminPathAllowed('POST', 'tracking/clear'), true);
  assert.equal(isWebAdminPathAllowed('DELETE', 'tracking/logs'), false);
  assert.equal(isWebAdminPathAllowed('GET', 'tracking/toggle'), false);
  // Push status/send read all subscriptions first (up to ~12s in Web);
  // they need the long proxy budget or a started campaign 502s here.
  assert.equal(webAdminProxyTimeoutMs('stats'), 50000, 'stats snapshot read must not be cut at 15s');
  assert.equal(webAdminProxyTimeoutMs('push/send'), 50000);
  assert.equal(webAdminProxyTimeoutMs('push/status'), 50000);
  assert.equal(webAdminProxyTimeoutMs('messages'), 15000);
  assert.equal(webAdminProxyTimeoutMs('push/test'), 15000);

  // Fake Web internal door capturing what the proxy forwards.
  const seen = [];
  const web = express();
  web.use(express.json());
  web.all('/api/internal/admin/*', (req, res) => {
    seen.push({ method: req.method, url: req.url, secret: req.headers['x-worker-secret'], ua: req.headers['user-agent'], body: req.body });
    if (req.query.redirect) return res.redirect(302, 'https://example.invalid/steal');
    // Simulate Web's >25% typo guard on the guarded paths: unconfirmed
    // answers its native 409 shape, confirmed saves.
    if (/(rates|manual-extract)$/.test(req.path) || req.method === 'PUT' && /records\//.test(req.path)) {
      if (req.body?.confirmLargeChange !== true) {
        return res.status(409).json({ success: false, needsConfirmation: true,
          suspicious: [{ code: 'USD', oldVal: 10, newVal: 20, changePct: 100 }],
          message: 'تغيّر كبير: الدولار من 10 إلى 20 (+100٪)' });
      }
    }
    res.json({ success: true, from: 'web' });
  });
  const webServer = web.listen(0);
  const webBase = `http://127.0.0.1:${webServer.address().port}`;

  const app = express();
  app.use(express.json());
  app.use('/api/dashboard', requireAdmin);
  app.all('/api/dashboard/web/*', webAdminProxyHandler);
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, url, headers = {}, body) => new Promise((resolve, reject) => {
    const req = http.request(base + url, { method, headers: { 'Content-Type': 'application/json', ...headers } }, res => {
      let text = '';
      res.on('data', chunk => { text += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(text || '{}') }));
    });
    req.on('error', reject);
    req.end(body ? JSON.stringify(body) : undefined);
  });

  const savedEnv = { ...process.env };
  try {
    process.env.WEB_SERVER_URL = webBase;
    process.env.WORKER_INTERNAL_SECRET = 'proxy-test-secret';
    const session = createAdminSession('127.0.0.1', 'test');
    const auth = { Authorization: `Bearer ${session.token}` };

    assert.equal((await call('GET', '/api/dashboard/web/messages')).status, 401, 'no admin session must reject');
    assert.equal((await call('GET', '/api/dashboard/web/config', auth)).status, 404, 'path outside allowlist must reject');
    assert.equal((await call('POST', '/api/dashboard/web/push/test', auth, {})).status, 404, 'push/test stays out of the proxy');
    assert.equal((await call('POST', '/api/dashboard/web/config', auth, {})).status, 404, 'full config stays out of the proxy');
    assert.equal((await call('POST', '/api/dashboard/web/telegram/send-code', auth, {})).status, 404, 'send-code stays out of the proxy');
    assert.equal(seen.length, 0, 'rejected calls must not reach Web');

    const ok = await call('PUT', '/api/dashboard/web/messages/7/status', auth, { status: 'read' });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.from, 'web');
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, '/api/internal/admin/messages/7/status');
    assert.equal(seen[0].secret, 'proxy-test-secret', 'internal secret must be forwarded');
    assert.match(seen[0].ua, /Dollar-Price-Worker/);
    assert.deepEqual(seen[0].body, { status: 'read' });

    const queried = await call('GET', '/api/dashboard/web/messages?a=1&a=2&b[x]=1', auth);
    assert.equal(queried.status, 200);
    assert.ok(seen.at(-1).url.includes('a=1&a=2'), 'array query values forwarded as repeats');
    assert.ok(!seen.at(-1).url.includes('object'), 'nested query objects are dropped, not stringified');
    const redirected = await call('GET', '/api/dashboard/web/messages?redirect=1', auth);
    assert.notEqual(redirected.status, 200, 'proxy never follows redirects with the internal secret');

    // Large-change confirmation crosses the proxy end to end: the
    // panel/app flag confirmSuspicious becomes Web's confirmLargeChange,
    // and Web's needsConfirmation 409 is normalized for their prompt.
    const unconfirmed = await call('POST', '/api/dashboard/web/rates', auth,
      { updates: { USD: 20 }, publishToSocial: false });
    assert.equal(unconfirmed.status, 409, '>25% jump without confirmation stays blocked');
    assert.equal(unconfirmed.json.needsConfirmation, true);
    assert.equal(unconfirmed.json.requiresConfirmation, true,
      'Web 409 normalized so panel/app can prompt');
    assert.match(unconfirmed.json.error, /تغيّر كبير/);
    assert.equal(seen.at(-1).body.confirmLargeChange, undefined,
      'unconfirmed jump forwards no confirmation flag');

    const confirmed = await call('POST', '/api/dashboard/web/rates', auth,
      { updates: { USD: 20 }, publishToSocial: false, confirmSuspicious: true });
    assert.equal(confirmed.status, 200, 'confirmed >25% jump saves through the proxy');
    assert.equal(seen.at(-1).body.confirmLargeChange, true,
      'confirmSuspicious translated to confirmLargeChange for Web');
    assert.equal('confirmSuspicious' in seen.at(-1).body, false,
      'panel flag itself does not cross to Web');

    const direct = await call('POST', '/api/dashboard/web/manual-extract', auth,
      { text: 'الدولار 20', confirmSuspicious: true });
    assert.equal(direct.status, 200, 'confirmed manual-extract jump saves');
    assert.equal(seen.at(-1).body.confirmLargeChange, true);
    const recordUnconfirmed = await call('PUT', '/api/dashboard/web/records/parallel/42', auth,
      { currency: 'USD', value: 20 });
    assert.equal(recordUnconfirmed.status, 409, 'unconfirmed record correction stays blocked');
    assert.equal(recordUnconfirmed.json.requiresConfirmation, true);
    const recordConfirmed = await call('PUT', '/api/dashboard/web/records/parallel/42', auth,
      { currency: 'USD', value: 20, confirmSuspicious: true });
    assert.equal(recordConfirmed.status, 200, 'confirmed record correction saves');
    assert.equal(seen.at(-1).body.confirmLargeChange, true);

    delete process.env.WEB_SERVER_URL;
    const missing = await call('GET', '/api/dashboard/web/messages', auth);
    assert.equal(missing.status, 503, 'missing WEB_SERVER_URL must error clearly');
    assert.match(missing.json.error, /WEB_SERVER_URL/);
    assert.equal(seen.length, 8, 'unconfigured proxy must not call Web');

    console.log('PASS web-admin-proxy allowlist, auth, forwarding, large-change confirmation, missing config');
  } finally {
    process.env = savedEnv;
    server.close();
    webServer.close();
  }
}

main().catch(error => { console.error(error); process.exit(1); });
