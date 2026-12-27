import { Router, Request, Response } from 'express';
import prisma from '../db';
import { PaginationSchema } from '@pr-worker/shared';
import { redactSecrets } from '../utils/redact';

const router = Router();

/** GET /api/v1/activity?page=1&pageSize=20 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { page, pageSize } = PaginationSchema.parse(req.query);
    const skip = (page - 1) * pageSize;

    const [logs, total] = await Promise.all([
      prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.activityLog.count(),
    ]);

    res.json({
      success: true,
      data: logs.map((l) => ({
        ...l,
        message: String(redactSecrets(l.message)),
        metadata: l.metadata ? redactSecrets(JSON.parse(l.metadata)) : undefined,
      })),
      total,
      page,
      pageSize,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch activity' });
  }
});

export default router;
