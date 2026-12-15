const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { once } = require('node:events');
const { fixture, fakeSupabase, noopDb } = require('./fixtures.cjs');

async function main() {
  const f = fixture();
  const clock = ['08:00', '08:15', '08:30', '08:45'].map(time => '2026-10-12T' + time + ':00.000Z');
  const makeRow = (usd, checks, eur, i) => ({
    usd, recorded_at: clock[i], rates: { USD_CHECKS: checks, EUR: eur },
    last_changed: Object.fromEntries(['USD', 'USD_CHECKS', 'EUR'].map(id => [id, clock[i]]))
  });
  let reads = 0, renders = 0, persisted = [];
  const encoder = f.load('server/services/facebook-reel.service.ts', {
    './facebook-api-version': { FACEBOOK_API_VERSION: 'v24.0' },
    '../db': { supabase: fakeSupabase(q => {
      reads++;
      assert.equal(q.table, 'parallel_rates');
      assert.equal(q.args.limit[0], 501);
      return { data: [makeRow(11.80, 12.06, 12.60, 3), makeRow(11.81, 12.04, 12.62, 2),
        makeRow(11.66, 12.01, 12.53, 1), makeRow(11.79, 12.02, 12.52, 0)] };
    }) },
    'node:child_process': require('node:child_process'), 'node:fs/promises': fs,
    'node:crypto': require('node:crypto'), 'node:os': os, 'node:path': path, 'node:util': require('node:util')
  }, { process });
  const stories = f.load('server/services/reel-studio-stories.ts', { 'node:crypto': require('node:crypto') });
  const fixtureSnapshot = await encoder.readReelSnapshot();
  reads = 0;
  const lastTwo = { ...fixtureSnapshot, history: fixtureSnapshot.history.filter(point => Date.parse(point.time) >= Date.parse(clock[2])) };
  const ideas = stories.studioIdeas(lastTwo, 'ar', '24h', []);
  assert.equal(ideas.length, 3);
  assert.equal(ideas.some(idea => idea.id === 'rebound'), false);
  assert.equal(ideas.find(idea => idea.id === 'market').titles[0], 'الكاش يتراجع والصكوك ترتفع');
  assert.equal(ideas.find(idea => idea.id === 'wallet').lines[2].value, '26.00 د.ل');
  const reversed = { ...lastTwo, history: lastTwo.history.map(point => ({
    ...point, ratesParallel: { ...point.ratesParallel, USD_CHECKS: point.ratesParallel.USD - .26 }
  })) };
  assert.equal(stories.studioIdeas(reversed, 'ar', '24h', []).find(idea => idea.id === 'wallet').lines[2].value, '26.00 د.ل');
  assert(stories.studioIdeas(fixtureSnapshot, 'ar', '24h', []).some(idea => idea.id === 'rebound' && idea.titles[0] === 'ارتدّ الدولار ثم تراجع'));
  const empty = { ...fixtureSnapshot, history: [] };
  assert(stories.studioIdeas(empty, 'ar', '24h', []).every(idea => ['bulletin', 'site'].includes(idea.id)));
  assert(!stories.studioIdeas(lastTwo, 'ar', '24h', ideas.map(idea => ({ signature: idea.signature, title: idea.titles[0], style: idea.style })))
    .some(idea => ideas.some(old => old.signature === idea.signature)));
  const actual = process.argv.includes('--render');
  let temporaryDirectory;
  const studio = f.load('server/services/reel-studio.service.ts', {
    'node:crypto': require('node:crypto'), 'node:fs/promises': fs, 'node:os': os, 'node:path': path,
    '../db': { db: noopDb },
    './db.service': { loadWorkerStateFromSupabase: async () => null, saveWorkerStateToSupabase: async (_key, editions) => { persisted = editions; } },
    './facebook-reel.service': { ...encoder, renderReelFile: async (dir, snapshot, progress) => {
      renders++;
      temporaryDirectory = dir;
      if (actual) return encoder.renderReelFile(dir, { ...snapshot, demo: true }, progress);
      await Promise.all(['reel.mp4', 'preview.mp4', 'cover.jpg'].map(name => fs.writeFile(path.join(dir, name), Buffer.alloc(64, 4))));
    } },
    './reel-studio-stories': stories
  }, { process, setTimeout, clearTimeout });
  const router = f.load('server/routes/reel-studio.routes.ts', {
    express, '../middleware/auth': { requireAdmin(req, res, next) {
      if (req.headers.cookie !== 'fixture=admin') return res.sendStatus(401);
      next();
    } }, '../services/reel-studio.service': studio
  }).default;
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/dashboard/reel-studio';
  const request = (url, body, extraHeaders = {}) => fetch(base + url, {
    headers: { cookie: 'fixture=admin', 'Content-Type': 'application/json', ...extraHeaders },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {})
  });
  try {
    assert.equal((await fetch(base + '/jobs/x')).status, 401);
    assert.equal((await request('/ideas', { language: 'x', period: '24h' })).status, 422);
    await request('/ideas', { language: 'ly', period: 'today' });
    const draftRes = await request('/ideas', { language: 'ar', period: '24h' });
    assert.equal(draftRes.status, 200);
    const draft = await draftRes.json();
    assert.equal(reads, 1, 'Switching dialect or period reuses cached database snapshot');
    const idea = process.env.REEL_STUDIO_SAMPLE_ID ? draft.ideas.find(item => item.id === process.env.REEL_STUDIO_SAMPLE_ID) : draft.ideas[0];
    assert(idea, 'Selected sample idea exists');
    const settings = { draftId: draft.draftId, ideaId: idea.id, title: 0, style: idea.style, music: 'calm' };
    const started = await request('/render', settings);
    assert.equal(started.status, 202);
    const { id } = await started.json();
    assert.equal((await request('/render', settings)).status, 409);
    const url = '/jobs/' + id;
    let status;
    const deadline = Date.now() + 250000;
    do {
      await new Promise(resolve => setTimeout(resolve, actual ? 700 : 50));
      status = await (await request(url)).json();
    } while (status.state === 'rendering' && Date.now() < deadline);
    assert.equal(status.state, 'ready', status.error);
    assert.equal(renders, 1);
    assert.equal(reads, 1, 'Render uses locked data without a new database query');
    assert.equal(persisted.length, 1);
    assert.equal((await fetch(base + url + '/reel.mp4')).status, 401);
    assert.equal((await request(url + '/preview.mp4', null, { range: 'bytes=0-15' })).status, 206);
    const download = await request(url + '/reel.mp4?download=1');
    assert.match(download.headers.get('content-disposition'), /attachment/);
    const video = Buffer.from(await download.arrayBuffer());
    const cover = Buffer.from(await (await request(url + '/cover.jpg')).arrayBuffer());
    const caption = await (await request(url + '/caption.txt')).text();
    assert(caption.includes('#مؤشر_الدينار'));
    if (actual) {
      assert.equal(video.toString('ascii', 4, 8), 'ftyp');
      assert.equal(cover.readUInt16BE(0), 0xffd8);
      const metrics = JSON.parse(await fs.readFile(path.join(temporaryDirectory, 'reel-metrics.json'), 'utf8'));
      assert.deepEqual([metrics.width, metrics.height, metrics.fps], [1080, 1920, 30]);
      const dest = process.env.REEL_STUDIO_SAMPLE_DIR;
      if (dest) {
        await fs.mkdir(dest, { recursive: true });
        await Promise.all(['reel.mp4', 'preview.mp4', 'cover.jpg', 'reel-metrics.json'].map(name =>
          fs.copyFile(path.join(temporaryDirectory, name), path.join(dest, name))));
        await fs.writeFile(path.join(dest, 'caption.txt'), 'نموذج ببيانات اختبار\n\n' + caption);
      }
      console.log(JSON.stringify(metrics));
    }
    console.log('PASS studio story facts, locked snapshot, duplicate prevention, protected render, range requests and download');
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (temporaryDirectory) await fs.rm(temporaryDirectory, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
