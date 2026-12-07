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

function joinRoomSocket(
  socket: ClientSocket,
  roomCode: string,
  playerToken: string,
): Promise<{ room: PublicRoomSnapshot; playerId: string }> {
  return new Promise((resolve, reject) => {
    socket.emit('room:join', { roomCode, playerToken }, (res) => {
      if (!res.ok || !res.data) {
        reject(new Error(res.error ?? 'Failed socket join'));
        return;
      }
      resolve({ room: res.data.room, playerId: res.data.playerId });
    });
  });
}

describe('DoodleVerse Multiplayer & API Integration', () => {
  let httpServer: http.Server;
  let baseUrl: string;
  const createdRoomCodes: string[] = [];

  beforeAll(async () => {
    const app = createApp();
    httpServer = http.createServer(app);
    createSocketServer(httpServer);
    await prisma.$connect();

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address();
    if (!addr || typeof addr === 'string') throw new Error('Invalid server address');
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await roomManager.shutdown();
    if (createdRoomCodes.length > 0) {
      await prisma.room.deleteMany({
        where: { code: { in: createdRoomCodes } },
      });
    }
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    await prisma.$disconnect();
  });

  it('creates public & private rooms, enforces passwords, max players, and duplicate names', async () => {
    const pubRes = await request(httpServer).post('/api/rooms').send({
      name: 'Public Canvas Test',
      hostName: 'HostAlice',
      maxPlayers: 2,
      rounds: 2,
      drawTimeSeconds: 45,
      language: 'en',
      difficulty: 'EASY',
      isPrivate: false,
    });

    expect(pubRes.status).toBe(201);
    expect(pubRes.body.roomCode).toBeTruthy();
    createdRoomCodes.push(pubRes.body.roomCode);

    const listRes = await request(httpServer).get('/api/rooms');
    expect(listRes.status).toBe(200);
    expect(listRes.body.rooms.some((r: { code: string }) => r.code === pubRes.body.roomCode)).toBe(true);

    // Duplicate name rejected
    const dupRes = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: pubRes.body.roomCode,
      playerName: 'hostalice',
    });
    expect(dupRes.status).toBe(409);

    // Join second player (fills maxPlayers = 2)
    const p2Res = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: pubRes.body.roomCode,
      playerName: 'Bob',
    });
    expect(p2Res.status).toBe(200);

    // Third player rejected as full
    const fullRes = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: pubRes.body.roomCode,
      playerName: 'Charlie',
    });
    expect(fullRes.status).toBe(409);

    // Private room with password
    const privRes = await request(httpServer).post('/api/rooms').send({
      name: 'Secret Studio',
      hostName: 'HostEve',
      password: 'mySecretPassword',
      isPrivate: true,
      maxPlayers: 4,
      rounds: 2,
      drawTimeSeconds: 60,
    });
    expect(privRes.status).toBe(201);
    createdRoomCodes.push(privRes.body.roomCode);

    // Wrong password rejected
    const wrongPass = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: privRes.body.roomCode,
      playerName: 'Guest1',
      password: 'wrong',
    });
    expect(wrongPass.status).toBe(403);

    // Correct password succeeds
    const rightPass = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: privRes.body.roomCode,
      playerName: 'Guest1',
      password: 'mySecretPassword',
    });
    expect(rightPass.status).toBe(200);
  });

  it('synchronizes lobby, enforces host-only start, drawer-only drawing, word privacy, guessing, scoring, and reconnection', async () => {
    const createRes = await request(httpServer).post('/api/rooms').send({
      name: 'Live Match Room',
      hostName: 'DrawerHost',
      maxPlayers: 6,
      rounds: 1,
      drawTimeSeconds: 60,
      language: 'en',
      difficulty: 'EASY',
      isPrivate: false,
    });
    expect(createRes.status).toBe(201);
    const { roomCode, playerToken: hostToken } = createRes.body;
    createdRoomCodes.push(roomCode);

    const joinRes = await request(httpServer).post('/api/rooms/join').send({
      codeOrName: roomCode,
      playerName: 'GuesserTwo',
    });
    expect(joinRes.status).toBe(200);
    const { playerToken: p2Token } = joinRes.body;

    const hostSocket = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);

    const hostJoin = await joinRoomSocket(hostSocket, roomCode, hostToken);
    const p2Join = await joinRoomSocket(p2Socket, roomCode, p2Token);

    expect(p2Join.room.players).toHaveLength(2);

    // Non-host cannot start game
    const nonHostStart = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      p2Socket.emit('room:start', (res) => resolve(res));
    });
    expect(nonHostStart.ok).toBe(false);

    // Listen for word choices on host (first drawer) and verify guesser never sees word
    const wordChoicesPromise = new Promise<string[]>((resolve) => {
      hostSocket.once('game:wordChoices', (payload) => resolve(payload.choices));
    });
    let guesserSawChoices = false;
    p2Socket.on('game:wordChoices', () => {
      guesserSawChoices = true;
    });

    const startAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket.emit('room:start', (res) => resolve(res));
    });
    expect(startAck.ok).toBe(true);

    const choices = await wordChoicesPromise;
    expect(choices).toHaveLength(3);
    expect(guesserSawChoices).toBe(false);

    const chosenWord = choices[0]!;
    const selectAck = await new Promise<{ ok: boolean }>((resolve) => {
      hostSocket.emit('game:selectWord', { word: chosenWord }, (res) => resolve(res));
    });
    expect(selectAck.ok).toBe(true);

    // Wait briefly for room:state DRAWING
    await new Promise((r) => setTimeout(r, 150));

    // Verify non-drawer draw:start is NOT broadcast
    let unauthorizedStrokeReceived = false;
    hostSocket.once('draw:start', () => {
      unauthorizedStrokeReceived = true;
    });
    p2Socket.emit('draw:start', {
      strokeId: 'bad-stroke',
      tool: 'pencil',
      color: '#FFFFFF',
      size: 6,
      point: { x: 100, y: 100 },
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(unauthorizedStrokeReceived).toBe(false);

    // Drawer draw:start IS broadcast to guesser
    const validStrokePromise = new Promise<{ strokeId: string }>((resolve) => {
      p2Socket.once('draw:start', (payload) => resolve(payload));
    });
    hostSocket.emit('draw:start', {
      strokeId: 'stroke-1',
      tool: 'pencil',
      color: '#06B6D4',
      size: 6,
      point: { x: 120, y: 150 },
    });
    const receivedStroke = await validStrokePromise;
    expect(receivedStroke.strokeId).toBe('stroke-1');

    // Reconnection test: guesser disconnects and reconnects, gets canvas snapshot without duplicate player
    p2Socket.disconnect();
    await new Promise((r) => setTimeout(r, 100));
    const p2Reconnected = await connectSocket(baseUrl);
    const rejoinRes = await new Promise<{
      ok: boolean;
      data?: { room: PublicRoomSnapshot; canvas: { strokes: Array<{ strokeId: string }> } };
    }>((resolve) => {
      p2Reconnected.emit('room:join', { roomCode, playerToken: p2Token }, (res) => resolve(res));
    });
    expect(rejoinRes.ok).toBe(true);
    expect(rejoinRes.data?.room.players).toHaveLength(2);
    expect(rejoinRes.data?.canvas.strokes.some((s) => s.strokeId === 'stroke-1')).toBe(true);
    // Word must NEVER be exposed in public snapshot
    expect(JSON.stringify(rejoinRes.data?.room)).not.toContain(chosenWord.toLowerCase());

    // Drawer cannot guess
    const drawerGuess = await new Promise<{ ok: boolean; data?: { matched?: boolean } }>((resolve) => {
      hostSocket.emit('chat:send', { message: chosenWord }, (res) => resolve(res));
    });
    expect(drawerGuess.data?.matched).toBe(false);

    // Non-drawer cannot reveal hint; drawer CAN reveal hint
    const nonDrawerHint = await new Promise<{ ok: boolean }>((resolve) => {
      p2Reconnected.emit('game:revealHint', (res) => resolve(res));
    });
    expect(nonDrawerHint.ok).toBe(false);

    const drawerHint = await new Promise<{ ok: boolean; data?: { wordHint: string } }>((resolve) => {
      hostSocket.emit('game:revealHint', (res) => resolve(res));
    });
    expect(drawerHint.ok).toBe(true);
    expect(drawerHint.data?.wordHint).toMatch(/[A-Za-z]/);

    // Guesser submits correct word (mixed case + spaces)
    const roundSummaryPromise = new Promise<PublicRoomSnapshot>((resolve) => {
      p2Reconnected.on('room:state', (state) => {
        if (state.status === 'ROUND_RESULTS') resolve(state);
      });
    });

    const guessAck = await new Promise<{ ok: boolean; data?: { matched?: boolean } }>((resolve) => {
      p2Reconnected.emit('chat:send', { message: `  ${chosenWord.toUpperCase()}  ` }, (res) => resolve(res));
    });
    expect(guessAck.ok).toBe(true);
    expect(guessAck.data?.matched).toBe(true);

    const roundResults = await roundSummaryPromise;
    expect(roundResults.roundSummary?.revealedWord).toBe(chosenWord);
    const p2State = roundResults.players.find((p) => p.id === p2Join.playerId);
    const hostState = roundResults.players.find((p) => p.id === hostJoin.playerId);
    expect(p2State?.score).toBe(100);
    expect(hostState?.score).toBe(55); // 25 per guess + 30 all-guessed bonus

    hostSocket.disconnect();
    p2Reconnected.disconnect();
  });
});
