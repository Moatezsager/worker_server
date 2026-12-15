import express from 'express';
import { requireAdmin } from '../middleware/auth';
import { buildStudioIdeas, getStudioAsset, getStudioJob, startStudioRender } from '../services/reel-studio.service';

const router = express.Router();
const base = '/api/dashboard/reel-studio';
router.use(base, requireAdmin, (_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
router.post(base + '/ideas', async (req, res) => {
  try { res.json(await buildStudioIdeas(req.body)); }
  catch (error) { if (!res.headersSent && !res.destroyed) res.status(422).json({ error: (error as Error).message }); }
});
router.post(base + '/render', (req, res) => {
  try { res.status(202).json(startStudioRender(req.body)); }
  catch (error) { res.status(409).json({ error: (error as Error).message }); }
});
router.get(base + '/jobs/:id', (req, res) => {
  const job = getStudioJob(req.params.id);
  if (!job) return res.status(404).json({ error: 'انتهت صلاحية المعاينة أو أُعيد تشغيل الخادم.' });
  res.json(job);
});
router.get(base + '/jobs/:id/:asset', (req, res) => {
  const file = getStudioAsset(req.params.id, req.params.asset);
  if (!file) return res.sendStatus(404);
  if (req.query.download === '1') res.attachment(req.params.asset);
  res.sendFile(file, { cacheControl: false }, error => { if (error && !res.headersSent) res.sendStatus(404); });
});
export default router;
