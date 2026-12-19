// Guards the generated dashboard/login pages after the views split:
// the inline client script must parse (a stray unescaped newline once
// broke the whole panel) and the ten tabs must stay present.
const assert = require('node:assert');
const { fixture } = require('./fixtures.cjs');

const view = fixture().load('server/views/dashboard.html.ts');

function scriptsOf(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
}

const dashboard = view.renderDashboardHtml({});
const scripts = scriptsOf(dashboard);
assert.ok(scripts.length >= 1, 'dashboard has an inline script');
for (const code of scripts) new Function(code); // throws on syntax errors
for (const tab of ['الأسعار', 'التحديث اليدوي والنشر', 'الزوار']) {
  assert.ok(dashboard.includes(tab), 'tab present: ' + tab);
}
assert.ok(dashboard.includes('الاستخراج من النصوص'), 'paste extraction section present');
assert.ok(dashboard.includes('let pollInterval = 10000'), 'stats polling preserved');

const login = view.renderLoginHtml({});
for (const code of scriptsOf(login)) new Function(code);
assert.ok(login.includes('type="password"') || login.includes("type='password'"), 'login password field present');

assert.equal((dashboard.match(/الدولار الأمريكي \(كاش\)/g) || []).length, 1, 'item names have a single source');
assert.ok(dashboard.includes('ليرة ذهب (8 جرام)'), 'unified gram wording');
assert.ok(!dashboard.includes('(8غ)'), 'diverged gram abbreviation removed');
assert.ok(dashboard.includes('id="admin-devices"'), 'admin devices section present');
assert.ok(dashboard.includes('/api/dashboard/cbl-status'), 'CBL section reads live Worker status');
assert.ok(dashboard.includes("workerFetch('broadcast-log?limit=25')"), 'broadcast log reads Worker, its owner');
assert.ok(dashboard.includes('العدد غير مؤكد'), 'degraded Push count is labelled uncertain');
for (const scope of ['parallel', 'official', 'gold', 'transfers']) {
  assert.ok(dashboard.includes('value="' + scope + '"'), 'real Dollar scope checkbox: ' + scope);
}
for (const bad of ['rates:read', 'history:read', 'official:read', 'api-key-scopes-extra']) {
  assert.ok(!dashboard.includes(bad), 'guessed scope removed: ' + bad);
}
assert.ok(dashboard.includes('availableScopes'), 'panel uses Dollar availableScopes');
for (const field of ['enabled', 'authFailureThreshold', 'quotaThreshold', 'expiryWarningDays']) {
  assert.ok(dashboard.includes(field), 'alert config field: ' + field);
}
console.log('PASS dashboard-html: inline scripts parse, tabs and sections present');
