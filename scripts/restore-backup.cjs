#!/usr/bin/env node
/**
 * Restore a lyd-index backup document (see BACKUP-RESTORE-AR.md).
 *
 * Dry-run by default: verifies checksum, scans for secrets and prints row
 * counts without touching any database.
 *
 *   node scripts/restore-backup.cjs <backup.json.gz>
 *
 * Apply (writes!) requires explicit flags and server-only credentials:
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/restore-backup.cjs <backup.json.gz> --apply --confirm RESTORE
 *
 * Intended for a fresh/empty project or emptied tables. Rate rows are
 * inserted; config rows are upserted and existing secrets in app_config are
 * preserved (the backup never contains them).
 */
const fs = require('node:fs');
const crypto = require('node:crypto');
const zlib = require('node:zlib');

const SECRET_KEY = /(token|secret|password|passwd|session|auth|credential|api[_-]?hash|api[_-]?id|chat[_-]?id|private|cookie|bearer)/i;
const BOT_TOKEN_VALUE = /\b\d{6,}:[A-Za-z0-9_-]{25,}\b/;

function findSecrets(value, path = '$', hits = []) {
  if (Array.isArray(value)) value.forEach((item, i) => findSecrets(item, `${path}[${i}]`, hits));
  else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (SECRET_KEY.test(key)) hits.push(`${path}.${key}`);
      findSecrets(item, `${path}.${key}`, hits);
    }
  } else if (typeof value === 'string' && BOT_TOKEN_VALUE.test(value)) hits.push(path);
  return hits;
}

function loadBackup(file) {
  const payload = JSON.parse(zlib.gunzipSync(fs.readFileSync(file)).toString('utf8'));
  if (payload.format !== 'lyd-index-backup' || payload.version !== 1) throw new Error('صيغة النسخة غير معروفة');
  const { checksum, ...base } = payload;
  const actual = crypto.createHash('sha256').update(JSON.stringify(base)).digest('hex');
  if (actual !== checksum) throw new Error('بصمة النسخة لا تطابق محتواها؛ لا تستعد منها');
  const secrets = findSecrets(payload);
  if (secrets.length) throw new Error('وجدت حقولاً سرية في النسخة، توقف: ' + secrets.join(', '));
  return payload;
}

async function rest(base, key, method, path, body, extraHeaders = {}) {
  const res = await fetch(`${base}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
      Prefer: 'return=minimal', ...extraHeaders
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000)
  });
  if (!res.ok) throw new Error(`${method} ${path} -> HTTP ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function insertBatches(base, key, table, rows, upsertConflict) {
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    if (upsertConflict) {
      await rest(base, key, 'POST', `${table}?on_conflict=${upsertConflict}`, chunk,
        { Prefer: 'return=minimal,resolution=merge-duplicates' });
    } else {
      await rest(base, key, 'POST', table, chunk);
    }
    console.log(`  ${table}: ${Math.min(i + 500, rows.length)}/${rows.length}`);
  }
}

async function apply(payload) {
  const base = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!base || !key) throw new Error('يلزم SUPABASE_URL وSUPABASE_SERVICE_ROLE_KEY في البيئة (لا تكتبهما في ملف داخل المستودع)');
  // app_config: merge backup settings over existing row, preserving any
  // secrets already configured in the target project.
  const existing = await rest(base, key, 'GET', 'app_config?select=config&id=eq.1');
  const merged = { ...(existing?.[0]?.config || {}), ...payload.appConfig };
  await rest(base, key, 'POST', 'app_config?on_conflict=id', [{ id: 1, config: merged }],
    { Prefer: 'return=minimal,resolution=merge-duplicates' });
  console.log('  app_config: 1');
  if (payload.serverConfig?.length) {
    await insertBatches(base, key, 'server_config',
      payload.serverConfig.map(row => ({ key: row.key, value: row.value, updated_at: new Date().toISOString() })), 'key');
  }
  // Extraction terms restore through app_config.config.terms above.
  // currency_terms does not exist in production Supabase (Worker SQLite
  // only), so legacy backups carrying that table are ignored here rather
  // than failing the whole restore on a missing table.
  await insertBatches(base, key, 'broadcast_state', payload.tables.broadcast_state || [], 'term_id');
  await insertBatches(base, key, 'rate_history_daily', payload.tables.rate_history_daily || [], 'source_table,local_date');
  for (const table of ['official_rates', 'parallel_rates', 'metal_rates', 'price_changes_log']) {
    await insertBatches(base, key, table, payload.tables[table] || []);
  }
}

async function main() {
  const [file, ...flags] = process.argv.slice(2);
  if (!file) throw new Error('الاستعمال: node scripts/restore-backup.cjs <backup.json.gz> [--apply --confirm RESTORE]');
  const payload = loadBackup(file);
  console.log(`نسخة سليمة البصمة، أُنشئت ${payload.createdAt}`);
  for (const [table, count] of Object.entries(payload.counts)) console.log(`  ${table}: ${count}`);
  if (payload.warnings?.length) console.log('تحذيرات النسخة:', payload.warnings.join('؛ '));
  if (!flags.includes('--apply')) {
    console.log('وضع تجريبي: لم يُكتب شيء. للإعادة الفعلية أضف --apply --confirm RESTORE مع متغيري Supabase.');
    return;
  }
  if (!flags.includes('--confirm') || flags[flags.indexOf('--confirm') + 1] !== 'RESTORE') {
    throw new Error('الإعادة الفعلية تحتاج --confirm RESTORE صراحة');
  }
  await apply(payload);
  console.log('اكتملت الاستعادة. أعد تشغيل Worker وWeb ثم تحقق من اللوحة والأسعار.');
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exit(1); });
module.exports = { loadBackup, findSecrets, apply };
