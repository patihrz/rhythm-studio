import { Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { isLanBrowserRequest, isLoopbackRequest } from '../utils/lanAccess';
import { PanelAccessService } from '../services/panelAccessService';

export async function requirePanelAccess(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const localToken = req.headers['x-local-token'] ?? req.query['token'];
    if (localToken && localToken === config.localAuthToken) {
      next();
      return;
    }

    const lan = isLanBrowserRequest(req);
    if (!lan && isLoopbackRequest(req)) {
      next();
      return;
    }

    const pinSet = await PanelAccessService.hasPin();
    if (!pinSet) {
      res.status(403).json({
        success: false,
        error: 'Akses dari HP dikunci. Atur PIN panel di Pengaturan pada laptop dulu.',
      });
      return;
    }

    const pinHeader = req.headers['x-panel-pin'];
    const pin = Array.isArray(pinHeader) ? pinHeader[0] : pinHeader;
    if (await PanelAccessService.verifyPin(typeof pin === 'string' ? pin : '')) {
      next();
      return;
    }

    res.status(401).json({ success: false, error: 'PIN panel diperlukan.' });
  } catch {
    res.status(500).json({ success: false, error: 'Gagal memeriksa akses panel.' });
  }
}
