import { Router, Request, Response } from 'express';
import { SaveNotificationSettingsSchema, TestNotificationSchema } from '@pr-worker/shared';
import { NotificationService } from '../services/notificationService';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  try {
    const data = await NotificationService.getPublicSettings();
    res.json({ success: true, data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal memuat pengaturan notifikasi';
    res.status(500).json({ success: false, error: msg });
  }
});

router.put('/', async (req: Request, res: Response) => {
  try {
    const body = SaveNotificationSettingsSchema.parse(req.body || {});
    const data = await NotificationService.saveSettings(body);
    res.json({ success: true, data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Pengaturan notifikasi tidak valid';
    res.status(400).json({ success: false, error: msg });
  }
});

router.post('/test', async (req: Request, res: Response) => {
  try {
    const body = TestNotificationSchema.parse(req.body || {});
    const data = await NotificationService.testChannel(body);
    res.json({ success: data.success, data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Tes notifikasi gagal';
    res.status(400).json({ success: false, error: msg });
  }
});

export default router;
