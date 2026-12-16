import crypto from 'crypto';
import { db, supabase, supabaseKey } from '../db';

/**
 * Long-lived, revocable device tokens for the Android admin app.
 *
 * The browser dashboard keeps its 12-hour in-memory session cookie. The
 * phone app instead exchanges the admin password once for a device token
 * (180 days) that is stored on the device encrypted, and only its SHA-256
 * hash is kept here, in the private server_config table (SQLite locally,
 * Supabase remotely, same pattern as other worker state). Revoking a
 * device takes effect on the next request after the short registry cache.
 */
const REGISTRY_KEY = 'worker_admin_devices';
const DEVICE_TOKEN_TTL_MS = 180 * 24 * 60 * 60 * 1000;
const REGISTRY_CACHE_MS = 60 * 1000;
const MAX_DEVICES = 20;

export interface AdminDevice {
  id: string;
  name: string;
  hash: string;
  createdAt: number;
  expiresAt: number;
  revoked: boolean;
}

let registryCache: AdminDevice[] | null = null;
let registryCacheAt = 0;
let registryLoad: Promise<AdminDevice[]> | null = null;
let registryMutation: Promise<unknown> = Promise.resolve();
function serializeRegistryMutation<T>(run: () => Promise<T>): Promise<T> {
  const next = registryMutation.then(run, run);
  registryMutation = next.then(() => {}, () => {});
  return next;
}
const remoteConfigured = () => !!(supabase && supabaseKey && !supabaseKey.includes('dummy'));

function deviceSecret(): string {
  return process.env.API_HMAC_SECRET || process.env.WORKER_INTERNAL_SECRET || '';
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', deviceSecret()).update(payload).digest('hex').substring(0, 32);
}

function parseRegistry(raw: unknown): AdminDevice[] {
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    return list.filter((d: any) => d && typeof d.id === 'string' && /^[a-f0-9]{64}$/.test(d.hash || '') &&
        Number.isFinite(Number(d.expiresAt)) && !seen.has(d.id) && seen.add(d.id))
      .slice(-MAX_DEVICES)
      .map((d: any) => ({
        id: d.id,
        name: String(d.name || 'جهاز').substring(0, 60),
        hash: d.hash,
        createdAt: Number(d.createdAt) || 0,
        expiresAt: Number(d.expiresAt) || 0,
        revoked: d.revoked === true,
      }));
  } catch {
    return [];
  }
}

async function loadRegistry(force = false): Promise<AdminDevice[]> {
  const now = Date.now();
  if (!force && registryCache && now - registryCacheAt < REGISTRY_CACHE_MS) return registryCache;
  if (registryLoad) {
    const loaded = await registryLoad;
    // A forced read (create/revoke/list) must not reuse a load that began
    // before the last mutation; reload once it settles.
    return force ? loadRegistry(true) : loaded;
  }
  registryLoad = (async () => {
    let devices: AdminDevice[] | null = null;
    // Remote first: Render's local disk is ephemeral, Supabase is the record.
    // A successful remote read is authoritative even when empty — falling
    // back to a stale local copy would resurrect revoked/deleted devices.
    // A failed remote read fails closed instead of trusting that copy.
    if (remoteConfigured()) {
      const { data, error } = await (supabase
        .from('server_config').select('value').eq('key', REGISTRY_KEY).maybeSingle() as any)
        .abortSignal(AbortSignal.timeout(8000));
      if (error && !['PGRST205', '42P01'].includes(error.code)) throw new Error('device registry unavailable');
      if (!error) devices = data?.value ? parseRegistry(data.value) : [];
    }
    if (devices === null) {
      devices = [];
      try {
        const row = db?.prepare('SELECT value FROM server_config WHERE key = ?').get(REGISTRY_KEY) as any;
        if (row?.value) devices = parseRegistry(row.value);
      } catch { /* no local copy yet */ }
    }
    registryCache = devices;
    registryCacheAt = Date.now();
    return devices;
  })();
  try {
    return await registryLoad;
  } finally {
    registryLoad = null;
  }
}

