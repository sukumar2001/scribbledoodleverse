import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { verifySessionToken } from '../utils/security.js';

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    username: string;
    displayName: string;
    avatarId: string;
    isGuest: boolean;
  };
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  const alt = req.headers['x-session-token'];
  if (typeof alt === 'string' && alt.trim()) {
    return alt.trim();
  }
  return null;
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next();
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      return next();
    }
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarId: true,
        isGuest: true,
      },
    });
    if (user) {
      req.authUser = user;
    }
  } catch {
    // Ignore optional auth lookup failures
  }
  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  await optionalAuth(req, res, () => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    next();
  });
}
