import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Brush,
  CheckCircle2,
  Clock,
  Eraser,
  Layers,
  Lock,
  Palette,
  PenTool,
  Plus,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { api } from '@/services/api';
import { getSocket, saveRoomSession } from '@/services/socket';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { AvatarSelector, PlayerAvatar } from '@/components/ui/Avatar';

export function LandingPage() {
  const navigate = useNavigate();
  const { user, guestPrefs, setGuestPrefs } = useAuth();
  const { toast } = useToast();

  const [stats, setStats] = useState<{ onlinePlayers: number; activeRooms: number }>({
    onlinePlayers: 0,
    activeRooms: 0,
  });
  const [quickPlayOpen, setQuickPlayOpen] = useState(false);
  const [quickName, setQuickName] = useState(user?.displayName ?? guestPrefs.displayName ?? '');
  const [quickAvatar, setQuickAvatar] = useState(user?.avatarId ?? guestPrefs.avatarId ?? 'astro');
  const [matching, setMatching] = useState(false);

  useEffect(() => {
    api
      .getStats()
      .then((s) => setStats(s))
      .catch(() => {});

    const socket = getSocket();
    const onStats = (data: { onlinePlayers: number; activeRooms: number }) => setStats(data);
    socket.on('stats:online', onStats);
    return () => {
      socket.off('stats:online', onStats);
    };
  }, []);

  const handleQuickPlay = async () => {
    const cleanName = (quickName || user?.displayName || '').trim();
    if (cleanName.length < 2) {
      toast('Enter a nickname (at least 2 characters) to jump in!', 'error');
      return;
    }

    setMatching(true);
    try {
      setGuestPrefs({ displayName: cleanName, avatarId: quickAvatar });
      const res = await api.quickMatchmaking({
        playerName: cleanName,
        avatarId: quickAvatar,
      });
      saveRoomSession({
        roomCode: res.roomCode,
        playerId: res.playerId,
        playerToken: res.playerToken,
        playerName: cleanName,
      });
      toast(
        res.matchedExisting
          ? `Matched into room ${res.roomCode}!`
          : `Created Quick Play room ${res.roomCode}!`,
        'success',
      );
      setQuickPlayOpen(false);
      navigate(`/room/${res.roomCode}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Matchmaking failed', 'error');
    } finally {
      setMatching(false);
    }
  };

  return (
    <div className="relative overflow-hidden">
      {/* Floating ambient doodle icons */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <motion.div
          animate={{ y: [0, -14, 0], rotate: [0, 8, 0] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          className="hidden lg:flex absolute top-24 left-[8%] w-14 h-14 rounded-2xl bg-violet-500/15 border border-violet-400/25 items-center justify-center text-violet-300 backdrop-blur-md"
        >
          <Brush className="w-7 h-7" />
        </motion.div>
        <motion.div
          animate={{ y: [0, 16, 0], rotate: [0, -10, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut', delay: 0.5 }}
          className="hidden lg:flex absolute top-36 right-[9%] w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/25 items-center justify-center text-cyan-300 backdrop-blur-md"
        >
          <Sparkles className="w-7 h-7" />
        </motion.div>
        <motion.div
          animate={{ y: [0, -12, 0], rotate: [0, -6, 0] }}
          transition={{ duration: 5.5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
          className="hidden lg:flex absolute top-[340px] left-[4%] w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/25 items-center justify-center text-blue-300"
        >
          <PenTool className="w-5 h-5" />
        </motion.div>
        <motion.div
          animate={{ y: [0, 14, 0], rotate: [0, 10, 0] }}
          transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
          className="hidden lg:flex absolute top-[360px] right-[5%] w-12 h-12 rounded-2xl bg-pink-500/15 border border-pink-400/25 items-center justify-center text-pink-300"
        >
          <Eraser className="w-5 h-5" />
        </motion.div>
      </div>

      {/* HERO SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 sm:pt-20 pb-16 relative z-10">
        <div className="text-center max-w-3xl mx-auto">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-surface-850/90 border border-violet-400/30 mb-6"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-xs font-semibold text-slate-200">
              {stats.onlinePlayers > 0
                ? `${stats.onlinePlayers} online • ${stats.activeRooms} active ${stats.activeRooms === 1 ? 'room' : 'rooms'}`
                : 'Real-time multiplayer canvas ready'}
            </span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.05 }}
            className="font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[1.06]"
          >
            Your imagination.{' '}
            <span className="bg-gradient-to-r from-violet-400 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
              Their guesses.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="mt-5 text-base sm:text-xl text-slate-300 max-w-2xl mx-auto leading-relaxed"
          >
            Draw something ridiculous, challenge your friends, and see who guesses it first.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.15 }}
            className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5"
          >
            <Button
              size="lg"
              variant="primary"
              icon={<Plus className="w-5 h-5" />}
              onClick={() => navigate('/create')}
              className="sm:min-w-[180px]"
            >
              Create Room
            </Button>
            <Button
              size="lg"
              variant="secondary"
              icon={<Users className="w-5 h-5 text-cyan-400" />}
              onClick={() => navigate('/join')}
              className="sm:min-w-[180px]"
            >
              Join Room
            </Button>
            <Button
              size="lg"
              variant="cyan"
              icon={<Shuffle className="w-5 h-5" />}
              onClick={() => {
                setQuickName(user?.displayName ?? guestPrefs.displayName ?? '');
                setQuickAvatar(user?.avatarId ?? guestPrefs.avatarId ?? 'astro');
                setQuickPlayOpen(true);
              }}
              className="sm:min-w-[220px]"
            >
              Play With Random Players
            </Button>
          </motion.div>
        </div>

        {/* LIVE GAME PREVIEW SECTION */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="mt-14"
        >
          <Card variant="highlight" className="p-4 sm:p-6 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-white/10">
              <div className="flex items-center gap-3">
                <Badge tone="purple">ROUND 2 / 3</Badge>
                <span className="font-mono text-xs text-slate-400">ROOM #DV84X2</span>
              </div>
              <div className="flex items-center gap-2 font-mono text-lg font-bold tracking-[0.25em] text-cyan-300">
                R _ C K _ T
              </div>
              <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                <Clock className="w-4 h-4" /> 54s
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Mini player list */}
              <div className="lg:col-span-3 space-y-2">
                {[
                  { name: 'NovaSketch', avatar: 'astro', score: 340, drawing: true, guessed: false },
                  { name: 'PixelFox', avatar: 'cyber-fox', score: 290, drawing: false, guessed: true },
                  { name: 'NeonCat', avatar: 'neon-cat', score: 210, drawing: false, guessed: false },
                ].map((p) => (
                  <div
                    key={p.name}
                    className={`flex items-center justify-between p-2.5 rounded-xl border ${
                      p.drawing
                        ? 'bg-violet-500/15 border-violet-400/40'
                        : p.guessed
                          ? 'bg-emerald-500/10 border-emerald-400/30'
                          : 'bg-surface-950/60 border-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <PlayerAvatar avatarId={p.avatar} size="xs" isOnline />
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          {p.name}
                          {p.drawing && <Brush className="w-3 h-3 text-violet-300" />}
                        </div>
                        <div className="text-[11px] text-slate-400">{p.score} pts</div>
                      </div>
                    </div>
                    {p.guessed && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                  </div>
                ))}
              </div>

              {/* Animated SVG doodle preview */}
              <div className="lg:col-span-6 rounded-2xl bg-[#0F1228] border border-white/10 p-4 flex flex-col items-center justify-center min-h-[220px] relative">
                <svg viewBox="0 0 360 180" className="w-full max-w-[340px] h-40">
                  <motion.path
                    d="M 180 25 C 210 55, 210 105, 195 130 L 165 130 C 150 105, 150 55, 180 25 Z"
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="260"
                    initial={{ strokeDashoffset: 260 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 2.2, repeat: Infinity, repeatDelay: 1.5 }}
                  />
                  <motion.circle
                    cx="180"
                    cy="76"
                    r="12"
                    fill="none"
                    stroke="#8B5CF6"
                    strokeWidth="4"
                    strokeDasharray="80"
                    initial={{ strokeDashoffset: 80 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.2, delay: 0.6, repeat: Infinity, repeatDelay: 2.5 }}
                  />
                  <motion.path
                    d="M 155 110 L 135 135 L 160 128 M 205 110 L 225 135 L 200 128"
                    fill="none"
                    stroke="#EC4899"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="120"
                    initial={{ strokeDashoffset: 120 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1.4, delay: 1, repeat: Infinity, repeatDelay: 2.3 }}
                  />
                  <motion.path
                    d="M 168 140 Q 180 172 192 140"
                    fill="none"
                    stroke="#FACC15"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray="60"
                    initial={{ strokeDashoffset: 60 }}
                    animate={{ strokeDashoffset: 0 }}
                    transition={{ duration: 1, delay: 1.4, repeat: Infinity, repeatDelay: 2.7 }}
                  />
                </svg>
                <div className="flex items-center gap-2 mt-2">
                  {['#FFFFFF', '#06B6D4', '#8B5CF6', '#EC4899', '#FACC15'].map((c) => (
                    <span
                      key={c}
                      className="w-4 h-4 rounded-full border border-white/25"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              {/* Mini chat preview */}
              <div className="lg:col-span-3 rounded-2xl bg-surface-950/70 border border-white/10 p-3 flex flex-col justify-between gap-2">
                <div className="space-y-2 text-xs">
                  <div className="text-slate-300">
                    <span className="font-bold text-cyan-300">NeonCat:</span> spaceship?
                  </div>
                  <div className="text-slate-300">
                    <span className="font-bold text-violet-300">PixelFox:</span> missile!
                  </div>
                  <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1.5 text-emerald-200 font-semibold">
                    PixelFox guessed the word! (+100)
                  </div>
                </div>
                <div className="rounded-xl bg-surface-900 border border-white/10 px-3 py-2 text-xs text-slate-400">
                  Type your guess here...
                </div>
              </div>
            </div>
          </Card>
        </motion.div>
      </section>

      {/* HOW IT WORKS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="text-center mb-10">
          <Badge tone="cyan">HOW IT WORKS</Badge>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-white mt-3">
            Three steps to pure party chaos
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: <Palette className="w-6 h-6 text-violet-300" />,
              title: '1. Pick & Sketch',
              desc: 'When it is your turn, choose 1 of 3 secret words and bring it to life with smooth brushes, colors, undo, and redo.',
            },
            {
              icon: <Zap className="w-6 h-6 text-cyan-300" />,
              title: '2. Race to Guess',
              desc: 'Watch live strokes stream onto your screen. Type guesses in chat—faster correct guesses earn up to 100 points!',
            },
            {
              icon: <Trophy className="w-6 h-6 text-amber-300" />,
              title: '3. Claim the Podium',
              desc: 'Rack up points as both artist and detective across rounds to crown the DoodleVerse champion on the final podium.',
            },
          ].map((item) => (
            <Card key={item.title} className="p-6 hover:border-violet-400/40 transition-colors">
              <div className="w-12 h-12 rounded-2xl bg-white/5 border border-white/10 flex items-center justify-center mb-4">
                {item.icon}
              </div>
              <h3 className="font-display text-xl font-bold text-white">{item.title}</h3>
              <p className="text-sm text-slate-300 mt-2 leading-relaxed">{item.desc}</p>
            </Card>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
          <div className="flex items-center gap-3 rounded-xl bg-surface-900/60 border border-white/10 px-4 py-3 text-sm text-slate-300">
            <Lock className="w-4 h-4 text-violet-400 shrink-0" />
            <span>Password-protected private rooms</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-surface-900/60 border border-white/10 px-4 py-3 text-sm text-slate-300">
            <Layers className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>4 languages & custom word lists</span>
          </div>
          <div className="flex items-center gap-3 rounded-xl bg-surface-900/60 border border-white/10 px-4 py-3 text-sm text-slate-300">
            <Users className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Seamless desktop, tablet & mobile play</span>
          </div>
        </div>
      </section>

      {/* QUICK PLAY MODAL */}
      <Modal
        open={quickPlayOpen}
        onClose={() => setQuickPlayOpen(false)}
        title="Play With Random Players"
        subtitle="Jump straight into an open public arena or spin up a new quick-play room."
      >
        <div className="space-y-4">
          <Input
            label="Your Nickname"
            placeholder="e.g. DoodleKing"
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            maxLength={24}
          />
          <AvatarSelector value={quickAvatar} onChange={setQuickAvatar} />
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setQuickPlayOpen(false)}>
              Cancel
            </Button>
            <Button variant="cyan" loading={matching} onClick={handleQuickPlay}>
              Find Match
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
