import { Router } from 'express';
import type { GameHistoryEntryDTO, LeaderboardEntryDTO } from '@doodleverse/shared';
import { prisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

export const leaderboardRouter = Router();

leaderboardRouter.get('/', async (_req, res) => {
  const users = await prisma.user.findMany({
    where: {
      OR: [{ gamesPlayed: { gt: 0 } }, { isGuest: false }],
    },
    orderBy: [{ totalScore: 'desc' }, { gamesWon: 'desc' }, { createdAt: 'asc' }],
    take: 50,
    select: {
      id: true,
      displayName: true,
      avatarId: true,
      totalScore: true,
      gamesPlayed: true,
      gamesWon: true,
      correctGuesses: true,
    },
  });

  const leaderboard: LeaderboardEntryDTO[] = users.map((u, idx) => ({
    rank: idx + 1,
    userId: u.id,
    displayName: u.displayName,
    avatarId: u.avatarId,
    totalScore: u.totalScore,
    gamesPlayed: u.gamesPlayed,
    gamesWon: u.gamesWon,
    correctGuesses: u.correctGuesses,
  }));

  res.json({ leaderboard });
});

leaderboardRouter.get('/history', async (_req, res) => {
  const games = await prisma.game.findMany({
    where: { endedAt: { not: null } },
    orderBy: { endedAt: 'desc' },
    take: 25,
    include: {
      room: { select: { code: true, name: true } },
      players: { orderBy: { finalScore: 'desc' }, take: 1 },
      _count: { select: { players: true } },
    },
  });

  const history: GameHistoryEntryDTO[] = games.map((g) => ({
    id: g.id,
    roomCode: g.room.code,
    roomName: g.room.name,
    rounds: g.totalRounds,
    winnerName: g.winnerName ?? g.players[0]?.playerName ?? null,
    winnerAvatarId: g.players[0]?.avatarId ?? null,
    playerCount: g._count.players,
    topScore: g.players[0]?.finalScore ?? 0,
    endedAt: (g.endedAt ?? g.startedAt).toISOString(),
  }));

  res.json({ history });
});

leaderboardRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const records = await prisma.gamePlayer.findMany({
    where: { userId: req.authUser!.id },
    orderBy: { game: { endedAt: 'desc' } },
    take: 20,
    include: {
      game: {
        include: {
          room: { select: { code: true, name: true } },
        },
      },
    },
  });

  res.json({
    matches: records.map((r) => ({
      gameId: r.gameId,
      roomCode: r.game.room.code,
      roomName: r.game.room.name,
      rank: r.rank,
      finalScore: r.finalScore,
      correctGuesses: r.correctGuesses,
      endedAt: r.game.endedAt?.toISOString() ?? r.game.startedAt.toISOString(),
    })),
  });
});
