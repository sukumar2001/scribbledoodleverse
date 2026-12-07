import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@doodleverse/shared';

export type DoodleSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL as string | undefined)?.replace(/\/$/, '') || undefined;
const ROOM_SESSION_PREFIX = 'doodleverse_room_session_';

export interface StoredRoomSession {
  roomCode: string;
  playerId: string;
  playerToken: string;
  playerName: string;
}

export function saveRoomSession(session: StoredRoomSession): void {
  sessionStorage.setItem(`${ROOM_SESSION_PREFIX}${session.roomCode.toUpperCase()}`, JSON.stringify(session));
}

export function getRoomSession(roomCode: string): StoredRoomSession | null {
  const raw = sessionStorage.getItem(`${ROOM_SESSION_PREFIX}${roomCode.toUpperCase()}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredRoomSession;
  } catch {
    return null;
  }
}

export function clearRoomSession(roomCode: string): void {
  sessionStorage.removeItem(`${ROOM_SESSION_PREFIX}${roomCode.toUpperCase()}`);
}

let socketInstance: DoodleSocket | null = null;

export function getSocket(): DoodleSocket {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL ?? window.location.origin, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 800,
    });
  }
  return socketInstance;
}
