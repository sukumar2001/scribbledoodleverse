import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { roomManager } from '../game/roomManager.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      db: 'connected',
      uptimeSeconds: Math.floor(process.uptime()),
      stats: roomManager.getStats(),
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'degraded',
      db: 'disconnected',
      error: err instanceof Error ? err.message : 'Database check failed',
    });
  }
});
