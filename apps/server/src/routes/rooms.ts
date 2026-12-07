import { Router } from 'express';
import {
  createRoomSchema,
  GAME_DEFAULTS,
  joinRoomSchema,
  playerNameSchema,
  type GameLanguage,
  type GameLifecycleState,
  type PublicRoomListItem,
  type WordDifficulty,
} from '@doodleverse/shared';
import { prisma } from '../db/prisma.js';
import { optionalAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { roomManager } from '../game/roomManager.js';
import {
  generateOpaqueToken,
  generateRoomCode,
  hashPassword,
  hashToken,
  sanitizeText,
  verifyPassword,
} from '../utils/security.js';

export const roomsRouter = Router();

async function createUniqueRoomCode(): Promise<string> {
  for (let i = 0; i < 8; i++) {
    const candidate = generateRoomCode(6);
    const existing = await prisma.room.findUnique({ where: { code: candidate }, select: { id: true } });
    if (!existing) return candidate;
  }
  return generateRoomCode(8);
}

roomsRouter.get('/stats', (_req, res) => {
  res.json(roomManager.getStats());
});

roomsRouter.get('/', async (_req, res) => {
  const dbRooms = await prisma.room.findMany({
    where: { isActive: true, isPrivate: false, status: { not: 'CLOSED' } },
    include: {
      _count: { select: { players: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });

  const items: PublicRoomListItem[] = dbRooms.map((r) => {
    const liveCount = roomManager.getActiveRoomCount(r.code);
    const liveStatus = roomManager.getActiveRoomStatus(r.code);
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      hostName: r.hostName,
      playerCount: liveCount ?? r._count.players,
      maxPlayers: r.maxPlayers,
      rounds: r.rounds,
      drawTimeSeconds: r.drawTimeSeconds,
      language: r.language as GameLanguage,
      difficulty: r.difficulty as WordDifficulty,
      isPrivate: r.isPrivate,
      status: (liveStatus ?? r.status) as GameLifecycleState,
      createdAt: r.createdAt.toISOString(),
    };
  });

  res.json({ rooms: items });
});

roomsRouter.get('/:codeOrName', async (req, res) => {
  const query = req.params.codeOrName.trim();
  const room = await prisma.room.findFirst({
    where: {
      isActive: true,
      status: { not: 'CLOSED' },
      OR: [
        { code: query.toUpperCase() },
        { name: { equals: query, mode: 'insensitive' } },
      ],
    },
    include: {
      _count: { select: { players: true } },
    },
  });

  if (!room) {
    res.status(404).json({ error: 'Room not found or no longer active' });
    return;
  }

  const liveCount = roomManager.getActiveRoomCount(room.code);
  const liveStatus = roomManager.getActiveRoomStatus(room.code);

  res.json({
    room: {
      id: room.id,
      code: room.code,
      name: room.name,
      hostName: room.hostName,
      playerCount: liveCount ?? room._count.players,
      maxPlayers: room.maxPlayers,
      rounds: room.rounds,
      drawTimeSeconds: room.drawTimeSeconds,
      language: room.language,
      difficulty: room.difficulty,
      isPrivate: room.isPrivate,
      hasPassword: Boolean(room.passwordHash),
      status: liveStatus ?? room.status,
    },
  });
});

roomsRouter.post('/', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? 'Invalid room configuration' });
    return;
  }

  const data = parsed.data;
  const cleanName = sanitizeText(data.name);
  const cleanHostName = sanitizeText(data.hostName);
  const passwordPlain = data.password?.trim() || '';

  if (data.isPrivate && passwordPlain.length > 0 && passwordPlain.length < 4) {
    res.status(400).json({ error: 'Password must be at least 4 characters' });
    return;
  }

  const passwordHash = passwordPlain ? await hashPassword(passwordPlain) : null;
  const code = await createUniqueRoomCode();
  const playerToken = generateOpaqueToken();
  const playerTokenHash = hashToken(playerToken);

  const created = await prisma.room.create({
    data: {
      code,
      name: cleanName,
      hostName: cleanHostName,
      passwordHash,
      isPrivate: Boolean(data.isPrivate || passwordHash),
      isActive: true,
      status: 'WAITING_FOR_PLAYERS',
      maxPlayers: data.maxPlayers,
      rounds: data.rounds,
      drawTimeSeconds: data.drawTimeSeconds,
      language: data.language,
      difficulty: data.difficulty,
      wordHintsEnabled: data.wordHintsEnabled,
      customWords: data.customWords ?? [],
      players: {
        create: {
          userId: req.authUser?.id ?? null,
          name: cleanHostName,
          avatarId: data.avatarId ?? req.authUser?.avatarId ?? 'astro',
          playerTokenHash,
          isHost: true,
          isReady: false,
          isOnline: false,
        },
      },
    },
    include: {
      players: true,
    },
  });

  const hostPlayer = created.players[0]!;
  await roomManager.ensureRoomLoaded(created.code);

  res.status(201).json({
    roomCode: created.code,
    roomId: created.id,
    playerId: hostPlayer.id,
    playerToken,
  });
});

