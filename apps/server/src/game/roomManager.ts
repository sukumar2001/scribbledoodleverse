import type { Server, Socket } from 'socket.io';
import crypto from 'node:crypto';
import {
  GAME_DEFAULTS,
  LOGICAL_CANVAS_HEIGHT,
  LOGICAL_CANVAS_WIDTH,
  type AllowedEmoji,
  type ChatMessageDTO,
  type ClientToServerEvents,
  type DrawingStroke,
  type FinalResultsSummary,
  type FinalStanding,
  type GameLanguage,
  type GameLifecycleState,
  type InterServerEvents,
  type PublicRoomSnapshot,
  type RoomPlayerState,
  type RoomSettings,
  type RoundPlayerDelta,
  type RoundSummary,
  type ServerToClientEvents,
  type SocketData,
  type WordDifficulty,
} from '@doodleverse/shared';
import { prisma } from '../db/prisma.js';
import { logger } from '../config/logger.js';
import { hashToken, sanitizeText } from '../utils/security.js';
import { calculateDrawerPoints, calculateGuesserPoints } from './scoring.js';
import {
  buildWordHint,
  evaluateGuess,
  normalizeGuess,
  pickNextRevealIndex,
  selectWordChoices,
} from './wordEngine.js';

export type TypedIO = Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;
export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>;

interface ActivePlayer extends RoomPlayerState {
  playerTokenHash: string;
  socketId: string | null;
  correctGuessesInGame: number;
  disconnectTimer: NodeJS.Timeout | null;
  drawerGraceTimer: NodeJS.Timeout | null;
}

interface ActiveStroke extends DrawingStroke {}

interface ActiveRoom {
  roomId: string;
  code: string;
  settings: RoomSettings;
  status: GameLifecycleState;
  gameId: string | null;
  currentRound: number;
  currentTurn: number;
  turnOrder: string[];
  drawerId: string | null;
  wordChoices: string[];
  selectedWord: string | null;
  revealedIndices: Set<number>;
  usedWords: Set<string>;
  correctGuessOrder: string[];
  strokes: ActiveStroke[];
  redoStack: ActiveStroke[];
  phaseStartedAt: number;
  phaseEndsAt: number | null;
  phaseTimer: NodeJS.Timeout | null;
  hintTimers: NodeJS.Timeout[];
  roundSummary: RoundSummary | null;
  finalResults: FinalResultsSummary | null;
  players: Map<string, ActivePlayer>;
  emptyRoomTimer: NodeJS.Timeout | null;
}

export class RoomManager {
  private io: TypedIO | null = null;
  private readonly rooms = new Map<string, ActiveRoom>();
  private readonly onlineSocketIds = new Set<string>();

  attachIO(io: TypedIO): void {
    this.io = io;
  }

  trackSocketConnect(socketId: string): void {
    this.onlineSocketIds.add(socketId);
    this.broadcastOnlineStats();
  }

  trackSocketDisconnect(socketId: string): void {
    this.onlineSocketIds.delete(socketId);
    this.broadcastOnlineStats();
  }

  getStats(): { onlinePlayers: number; activeRooms: number } {
    let connectedPlayers = 0;
    for (const room of this.rooms.values()) {
      for (const p of room.players.values()) {
        if (p.isOnline) connectedPlayers += 1;
      }
    }
    return {
      onlinePlayers: Math.max(this.onlineSocketIds.size, connectedPlayers),
      activeRooms: this.rooms.size,
    };
  }

  private broadcastOnlineStats(): void {
    if (!this.io) return;
    this.io.emit('stats:online', this.getStats());
  }

