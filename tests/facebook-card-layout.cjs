const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');
const { fixture } = require('./fixtures.cjs');

async function main() {
  const f = fixture();
  const at = new f.Clock().toISOString();
  Object.assign(f.rates.parallel, {
    USD_CHECKS: 10.1, GBP: 12.5, TND: 3.3, EGP: 0.2045, TRY: 0.22,
    AED: 2.6, SAR: 3.08, USD_TR: 10.3, USD_AE: 10.4, USD_CN: 10.2,
    GOLD_SCRAP_18: 820, GOLD_SCRAP_21: 940, GOLD_CAST_18: 825, SILVER_CAST_1000: 12.5,
  });
  for (const id of Object.keys(f.rates.parallel)) f.rates.lastChanged.parallel[id] = at;
  let svg = '', networkReads = 0;
  const font = process.env.FACEBOOK_TEST_FONT || path.resolve('assets/reel-fonts/Cairo.ttf');
  const useThmanyah = font.endsWith('thmanyahsans-Regular.otf');
  const fontFamily = useThmanyah ? 'thmanyah sans' : 'Cairo';
  const service = f.load('server/services/facebook-card.service.ts', {
    '../state': { rates: f.rates }, '../utils/helpers': f.helper,
    fs: { existsSync: file => file.includes('private-fonts') ? useThmanyah : true, readFileSync: fs.readFileSync },
    os,
    '@resvg/resvg-js': { Resvg: class {
      constructor(input, options) {
        svg = input; assert.equal(options.font.defaultFontFamily, fontFamily);
        this.options = options;
        if (useThmanyah) assert(options.font.fontFiles.every(file => file.includes('private-fonts')));
      }
      render() {
        const bold = font.replace(/Regular\.(ttf|otf)$/, 'Bold.$1');
        return new Resvg(svg, { ...this.options, font: { fontFiles: [...new Set([font, bold])], loadSystemFonts: false, defaultFontFamily: fontFamily } }).render();
      }
    } },
  }, { fetch: async () => { networkReads++; throw Error('Unexpected network access'); } });
  const first = await service.requestFacebookMarketCard();
  assert.equal(first.empty, false);
  assert(first.image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  assert.equal(first.image.readUInt32BE(16), 1920);
  const height = first.image.readUInt32BE(20);
  assert(height >= 1200 && height <= 5000);
  assert(first.image.length < 5 * 1024 * 1024);
  assert(svg.includes('0.2045'), 'EGP keeps four-decimal precision');
  assert(!svg.includes('<clipPath'), 'Publication contains no currency flags');
  assert(svg.includes('data-layout="two-columns"'), 'Sixteen fresh quotes compress into two columns');
  assert(svg.includes('fill="#F4F5F1"'), 'Chosen light paper background');
  assert(svg.includes('أسعار اليوم') && svg.includes('العملات') && svg.includes('الحوالات') && svg.includes('الذهب والمعادن'));
  assert(svg.includes('<image href="data:image/png;base64,') && svg.includes('width="360" height="184"'), 'Owner logo sits in the card header without stretching');
  assert(svg.includes('\u2066@libya_index_dollar\u2069') && svg.includes('\u2066facebook.com/libyaindex\u2069') && !svg.includes('t.me/lydollar'), 'Footer carries drawn social icons with bidi-isolated owner addresses');
  assert(svg.includes('font-size="36"'), 'Footer links stay readable in a phone thumbnail');
  for (const label of ['دينار تونسي', 'درهم إماراتي', 'ريال سعودي', 'مسبوك فضة', 'ذهب مسبوك 18',
    'حوالات تركيا', 'حوالات دبي', 'حوالات الصين']) {
    assert(svg.includes(label), `${label} must not be silently clipped from the image`);
  }
  for (const match of svg.matchAll(/<text[^>]+y="([\d.]+)"/g)) {
    assert(Number(match[1]) < height - 16, 'All text baselines stay within the image');
  }
  assert(!first.caption.includes('يتداول الآن'), 'A stored observation must not be called a live trade');
  assert(first.caption.startsWith('أسعار العملات في السوق الموازي\n'));
  for (const item of ['USD', 'USD_CHECKS', 'EUR', 'GBP']) {
    assert(first.caption.includes(f.rates.parallel[item].toFixed(2)), `${item} price stays in caption`);
  }
  assert(first.caption.includes('ذهب كسر 18: 820.00 د.ل للجرام'));
  assert(!/ديسمبر|أكتوبر|طرابلس|آخر تغير|وقت غير متاح|📅|⏰/.test(first.caption), 'Caption omits timestamp lists and boilerplate');
  assert(first.caption.length < 400, 'Caption stays concise');
  assert(svg.includes('آخر تغير'), 'Quote timing remains in the image');
  const second = await service.requestFacebookMarketCard();
  assert.equal(second.caption, first.caption, 'Repeated preparation keeps the same caption');
  assert.equal(second.revision, first.revision, 'Layout does not bypass price deduplication');
  assert.equal(networkReads, 0, 'Card uses existing state without new price or font requests');
  const savedImage = first.image;
  const stamps = f.rates.lastChanged.parallel;
  stamps.EUR = '2026-10-11T21:59:59Z';
  stamps.GBP = '2026-10-12T10:00:01Z';
  delete stamps.TND;
  stamps.AED = 'invalid';
  stamps.USD = '2026-10-11T22:00:00Z';
  f.rates.lastChanged.official.USD = '2026-10-11T21:59:59Z';
  const filtered = await service.requestFacebookMarketCard();
  assert.equal(filtered.empty, false);
  assert(filtered.caption.includes('دولار كاش'), 'Tripoli midnight is included');
  for (const label of ['يورو', 'جنيه إسترليني', 'دينار تونسي', 'درهم إماراتي', 'الدولار الرسمي']) {
    assert(!filtered.caption.includes(label) && !svg.includes(label), `${label} must be excluded from image and caption`);
  }
  assert.notEqual(filtered.revision, first.revision);
  f.rates.lastChanged.official.USD = at;
  const official = await service.requestFacebookMarketCard();
  assert(official.caption.includes('الدولار الرسمي'), 'Today official price is retained');
  for (const id of Object.keys(stamps)) stamps[id] = '2026-10-11T21:59:59Z';
  stamps.GOLD_SCRAP_18 = at;
  const metalOnly = await service.requestFacebookMarketCard();
  assert.equal(metalOnly.empty, false);
  assert(metalOnly.caption.includes('ذهب كسر 18'));
  assert(!/=["'](?:Infinity|NaN)/.test(svg), 'SVG coordinates remain finite');
  stamps.GOLD_SCRAP_18 = '2026-10-11T21:59:59Z';
  const empty = await service.requestFacebookMarketCard();
  assert.equal(empty.empty, true, 'Global lastUpdated cannot refresh stale currencies');
  assert.equal(empty.caption, '');
  assert.equal(empty.image.length, 0);
  stamps.USD = at; stamps.USD_CHECKS = at; stamps.EUR = at;
  stamps.GOLD_SCRAP_18 = at; stamps.GOLD_SCRAP_21 = at;
  delete f.rates.lastChanged.official.USD;
  const compact = await service.requestFacebookMarketCard();
  assert.equal(compact.image.readUInt32BE(16), 1920);
  assert(svg.includes('data-layout="one-column"'));
  assert.equal([...svg.matchAll(/data-quote=/g)].length, 5);
  assert(!svg.includes('حوالات'));
  assert(compact.image.readUInt32BE(20) < height);
  stamps.USD_TR = at;
  await service.requestFacebookMarketCard();
  assert(svg.includes('data-layout="one-column"'), 'Six fresh quotes stay in the chosen one-column sections');
  assert(svg.includes('حوالات تركيا'));
  // Dense: more than twelve fresh quotes compress into two columns, all shown.
  for (const id of ['GBP', 'TND', 'EGP', 'TRY', 'SAR', 'AED', 'USD_AE', 'USD_CN', 'GOLD_CAST_24']) {
    f.rates.parallel[id] = f.rates.parallel[id] || 5;
    stamps[id] = at;
  }
  const dense = await service.requestFacebookMarketCard();
  assert(svg.includes('data-layout="two-columns"'), 'More than twelve quotes compress into two columns');
  assert.equal([...svg.matchAll(/data-quote=/g)].length, 15, 'Dense card still shows every fresh quote');
  assert(dense.image.readUInt32BE(20) < 2600, 'Dense card stays readable, not a tall scroll');
  fs.writeFileSync(path.join(os.tmpdir(), 'Dollar-worker-facebook-compact.png'), compact.image);
  const output = path.join(os.tmpdir(), 'Dollar-worker-facebook-preview.png');
  fs.writeFileSync(output, savedImage);
  console.log('PASS Worker Facebook PNG layout, all currencies, precision, dates, deterministic caption and zero network reads');
  console.log(`Isolated sample: ${output}`);
}

module.exports = { main };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
