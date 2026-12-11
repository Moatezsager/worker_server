const assert = require('node:assert/strict');
const { fixture } = require('./fixtures.cjs');
const { prepareData } = require('../scripts/market-reel.cjs');

async function main() {
  const f = fixture(), calls = [];
  let wrongPage = false, marked = false;
  const service = f.load('server/services/facebook-reel.service.ts', {
    '../db': {}, ...Object.fromEntries(['child_process','fs/promises','os','path','util','crypto'].map(name => ['node:' + name, require('node:' + name)]))
  }, { URLSearchParams, fetch: async (url, options) => {
    const phase = url.includes('rupload.') ? 'bytes' : options.body?.get('upload_phase') || 'identity';
    calls.push(phase);
    if (phase === 'bytes') {
      assert.equal(url, 'https://rupload.facebook.com/video-upload/v24.0/123');
      assert.equal(options.headers.file_size, '5');
      assert.equal(options.body.toString(), 'video');
    }
    if (phase === 'finish') {
      assert.equal(marked, true);
      assert.equal(options.body.get('video_state'), 'PUBLISHED');
    }
    const response = { identity: { id: wrongPage ? '999' : '100' }, start: { video_id: '123' }, bytes: { success: true }, finish: { success: true, post_id: '100_123' } };
    return { ok: true, json: async () => response[phase] };
  } });
  const send = (canPublish) => service.publishScheduledReel(Buffer.from('video'), '100', 'fixture-token', 'sample', () => canPublish, () => { marked = true; });
  assert.match(service.reelRenderFailure({ killed: true, stdout: 'Rendering 47%' }), /240.*47%/);
  assert.match(service.reelRenderFailure({ signal: 'SIGKILL' }), /SIGKILL/);
  assert.match(service.reelRenderFailure({ stderr: 'spawn ffmpeg ENOENT' }), /FFmpeg/);
  assert(!service.reelRenderFailure({ stderr: 'private-path' }).includes('private-path'));
  assert.equal((await send(true)).post_id, '100_123');
  assert.deepEqual(calls.splice(0), ['identity','start','bytes','finish']);
  marked = false;
  await assert.rejects(send(false));
  assert.deepEqual(calls.splice(0), ['identity','start','bytes']);
  assert.equal(marked, false);
  wrongPage = true;
  await assert.rejects(send(true));
  assert.deepEqual(calls, ['identity']);
  const at = '2026-10-12T10:00:00.000Z', earlier = '2026-10-12T09:00:00.000Z';
  const row = { usd: 11, rates: { USD: 99, USD_CHECKS: 12 }, last_changed: { USD: at, USD_CHECKS: earlier }, recorded_at: at };
  const history = service.reelHistory([row, row], Date.parse(at));
  const data = prepareData({ generatedAt: at, history, rates: { parallel: { USD: 11 }, lastChanged: { parallel: { USD: at } } } });
  assert.equal(data.series.USD[0].price, 11);
  assert.equal(data.series.USD.length, 1);
  assert.equal(data.spread, null);
  const duplicated = { ...row, rates: { USD_CHECKS: 11 }, last_changed: { USD: at, USD_CHECKS: at } };
  const carried = { ...duplicated, usd: 11.70, recorded_at: '2026-10-12T10:05:00Z',
    last_changed: { USD: '2026-10-12T10:05:00Z', USD_CHECKS: at } };
  assert(service.ambiguousReelChecks([carried, duplicated]).has(Date.parse(at)));
  assert(!service.reelHistory([carried, duplicated], Date.parse(carried.recorded_at)).some(p => p.observed.parallel.includes('USD_CHECKS')));
  assert.equal(service.latestReelQuotes([carried, duplicated, row]).get('USD_CHECKS').value, 12);
  assert.equal(service.latestReelQuotes([carried, duplicated, row]).get('USD_CHECKS').at, Date.parse(earlier));
  assert.equal(service.latestReelQuotes([carried, duplicated, row]).get('USD').value, 11.70);
  console.log('PASS Meta Reel phases, Page ownership, publication guard and stored observation provenance');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
