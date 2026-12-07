import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './db/prisma.js';
import { roomManager } from './game/roomManager.js';
import { createSocketServer } from './socket/index.js';

async function bootstrap() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const io = createSocketServer(httpServer);

  await prisma.$connect();
  logger.info('Connected to PostgreSQL');

  httpServer.listen(env.PORT, () => {
    logger.info(`DoodleVerse server listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    await roomManager.shutdown();
    io.close();
    httpServer.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Server failed to start', { err: String(err) });
  process.exit(1);
});
