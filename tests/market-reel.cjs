const assert = require('node:assert/strict');
const { prepareData, demoInput, frameSvg } = require('../scripts/market-reel.cjs');

const input = demoInput(), data = prepareData(input);
assert.equal(data.quotes.length, 4);
assert.equal(data.demo, true);
assert(Math.abs(data.spread.amount - .24) < 1e-9);
assert(Math.abs(data.spread.percent - .24 / 11.31 * 100) < 1e-9);
assert.equal(data.series.USD.length, 17);
const differentTimes = structuredClone(input);
differentTimes.history = [
  { ...input.history.at(-2), observed: { parallel: ['USD'] } },
  { ...input.history.at(-1), observed: { parallel: ['USD_CHECKS'] } },
];
assert.equal(prepareData(differentTimes).spread, null, 'Never assemble a pair from different observation times');
const carried = structuredClone(input);
carried.history.forEach(row => { delete row.observed; });
assert.equal(prepareData(carried).spread, null);
assert.equal(prepareData(carried).series.USD.length, 0, 'Carried/legacy rows do not become chart observations');
const oldPair = structuredClone(input);
oldPair.history = [{ ...input.history[0], time: '2026-12-11T02:00:00Z' }];
assert.equal(prepareData(oldPair).spread, null, 'Pairs older than twelve hours are unavailable');
const future = structuredClone(input);
future.history = [{ ...input.history.at(-1), time: '2026-12-12T02:00:00Z' }];
assert.equal(prepareData(future).series.USD.length, 0);
const negative = structuredClone(input);
negative.history.at(-1).ratesParallel.USD_CHECKS = 11;
assert(prepareData(negative).spread.amount < 0, 'Do not silently assume checks always cost more than cash');
const stale = structuredClone(input);
stale.rates.lastChanged.parallel.EUR = '2026-12-10T17:00:00Z';
stale.rates.lastChanged.parallel.USD_CHECKS = '2026-12-12T17:00:00Z';
assert.deepEqual(prepareData(stale).quotes.map(q => q.id), ['USD', 'GOLD_SCRAP_18']);
const invalid = structuredClone(input); invalid.generatedAt = 'invalid';
assert.throws(() => prepareData(invalid));
assert.throws(() => prepareData({ ...input, history: new Array(5001).fill({}) }));
const svg = [1.5, 5, 11, 15, 18].map(second => frameSvg(data, second, { logo: '' })).join('');
assert(svg.includes('بيانات تجريبية'));
assert(svg.includes('د.ل لكل وحدة من العملة'));
assert(!svg.includes('100 دولار'), 'The requested unit-only design has no amount example');
assert(!svg.includes('NaN') && !svg.includes('Infinity'));
assert(svg.includes('facebook.com/libyaindex'));
assert(svg.includes('11 / 12 / 2026'));
assert(svg.includes('تابع ملخص السوق الليبي'));
const editorial = prepareData({ ...input, template: 'briefing' });
const at = second => frameSvg(editorial, second, { logo: '' });
assert(at(2).includes('0.24') && at(2).includes('وقت الرصد المشترك'));
assert(at(8).includes('مقياس مشترك'));
assert(at(13).includes('د.ل لكل وحدة من العملة') && at(13).includes('12.30'));
assert(at(18).includes('facebook.com/libyaindex') && at(18).includes('11/12/2026'));
assert(![5,11,15,18].some(second => at(second).includes('NaN')));
const board = prepareData({ ...input, template: 'board' });
const session = prepareData({ ...input, template: 'session' });
const editionAt = (edition, second) => frameSvg(edition, second, { logo: '' });
assert(editionAt(board, 2).includes('11.31'));
assert(!editionAt(session, 2).includes('ملخص الأسعار'));
assert(editionAt(session, 2).includes('مقياس مشترك'));
assert(editionAt(session, 12).includes('11.55'));
assert(editionAt(board, 13).includes('فرق الكاش والصكوك'));
for (const template of ['board', 'session']) {
  const edition = prepareData({ ...stale, history: [], template });
  const content = [2, 6, 11, 16, 18].map(second => editionAt(edition, second)).join('');
  assert(content.includes('لا توجد نقاط رصد موثّقة'));
  assert(content.includes('لا توجد لقطة مشتركة حديثة'));
  assert(content.includes('facebook.com/libyaindex'));
  assert(!content.includes('12.30'));
  assert(!/NaN|Infinity|100 دولار/.test(content));
}
console.log('PASS Reel prices, exact paired spread, observation admission, timestamps, limits and unit-only design');
