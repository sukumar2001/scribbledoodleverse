import type {
  GameHistoryEntryDTO,
  LeaderboardEntryDTO,
  PublicRoomListItem,
  UserProfileDTO,
} from '@doodleverse/shared';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const AUTH_TOKEN_KEY = 'doodleverse_auth_token';

export function getStoredAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuthToken(token: string | null): void {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  requiresPassword?: boolean;
  constructor(message: string, status: number, requiresPassword?: boolean) {
    super(message);
    this.status = status;
    this.requiresPassword = requiresPassword;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getStoredAuthToken();
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type') && init?.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      String(body.error ?? 'Request failed'),
      res.status,
      Boolean(body.requiresPassword),
    );
  }
  return body as T;
}

export interface RoomPreviewDTO {
  id: string;
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  rounds: number;
  drawTimeSeconds: number;
  language: string;
  difficulty: string;
  isPrivate: boolean;
  hasPassword: boolean;
  status: string;
}

export interface RoomJoinSessionDTO {
  roomCode: string;
  roomId: string;
  playerId: string;
  playerToken: string;
  matchedExisting?: boolean;
}

export const api = {
  getStats: () => requestJson<{ onlinePlayers: number; activeRooms: number }>('/api/rooms/stats'),
  listPublicRooms: () => requestJson<{ rooms: PublicRoomListItem[] }>('/api/rooms'),
  getRoomPreview: (codeOrName: string) =>
    requestJson<{ room: RoomPreviewDTO }>(`/api/rooms/${encodeURIComponent(codeOrName)}`),
  createRoom: (payload: Record<string, unknown>) =>
    requestJson<RoomJoinSessionDTO>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  joinRoom: (payload: {
    codeOrName: string;
    playerName: string;
    avatarId?: string;
    password?: string;
  }) =>
    requestJson<RoomJoinSessionDTO>('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  quickMatchmaking: (payload: { playerName: string; avatarId?: string }) =>
    requestJson<RoomJoinSessionDTO>('/api/rooms/matchmaking', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    username: string;
    displayName: string;
    password: string;
    avatarId?: string;
  }) =>
    requestJson<{ token: string; user: UserProfileDTO }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { username: string; password: string }) =>
    requestJson<{ token: string; user: UserProfileDTO }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createGuest: (payload: { displayName: string; avatarId?: string }) =>
    requestJson<{ token: string; user: UserProfileDTO }>('/api/auth/guest', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getMe: () => requestJson<{ user: UserProfileDTO }>('/api/auth/me'),
  updateProfile: (payload: { displayName?: string; avatarId?: string }) =>
    requestJson<{ user: UserProfileDTO }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getLeaderboard: () => requestJson<{ leaderboard: LeaderboardEntryDTO[] }>('/api/leaderboard'),
  getHistory: () => requestJson<{ history: GameHistoryEntryDTO[] }>('/api/leaderboard/history'),
  getMyMatches: () =>
    requestJson<{
      matches: Array<{
        gameId: string;
        roomCode: string;
        roomName: string;
        rank: number | null;
        finalScore: number;
        correctGuesses: number;
        endedAt: string;
      }>;
    }>('/api/leaderboard/me'),
};
