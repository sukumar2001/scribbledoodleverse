import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Brush,
  CheckCircle2,
  Clock,
  Crown,
  Lightbulb,
  LogOut,
  MessageSquare,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  ALLOWED_REACTIONS,
  type AllowedEmoji,
  type ChatMessageDTO,
  type DrawingStroke,
  type EmojiReactionDTO,
  type PublicRoomSnapshot,
} from '@doodleverse/shared';
import type { DoodleSocket } from '@/services/socket';
import { DrawingCanvas } from './DrawingCanvas';
import { PlayerAvatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ConfirmModal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { soundEngine } from '@/utils/sound';

interface GameArenaProps {
  room: PublicRoomSnapshot;
  myPlayerId: string;
  socket: DoodleSocket;
  wordChoices: string[];
  drawerWord: string | null;
  initialStrokes: DrawingStroke[];
  initialCanRedo: boolean;
  messages: ChatMessageDTO[];
  reactions: EmojiReactionDTO[];
  onLeave: () => void;
}

export function GameArena({
  room,
  myPlayerId,
  socket,
  wordChoices,
  drawerWord,
  initialStrokes,
  initialCanRedo,
  messages,
  reactions,
  onLeave,
}: GameArenaProps) {
  const { toast } = useToast();
  const [guessText, setGuessText] = useState('');
  const [mobilePanel, setMobilePanel] = useState<'chat' | 'players'>('chat');
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastWarnTickRef = useRef<number | null>(null);

  const me = room.players.find((p) => p.id === myPlayerId);
  const isHost = Boolean(me?.isHost);
  const isDrawer = room.drawerId === myPlayerId;
  const canDraw = room.status === 'DRAWING' && isDrawer;

  // Server-synchronized countdown timer
  const clockOffset = useMemo(() => room.serverTime - Date.now(), [room.serverTime]);

  useEffect(() => {
    const updateTimer = () => {
      if (!room.phaseEndsAt) {
        setSecondsLeft(0);
        return;
      }
      const estimatedServerNow = Date.now() + clockOffset;
      const remaining = Math.max(0, Math.ceil((room.phaseEndsAt - estimatedServerNow) / 1000));
      setSecondsLeft(remaining);

      if (
        room.status === 'DRAWING' &&
        remaining > 0 &&
        remaining <= 10 &&
        lastWarnTickRef.current !== remaining
      ) {
        lastWarnTickRef.current = remaining;
        soundEngine.playTickWarning();
      }
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 250);
    return () => window.clearInterval(interval);
  }, [clockOffset, room.phaseEndsAt, room.status]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sortedPlayers = useMemo(
    () =>
      [...room.players].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.joinedAt - b.joinedAt;
      }),
    [room.players],
  );

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guessText.trim();
    if (!trimmed) return;
    setGuessText('');

    socket.emit('chat:send', { message: trimmed }, (res) => {
      if (!res?.ok && res?.error) {
        toast(res.error, 'error');
      }
    });
  };

  const handleSelectWord = (word: string) => {
    socket.emit('game:selectWord', { word }, (res) => {
      if (!res?.ok && res?.error) {
        toast(res.error, 'error');
      }
    });
  };

  const sendReaction = (emoji: AllowedEmoji) => {
    socket.emit('reaction:send', { emoji });
  };

  const handleRevealHint = () => {
    socket.emit('game:revealHint', (res) => {
      if (!res?.ok && res?.error) {
        toast(res.error, 'info');
      }
    });
  };

  const canGiveMoreHints = useMemo(() => {
    if (!room.settings.wordHintsEnabled || !drawerWord) return false;
    const letterCount = [...drawerWord].filter((c) => c !== ' ' && c !== '-').length;
    const blankCount = (room.wordHint.match(/_/g) ?? []).length;
    const revealedCount = Math.max(0, letterCount - blankCount);
    const maxRevealed = Math.max(1, Math.floor(letterCount * 0.45));
    return revealedCount < maxRevealed;
  }, [drawerWord, room.settings.wordHintsEnabled, room.wordHint]);

  const guessDisabled = room.status === 'DRAWING' && isDrawer;

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 space-y-4">
      {/* TOP BAR */}
      <Card className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <Badge tone="purple">
            Round {Math.max(1, room.currentRound)} / {room.settings.rounds}
          </Badge>
          <span className="font-mono text-xs px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-cyan-300">
            #{room.code}
          </span>
          <Badge tone={room.status === 'DRAWING' ? 'emerald' : 'cyan'}>
            {room.status.replace(/_/g, ' ')}
          </Badge>
        </div>

        {/* Center Word / Hint Display */}
        <div className="flex items-center gap-3 flex-wrap justify-center">
          {room.status === 'DRAWING' && (
            <div className="px-4 py-1.5 rounded-xl bg-surface-950/90 border border-cyan-400/30 text-center flex flex-wrap items-center justify-center gap-3">
              {isDrawer && drawerWord ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400">Draw:</span>
                    <span
                      data-testid="drawer-secret-word"
                      className="font-mono font-bold text-base sm:text-lg text-amber-300 tracking-wide"
                    >
                      {drawerWord}
                    </span>
                  </div>
                  <div className="hidden sm:block h-4 w-px bg-white/15" />
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-slate-400">
                      Guessers see:
                    </span>
                    <span
                      data-testid="drawer-hint-preview"
                      className="font-mono text-xs sm:text-sm font-semibold text-cyan-300 tracking-[0.15em]"
                    >
                      {room.wordHint}
                    </span>
                  </div>
                  {room.settings.wordHintsEnabled && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!canGiveMoreHints}
                      onClick={handleRevealHint}
                      icon={<Lightbulb className="w-3.5 h-3.5 text-amber-300" />}
                      data-testid="give-hint-btn"
                      title={
                        canGiveMoreHints
                          ? 'Reveal a hint letter to guessers'
                          : 'Maximum hint letters revealed'
                      }
                    >
                      Give Hint
                    </Button>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <span
                    data-testid="word-hint"
                    className="font-mono font-bold text-base sm:text-lg text-cyan-300 tracking-[0.2em]"
                  >
                    {room.wordHint}
                  </span>
                  <span className="text-xs text-slate-400">({room.wordLength})</span>
                  {!room.settings.wordHintsEnabled && (
                    <Badge tone="slate">No Hints</Badge>
                  )}
                </div>
              )}
            </div>
          )}

          {room.status === 'WORD_SELECTION' && (
            <div className="text-sm font-semibold text-violet-200">
              {room.drawerName} is picking a word...
            </div>
          )}
        </div>

        {/* Timer + Leave */}
        <div className="flex items-center gap-3">
          {room.phaseEndsAt && (
            <div
              data-testid="game-timer"
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono font-bold text-sm border ${
                secondsLeft <= 10 && room.status === 'DRAWING'
                  ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 animate-pulse'
                  : 'bg-surface-950/80 border-white/10 text-amber-300'
              }`}
            >
              <Clock className="w-4 h-4" />
              {secondsLeft}s
            </div>
          )}

          <Button
            variant="danger"
            size="sm"
            icon={<LogOut className="w-4 h-4" />}
            onClick={() => setLeaveConfirmOpen(true)}
          >
            <span className="hidden sm:inline">Leave</span>
          </Button>
        </div>
      </Card>

      {/* MOBILE / TABLET COMPACT PLAYER STRIP */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
        {sortedPlayers.map((p, idx) => (
          <div
            key={p.id}
            className={`shrink-0 flex items-center gap-2 px-3 py-2 rounded-xl border text-xs ${
              p.isDrawer
                ? 'bg-violet-500/20 border-violet-400/50'
                : p.hasGuessed
                  ? 'bg-emerald-500/15 border-emerald-400/40'
                  : 'bg-surface-900/80 border-white/10'
            }`}
          >
            <span className="font-mono text-slate-400">#{idx + 1}</span>
            <PlayerAvatar avatarId={p.avatarId} size="xs" isOnline={p.isOnline} />
            <div>
              <div className="font-bold text-white flex items-center gap-1">
                {p.name}
                {p.isDrawer && <Brush className="w-3 h-3 text-violet-300" />}
                {p.hasGuessed && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
              </div>
              <div className="font-mono text-cyan-300">{p.score} pts</div>
            </div>
          </div>
        ))}
      </div>

      {/* MAIN 3-COLUMN ARENA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT SIDEBAR: PLAYERS (DESKTOP) */}
        <Card className="hidden lg:flex lg:col-span-3 p-4 flex-col gap-2.5 max-h-[680px] overflow-y-auto custom-scrollbar">
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <span className="font-display font-bold text-sm text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-cyan-400" /> Players ({room.players.length})
            </span>
            <span className="text-[11px] text-slate-400">Live Scores</span>
          </div>

          <AnimatePresence>
            {sortedPlayers.map((p, idx) => (
              <motion.div
                layout
                key={p.id}
                className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                  p.isDrawer
                    ? 'bg-violet-500/20 border-violet-400/45 shadow-glow'
                    : p.hasGuessed
                      ? 'bg-emerald-500/15 border-emerald-400/40'
                      : 'bg-surface-950/60 border-white/10'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono text-xs text-slate-400 w-5">#{idx + 1}</span>
                  <PlayerAvatar avatarId={p.avatarId} size="sm" isOnline={p.isOnline} />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.name}</span>
                      {p.id === myPlayerId && (
                        <span className="text-[10px] text-cyan-300">(You)</span>
                      )}
                      {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    <div className="text-xs text-slate-400 flex items-center gap-1.5">
                      <span className="font-mono font-bold text-cyan-300">{p.score} pts</span>
                      {!p.isOnline && <span className="text-amber-300">• reconnecting</span>}
                    </div>
                  </div>
                </div>
                <div className="shrink-0">
                  {p.isDrawer && (
                    <span title="Drawing" className="p-1.5 rounded-lg bg-violet-500/30 text-violet-200 inline-flex">
                      <Brush className="w-4 h-4" />
                    </span>
                  )}
                  {p.hasGuessed && (
                    <span title="Guessed!" className="p-1.5 rounded-lg bg-emerald-500/25 text-emerald-300 inline-flex">
                      <CheckCircle2 className="w-4 h-4" />
                    </span>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </Card>

        {/* CENTER: CANVAS + OVERLAYS + REACTIONS */}
        <div className="lg:col-span-6 space-y-3 relative">
          <div className="flex items-center justify-between px-1 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Brush className="w-3.5 h-3.5 text-violet-400" />
              <span>
                Drawer:{' '}
                <strong className="text-white">{room.drawerName ?? 'Selecting...'}</strong>
              </span>
            </div>
            <div className="flex items-center gap-1">
              {ALLOWED_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => sendReaction(emoji)}
                  className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-sm transition-transform active:scale-90"
                  title={`React ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <DrawingCanvas
              socket={socket}
              canDraw={canDraw}
              initialStrokes={initialStrokes}
              initialCanRedo={initialCanRedo}
            />

            {/* FLOATING EMOJI REACTIONS */}
            <div className="pointer-events-none absolute bottom-16 right-4 flex flex-col items-end gap-1.5 z-20">
              <AnimatePresence>
                {reactions.map((r) => (
                  <motion.div
                    key={r.id}
                    initial={{ opacity: 0, y: 12, scale: 0.7 }}
                    animate={{ opacity: 1, y: -12, scale: 1 }}
                    exit={{ opacity: 0, y: -28, scale: 0.8 }}
                    className="px-2.5 py-1 rounded-full bg-surface-950/85 border border-white/15 text-xs flex items-center gap-1.5 shadow-lg"
                  >
                    <span className="text-base">{r.emoji}</span>
                    <span className="text-slate-300 font-medium">{r.playerName}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>

            {/* WORD SELECTION OVERLAY */}
            {room.status === 'WORD_SELECTION' && (
              <div className="absolute inset-0 z-20 rounded-2xl bg-surface-950/90 backdrop-blur-md flex items-center justify-center p-6">
                {isDrawer ? (
                  <div className="text-center space-y-5 max-w-md w-full">
                    <div>
                      <Badge tone="cyan">YOUR TURN TO DRAW</Badge>
                      <h2 className="font-display text-2xl font-bold text-white mt-2">
                        Choose a word
                      </h2>
                      <p className="text-xs text-slate-400 mt-1">
                        Pick within {secondsLeft}s or one will be selected automatically.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 gap-3">
                      {wordChoices.map((choice) => (
                        <button
                          key={choice}
                          type="button"
                          data-testid={`word-choice-${choice}`}
                          onClick={() => handleSelectWord(choice)}
                          className="w-full py-3.5 px-5 rounded-xl bg-gradient-to-r from-violet-600/30 to-cyan-600/30 hover:from-violet-600/60 hover:to-cyan-600/60 border border-violet-400/40 font-display font-bold text-lg text-white transition-all hover:scale-[1.02]"
                        >
                          {choice}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center space-y-3">
                    <Sparkles className="w-10 h-10 text-cyan-400 mx-auto animate-pulse" />
                    <h2 className="font-display text-2xl font-bold text-white">
                      {room.drawerName} is choosing a word...
                    </h2>
                    <p className="text-sm text-slate-400">Get your guessing fingers ready!</p>
                  </div>
                )}
              </div>
            )}

            {/* ROUND RESULTS OVERLAY */}
            {room.status === 'ROUND_RESULTS' && room.roundSummary && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="absolute inset-0 z-20 rounded-2xl bg-surface-950/92 backdrop-blur-md flex items-center justify-center p-5 overflow-y-auto"
              >
                <div className="w-full max-w-md space-y-4 text-center">
                  <Badge tone="amber">ROUND COMPLETE</Badge>
                  <div>
                    <div className="text-xs uppercase tracking-wider text-slate-400">
                      The secret word was
                    </div>
                    <div className="font-display text-3xl font-bold text-cyan-300 mt-1">
                      {room.roundSummary.revealedWord}
                    </div>
                  </div>
                  <div className="space-y-2 text-left max-h-56 overflow-y-auto custom-scrollbar">
                    {room.roundSummary.playerDeltas.map((d) => (
                      <div
                        key={d.playerId}
                        className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-surface-900/90 border border-white/10 text-sm"
                      >
                        <div className="flex items-center gap-2.5">
                          <PlayerAvatar avatarId={d.avatarId} size="xs" />
                          <span className="font-semibold text-white">{d.playerName}</span>
                          {d.isDrawer && <Badge tone="purple">Drawer</Badge>}
                        </div>
                        <div className="flex items-center gap-3 font-mono">
                          <span className={d.pointsEarned > 0 ? 'text-emerald-400 font-bold' : 'text-slate-500'}>
                            +{d.pointsEarned}
                          </span>
                          <span className="text-cyan-300 font-bold">{d.totalScore}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400">Next turn starting in {secondsLeft}s...</p>
                </div>
              </motion.div>
            )}

            {/* FINAL RESULTS PODIUM OVERLAY */}
            {room.status === 'FINAL_RESULTS' && room.finalResults && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="absolute inset-0 z-30 rounded-2xl bg-surface-950/95 backdrop-blur-lg flex items-center justify-center p-5 overflow-y-auto"
              >
                <div className="w-full max-w-lg text-center space-y-5">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold">
                    <Trophy className="w-4 h-4" /> FINAL PODIUM
                  </div>

                  {room.finalResults.winner && (
                    <div>
                      <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                        {room.finalResults.winner.playerName} Wins!
                      </h2>
                      <p className="text-sm text-cyan-300 font-mono mt-1">
                        {room.finalResults.winner.score} points •{' '}
                        {room.finalResults.winner.correctGuesses} correct guesses
                      </p>
                    </div>
                  )}

                  {/* Top 3 Podium Cards */}
                  <div className="grid grid-cols-3 gap-2.5 items-end pt-2">
                    {[1, 0, 2].map((podiumIdx) => {
                      const entry = room.finalResults?.standings[podiumIdx];
                      if (!entry) return <div key={podiumIdx} />;
                      const isFirst = entry.rank === 1;
                      return (
                        <motion.div
                          key={entry.playerId}
                          initial={{ y: 20, opacity: 0 }}
                          animate={{ y: 0, opacity: 1 }}
                          transition={{ delay: entry.rank * 0.1 }}
                          className={`rounded-2xl p-3 border flex flex-col items-center ${
                            isFirst
                              ? 'bg-gradient-to-b from-amber-500/25 to-surface-900 border-amber-400/50 pb-6'
                              : 'bg-surface-900/90 border-white/10'
                          }`}
                        >
                          <div className="font-mono text-xs font-bold text-amber-300 mb-1.5">
                            #{entry.rank}
                          </div>
                          <PlayerAvatar avatarId={entry.avatarId} size={isFirst ? 'md' : 'sm'} />
                          <div className="text-xs font-bold text-white mt-2 truncate max-w-full">
                            {entry.playerName}
                          </div>
                          <div className="font-mono text-xs text-cyan-300 font-bold">
                            {entry.score} pts
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Full Actions */}
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {isHost ? (
                      <>
                        <Button
                          variant="primary"
                          icon={<RotateCcw className="w-4 h-4" />}
                          onClick={() =>
                            socket.emit('room:playAgain', (res) => {
                              if (!res?.ok && res?.error) toast(res.error, 'error');
                            })
                          }
                        >
                          Play Again
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            socket.emit('room:returnToLobby', (res) => {
                              if (!res?.ok && res?.error) toast(res.error, 'error');
                            })
                          }
                        >
                          Return to Lobby
                        </Button>
                      </>
                    ) : (
                      <p className="text-xs text-slate-400 w-full">
                        Waiting for the host to start another match or return to lobby...
                      </p>
                    )}
                    <Button variant="ghost" onClick={() => setLeaveConfirmOpen(true)}>
                      Leave Room
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}
          </div>
        </div>

        {/* RIGHT SIDEBAR: LIVE CHAT & GUESSING */}
        <Card className="lg:col-span-3 p-4 flex flex-col h-[380px] lg:h-[640px]">
          <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-white/10">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-cyan-400" />
              <span className="font-display font-bold text-sm text-white">Live Chat & Guesses</span>
            </div>
            <div className="lg:hidden flex gap-1">
              <button
                type="button"
                onClick={() => setMobilePanel('chat')}
                className={`px-2 py-0.5 rounded text-xs ${
                  mobilePanel === 'chat' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('players')}
                className={`px-2 py-0.5 rounded text-xs ${
                  mobilePanel === 'players' ? 'bg-violet-600 text-white' : 'text-slate-400'
                }`}
              >
                Ranks
              </button>
            </div>
          </div>

          {mobilePanel === 'players' ? (
            <div className="flex-1 overflow-y-auto space-y-2 custom-scrollbar lg:hidden">
              {sortedPlayers.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-surface-950/70 border border-white/10 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-400">#{idx + 1}</span>
                    <PlayerAvatar avatarId={p.avatarId} size="xs" isOnline={p.isOnline} />
                    <span className="font-semibold text-white">{p.name}</span>
                  </div>
                  <span className="font-mono font-bold text-cyan-300">{p.score}</span>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div
                data-testid="chat-feed"
                className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar text-sm"
              >
                {messages.map((m) => {
                  if (m.type === 'CORRECT_GUESS') {
                    return (
                      <motion.div
                        initial={{ opacity: 0, x: 8 }}
                        animate={{ opacity: 1, x: 0 }}
                        key={m.id}
                        className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-emerald-200 text-xs font-semibold flex items-center justify-between"
                      >
                        <span>{m.message}</span>
                        {m.pointsAwarded ? (
                          <span className="font-mono text-emerald-300">+{m.pointsAwarded}</span>
                        ) : null}
                      </motion.div>
                    );
                  }
                  if (m.type === 'CLOSE_GUESS') {
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl bg-amber-500/15 border border-amber-400/35 px-3 py-2 text-amber-200 text-xs font-semibold"
                      >
                        {m.message}
                      </div>
                    );
                  }
                  if (m.type === 'SYSTEM') {
                    return (
                      <div
                        key={m.id}
                        className="rounded-lg bg-violet-500/10 px-2.5 py-1.5 text-violet-200/90 text-xs"
                      >
                        {m.message}
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className="px-2 py-1 rounded-lg hover:bg-white/5 break-words">
                      <span className="font-bold text-cyan-300 mr-1.5">{m.playerName}:</span>
                      <span className="text-slate-200">{m.message}</span>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>

              <form onSubmit={handleSendChat} className="mt-3 flex items-center gap-2">
                <input
                  type="text"
                  data-testid="guess-input"
                  value={guessText}
                  onChange={(e) => setGuessText(e.target.value)}
                  disabled={guessDisabled}
                  maxLength={160}
                  placeholder={
                    guessDisabled
                      ? 'You are drawing right now!'
                      : me?.hasGuessed
                        ? 'You guessed it! Chat safely...'
                        : 'Type your guess here...'
                  }
                  className="flex-1 min-w-0 rounded-xl bg-surface-950/90 border border-white/12 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70 disabled:opacity-50"
                />
                <Button
                  type="submit"
                  size="md"
                  disabled={guessDisabled || !guessText.trim()}
                  aria-label="Send message"
                  icon={<Send className="w-4 h-4" />}
                />
              </form>
            </>
          )}
        </Card>
      </div>

      <ConfirmModal
        open={leaveConfirmOpen}
        onClose={() => setLeaveConfirmOpen(false)}
        onConfirm={onLeave}
        title="Leave Game?"
        message="If you leave now, your current room session will end. Are you sure?"
        confirmLabel="Leave Game"
      />
    </div>
  );
}
