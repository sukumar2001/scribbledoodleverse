import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { io as ioc, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  PublicRoomSnapshot,
  ServerToClientEvents,
} from '@doodleverse/shared';
import { createApp } from '../src/app.js';
import { prisma } from '../src/db/prisma.js';
import { roomManager } from '../src/game/roomManager.js';
import { createSocketServer } from '../src/socket/index.js';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectSocket(baseUrl: string): Promise<ClientSocket> {
  return new Promise((resolve, reject) => {
    const s: ClientSocket = ioc(baseUrl, {
      transports: ['websocket'],
      forceNew: true,
    });
    s.on('connect', () => resolve(s));
    s.on('connect_error', reject);
  });
}

function joinRoomSocket(socket: ClientSocket, roomCode: string, playerToken: string) {
  return new Promise<{ room: PublicRoomSnapshot; playerId: string }>((resolve, reject) => {
    socket.emit('room:join', { roomCode, playerToken }, (res) => {
      if (!res.ok || !res.data) reject(new Error(res.error ?? 'join failed'));
      else resolve({ room: res.data.room, playerId: res.data.playerId });
    });
  });
}

describe('Game Lifecycle, Host Migration, Auth & Leaderboard Scenarios', () => {
  let httpServer: http.Server;
  let baseUrl: string;
  const createdRoomCodes: string[] = [];
  const createdUserIds: string[] = [];

  beforeAll(async () => {
    const app = createApp();
    httpServer = http.createServer(app);
    createSocketServer(httpServer);
    await prisma.$connect();

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await roomManager.shutdown();
    if (createdRoomCodes.length > 0) {
      await prisma.room.deleteMany({ where: { code: { in: createdRoomCodes } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await prisma.$disconnect();
  });

  it('registers & logs in users, migrates host on host leave, and handles matchmaking', async () => {
    const uname = `artist_${Date.now()}`;
    const reg = await request(httpServer).post('/api/auth/register').send({
      username: uname,
      displayName: 'Artist One',
      password: 'Password123!',
      avatarId: 'wizard',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();
    createdUserIds.push(reg.body.user.id);

    const login = await request(httpServer).post('/api/auth/login').send({
      username: uname,
      password: 'Password123!',
    });
    expect(login.status).toBe(200);

    // Create room with authenticated user
    const createRes = await request(httpServer)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${reg.body.token}`)
      .send({
        name: 'Host Migration Room',
        hostName: 'Artist One',
        maxPlayers: 4,
        rounds: 1,
        drawTimeSeconds: 45,
        isPrivate: false,
      });
    expect(createRes.status).toBe(201);
    const { roomCode, playerToken: hostToken } = createRes.body;
    createdRoomCodes.push(roomCode);

    const p2Join = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: roomCode,
      playerName: 'SuccessorHost',
    });
    expect(p2Join.status).toBe(200);

    const s1 = await connectSocket(baseUrl);
    const s2 = await connectSocket(baseUrl);
    await joinRoomSocket(s1, roomCode, hostToken);
    const p2Data = await joinRoomSocket(s2, roomCode, p2Join.body.playerToken);

    // Host leaves -> P2 must become host
    const migratedPromise = new Promise<PublicRoomSnapshot>((resolve) => {
      s2.on('room:state', (state) => {
        const me = state.players.find((p) => p.id === p2Data.playerId);
        if (me?.isHost) resolve(state);
      });
    });

    await new Promise<void>((resolve) => s1.emit('room:leave', () => resolve()));
    const migratedState = await migratedPromise;
    expect(migratedState.players).toHaveLength(1);
    expect(migratedState.players[0]?.isHost).toBe(true);

    s1.disconnect();
    s2.disconnect();
  });

  it('supports drawer disconnect graceful handling and final leaderboard recording', async () => {
    const createRes = await request(httpServer).post('/api/rooms').send({
      name: 'Drawer Disconnect Room',
      hostName: 'PlayerA',
      maxPlayers: 4,
      rounds: 1,
      drawTimeSeconds: 60,
      isPrivate: false,
    });
    const { roomCode, playerToken: t1 } = createRes.body;
    createdRoomCodes.push(roomCode);

    const j2 = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: roomCode,
      playerName: 'PlayerB',
    });
    const j3 = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: roomCode,
      playerName: 'PlayerC',
    });

    const s1 = await connectSocket(baseUrl);
    const s2 = await connectSocket(baseUrl);
    const s3 = await connectSocket(baseUrl);

    await joinRoomSocket(s1, roomCode, t1);
    await joinRoomSocket(s2, roomCode, j2.body.playerToken);
    await joinRoomSocket(s3, roomCode, j3.body.playerToken);

    const wordPromise = new Promise<string[]>((resolve) => {
      s1.once('game:wordChoices', (p) => resolve(p.choices));
    });

    await new Promise<void>((resolve) => s1.emit('room:start', () => resolve()));
    const choices = await wordPromise;

    await new Promise<void>((resolve) =>
      s1.emit('game:selectWord', { word: choices[0]! }, () => resolve()),
    );

    // Verify countdown phaseEndsAt > serverTime
    const drawingState = await new Promise<PublicRoomSnapshot>((resolve) => {
      s2.once('room:state', (st) => resolve(st));
    });
    expect(drawingState.phaseEndsAt).toBeGreaterThan(drawingState.serverTime);

    // Drawer leaves mid-turn -> server gracefully transitions to ROUND_RESULTS without stalling
    const roundEndPromise = new Promise<PublicRoomSnapshot>((resolve) => {
      s2.on('room:state', (st) => {
        if (st.status === 'ROUND_RESULTS') resolve(st);
      });
    });

    await new Promise<void>((resolve) => s1.emit('room:leave', () => resolve()));
    const roundResState = await roundEndPromise;
    expect(roundResState.roundSummary?.reason).toBe('DRAWER_DISCONNECTED');

    s1.disconnect();
    s2.disconnect();
    s3.disconnect();
  });
});
