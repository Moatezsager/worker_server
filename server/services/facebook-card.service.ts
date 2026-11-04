import { getLibyaTimeInfo } from '../utils/helpers';

export async function requestFacebookMarketCard() {
  const url = (process.env.WEB_SERVER_URL || '').trim(), secret = (process.env.WORKER_INTERNAL_SECRET || '').trim();
  if (!url || !secret) throw new Error('إعدادات اتصال Web غير مكتملة لصورة فيسبوك.');
  const response = await fetch(`${url.replace(/\/$/, '')}/api/internal/facebook-market-card`, {
    headers: { 'X-Worker-Secret': secret, 'User-Agent': 'Dollar-Price-Worker/1.0' }, signal: AbortSignal.timeout(25000)
  });
  const card: any = await response.json(), now = Date.now(), generated = Date.parse(card?.generatedAt || '');
  if (!response.ok || card?.success !== true || card.date !== getLibyaTimeInfo(new Date()).dateStr ||
      !Number.isFinite(generated) || generated > now || now - generated > 120000 || typeof card.empty !== 'boolean' ||
      typeof card.revision !== 'string' || !/^[a-f0-9]{64}$/.test(card.revision)) throw new Error(`تعذر استلام صورة فيسبوك حديثة وصحيحة من Web (${response.status}).`);
  if (card.empty) return { empty: true as const, revision: card.revision, caption: '', image: Buffer.alloc(0) };
  if (typeof card.caption !== 'string' || !card.caption.trim() || card.caption.length > 5000 ||
      typeof card.imageBase64 !== 'string' || card.imageBase64.length > 7 * 1024 * 1024 || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(card.imageBase64)) throw new Error('محتوى صورة فيسبوك غير صالح.');
  const image = Buffer.from(card.imageBase64.slice('data:image/png;base64,'.length), 'base64');
  if (image.length < 24 || image.length > 5 * 1024 * 1024 || !image.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) || image.readUInt32BE(16) !== 1600 || image.readUInt32BE(20) < 1000 || image.readUInt32BE(20) > 5000) throw new Error('أبعاد أو حجم صورة فيسبوك غير صالح.');
  return { empty: false as const, revision: card.revision as string, caption: card.caption as string, image };
}
