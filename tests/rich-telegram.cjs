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
  const { buildRichPriceTableHtml, sendRichTelegramMessage } = mod.exports;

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
