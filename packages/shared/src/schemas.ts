import { z } from 'zod';
import {
  ALLOWED_REACTIONS,
  AVATAR_PRESETS,
  BRUSH_COLORS,
  DIFFICULTIES,
  GAME_DEFAULTS,
  LOGICAL_CANVAS_HEIGHT,
  LOGICAL_CANVAS_WIDTH,
} from './constants.js';

const validAvatarIds = AVATAR_PRESETS.map((a) => a.id) as [string, ...string[]];

export const playerNameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters')
  .max(24, 'Name must be at most 24 characters')
  .regex(/^[a-zA-Z0-9 _.-]+$/, 'Name contains unsupported characters');

export const avatarIdSchema = z.enum(validAvatarIds).default('astro');

export const roomSettingsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Room name must be at least 3 characters')
    .max(40, 'Room name must be at most 40 characters'),
  maxPlayers: z.coerce.number().int().min(2).max(16).default(GAME_DEFAULTS.maxPlayers),
  rounds: z.coerce.number().int().min(1).max(10).default(GAME_DEFAULTS.rounds),
  drawTimeSeconds: z.coerce.number().int().min(30).max(180).default(GAME_DEFAULTS.drawTimeSeconds),
  language: z.enum(['en', 'es', 'fr', 'de']).default(GAME_DEFAULTS.language),
  difficulty: z.enum(DIFFICULTIES).default(GAME_DEFAULTS.difficulty),
  isPrivate: z.boolean().default(GAME_DEFAULTS.isPrivate),
  wordHintsEnabled: z.boolean().default(GAME_DEFAULTS.wordHintsEnabled),
  customWords: z
    .array(z.string().trim().min(2).max(32))
    .max(50)
    .optional(),
});

export const createRoomSchema = roomSettingsSchema.extend({
  hostName: playerNameSchema,
  avatarId: avatarIdSchema.optional(),
  password: z
    .string()
    .trim()
    .min(4, 'Password must be at least 4 characters')
    .max(64, 'Password too long')
    .optional()
    .or(z.literal('')),
});

export const joinRoomSchema = z.object({
  codeOrName: z.string().trim().min(2, 'Enter a room code or room name').max(40),
  playerName: playerNameSchema,
  avatarId: avatarIdSchema.optional(),
  password: z.string().max(64).optional(),
});

export const updateRoomSettingsSchema = roomSettingsSchema.partial();

export const registerSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(20, 'Username must be at most 20 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Letters, numbers, and underscores only'),
  displayName: playerNameSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').max(72),
  avatarId: avatarIdSchema.optional(),
});

export const loginSchema = z.object({
  username: z.string().trim().min(3).max(20),
  password: z.string().min(6).max(72),
});

export const guestAuthSchema = z.object({
  displayName: playerNameSchema,
  avatarId: avatarIdSchema.optional(),
});

export const updateProfileSchema = z.object({
  displayName: playerNameSchema.optional(),
  avatarId: avatarIdSchema.optional(),
});

export const canvasPointSchema = z.object({
  x: z.number().min(0).max(LOGICAL_CANVAS_WIDTH),
  y: z.number().min(0).max(LOGICAL_CANVAS_HEIGHT),
});

export const drawStartSchema = z.object({
  strokeId: z.string().min(1).max(64),
  tool: z.enum(['pencil', 'eraser']),
  color: z.string().refine(
    (c) => (BRUSH_COLORS as readonly string[]).includes(c) || /^#[0-9A-Fa-f]{6}$/.test(c),
    'Invalid brush color',
  ),
  size: z.number().min(1).max(48),
  point: canvasPointSchema,
});

export const drawMoveSchema = z.object({
  strokeId: z.string().min(1).max(64),
  points: z.array(canvasPointSchema).min(1).max(64),
});

export const drawEndSchema = z.object({
  strokeId: z.string().min(1).max(64),
});

export const wordSelectSchema = z.object({
  word: z.string().trim().min(1).max(40),
});

export const chatSendSchema = z.object({
  message: z.string().trim().min(1).max(160),
});

export const reactionSendSchema = z.object({
  emoji: z.enum(ALLOWED_REACTIONS),
});