roomsRouter.post('/join', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = joinRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? 'Invalid join request' });
    return;
  }

  const query = parsed.data.codeOrName.trim();
  const cleanPlayerName = sanitizeText(parsed.data.playerName);
  const passwordInput = parsed.data.password ?? '';

  const room = await prisma.room.findFirst({
    where: {
      isActive: true,
      status: { not: 'CLOSED' },
      OR: [
        { code: query.toUpperCase() },
        { name: { equals: query, mode: 'insensitive' } },
      ],
    },
    include: {
      players: true,
    },
  });

  if (!room) {
    res.status(404).json({ error: 'Room not found or has closed' });
    return;
  }

  if (room.passwordHash) {
    if (!passwordInput) {
      res.status(401).json({ error: 'This private room requires a password', requiresPassword: true });
      return;
    }
    const ok = await verifyPassword(passwordInput, room.passwordHash);
    if (!ok) {
      res.status(403).json({ error: 'Incorrect room password', requiresPassword: true });
      return;
    }
  }

  const activeCount = roomManager.getActiveRoomCount(room.code) ?? room.players.length;
  if (activeCount >= room.maxPlayers) {
    res.status(409).json({ error: 'This room is full' });
    return;
  }

  const duplicateName = room.players.some(
    (p) => p.name.toLowerCase() === cleanPlayerName.toLowerCase(),
  );
  if (duplicateName) {
    res.status(409).json({ error: 'A player with that name is already in this room' });
    return;
  }

  const playerToken = generateOpaqueToken();
  const playerTokenHash = hashToken(playerToken);

  const player = await prisma.roomPlayer.create({
    data: {
      roomId: room.id,
      userId: req.authUser?.id ?? null,
      name: cleanPlayerName,
      avatarId: parsed.data.avatarId ?? req.authUser?.avatarId ?? 'neon-cat',
      playerTokenHash,
      isHost: false,
      isReady: false,
      isOnline: false,
    },
  });

  await roomManager.syncPlayerJoinFromHttp(room.code, player.id);

  res.status(200).json({
    roomCode: room.code,
    roomId: room.id,
    playerId: player.id,
    playerToken,
  });
});

roomsRouter.post('/matchmaking', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const nameParsed = playerNameSchema.safeParse(req.body?.playerName ?? req.authUser?.displayName ?? 'Player');
  if (!nameParsed.success) {
    res.status(400).json({ error: nameParsed.error.errors[0]?.message ?? 'Invalid player name' });
    return;
  }
  const cleanPlayerName = sanitizeText(nameParsed.data);
  const avatarId = typeof req.body?.avatarId === 'string' ? req.body.avatarId : (req.authUser?.avatarId ?? 'astro');

  // Find an active public room with open slots
  const candidates = await prisma.room.findMany({
    where: {
      isActive: true,
      isPrivate: false,
      passwordHash: null,
      status: { in: ['WAITING_FOR_PLAYERS', 'LOBBY', 'WORD_SELECTION', 'DRAWING'] },
    },
    include: { players: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  for (const candidate of candidates) {
    const liveCount = roomManager.getActiveRoomCount(candidate.code) ?? candidate.players.length;
    if (liveCount >= candidate.maxPlayers) continue;

    // Ensure unique name in target room
    let chosenName = cleanPlayerName;
    if (candidate.players.some((p) => p.name.toLowerCase() === chosenName.toLowerCase())) {
      chosenName = `${cleanPlayerName.slice(0, 19)}_${Math.floor(10 + Math.random() * 89)}`;
    }

    const playerToken = generateOpaqueToken();
    const player = await prisma.roomPlayer.create({
      data: {
        roomId: candidate.id,
        userId: req.authUser?.id ?? null,
        name: chosenName,
        avatarId,
        playerTokenHash: hashToken(playerToken),
        isHost: false,
        isReady: false,
        isOnline: false,
      },
    });

    await roomManager.syncPlayerJoinFromHttp(candidate.code, player.id);

    res.json({
      roomCode: candidate.code,
      roomId: candidate.id,
      playerId: player.id,
      playerToken,
      matchedExisting: true,
    });
    return;
  }

  // No open public room found -> spin up a fresh public matchmaking room
  const code = await createUniqueRoomCode();
  const playerToken = generateOpaqueToken();
  const created = await prisma.room.create({
    data: {
      code,
      name: `Quick Play #${code.slice(0, 3)}`,
      hostName: cleanPlayerName,
      isPrivate: false,
      isActive: true,
      status: 'WAITING_FOR_PLAYERS',
      maxPlayers: GAME_DEFAULTS.maxPlayers,
      rounds: GAME_DEFAULTS.rounds,
      drawTimeSeconds: GAME_DEFAULTS.drawTimeSeconds,
      language: GAME_DEFAULTS.language,
      difficulty: GAME_DEFAULTS.difficulty,
      players: {
        create: {
          userId: req.authUser?.id ?? null,
          name: cleanPlayerName,
          avatarId,
          playerTokenHash: hashToken(playerToken),
          isHost: true,
          isReady: false,
          isOnline: false,
        },
      },
    },
    include: { players: true },
  });

  await roomManager.ensureRoomLoaded(created.code);

  res.status(201).json({
    roomCode: created.code,
    roomId: created.id,
    playerId: created.players[0]!.id,
    playerToken,
    matchedExisting: false,
  });
});
