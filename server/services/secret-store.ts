// MIRRORED FILE: byte-identical copy exists in the paired repository
// (Dollar <-> worker_server) at the same path. The services deploy
// independently on Render, so there is no shared package; change BOTH
// copies and their tests in the same batch. See DUPLICATION-AR.md in
// worker_server for the inventory and the shared-package plan.
import crypto from 'crypto';

// تشفير تطبيقي لبيانات الاعتماد المحفوظة في قاعدة البيانات (app_config و
// server_config وSQLite): AES-256-GCM بمفتاح مشتق من CREDENTIAL_ENCRYPTION_KEY.
// القيم القديمة النصية تُقرأ كما هي وتتحول مشفرة عند أول حفظ. إن غاب المفتاح
// يبقى النظام عاملاً بالنصي مع تحذير واضح، وإن وُجدت قيمة مشفرة بلا مفتاح
// صحيح يفشل فكها بخطأ عام لا يعرض أي قيمة، فيمنع الحفظ فوقها.
const PREFIX = 'enc:v1:';
export const SECRET_CONFIG_KEYS = [
  'telegramApiHash', 'telegramSessionString', 'telegramBotToken',
  'facebookAccessToken', 'whatsappAuth', 'adminPassword',
] as const;

let warnedMissingKey = false;
function encryptionKey(): Buffer | null {
  const raw = (process.env.CREDENTIAL_ENCRYPTION_KEY || '').trim();
  if (raw.length < 32) {
    if (!warnedMissingKey) {
      warnedMissingKey = true;
      console.warn('[Secrets] CREDENTIAL_ENCRYPTION_KEY غير مضبوط (32 حرفاً فأكثر)؛ بيانات الاعتماد تُحفظ نصياً كما قبل. أضفه في Render للخدمتين بالقيمة نفسها لتفعيل التشفير.');
    }
    return null;
  }
  return crypto.createHash('sha256').update(raw).digest();
}

export function isEncryptedSecret(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(PREFIX);
}

/** Encrypt any JSON-serializable secret; null when no key is configured. */
export function encryptSecretValue(value: unknown): string | null {
  const key = encryptionKey();
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), data].map(part => part.toString('base64url')).join('.');
}

/** Plaintext legacy values pass through; encrypted ones must decrypt. */
export function decryptSecretValue(value: unknown): unknown {
  if (!isEncryptedSecret(value)) return value;
  const key = encryptionKey();
  if (!key) throw new Error('Encrypted credential cannot be read: CREDENTIAL_ENCRYPTION_KEY is missing.');
  try {
    const [iv, tag, data] = value.slice(PREFIX.length).split('.').map(part => Buffer.from(part, 'base64url'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8'));
  } catch {
    throw new Error('Encrypted credential cannot be read: wrong CREDENTIAL_ENCRYPTION_KEY or corrupted value.');
  }
}

const clone = (config: object) => JSON.parse(JSON.stringify(config)) as Record<string, unknown>;

/**
 * Copy of config with secret fields encrypted for storage. A secret whose
 * plaintext still equals the baseline reuses the baseline ciphertext, so an
 * unchanged save stays a no-op instead of re-encrypting with a fresh IV.
 */
export function encodeConfigSecrets(config: object, baseline?: Record<string, unknown> | null): Record<string, unknown> {
  const encoded = clone(config);
  for (const key of SECRET_CONFIG_KEYS) {
    const value = encoded[key];
    if (value === undefined || value === null || value === '' ||
        (typeof value === 'object' && !Object.keys(value as object).length)) continue;
    const base = baseline?.[key];
    if (isEncryptedSecret(base)) {
      try {
        if (JSON.stringify(decryptSecretValue(base)) === JSON.stringify(value)) { encoded[key] = base; continue; }
      } catch { /* baseline unreadable: encrypt the current value afresh */ }
    }
    encoded[key] = encryptSecretValue(value) ?? value;
  }
  return encoded;
}

/** Copy of a stored config with secret fields decrypted; throws generically. */
export function decodeConfigSecrets(config: object): Record<string, unknown> {
  const decoded = clone(config);
  for (const key of SECRET_CONFIG_KEYS) {
    if (decoded[key] !== undefined) decoded[key] = decryptSecretValue(decoded[key]);
  }
  return decoded;
}

/** Encrypt a whole server_config string value (session bundles, VAPID keys). */
export function encodeSecretString(value: string): string {
  if (isEncryptedSecret(value) || value === '{}') return value;
  return encryptSecretValue(value) ?? value;
}

export function decodeSecretString(value: string): string {
  const decoded = decryptSecretValue(value);
  if (typeof decoded !== 'string') throw new Error('Encrypted credential cannot be read: unexpected shape.');
  return decoded;
}
