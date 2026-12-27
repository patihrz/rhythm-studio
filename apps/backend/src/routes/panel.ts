import { Router, Request, Response } from 'express';
import { isLanBrowserRequest, isLoopbackRequest } from '../utils/lanAccess';
import { PanelAccessService } from '../services/panelAccessService';

const router = Router();

router.get('/status', async (req: Request, res: Response) => {
  try {
    const pinSet = await PanelAccessService.hasPin();
    const lanClient = isLanBrowserRequest(req);
    res.json({
      success: true,
      data: {
        pinSet,
        lanClient,
        loopback: isLoopbackRequest(req),
        pinRequired: lanClient,
      },
    });
  } catch {
    res.status(500).json({ success: false, error: 'Gagal membaca status akses panel.' });
  }
});

router.post('/unlock', async (req: Request, res: Response) => {
  try {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    const ok = await PanelAccessService.verifyPin(pin);
    if (!ok) {
      res.status(401).json({ success: false, error: 'PIN salah.' });
      return;
    }
    res.json({ success: true, data: { unlocked: true } });
  } catch {
    res.status(500).json({ success: false, error: 'Gagal membuka panel.' });
  }
});

router.post('/pin', async (req: Request, res: Response) => {
  try {
    if (!isLoopbackRequest(req) || isLanBrowserRequest(req)) {
      res.status(403).json({
        success: false,
        error: 'PIN hanya bisa diatur dari laptop/PC tempat Rhythm Studio berjalan.',
      });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin : '';
    await PanelAccessService.setPin(pin);
    res.json({ success: true, data: { pinSet: true } });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Gagal menyimpan PIN.';
    res.status(400).json({ success: false, error: msg });
  }
});

export default router;
