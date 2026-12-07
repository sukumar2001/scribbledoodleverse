import type { AllowedEmoji, GameLanguage, WordDifficulty } from './constants.js';

export type GameLifecycleState =
  | 'WAITING_FOR_PLAYERS'
  | 'LOBBY'
  | 'WORD_SELECTION'
  | 'DRAWING'
  | 'ROUND_RESULTS'
  | 'NEXT_ROUND'
  | 'FINAL_RESULTS';

export type DrawingTool = 'pencil' | 'eraser';

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface DrawingStroke {
  strokeId: string;
  tool: DrawingTool;
  color: string;
  size: number;
  points: CanvasPoint[];
}

export interface RoomSettings {
  name: string;
  maxPlayers: number;
  rounds: number;
  drawTimeSeconds: number;
  language: GameLanguage;
  difficulty: WordDifficulty;
  isPrivate: boolean;
  wordHintsEnabled: boolean;
  customWords?: string[];
}

export interface RoomPlayerState {
  id: string; // stable player id (RoomPlayer id)
  userId?: string | null;
  name: string;
  avatarId: string;
  isHost: boolean;
  isReady: boolean;
  isOnline: boolean;
  score: number;
  roundScore: number;
  hasGuessed: boolean;
  isDrawer: boolean;
  joinedAt: number;
}

export type ChatMessageType = 'CHAT' | 'CORRECT_GUESS' | 'SYSTEM' | 'CLOSE_GUESS';

export interface ChatMessageDTO {
  id: string;
  roomId: string;
  playerId: string | null;
  playerName: string;
  avatarId?: string;
  message: string;
  type: ChatMessageType;
  pointsAwarded?: number;
  createdAt: number;
}

export interface EmojiReactionDTO {
  id: string;
  playerId: string;
  playerName: string;
  emoji: AllowedEmoji;
  createdAt: number;
}

export interface RoundPlayerDelta {
  playerId: string;
  playerName: string;
  avatarId: string;
  pointsEarned: number;
  totalScore: number;
  guessedCorrectly: boolean;
  isDrawer: boolean;
}

export interface RoundSummary {
  roundNumber: number;
  turnNumber: number;
  totalRounds: number;
  revealedWord: string;
  drawerId: string;
  drawerName: string;
  reason: 'ALL_GUESSED' | 'TIME_UP' | 'DRAWER_DISCONNECTED';
  playerDeltas: RoundPlayerDelta[];
  nextPhaseAt: number;
}

export interface FinalStanding {
  rank: number;
  playerId: string;
  playerName: string;
  avatarId: string;
  score: number;
  correctGuesses: number;
}

export interface FinalResultsSummary {
  gameId: string;
  standings: FinalStanding[];
  winner: FinalStanding | null;
  endedAt: number;
}

export interface PublicRoomSnapshot {
  roomId: string;
  code: string;
  settings: RoomSettings;
  status: GameLifecycleState;
  gameId: string | null;
  currentRound: number;
  currentTurn: number;
  totalTurnsInRound: number;
  drawerId: string | null;
  drawerName: string | null;
  wordHint: string;
  wordLength: number;
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  serverTime: number;
  players: RoomPlayerState[];
  roundSummary: RoundSummary | null;
  finalResults: FinalResultsSummary | null;
}

export interface PublicRoomListItem {
  id: string;
  code: string;
  name: string;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  rounds: number;
  drawTimeSeconds: number;
  language: GameLanguage;
  difficulty: WordDifficulty;
  isPrivate: boolean;
  status: GameLifecycleState;
  createdAt: string;
}

export interface UserProfileDTO {
  id: string;
  username: string;
  displayName: string;
  avatarId: string;
  isGuest: boolean;
  gamesPlayed: number;
  gamesWon: number;
  totalScore: number;
  correctGuesses: number;
  createdAt: string;
}

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  displayName: string;
  avatarId: string;
  totalScore: number;
  gamesPlayed: number;
  gamesWon: number;
  correctGuesses: number;
}

export interface GameHistoryEntryDTO {
  id: string;
  roomCode: string;
  roomName: string;
  rounds: number;
  winnerName: string | null;
  winnerAvatarId: string | null;
  playerCount: number;
  topScore: number;
  endedAt: string;
}