  async ensureRoomLoaded(codeInput: string): Promise<ActiveRoom | null> {
    const code = codeInput.trim().toUpperCase();
    const existing = this.rooms.get(code);
    if (existing) return existing;

    const dbRoom = await prisma.room.findUnique({
      where: { code },
      include: {
        players: {
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!dbRoom || !dbRoom.isActive || dbRoom.status === 'CLOSED') {
      return null;
    }

    const activePlayers = new Map<string, ActivePlayer>();
    for (const p of dbRoom.players) {
      activePlayers.set(p.id, {
        id: p.id,
        userId: p.userId,
        name: p.name,
        avatarId: p.avatarId,
        playerTokenHash: p.playerTokenHash,
        isHost: p.isHost,
        isReady: p.isReady,
        isOnline: false,
        score: p.score,
        roundScore: 0,
        hasGuessed: false,
        isDrawer: false,
        joinedAt: p.joinedAt.getTime(),
        socketId: null,
        correctGuessesInGame: 0,
        disconnectTimer: null,
        drawerGraceTimer: null,
      });
    }

    const status: GameLifecycleState =
      activePlayers.size >= 2 ? 'LOBBY' : 'WAITING_FOR_PLAYERS';

    const room: ActiveRoom = {
      roomId: dbRoom.id,
      code: dbRoom.code,
      settings: {
        name: dbRoom.name,
        maxPlayers: dbRoom.maxPlayers,
        rounds: dbRoom.rounds,
        drawTimeSeconds: dbRoom.drawTimeSeconds,
        language: dbRoom.language as GameLanguage,
        difficulty: dbRoom.difficulty as WordDifficulty,
        isPrivate: dbRoom.isPrivate,
        wordHintsEnabled: dbRoom.wordHintsEnabled,
        customWords: dbRoom.customWords,
      },
      status,
      gameId: null,
      currentRound: 0,
      currentTurn: 0,
      turnOrder: [],
      drawerId: null,
      wordChoices: [],
      selectedWord: null,
      revealedIndices: new Set(),
      usedWords: new Set(),
      correctGuessOrder: [],
      strokes: [],
      redoStack: [],
      phaseStartedAt: Date.now(),
      phaseEndsAt: null,
      phaseTimer: null,
      hintTimers: [],
      roundSummary: null,
      finalResults: null,
      players: activePlayers,
      emptyRoomTimer: null,
    };

    this.rooms.set(code, room);
    return room;
  }

  getActiveRoomCount(code: string): number | null {
    const r = this.rooms.get(code.toUpperCase());
    return r ? r.players.size : null;
  }

  getActiveRoomStatus(code: string): GameLifecycleState | null {
    const r = this.rooms.get(code.toUpperCase());
    return r ? r.status : null;
  }

  async syncPlayerJoinFromHttp(code: string, playerId: string): Promise<void> {
    const room = await this.ensureRoomLoaded(code);
    if (!room) return;
    if (room.players.has(playerId)) return;

    const dbPlayer = await prisma.roomPlayer.findUnique({ where: { id: playerId } });
    if (!dbPlayer) return;

    room.players.set(dbPlayer.id, {
      id: dbPlayer.id,
      userId: dbPlayer.userId,
      name: dbPlayer.name,
      avatarId: dbPlayer.avatarId,
      playerTokenHash: dbPlayer.playerTokenHash,
      isHost: dbPlayer.isHost,
      isReady: dbPlayer.isReady,
      isOnline: false,
      score: dbPlayer.score,
      roundScore: 0,
      hasGuessed: false,
      isDrawer: false,
      joinedAt: dbPlayer.joinedAt.getTime(),
      socketId: null,
      correctGuessesInGame: 0,
      disconnectTimer: null,
      drawerGraceTimer: null,
    });

    if (room.status === 'WAITING_FOR_PLAYERS' && room.players.size >= 2) {
      room.status = 'LOBBY';
      await this.persistRoomStatus(room);
    }
  }

  async handleSocketJoin(
    socket: TypedSocket,
    roomCodeInput: string,
    playerToken: string,
  ): Promise<{ ok: true; room: PublicRoomSnapshot; playerId: string; strokes: DrawingStroke[]; canRedo: boolean } | { ok: false; error: string }> {
    const room = await this.ensureRoomLoaded(roomCodeInput);
    if (!room) {
      return { ok: false, error: 'Room not found or has been closed' };
    }

    const tokenHash = hashToken(playerToken);
    let matchedPlayer: ActivePlayer | undefined;
    for (const p of room.players.values()) {
      if (p.playerTokenHash === tokenHash) {
        matchedPlayer = p;
        break;
      }
    }

    if (!matchedPlayer) {
      // Try loading fresh player row from DB in case joined via HTTP right before socket connect
      const dbPlayer = await prisma.roomPlayer.findFirst({
        where: { roomId: room.roomId, playerTokenHash: tokenHash },
      });
      if (!dbPlayer) {
        return { ok: false, error: 'Invalid or expired player session for this room' };
      }
      matchedPlayer = {
        id: dbPlayer.id,
        userId: dbPlayer.userId,
        name: dbPlayer.name,
        avatarId: dbPlayer.avatarId,
        playerTokenHash: dbPlayer.playerTokenHash,
        isHost: dbPlayer.isHost,
        isReady: dbPlayer.isReady,
        isOnline: true,
        score: dbPlayer.score,
        roundScore: 0,
        hasGuessed: false,
        isDrawer: room.drawerId === dbPlayer.id,
        joinedAt: dbPlayer.joinedAt.getTime(),
        socketId: socket.id,
        correctGuessesInGame: 0,
        disconnectTimer: null,
        drawerGraceTimer: null,
      };
      room.players.set(matchedPlayer.id, matchedPlayer);
    }

    if (room.emptyRoomTimer) {
      clearTimeout(room.emptyRoomTimer);
      room.emptyRoomTimer = null;
    }

    // Prevent duplicate socket connections for the same player
    if (matchedPlayer.socketId && matchedPlayer.socketId !== socket.id && this.io) {
      const prevSocket = this.io.sockets.sockets.get(matchedPlayer.socketId);
      if (prevSocket) {
        prevSocket.leave(room.code);
        prevSocket.data.roomCode = undefined;
        prevSocket.data.playerId = undefined;
      }
    }

    if (matchedPlayer.disconnectTimer) {
      clearTimeout(matchedPlayer.disconnectTimer);
      matchedPlayer.disconnectTimer = null;
    }
    if (matchedPlayer.drawerGraceTimer) {
      clearTimeout(matchedPlayer.drawerGraceTimer);
      matchedPlayer.drawerGraceTimer = null;
    }

    const wasOffline = !matchedPlayer.isOnline;
    matchedPlayer.isOnline = true;
    matchedPlayer.socketId = socket.id;

    socket.data.roomCode = room.code;
    socket.data.playerId = matchedPlayer.id;
    socket.data.playerToken = playerToken;
    socket.data.userId = matchedPlayer.userId ?? null;
    await socket.join(room.code);

    if (room.status === 'WAITING_FOR_PLAYERS' && room.players.size >= 2) {
      room.status = 'LOBBY';
    }

    await prisma.roomPlayer
      .update({
        where: { id: matchedPlayer.id },
        data: { isOnline: true, lastSeenAt: new Date() },
      })
      .catch(() => {});

    const snapshot = this.buildPublicSnapshot(room);
    this.broadcastRoomState(room);
    this.broadcastOnlineStats();

    if (wasOffline) {
      socket.to(room.code).emit('room:playerJoined', this.toPublicPlayer(matchedPlayer));
      await this.emitSystemMessage(room, `${matchedPlayer.name} joined the room.`);
    }

    // If reconnecting drawer during active turn, send private word/choices
    if (room.drawerId === matchedPlayer.id) {
      if (room.status === 'WORD_SELECTION' && room.wordChoices.length > 0 && room.phaseEndsAt) {
        socket.emit('game:wordChoices', {
          choices: room.wordChoices,
          deadlineAt: room.phaseEndsAt,
        });
      } else if (room.status === 'DRAWING' && room.selectedWord) {
        socket.emit('game:drawerWord', { word: room.selectedWord });
      }
    }

    return {
      ok: true,
      room: snapshot,
      playerId: matchedPlayer.id,
      strokes: room.strokes,
      canRedo: room.redoStack.length > 0,
    };
  }

  async handleSocketDisconnect(socket: TypedSocket): Promise<void> {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return;

    const room = this.rooms.get(roomCode);
    if (!room) return;

    const player = room.players.get(playerId);
    if (!player || player.socketId !== socket.id) return;

    player.isOnline = false;
    player.socketId = null;

    await prisma.roomPlayer
      .update({
        where: { id: player.id },
        data: { isOnline: false, lastSeenAt: new Date() },
      })
      .catch(() => {});

    this.broadcastRoomState(room);

    // If this player is currently drawing, give 6s grace for refresh before advancing turn
    if (
      room.drawerId === player.id &&
      (room.status === 'WORD_SELECTION' || room.status === 'DRAWING')
    ) {
      player.drawerGraceTimer = setTimeout(() => {
        void this.handleDrawerDisconnectTimeout(room.code, player.id);
      }, 6000);
    }

    // Reconnection grace window (30s) before removing player from room
    player.disconnectTimer = setTimeout(() => {
      void this.removePlayerOnTimeout(room.code, player.id);
    }, GAME_DEFAULTS.reconnectGraceSeconds * 1000);
  }

  private async handleDrawerDisconnectTimeout(code: string, drawerId: string): Promise<void> {
    const room = this.rooms.get(code);
    if (!room) return;
    const player = room.players.get(drawerId);
    if (!player || player.isOnline) return;
    if (room.drawerId !== drawerId) return;
    if (room.status !== 'WORD_SELECTION' && room.status !== 'DRAWING') return;

    await this.emitSystemMessage(room, `${player.name} disconnected during their turn. Moving on!`);
    await this.finishTurn(room, 'DRAWER_DISCONNECTED');
  }

  private async removePlayerOnTimeout(code: string, playerId: string): Promise<void> {
    const room = this.rooms.get(code);
    if (!room) return;
    const player = room.players.get(playerId);
    if (!player || player.isOnline) return;

    await this.removePlayer(room, playerId, 'TIMEOUT');
  }

  async handleLeave(socket: TypedSocket): Promise<{ ok: boolean; error?: string }> {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) {
      return { ok: false, error: 'Not in a room' };
    }
    const room = this.rooms.get(roomCode);
    if (!room) return { ok: true };

    await socket.leave(roomCode);
    socket.data.roomCode = undefined;
    socket.data.playerId = undefined;

    await this.removePlayer(room, playerId, 'LEFT');
    return { ok: true };
  }

  private async removePlayer(
    room: ActiveRoom,
    playerId: string,
    reason: 'LEFT' | 'KICKED' | 'TIMEOUT',
  ): Promise<void> {
    const player = room.players.get(playerId);
    if (!player) return;

    if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
    if (player.drawerGraceTimer) clearTimeout(player.drawerGraceTimer);

    const wasHost = player.isHost;
    const wasDrawer = room.drawerId === playerId;

    room.players.delete(playerId);
    room.turnOrder = room.turnOrder.filter((id) => id !== playerId);

    await prisma.roomPlayer.delete({ where: { id: playerId } }).catch(() => {});

    this.io?.to(room.code).emit('room:playerLeft', {
      playerId,
      playerName: player.name,
      reason,
    });

    if (reason === 'LEFT') {
      await this.emitSystemMessage(room, `${player.name} left the room.`);
    } else if (reason === 'TIMEOUT') {
      await this.emitSystemMessage(room, `${player.name} timed out.`);
    }

    if (room.players.size === 0) {
      this.scheduleEmptyRoomCleanup(room);
      return;
    }

    if (wasHost) {
      await this.migrateHost(room);
    }

    const onlinePlayers = this.getOnlinePlayers(room);
    if (
      (room.status === 'WORD_SELECTION' || room.status === 'DRAWING') &&
      onlinePlayers.length < 2
    ) {
      this.clearTurnTimers(room);
      room.status = room.players.size >= 2 ? 'LOBBY' : 'WAITING_FOR_PLAYERS';
      room.drawerId = null;
      room.selectedWord = null;
      room.wordChoices = [];
      room.phaseEndsAt = null;
      await this.persistRoomStatus(room);
      await this.emitSystemMessage(room, 'Not enough players to continue. Returned to lobby.');
      this.broadcastRoomState(room);
      return;
    }

    if (wasDrawer && (room.status === 'WORD_SELECTION' || room.status === 'DRAWING')) {
      await this.finishTurn(room, 'DRAWER_DISCONNECTED');
      return;
    }

    if (room.status === 'LOBBY' && room.players.size < 2) {
      room.status = 'WAITING_FOR_PLAYERS';
      await this.persistRoomStatus(room);
    }

    this.broadcastRoomState(room);
    this.broadcastOnlineStats();
  }

  private async migrateHost(room: ActiveRoom): Promise<void> {
    const candidates = Array.from(room.players.values()).sort((a, b) => {
      if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
      return a.joinedAt - b.joinedAt;
    });
    const nextHost = candidates[0];
    if (!nextHost) return;

    nextHost.isHost = true;
    await prisma.room
      .update({
        where: { id: room.roomId },
        data: { hostName: nextHost.name },
      })
      .catch(() => {});
    await prisma.roomPlayer
      .update({
        where: { id: nextHost.id },
        data: { isHost: true },
      })
      .catch(() => {});

    await this.emitSystemMessage(room, `${nextHost.name} is now the room host.`);
  }

  private scheduleEmptyRoomCleanup(room: ActiveRoom): void {
    if (room.emptyRoomTimer) clearTimeout(room.emptyRoomTimer);
    this.clearTurnTimers(room);

    room.emptyRoomTimer = setTimeout(() => {
      void this.closeRoomInternal(room, 'All players left the room');
    }, 30_000);
  }

  async handleReadyToggle(socket: TypedSocket, isReady: boolean): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };

    const { room, player } = ctx;
    if (room.status !== 'LOBBY' && room.status !== 'WAITING_FOR_PLAYERS') {
      return { ok: false, error: 'Cannot toggle ready while game is in progress' };
    }

    player.isReady = isReady;
    await prisma.roomPlayer
      .update({ where: { id: player.id }, data: { isReady } })
      .catch(() => {});

    this.broadcastRoomState(room);
    return { ok: true };
  }

