import express from 'express';
import crypto from 'crypto';
import { refreshSavedParallelRates } from '../services/db.service';
import { broadcastRateChanges } from '../services/social.service';
import { sanitizeErrorMessage } from '../utils/logger';

const router = express.Router();

// ─── Auth middleware: يتحقق من WORKER_INTERNAL_SECRET ───
function requireWorkerSecret(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const configured = (process.env.WORKER_INTERNAL_SECRET || '').trim();
  const provided = (
    (req.headers['x-worker-secret'] as string) ||
    (req.headers['authorization'] as string || '').replace('Bearer ', '')
  ).trim();

  if (!configured || !provided) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  try {
    const a = crypto.createHash('sha256').update(configured).digest();
    const b = crypto.createHash('sha256').update(provided).digest();
    if (!crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ success: false, message: 'Forbidden' });
      return;
    }
  } catch {
    res.status(500).json({ success: false, message: 'Verification error' });
    return;
  }
  next();
}

// ─── POST /api/internal/manual-broadcast ───
// يستقبل تحديثات يدوية من Web Server وينشرها على Facebook وTelegram
router.post(['/manual-broadcast', '/queue-saved-rates'], requireWorkerSecret, async (
  req: express.Request,
  res: express.Response
): Promise<void> => {
  try {
    const { updates, target } = req.body as {
      updates: { id: string; name: string; oldVal: number; newVal: number; flag: string }[];
      target?: 'all' | 'telegram' | 'facebook';
    };

    if (!Array.isArray(updates) || updates.length === 0 || updates.length > 100 ||
        (target !== undefined && !['all', 'telegram', 'facebook'].includes(target)) ||
        updates.some(u => !u || typeof u.id !== 'string' || typeof u.name !== 'string' ||
          u.name.length > 200 || typeof u.flag !== 'string' ||
          !Number.isFinite(u.oldVal) || !Number.isFinite(u.newVal) || u.newVal <= 0)) {
      if (!res.headersSent) {
        res.status(400).json({ success: false, message: 'لا توجد تحديثات للنشر' });
      }
      return;
    }

    const queueOnly = req.path === '/queue-saved-rates';
    if (!await refreshSavedParallelRates(updates)) {
      if (!res.headersSent && !res.destroyed) res.status(409).json({ success: false, message: 'تغيّرت الأسعار المحفوظة قبل إضافة التحديثات إلى الطابور.' });
      return;
    }
    if (queueOnly) {
      await broadcastRateChanges(updates, false, 'all', false);
      if (!res.headersSent && !res.destroyed) res.status(202).json({ success: true, message: 'تم تسليم الأسعار المحفوظة إلى مسار النشر التلقائي.' });
      return;
    }

    const resolvedTarget = target || 'all';

    console.log(`[Manual Broadcast] طلب نشر يدوي: ${updates.length} عملة/معدن على ${resolvedTarget}`);

    // نشر فوري بدون شروط (isManual = true)
    await broadcastRateChanges(
      updates,
      false,       // isTest
      resolvedTarget,
      true         // isManual
    );

    console.log(`[Manual Broadcast] ✅ تم النشر بنجاح على ${resolvedTarget}`);
    if (!res.headersSent) {
      res.json({
        success: true,
        message: `تم النشر بنجاح على ${resolvedTarget} (${updates.length} صنف)`
      });
    }

  } catch (err: any) {
    const safeMsg = sanitizeErrorMessage(err) || 'خطأ غير معروف';
    console.error('[Manual Broadcast] ❌ فشل النشر:', safeMsg);
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        message: `فشل النشر: ${safeMsg}`
      });
    }
  }
});

import { whatsappManager } from '../services/whatsapp.service';

// ─── WhatsApp Management (called from Web Admin Panel) ───
router.post('/whatsapp/toggle-auto', requireWorkerSecret, (req, res) => {
  if (typeof req.body?.enabled !== 'boolean') {
    res.status(400).json({ success: false, error: 'enabled must be boolean' });
    return;
  }
  whatsappManager.setAutoProcess(req.body.enabled);
  res.json({ success: true, data: whatsappManager.getStatus() });
});

router.get('/whatsapp/status', requireWorkerSecret, (
  req: express.Request,
  res: express.Response
): void => {
  try {
    const status = whatsappManager.getStatus();
    res.json({ success: true, data: status });
  } catch (err: any) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err) || 'Internal error' });
  }
});

router.post('/whatsapp/init', requireWorkerSecret, async (
  req: express.Request,
  res: express.Response
): Promise<void> => {
  try {
    whatsappManager.initClient().catch(err => console.error('[WhatsApp] init error:', sanitizeErrorMessage(err)));
    res.json({ success: true, message: 'جاري تهيئة واتساب...' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err) || 'Internal error' });
  }
});

router.post('/whatsapp/disconnect', requireWorkerSecret, async (
  req: express.Request,
  res: express.Response
): Promise<void> => {
  try {
    await whatsappManager.disconnect();
    res.json({ success: true, message: 'تم قطع الاتصال بنجاح' });
  } catch (err: any) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err) || 'Internal error' });
  }
});

router.get('/whatsapp/qr', requireWorkerSecret, (
  req: express.Request,
  res: express.Response
): void => {
  try {
    const status = whatsappManager.getStatus();
    res.json({ success: true, data: { qr: status.qrCodeUrl || null } });
  } catch (err: any) {
    res.status(500).json({ success: false, error: sanitizeErrorMessage(err) || 'Internal error' });
  }
});

export default router;
