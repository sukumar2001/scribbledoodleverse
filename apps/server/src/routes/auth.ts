import { Router } from 'express';
import crypto from 'node:crypto';
import {
  guestAuthSchema,
  loginSchema,
  registerSchema,
  updateProfileSchema,
  type UserProfileDTO,
} from '@doodleverse/shared';
import { prisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  hashPassword,
  sanitizeText,
  signSessionToken,
  verifyPassword,
} from '../utils/security.js';

export const authRouter = Router();

function toUserDTO(user: {
  id: string;
  username: string;
  displayName: string;
  avatarId: string;
  isGuest: boolean;
  gamesPlayed: number;
  gamesWon: number;
  totalScore: number;
  correctGuesses: number;
  createdAt: Date;
}): UserProfileDTO {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarId: user.avatarId,
    isGuest: user.isGuest,
    gamesPlayed: user.gamesPlayed,
    gamesWon: user.gamesWon,
    totalScore: user.totalScore,
    correctGuesses: user.correctGuesses,
    createdAt: user.createdAt.toISOString(),
  };
}

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? 'Invalid input' });
    return;
  }

  const username = parsed.data.username.toLowerCase();
  const displayName = sanitizeText(parsed.data.displayName);
  const existing = await prisma.user.findUnique({ where: { username } });
  if (existing) {
    res.status(409).json({ error: 'Username is already taken' });
    return;
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.user.create({
    data: {
      username,
      displayName,
      passwordHash,
      avatarId: parsed.data.avatarId ?? 'astro',
      isGuest: false,
    },
  });

  const token = signSessionToken({ userId: user.id, isGuest: false });
  res.status(201).json({ token, user: toUserDTO(user) });
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? 'Invalid credentials' });
    return;
  }

  const username = parsed.data.username.toLowerCase();
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.passwordHash || user.isGuest) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const valid = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const token = signSessionToken({ userId: user.id, isGuest: false });
  res.json({ token, user: toUserDTO(user) });
});

authRouter.post('/guest', async (req, res) => {
  const parsed = guestAuthSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? 'Invalid guest profile' });
    return;
  }

  const displayName = sanitizeText(parsed.data.displayName);
  const guestSuffix = crypto.randomBytes(4).toString('hex');
  const user = await prisma.user.create({
    data: {
      username: `guest_${guestSuffix}`,
      displayName,
      avatarId: parsed.data.avatarId ?? 'astro',
      isGuest: true,
    },
  });

  const token = signSessionToken({ userId: user.id, isGuest: true });
  res.status(201).json({ token, user: toUserDTO(user) });
});

authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.authUser!.id },
  });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  res.json({ user: toUserDTO(user) });
});

authRouter.patch('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.errors[0]?.message ?? 'Invalid profile update' });
    return;
  }

  const updated = await prisma.user.update({
    where: { id: req.authUser!.id },
    data: {
      ...(parsed.data.displayName ? { displayName: sanitizeText(parsed.data.displayName) } : {}),
      ...(parsed.data.avatarId ? { avatarId: parsed.data.avatarId } : {}),
    },
  });

  res.json({ user: toUserDTO(updated) });
});
