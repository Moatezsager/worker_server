const assert = require('node:assert/strict');
const path = require('node:path');
const { build } = require('esbuild');

(async () => {
  const result = await build({
    entryPoints: [path.join(process.cwd(), 'server/services/rich-telegram.ts')],
    bundle: true, platform: 'node', format: 'cjs', write: false
  });
  const mod = { exports: {} };
  new Function('module', 'exports', result.outputFiles[0].text)(mod, mod.exports);
  const { buildRichPriceTableHtml, buildDynamicRichHeadline, sendRichTelegramMessage } = mod.exports;

  // Dynamic headline: one case per market state, thresholds documented in code.
  const H = (items, seed = 0) => buildDynamicRichHeadline(items, seed);
  const cash = (oldVal, newVal) => ({ id: 'USD', name: 'الدولار كاش', oldVal, newVal });
  const checks = (oldVal, newVal) => ({ id: 'USD_CHECKS', name: 'الدولار صكوك', oldVal, newVal });
  assert.equal(H([cash(11.40, 11.52)]).state, 'cash-up-strong');
  assert.ok(H([cash(11.40, 11.52)]).title.includes('12'), 'strong up shows qirsh');
  assert.equal(H([cash(11.52, 11.45)]).state, 'cash-down-clear');
  assert.equal(H([cash(11.46, 11.49)]).state, 'cash-up-light');
  assert.equal(H([cash(11.49, 11.46)]).state, 'cash-down-light');
  assert.equal(H([cash(11.46, 11.46), checks(11.80, 11.73)]).state, 'spread-narrowed');
  assert.equal(H([cash(11.46, 11.46), checks(11.70, 11.78)]).state, 'spread-widened');
  assert.ok(H([cash(11.46, 11.46), checks(11.80, 11.73)]).detail.includes('27 قرشاً'), 'spread detail number');
  assert.equal(H([cash(11.46, 11.47), { id: 'GOLD_SCRAP_21', name: 'ذهب كسر 21', oldVal: 1180, newVal: 1201 }]).state, 'gold-up');
  assert.equal(H([cash(11.46, 11.47), { id: 'GOLD_SCRAP_18', name: 'ذهب كسر 18', oldVal: 1030, newVal: 1012 }]).state, 'gold-down');
  assert.equal(H([cash(11.46, 11.46), { id: 'USD_TR', name: 'حوالات تركيا', oldVal: 11.60, newVal: 11.68 }]).state, 'remittance-up');
  assert.equal(H([cash(11.46, 11.46), { id: 'EUR', oldVal: 12.30, newVal: 12.36 }, { id: 'GBP', oldVal: 14.55, newVal: 14.48 }]).state, 'mixed');
  assert.equal(H([cash(11.46, 11.46)]).state, 'calm');
  // Rotation: same state, different seeds -> different phrasing.
  const titles = new Set([0, 1, 2].map(s => H([cash(11.40, 11.52)], s).title));
  assert.equal(titles.size, 3, 'phrasings rotate');
  // No advice/hype words.
  for (const t of titles) assert.ok(!/اشري|بيع|فرصة|مضمون/.test(t), 'no advice in headline');

  const html = buildRichPriceTableHtml({
    title: 'مؤشر الدينار — السوق الموازي',
    subtitle: 'أسعار السوق الموازي الآن · 2026-12-18 · 15:06 بتوقيت طرابلس',
    sections: [
      { label: 'العملات الأجنبية', rows: [
        { name: 'الدولار كاش', value: 11.46, decimals: 2, change: 0.01 },
        { name: 'الدولار صكوك', value: 11.73, decimals: 2, change: -0.03 },
        { name: 'الجنيه المصري', value: 0.2215, decimals: 4, change: 0 }
      ]},
      { label: 'الذهب والمعادن', rows: [
        { name: 'ذهب كسر 21', value: 1201, decimals: 0, change: null }
      ]}
    ]
  });
  assert.ok(html.includes('<table bordered striped compact>'), 'real table markup');
  assert.ok(html.includes('الدولار كاش') && html.includes('<b>11.46</b>'), 'cash row');
  assert.ok(html.includes('▲ 0.01') && html.includes('▼ 0.03'), 'change arrows');
  assert.ok(html.includes('0.2215') && html.includes('ثابت'), 'EGP precision and flat change');
  assert.ok(html.includes('العملات الأجنبية') && html.includes('الذهب والمعادن'), 'section labels');
  assert.ok(html.includes('libya_index_dollar'), 'channel link footer');
  assert.equal(buildRichPriceTableHtml({ title: 'x', subtitle: 'y', sections: [{ rows: [] }] }), null, 'empty -> null');
  assert.equal(buildRichPriceTableHtml({ title: 'x', subtitle: 'y', sections: [{ rows: [{ name: 'a', value: 0, decimals: 2 }] }] }), null, 'invalid value -> null');

  // Escaping: untrusted names cannot break markup.
  const evil = buildRichPriceTableHtml({ title: '<b>x</b>', subtitle: 'y', sections: [{ rows: [{ name: '<script>1</script>', value: 1, decimals: 2 }] }] });
  assert.ok(!evil.includes('<script>'), 'names escaped');

  // Sender: confirmed ok -> true; API refusal, HTTP error, throw -> false (fallback).
  const okFetch = async (url, init) => {
    assert.ok(url.includes('/sendRichMessage'));
    const body = JSON.parse(init.body);
    assert.equal(body.chat_id, '@channel');
    assert.equal(body.rich_message.is_rtl, true);
    return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) };
  };
  assert.equal(await sendRichTelegramMessage('tok', '@channel', html, okFetch), true);
  assert.equal(await sendRichTelegramMessage('tok', '@channel', html, async () => ({ ok: false, json: async () => ({ ok: false }) })), false);
  assert.equal(await sendRichTelegramMessage('tok', '@channel', html, async () => { throw new Error('net'); }), false);
  assert.equal(await sendRichTelegramMessage('', '@channel', html, okFetch), false);

  console.log('rich-telegram tests passed');
})().catch(error => { console.error(error); process.exit(1); });
