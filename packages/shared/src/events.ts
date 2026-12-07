import type {
  ChatMessageDTO,
  DrawingStroke,
  EmojiReactionDTO,
  PublicRoomSnapshot,
  RoomPlayerState,
  RoomSettings,
} from './types.js';
import type { z } from 'zod';
import type {
  chatSendSchema,
  drawEndSchema,
  drawMoveSchema,
  drawStartSchema,
  reactionSendSchema,
  updateRoomSettingsSchema,
  wordSelectSchema,
} from './schemas.js';

export interface SocketAck<T = undefined> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface RoomJoinSocketPayload {
  roomCode: string;
  playerToken: string;
}

export interface WordChoicesPayload {
  choices: string[];
  deadlineAt: number;
}

export interface CanvasSnapshotPayload {
  strokes: DrawingStroke[];
  canRedo: boolean;
}

export interface ClientToServerEvents {
  'room:join': (
    payload: RoomJoinSocketPayload,
    ack: (res: SocketAck<{ room: PublicRoomSnapshot; playerId: string; canvas: CanvasSnapshotPayload }>) => void,
  ) => void;
  'room:leave': (ack?: (res: SocketAck) => void) => void;
  'room:ready': (payload: { isReady: boolean }, ack?: (res: SocketAck) => void) => void;
  'room:start': (ack?: (res: SocketAck) => void) => void;
  'room:updateSettings': (
    payload: z.infer<typeof updateRoomSettingsSchema>,
    ack?: (res: SocketAck) => void,
  ) => void;
  'room:kick': (payload: { targetPlayerId: string }, ack?: (res: SocketAck) => void) => void;
  'room:close': (ack?: (res: SocketAck) => void) => void;
  'room:playAgain': (ack?: (res: SocketAck) => void) => void;
  'room:returnToLobby': (ack?: (res: SocketAck) => void) => void;

  'game:selectWord': (
    payload: z.infer<typeof wordSelectSchema>,
    ack?: (res: SocketAck<{ selectedWord: string }>) => void,
  ) => void;
  'game:revealHint': (ack?: (res: SocketAck<{ wordHint: string }>) => void) => void;

  'draw:start': (payload: z.infer<typeof drawStartSchema>) => void;
  'draw:move': (payload: z.infer<typeof drawMoveSchema>) => void;
  'draw:end': (payload: z.infer<typeof drawEndSchema>) => void;
  'draw:undo': () => void;
  'draw:redo': () => void;
  'draw:clear': () => void;

  'chat:send': (
    payload: z.infer<typeof chatSendSchema>,
    ack?: (res: SocketAck<{ matched?: boolean }>) => void,
  ) => void;
  'reaction:send': (payload: z.infer<typeof reactionSendSchema>) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: PublicRoomSnapshot) => void;
  'room:playerJoined': (player: RoomPlayerState) => void;
  'room:playerLeft': (payload: { playerId: string; playerName: string; reason: 'LEFT' | 'KICKED' | 'TIMEOUT' }) => void;
  'room:closed': (payload: { reason: string }) => void;
  'room:kicked': (payload: { reason: string }) => void;
  'room:settingsUpdated': (settings: RoomSettings) => void;

  'game:wordChoices': (payload: WordChoicesPayload) => void;
  'game:drawerWord': (payload: { word: string }) => void;
  'game:hintUpdate': (payload: { wordHint: string; wordLength: number }) => void;

  'draw:start': (payload: z.infer<typeof drawStartSchema>) => void;
  'draw:move': (payload: z.infer<typeof drawMoveSchema>) => void;
  'draw:end': (payload: z.infer<typeof drawEndSchema>) => void;
  'draw:snapshot': (payload: CanvasSnapshotPayload) => void;

  'chat:message': (message: ChatMessageDTO) => void;
  'reaction:receive': (reaction: EmojiReactionDTO) => void;

  'stats:online': (payload: { onlinePlayers: number; activeRooms: number }) => void;
  'error:event': (payload: { message: string }) => void;
}

export interface InterServerEvents {
  ping: () => void;
}

export interface SocketData {
  roomCode?: string;
  playerId?: string;
  playerToken?: string;
  userId?: string | null;
}