  async handleUpdateSettings(
    socket: TypedSocket,
    patch: Partial<RoomSettings>,
  ): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    if (!player.isHost) {
      return { ok: false, error: 'Only the host can change room settings' };
    }
    if (room.status !== 'LOBBY' && room.status !== 'WAITING_FOR_PLAYERS') {
      return { ok: false, error: 'Cannot change settings during an active game' };
    }

    if (patch.maxPlayers !== undefined && patch.maxPlayers < room.players.size) {
      return { ok: false, error: 'Max players cannot be less than current player count' };
    }

    room.settings = {
      ...room.settings,
      ...patch,
      name: patch.name ? sanitizeText(patch.name) : room.settings.name,
    };

    await prisma.room.update({
      where: { id: room.roomId },
      data: {
        name: room.settings.name,
        maxPlayers: room.settings.maxPlayers,
        rounds: room.settings.rounds,
        drawTimeSeconds: room.settings.drawTimeSeconds,
        language: room.settings.language,
        difficulty: room.settings.difficulty,
        isPrivate: room.settings.isPrivate,
        wordHintsEnabled: room.settings.wordHintsEnabled,
        customWords: room.settings.customWords ?? [],
      },
    });

    this.io?.to(room.code).emit('room:settingsUpdated', room.settings);
    this.broadcastRoomState(room);
    await this.emitSystemMessage(room, 'Host updated the game settings.');
    return { ok: true };
  }

  async handleKickPlayer(socket: TypedSocket, targetPlayerId: string): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    if (!player.isHost) {
      return { ok: false, error: 'Only the host can remove players' };
    }
    if (targetPlayerId === player.id) {
      return { ok: false, error: 'You cannot kick yourself' };
    }

    const target = room.players.get(targetPlayerId);
    if (!target) {
      return { ok: false, error: 'Player not found in room' };
    }

    if (target.socketId && this.io) {
      const targetSocket = this.io.sockets.sockets.get(target.socketId);
      if (targetSocket) {
        targetSocket.emit('room:kicked', { reason: 'You were removed by the host.' });
        targetSocket.leave(room.code);
        targetSocket.data.roomCode = undefined;
        targetSocket.data.playerId = undefined;
      }
    }

    await this.emitSystemMessage(room, `${target.name} was removed by the host.`);
    await this.removePlayer(room, targetPlayerId, 'KICKED');
    return { ok: true };
  }

  async handleCloseRoom(socket: TypedSocket): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    if (!ctx.player.isHost) {
      return { ok: false, error: 'Only the host can close the room' };
    }
    await this.closeRoomInternal(ctx.room, 'The host closed this room.');
    return { ok: true };
  }

  private async closeRoomInternal(room: ActiveRoom, reason: string): Promise<void> {
    if (!this.rooms.has(room.code)) return;
    this.clearTurnTimers(room);
    if (room.emptyRoomTimer) clearTimeout(room.emptyRoomTimer);

    for (const p of room.players.values()) {
      if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
      if (p.drawerGraceTimer) clearTimeout(p.drawerGraceTimer);
    }

    this.io?.to(room.code).emit('room:closed', { reason });
    this.io?.in(room.code).socketsLeave(room.code);
    this.rooms.delete(room.code);

    await prisma.room
      .update({
        where: { id: room.roomId },
        data: { isActive: false, status: 'CLOSED', closedAt: new Date() },
      })
      .catch(() => {});

    this.broadcastOnlineStats();
  }

  async handleStartGame(socket: TypedSocket): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    if (!player.isHost) {
      return { ok: false, error: 'Only the host can start the game' };
    }
    if (room.status !== 'LOBBY' && room.status !== 'WAITING_FOR_PLAYERS' && room.status !== 'FINAL_RESULTS') {
      return { ok: false, error: 'A game is already running' };
    }

    const onlinePlayers = this.getOnlinePlayers(room);
    if (onlinePlayers.length < 2) {
      return { ok: false, error: 'At least 2 online players are required to start' };
    }

    await this.startNewGame(room);
    return { ok: true };
  }

  async handleReturnToLobby(socket: TypedSocket): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    if (!player.isHost) {
      return { ok: false, error: 'Only the host can return the room to lobby' };
    }

    this.clearTurnTimers(room);
    room.status = room.players.size >= 2 ? 'LOBBY' : 'WAITING_FOR_PLAYERS';
    room.gameId = null;
    room.currentRound = 0;
    room.currentTurn = 0;
    room.drawerId = null;
    room.selectedWord = null;
    room.wordChoices = [];
    room.roundSummary = null;
    room.finalResults = null;
    room.strokes = [];
    room.redoStack = [];
    room.phaseEndsAt = null;

    for (const p of room.players.values()) {
      p.score = 0;
      p.roundScore = 0;
      p.hasGuessed = false;
      p.isDrawer = false;
      p.isReady = false;
      p.correctGuessesInGame = 0;
    }

    await prisma.roomPlayer
      .updateMany({
        where: { roomId: room.roomId },
        data: { score: 0, isReady: false },
      })
      .catch(() => {});

    await this.persistRoomStatus(room);
    this.emitCanvasSnapshot(room);
    this.broadcastRoomState(room);
    await this.emitSystemMessage(room, 'Returned to lobby. Ready up for the next game!');
    return { ok: true };
  }

  private async startNewGame(room: ActiveRoom): Promise<void> {
    this.clearTurnTimers(room);

    const game = await prisma.game.create({
      data: {
        roomId: room.roomId,
        status: 'WORD_SELECTION',
        totalRounds: room.settings.rounds,
        currentRound: 1,
      },
    });

    room.gameId = game.id;
    room.currentRound = 1;
    room.currentTurn = 0;
    room.usedWords.clear();
    room.roundSummary = null;
    room.finalResults = null;

    for (const p of room.players.values()) {
      p.score = 0;
      p.roundScore = 0;
      p.hasGuessed = false;
      p.isDrawer = false;
      p.correctGuessesInGame = 0;
    }

    await prisma.roomPlayer
      .updateMany({
        where: { roomId: room.roomId },
        data: { score: 0 },
      })
      .catch(() => {});

    room.turnOrder = this.getOnlinePlayers(room).map((p) => p.id);
    await this.emitSystemMessage(room, 'Game started! Get ready to draw and guess.');
    await this.beginNextTurn(room);
  }

  private async beginNextTurn(room: ActiveRoom): Promise<void> {
    this.clearTurnTimers(room);

    // Pick next online drawer in turnOrder
    let nextDrawerId: string | undefined;
    while (room.turnOrder.length > 0) {
      const candidate = room.turnOrder.shift()!;
      const p = room.players.get(candidate);
      if (p && p.isOnline) {
        nextDrawerId = candidate;
        break;
      }
    }

    if (!nextDrawerId) {
      // Round complete; check if more rounds remain
      if (room.currentRound >= room.settings.rounds) {
        await this.finishGame(room);
        return;
      }
      room.currentRound += 1;
      room.currentTurn = 0;
      room.status = 'NEXT_ROUND';
      room.turnOrder = this.getOnlinePlayers(room).map((p) => p.id);
      if (room.turnOrder.length < 2) {
        await this.finishGame(room);
        return;
      }
      await this.emitSystemMessage(room, `Starting Round ${room.currentRound} of ${room.settings.rounds}!`);
      nextDrawerId = room.turnOrder.shift()!;
    }

    room.currentTurn += 1;
    room.drawerId = nextDrawerId;
    room.selectedWord = null;
    room.revealedIndices.clear();
    room.correctGuessOrder = [];
    room.strokes = [];
    room.redoStack = [];
    room.roundSummary = null;

    for (const p of room.players.values()) {
      p.isDrawer = p.id === nextDrawerId;
      p.hasGuessed = false;
      p.roundScore = 0;
    }

    const drawer = room.players.get(nextDrawerId)!;
    const choices = selectWordChoices(
      room.settings.language,
      room.settings.difficulty,
      room.usedWords,
      room.settings.customWords,
      3,
    );
    room.wordChoices = choices;
    room.status = 'WORD_SELECTION';
    room.phaseStartedAt = Date.now();
    room.phaseEndsAt = room.phaseStartedAt + GAME_DEFAULTS.wordSelectionSeconds * 1000;

    await this.persistRoomStatus(room);
    this.emitCanvasSnapshot(room);
    this.broadcastRoomState(room);

    if (drawer.socketId && this.io) {
      this.io.to(drawer.socketId).emit('game:wordChoices', {
        choices,
        deadlineAt: room.phaseEndsAt,
      });
    }

    await this.emitSystemMessage(room, `${drawer.name} is choosing a word...`);

    room.phaseTimer = setTimeout(() => {
      const autoWord = room.wordChoices[0];
      if (autoWord && room.status === 'WORD_SELECTION') {
        void this.activateDrawingPhase(room, autoWord);
      }
    }, GAME_DEFAULTS.wordSelectionSeconds * 1000);
  }

  async handleWordSelect(
    socket: TypedSocket,
    word: string,
  ): Promise<{ ok: boolean; error?: string; selectedWord?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    if (room.status !== 'WORD_SELECTION') {
      return { ok: false, error: 'Not in word selection phase' };
    }
    if (room.drawerId !== player.id) {
      return { ok: false, error: 'Only the current drawer can select a word' };
    }
    const matched = room.wordChoices.find((c) => normalizeGuess(c) === normalizeGuess(word));
    if (!matched) {
      return { ok: false, error: 'Invalid word choice' };
    }

    await this.activateDrawingPhase(room, matched);
    return { ok: true, selectedWord: matched };
  }

  private async activateDrawingPhase(room: ActiveRoom, word: string): Promise<void> {
    this.clearTurnTimers(room);

    room.selectedWord = word;
    room.usedWords.add(normalizeGuess(word));
    room.wordChoices = [];
    room.revealedIndices.clear();
    room.status = 'DRAWING';
    room.phaseStartedAt = Date.now();
    room.phaseEndsAt = room.phaseStartedAt + room.settings.drawTimeSeconds * 1000;

    await this.persistRoomStatus(room);
    this.broadcastRoomState(room);

    const drawer = room.drawerId ? room.players.get(room.drawerId) : null;
    if (drawer?.socketId && this.io) {
      this.io.to(drawer.socketId).emit('game:drawerWord', { word });
    }

    // Schedule progressive hint reveals at 50% and 75% elapsed time when enabled
    const durationMs = room.settings.drawTimeSeconds * 1000;
    if (room.settings.wordHintsEnabled) {
      for (const fraction of [0.5, 0.75]) {
        const timer = setTimeout(() => {
          if (room.status !== 'DRAWING' || !room.selectedWord) return;
          const idx = pickNextRevealIndex(room.selectedWord, room.revealedIndices);
          if (idx !== null) {
            room.revealedIndices.add(idx);
            const hint = buildWordHint(room.selectedWord, room.revealedIndices);
            this.io?.to(room.code).emit('game:hintUpdate', {
              wordHint: hint,
              wordLength: room.selectedWord.length,
            });
            this.broadcastRoomState(room);
          }
        }, Math.floor(durationMs * fraction));
        room.hintTimers.push(timer);
      }
    }

    room.phaseTimer = setTimeout(() => {
      if (room.status === 'DRAWING') {
        void this.finishTurn(room, 'TIME_UP');
      }
    }, durationMs);
  }

  async handleRevealHint(socket: TypedSocket): Promise<{ ok: boolean; error?: string; wordHint?: string }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    if (room.status !== 'DRAWING' || !room.selectedWord) {
      return { ok: false, error: 'Hints are only available while drawing' };
    }
    if (room.drawerId !== player.id) {
      return { ok: false, error: 'Only the current drawer can reveal a hint' };
    }
    if (!room.settings.wordHintsEnabled) {
      return { ok: false, error: 'Word hints are disabled in this room' };
    }

    const idx = pickNextRevealIndex(room.selectedWord, room.revealedIndices);
    if (idx === null) {
      return { ok: false, error: 'Maximum hint letters already revealed' };
    }

    room.revealedIndices.add(idx);
    const wordHint = buildWordHint(room.selectedWord, room.revealedIndices);
    this.io?.to(room.code).emit('game:hintUpdate', {
      wordHint,
      wordLength: room.selectedWord.length,
    });
    this.broadcastRoomState(room);
    await this.emitSystemMessage(room, `${player.name} revealed a hint letter!`);
    return { ok: true, wordHint };
  }

  private async finishTurn(
    room: ActiveRoom,
    reason: 'ALL_GUESSED' | 'TIME_UP' | 'DRAWER_DISCONNECTED',
  ): Promise<void> {
    if (room.status !== 'DRAWING' && room.status !== 'WORD_SELECTION') return;
    this.clearTurnTimers(room);

    const revealedWord = room.selectedWord ?? room.wordChoices[0] ?? 'unknown';
    const drawer = room.drawerId ? room.players.get(room.drawerId) : null;

    const onlineGuessersCount = Array.from(room.players.values()).filter(
      (p) => p.isOnline && p.id !== room.drawerId,
    ).length;
    const drawerBonus = calculateDrawerPoints(room.correctGuessOrder.length, onlineGuessersCount);
    if (drawer && drawerBonus > 0) {
      drawer.score += drawerBonus;
      drawer.roundScore += drawerBonus;
    }

    if (room.gameId && drawer) {
      await prisma.gameRound
        .create({
          data: {
            gameId: room.gameId,
            roundNumber: room.currentRound,
            turnNumber: room.currentTurn,
            drawerPlayerId: drawer.id,
            drawerName: drawer.name,
            word: revealedWord,
            difficulty: room.settings.difficulty,
            reason,
            endedAt: new Date(),
          },
        })
        .catch((err) => logger.warn('Failed to persist GameRound', { err: String(err) }));
    }

    // Update DB player scores
    await Promise.all(
      Array.from(room.players.values()).map((p) =>
        prisma.roomPlayer
          .update({
            where: { id: p.id },
            data: { score: p.score },
          })
          .catch(() => {}),
      ),
    );

    const playerDeltas: RoundPlayerDelta[] = Array.from(room.players.values())
      .map((p) => ({
        playerId: p.id,
        playerName: p.name,
        avatarId: p.avatarId,
        pointsEarned: p.roundScore,
        totalScore: p.score,
        guessedCorrectly: p.hasGuessed,
        isDrawer: p.id === room.drawerId,
      }))
      .sort((a, b) => b.totalScore - a.totalScore);

    const nextPhaseAt = Date.now() + GAME_DEFAULTS.roundResultsSeconds * 1000;
    room.status = 'ROUND_RESULTS';
    room.phaseStartedAt = Date.now();
    room.phaseEndsAt = nextPhaseAt;
    room.selectedWord = null;
    room.wordChoices = [];
    room.roundSummary = {
      roundNumber: room.currentRound,
      turnNumber: room.currentTurn,
      totalRounds: room.settings.rounds,
      revealedWord,
      drawerId: drawer?.id ?? '',
      drawerName: drawer?.name ?? 'Drawer',
      reason,
      playerDeltas,
      nextPhaseAt,
    };

    await this.persistRoomStatus(room);
    this.broadcastRoomState(room);
    await this.emitSystemMessage(room, `Round over! The word was "${revealedWord}".`);

    room.phaseTimer = setTimeout(() => {
      void this.beginNextTurn(room);
    }, GAME_DEFAULTS.roundResultsSeconds * 1000);
  }

  private async finishGame(room: ActiveRoom): Promise<void> {
    this.clearTurnTimers(room);

    const standings: FinalStanding[] = Array.from(room.players.values())
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return b.correctGuessesInGame - a.correctGuessesInGame;
      })
      .map((p, idx) => ({
        rank: idx + 1,
        playerId: p.id,
        playerName: p.name,
        avatarId: p.avatarId,
        score: p.score,
        correctGuesses: p.correctGuessesInGame,
      }));

    const winner = standings[0] ?? null;
    const endedAt = Date.now();
    const gameId = room.gameId ?? crypto.randomUUID();

    room.status = 'FINAL_RESULTS';
    room.drawerId = null;
    room.selectedWord = null;
    room.wordChoices = [];
    room.phaseEndsAt = null;
    room.finalResults = {
      gameId,
      standings,
      winner,
      endedAt,
    };

    for (const p of room.players.values()) {
      p.isDrawer = false;
    }

    if (room.gameId) {
      await prisma.game
        .update({
          where: { id: room.gameId },
          data: {
            status: 'FINAL_RESULTS',
            currentRound: room.currentRound,
            winnerId: winner?.playerId ?? null,
            winnerName: winner?.playerName ?? null,
            endedAt: new Date(endedAt),
          },
        })
        .catch((err) => logger.warn('Failed to update Game final state', { err: String(err) }));

      for (const s of standings) {
        const activeP = room.players.get(s.playerId);
        await prisma.gamePlayer
          .upsert({
            where: {
              gameId_roomPlayerId: {
                gameId: room.gameId,
                roomPlayerId: s.playerId,
              },
            },
            create: {
              gameId: room.gameId,
              roomPlayerId: s.playerId,
              userId: activeP?.userId ?? null,
              playerName: s.playerName,
              avatarId: s.avatarId,
              finalScore: s.score,
              correctGuesses: s.correctGuesses,
              rank: s.rank,
            },
            update: {
              finalScore: s.score,
              correctGuesses: s.correctGuesses,
              rank: s.rank,
            },
          })
          .catch(() => {});

        if (activeP?.userId) {
          await prisma.user
            .update({
              where: { id: activeP.userId },
              data: {
                gamesPlayed: { increment: 1 },
                gamesWon: { increment: s.rank === 1 ? 1 : 0 },
                totalScore: { increment: s.score },
                correctGuesses: { increment: s.correctGuesses },
              },
            })
            .catch(() => {});
        }
      }
    }

    await this.persistRoomStatus(room);
    this.broadcastRoomState(room);
    if (winner) {
      await this.emitSystemMessage(room, `Game complete! ${winner.playerName} wins with ${winner.score} points!`);
    }
  }

  // --- DRAWING SYNCHRONIZATION (AUTHORITATIVE DRAWER-ONLY) ---

  handleDrawStart(
    socket: TypedSocket,
    payload: { strokeId: string; tool: 'pencil' | 'eraser'; color: string; size: number; point: { x: number; y: number } },
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.status !== 'DRAWING' || room.drawerId !== player.id) return;

    const clampedPoint = {
      x: Math.max(0, Math.min(LOGICAL_CANVAS_WIDTH, payload.point.x)),
      y: Math.max(0, Math.min(LOGICAL_CANVAS_HEIGHT, payload.point.y)),
    };

    const stroke: ActiveStroke = {
      strokeId: payload.strokeId,
      tool: payload.tool,
      color: payload.color,
      size: payload.size,
      points: [clampedPoint],
    };
    room.strokes.push(stroke);
    room.redoStack = [];
    if (room.strokes.length > 1500) {
      room.strokes.shift();
    }

    socket.to(room.code).emit('draw:start', {
      ...payload,
      point: clampedPoint,
    });
  }

  handleDrawMove(
    socket: TypedSocket,
    payload: { strokeId: string; points: Array<{ x: number; y: number }> },
  ): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.status !== 'DRAWING' || room.drawerId !== player.id) return;

    const stroke = room.strokes.find((s) => s.strokeId === payload.strokeId);
    if (!stroke) return;

    const clamped = payload.points.map((pt) => ({
      x: Math.max(0, Math.min(LOGICAL_CANVAS_WIDTH, pt.x)),
      y: Math.max(0, Math.min(LOGICAL_CANVAS_HEIGHT, pt.y)),
    }));
    stroke.points.push(...clamped);

    socket.to(room.code).emit('draw:move', {
      strokeId: payload.strokeId,
      points: clamped,
    });
  }

  handleDrawEnd(socket: TypedSocket, payload: { strokeId: string }): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.status !== 'DRAWING' || room.drawerId !== player.id) return;

    socket.to(room.code).emit('draw:end', payload);
  }

  handleDrawUndo(socket: TypedSocket): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.status !== 'DRAWING' || room.drawerId !== player.id) return;

    const popped = room.strokes.pop();
    if (!popped) return;
    room.redoStack.push(popped);
    this.emitCanvasSnapshot(room);
  }

  handleDrawRedo(socket: TypedSocket): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.status !== 'DRAWING' || room.drawerId !== player.id) return;

    const restored = room.redoStack.pop();
    if (!restored) return;
    room.strokes.push(restored);
    this.emitCanvasSnapshot(room);
  }

  handleDrawClear(socket: TypedSocket): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    const { room, player } = ctx;
    if (room.status !== 'DRAWING' || room.drawerId !== player.id) return;

    room.strokes = [];
    room.redoStack = [];
    this.emitCanvasSnapshot(room);
  }

  // --- CHAT AND GUESSING ---

  async handleChatSend(
    socket: TypedSocket,
    rawMessage: string,
  ): Promise<{ ok: boolean; error?: string; matched?: boolean }> {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return { ok: false, error: 'Not connected to a room' };
    const { room, player } = ctx;

    const clean = sanitizeText(rawMessage);
    if (!clean) {
      return { ok: false, error: 'Empty message' };
    }

    if (room.status === 'DRAWING' && room.selectedWord) {
      const result = evaluateGuess(clean, room.selectedWord);

      // Drawer cannot submit guesses or spoil word
      if (player.id === room.drawerId) {
        if (result === 'EXACT') {
          socket.emit('chat:message', {
            id: crypto.randomUUID(),
            roomId: room.roomId,
            playerId: null,
            playerName: 'DoodleVerse',
            message: 'You are drawing! Do not type the secret word in chat.',
            type: 'SYSTEM',
            createdAt: Date.now(),
          });
          return { ok: true, matched: false };
        }
      } else if (player.hasGuessed) {
        // Already guessed correctly: prevent duplicate scoring and leaking the word
        if (result === 'EXACT' || result === 'CLOSE') {
          socket.emit('chat:message', {
            id: crypto.randomUUID(),
            roomId: room.roomId,
            playerId: null,
            playerName: 'DoodleVerse',
            message: 'You already guessed the word — keep it secret!',
            type: 'SYSTEM',
            createdAt: Date.now(),
          });
          return { ok: true, matched: false };
        }
      } else {
        // Active guesser
        if (result === 'EXACT') {
          const orderIdx = room.correctGuessOrder.length;
          const points = calculateGuesserPoints(orderIdx);
          room.correctGuessOrder.push(player.id);
          player.hasGuessed = true;
          player.score += points;
          player.roundScore += points;
          player.correctGuessesInGame += 1;

          const msg: ChatMessageDTO = {
            id: crypto.randomUUID(),
            roomId: room.roomId,
            playerId: player.id,
            playerName: player.name,
            avatarId: player.avatarId,
            message: `${player.name} guessed the word!`,
            type: 'CORRECT_GUESS',
            pointsAwarded: points,
            createdAt: Date.now(),
          };
          this.io?.to(room.code).emit('chat:message', msg);
          await this.persistChatMessage(room, msg);
          this.broadcastRoomState(room);

          // Check if all online non-drawer players have guessed
          const remainingGuessers = Array.from(room.players.values()).filter(
            (p) => p.isOnline && p.id !== room.drawerId && !p.hasGuessed,
          );
          if (remainingGuessers.length === 0) {
            await this.finishTurn(room, 'ALL_GUESSED');
          }
          return { ok: true, matched: true };
        }

        if (result === 'CLOSE') {
          socket.emit('chat:message', {
            id: crypto.randomUUID(),
            roomId: room.roomId,
            playerId: null,
            playerName: 'Hint',
            message: `"${clean}" is very close!`,
            type: 'CLOSE_GUESS',
            createdAt: Date.now(),
          });
          return { ok: true, matched: false };
        }
      }
    }

    const msg: ChatMessageDTO = {
      id: crypto.randomUUID(),
      roomId: room.roomId,
      playerId: player.id,
      playerName: player.name,
      avatarId: player.avatarId,
      message: clean,
      type: 'CHAT',
      createdAt: Date.now(),
    };
    this.io?.to(room.code).emit('chat:message', msg);
    await this.persistChatMessage(room, msg);
    return { ok: true, matched: false };
  }

  handleReactionSend(socket: TypedSocket, emoji: AllowedEmoji): void {
    const ctx = this.getSocketContext(socket);
    if (!ctx) return;
    this.io?.to(ctx.room.code).emit('reaction:receive', {
      id: crypto.randomUUID(),
      playerId: ctx.player.id,
      playerName: ctx.player.name,
      emoji,
      createdAt: Date.now(),
    });
  }

  // --- HELPERS ---

  private getSocketContext(socket: TypedSocket): { room: ActiveRoom; player: ActivePlayer } | null {
    const { roomCode, playerId } = socket.data;
    if (!roomCode || !playerId) return null;
    const room = this.rooms.get(roomCode);
    if (!room) return null;
    const player = room.players.get(playerId);
    if (!player) return null;
    return { room, player };
  }

  private getOnlinePlayers(room: ActiveRoom): ActivePlayer[] {
    return Array.from(room.players.values())
      .filter((p) => p.isOnline)
      .sort((a, b) => a.joinedAt - b.joinedAt);
  }

  private clearTurnTimers(room: ActiveRoom): void {
    if (room.phaseTimer) {
      clearTimeout(room.phaseTimer);
      room.phaseTimer = null;
    }
    for (const t of room.hintTimers) {
      clearTimeout(t);
    }
    room.hintTimers = [];
  }

  private toPublicPlayer(p: ActivePlayer): RoomPlayerState {
    return {
      id: p.id,
      userId: p.userId,
      name: p.name,
      avatarId: p.avatarId,
      isHost: p.isHost,
      isReady: p.isReady,
      isOnline: p.isOnline,
      score: p.score,
      roundScore: p.roundScore,
      hasGuessed: p.hasGuessed,
      isDrawer: p.isDrawer,
      joinedAt: p.joinedAt,
    };
  }

  private buildPublicSnapshot(room: ActiveRoom): PublicRoomSnapshot {
    const drawer = room.drawerId ? room.players.get(room.drawerId) : null;
    const wordHint =
      room.status === 'DRAWING' && room.selectedWord
        ? buildWordHint(room.selectedWord, room.revealedIndices)
        : '';

    return {
      roomId: room.roomId,
      code: room.code,
      settings: room.settings,
      status: room.status,
      gameId: room.gameId,
      currentRound: room.currentRound,
      currentTurn: room.currentTurn,
      totalTurnsInRound: Math.max(room.currentTurn + room.turnOrder.length, room.players.size),
      drawerId: room.drawerId,
      drawerName: drawer?.name ?? null,
      wordHint,
      wordLength: room.selectedWord ? room.selectedWord.length : 0,
      phaseStartedAt: room.phaseStartedAt,
      phaseEndsAt: room.phaseEndsAt,
      serverTime: Date.now(),
      players: Array.from(room.players.values())
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .map((p) => this.toPublicPlayer(p)),
      roundSummary: room.roundSummary,
      finalResults: room.finalResults,
    };
  }

  private broadcastRoomState(room: ActiveRoom): void {
    this.io?.to(room.code).emit('room:state', this.buildPublicSnapshot(room));
  }

  private emitCanvasSnapshot(room: ActiveRoom): void {
    this.io?.to(room.code).emit('draw:snapshot', {
      strokes: room.strokes,
      canRedo: room.redoStack.length > 0,
    });
  }

  private async emitSystemMessage(room: ActiveRoom, text: string): Promise<void> {
    const msg: ChatMessageDTO = {
      id: crypto.randomUUID(),
      roomId: room.roomId,
      playerId: null,
      playerName: 'System',
      message: text,
      type: 'SYSTEM',
      createdAt: Date.now(),
    };
    this.io?.to(room.code).emit('chat:message', msg);
    await this.persistChatMessage(room, msg);
  }

  private async persistChatMessage(room: ActiveRoom, msg: ChatMessageDTO): Promise<void> {
    await prisma.chatMessage
      .create({
        data: {
          id: msg.id,
          roomId: room.roomId,
          gameId: room.gameId,
          playerId: msg.playerId,
          playerName: msg.playerName,
          message: msg.message,
          type: msg.type,
          pointsAwarded: msg.pointsAwarded ?? null,
        },
      })
      .catch(() => {});
  }

  private async persistRoomStatus(room: ActiveRoom): Promise<void> {
    await prisma.room
      .update({
        where: { id: room.roomId },
        data: { status: room.status },
      })
      .catch(() => {});
  }

  async shutdown(): Promise<void> {
    for (const room of this.rooms.values()) {
      this.clearTurnTimers(room);
      if (room.emptyRoomTimer) clearTimeout(room.emptyRoomTimer);
      for (const p of room.players.values()) {
        if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
        if (p.drawerGraceTimer) clearTimeout(p.drawerGraceTimer);
      }
    }
    this.rooms.clear();
  }
}

export const roomManager = new RoomManager();
