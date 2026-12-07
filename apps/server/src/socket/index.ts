import { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import {
  chatSendSchema,
  drawEndSchema,
  drawMoveSchema,
  drawStartSchema,
  reactionSendSchema,
  updateRoomSettingsSchema,
  wordSelectSchema,
  type ClientToServerEvents,
  type InterServerEvents,
  type ServerToClientEvents,
  type SocketData,
} from '@doodleverse/shared';
import { allowedOrigins } from '../config/env.js';
import { logger } from '../config/logger.js';
import { roomManager } from '../game/roomManager.js';
import { SocketRateLimiter } from '../middleware/rateLimiter.js';

export function createSocketServer(httpServer: HttpServer) {
  const io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    httpServer,
    {
      cors: {
        origin: (origin, callback) => {
          if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
            callback(null, true);
            return;
          }
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        },
        credentials: true,
      },
      transports: ['websocket', 'polling'],
      pingTimeout: 20_000,
      pingInterval: 10_000,
    },
  );

  roomManager.attachIO(io);
  const limiter = new SocketRateLimiter();

  io.on('connection', (socket) => {
    roomManager.trackSocketConnect(socket.id);
    socket.emit('stats:online', roomManager.getStats());

    socket.on('room:join', async (payload, ack) => {
      if (typeof ack !== 'function') return;
      if (!payload?.roomCode || !payload?.playerToken) {
        ack({ ok: false, error: 'Missing room code or player token' });
        return;
      }

      try {
        const res = await roomManager.handleSocketJoin(socket, payload.roomCode, payload.playerToken);
        if (!res.ok) {
          ack({ ok: false, error: res.error });
          return;
        }
        ack({
          ok: true,
          data: {
            room: res.room,
            playerId: res.playerId,
            canvas: {
              strokes: res.strokes,
              canRedo: res.canRedo,
            },
          },
        });
      } catch (err) {
        logger.error('room:join failed', { err: String(err) });
        ack({ ok: false, error: 'Failed to join room' });
      }
    });

    socket.on('room:leave', async (ack) => {
      const res = await roomManager.handleLeave(socket);
      ack?.(res);
    });

    socket.on('room:ready', async (payload, ack) => {
      const res = await roomManager.handleReadyToggle(socket, Boolean(payload?.isReady));
      ack?.(res);
    });

    socket.on('room:start', async (ack) => {
      const res = await roomManager.handleStartGame(socket);
      ack?.(res);
    });

    socket.on('room:playAgain', async (ack) => {
      const res = await roomManager.handleStartGame(socket);
      ack?.(res);
    });

    socket.on('room:returnToLobby', async (ack) => {
      const res = await roomManager.handleReturnToLobby(socket);
      ack?.(res);
    });

    socket.on('room:updateSettings', async (payload, ack) => {
      const parsed = updateRoomSettingsSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid settings' });
        return;
      }
      const res = await roomManager.handleUpdateSettings(socket, parsed.data);
      ack?.(res);
    });

    socket.on('room:kick', async (payload, ack) => {
      if (!payload?.targetPlayerId) {
        ack?.({ ok: false, error: 'Missing target player id' });
        return;
      }
      const res = await roomManager.handleKickPlayer(socket, payload.targetPlayerId);
      ack?.(res);
    });

    socket.on('room:close', async (ack) => {
      const res = await roomManager.handleCloseRoom(socket);
      ack?.(res);
    });

    socket.on('game:selectWord', async (payload, ack) => {
      const parsed = wordSelectSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid word selection' });
        return;
      }
      const res = await roomManager.handleWordSelect(socket, parsed.data.word);
      ack?.(res.ok ? { ok: true, data: { selectedWord: res.selectedWord! } } : { ok: false, error: res.error });
    });

    socket.on('game:revealHint', async (ack) => {
      if (!limiter.consume(`${socket.id}:hint`, 4, 10_000)) {
        ack?.({ ok: false, error: 'Slow down before revealing another hint!' });
        return;
      }
      const res = await roomManager.handleRevealHint(socket);
      ack?.(res.ok ? { ok: true, data: { wordHint: res.wordHint! } } : { ok: false, error: res.error });
    });

    // Drawing events (strictly validated + drawer-authorized inside roomManager + rate limited)
    socket.on('draw:start', (payload) => {
      if (!limiter.consume(`${socket.id}:draw`, 300, 10_000)) return;
      const parsed = drawStartSchema.safeParse(payload);
      if (!parsed.success) return;
      roomManager.handleDrawStart(socket, parsed.data);
    });

    socket.on('draw:move', (payload) => {
      if (!limiter.consume(`${socket.id}:draw`, 600, 10_000)) return;
      const parsed = drawMoveSchema.safeParse(payload);
      if (!parsed.success) return;
      roomManager.handleDrawMove(socket, parsed.data);
    });

    socket.on('draw:end', (payload) => {
      const parsed = drawEndSchema.safeParse(payload);
      if (!parsed.success) return;
      roomManager.handleDrawEnd(socket, parsed.data);
    });

    socket.on('draw:undo', () => {
      if (!limiter.consume(`${socket.id}:drawAction`, 30, 10_000)) return;
      roomManager.handleDrawUndo(socket);
    });

    socket.on('draw:redo', () => {
      if (!limiter.consume(`${socket.id}:drawAction`, 30, 10_000)) return;
      roomManager.handleDrawRedo(socket);
    });

    socket.on('draw:clear', () => {
      if (!limiter.consume(`${socket.id}:drawAction`, 15, 10_000)) return;
      roomManager.handleDrawClear(socket);
    });

    socket.on('chat:send', async (payload, ack) => {
      if (!limiter.consume(`${socket.id}:chat`, 8, 5_000)) {
        ack?.({ ok: false, error: 'You are sending messages too fast. Slow down!' });
        return;
      }
      const parsed = chatSendSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: parsed.error.errors[0]?.message ?? 'Invalid message' });
        return;
      }
      const res = await roomManager.handleChatSend(socket, parsed.data.message);
      ack?.(res.ok ? { ok: true, data: { matched: res.matched } } : { ok: false, error: res.error });
    });

    socket.on('reaction:send', (payload) => {
      if (!limiter.consume(`${socket.id}:reaction`, 6, 5_000)) return;
      const parsed = reactionSendSchema.safeParse(payload);
      if (!parsed.success) return;
      roomManager.handleReactionSend(socket, parsed.data.emoji);
    });

    socket.on('disconnect', async () => {
      limiter.clearPrefix(`${socket.id}:`);
      roomManager.trackSocketDisconnect(socket.id);
      await roomManager.handleSocketDisconnect(socket);
    });
  });

  return io;
}