async function saveRegistry(devices: AdminDevice[]): Promise<boolean> {
  const value = JSON.stringify(devices.slice(-MAX_DEVICES));
  let localOk = false;
  try {
    db?.prepare('INSERT OR REPLACE INTO server_config (key, value) VALUES (?, ?)').run(REGISTRY_KEY, value);
    localOk = true;
  } catch { /* reported below through remote result */ }
  let remoteOk = false;
  if (remoteConfigured()) {
    try {
      const { error } = await (supabase.from('server_config')
        .upsert({ key: REGISTRY_KEY, value, updated_at: new Date().toISOString() }) as any)
        .abortSignal(AbortSignal.timeout(8000));
      remoteOk = !error;
    } catch { remoteOk = false; }
  }
  registryCache = devices;
  registryCacheAt = Date.now();
  // On Render only the remote copy survives a restart, so a local-only
  // save must not be reported as durable when Supabase is configured.
  return remoteConfigured() ? remoteOk : localOk;
}

export async function createDeviceToken(deviceName: string): Promise<{ token: string; deviceId: string; expiresAt: number } | null> {
  if (!deviceSecret()) return null;
  return serializeRegistryMutation(async () => {
    let devices: AdminDevice[];
    try { devices = [...(await loadRegistry(true))]; } catch { return null; }
    const active = devices.filter(d => !d.revoked && d.expiresAt > Date.now());
    if (active.length >= MAX_DEVICES) return null;
    if (devices.length >= MAX_DEVICES) devices = active; // prune revoked/expired only when full
    const deviceId = crypto.randomBytes(9).toString('hex');
    const expiresAt = Date.now() + DEVICE_TOKEN_TTL_MS;
    const payload = `${deviceId}.${expiresAt}`;
    const token = `lyddev.${payload}.${sign(payload)}`;
    devices.push({
      id: deviceId,
      name: (deviceName || 'هاتف أندرويد').substring(0, 60),
      hash: hashToken(token),
      createdAt: Date.now(),
      expiresAt,
      revoked: false,
    });
    if (!(await saveRegistry(devices))) {
      // Roll the cache back so an unissued token never occupies a slot.
      registryCache = devices.slice(0, -1);
      return null;
    }
    return { token, deviceId, expiresAt };
  });
}

export function parseDeviceToken(token?: string | null): { deviceId: string; expiresAt: number } | null {
  if (!token || typeof token !== 'string' || !deviceSecret()) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'lyddev') return null;
  const [, deviceId, expText, signature] = parts;
  const expiresAt = Number(expText);
  if (!/^[a-f0-9]{18}$/.test(deviceId) || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;
  const expected = sign(`${deviceId}.${expText}`);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { deviceId, expiresAt };
}

export async function verifyDeviceToken(token?: string | null): Promise<boolean> {
  const parsed = parseDeviceToken(token);
  if (!parsed || !token) return false;
  let devices: AdminDevice[];
  try { devices = await loadRegistry(); } catch { return false; }
  const device = devices.find(d => d.id === parsed.deviceId);
  if (!device || device.revoked || device.expiresAt <= Date.now()) return false;
  const a = Buffer.from(hashToken(token.trim()));
  const b = Buffer.from(device.hash);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function listDevices(): Promise<Array<Omit<AdminDevice, 'hash'>>> {
  const devices = await loadRegistry(true);
  return devices.map(({ hash, ...rest }) => rest);
}

export async function revokeDevice(deviceId: string): Promise<boolean> {
  return serializeRegistryMutation(async () => {
    let devices: AdminDevice[];
    try { devices = (await loadRegistry(true)).map(d => ({ ...d })); } catch { return false; }
    const device = devices.find(d => d.id === deviceId);
    if (!device) return false;
    if (device.revoked) return true;
    device.revoked = true;
    // Even if the durable save fails, the cache above keeps this process
    // rejecting the token; the false result tells the caller to retry.
    return saveRegistry(devices);
  });
}
