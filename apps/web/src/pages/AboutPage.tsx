import { Cpu, Database, Globe, Lock, Sparkles, Zap } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/States';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
      <div className="text-center">
        <Badge tone="cyan">ABOUT DOODLEVERSE</Badge>
        <h1 className="font-display text-3xl sm:text-5xl font-bold text-white mt-3">
          Built for instant party energy
        </h1>
        <p className="text-slate-300 mt-3 max-w-2xl mx-auto">
          DoodleVerse is a real-time multiplayer drawing and guessing platform engineered with an authoritative server, sub-frame canvas stroke streaming, and PostgreSQL persistence.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        {[
          {
            icon: <Zap className="w-5 h-5 text-cyan-300" />,
            title: 'Real-Time Socket.IO Sync',
            desc: 'Live strokes, undo/redo snapshots, chat guesses, emoji reactions, and countdown timers stay synchronized across every connected device.',
          },
          {
            icon: <Lock className="w-5 h-5 text-violet-300" />,
            title: 'Server-Authoritative Security',
            desc: 'Secret words never leak to non-drawing clients. Only the active drawer can emit strokes, and room passwords are hashed with bcrypt.',
          },
          {
            icon: <Database className="w-5 h-5 text-emerald-300" />,
            title: 'Persistent Profiles & History',
            desc: 'PostgreSQL and Prisma store user profiles, room configurations, round history, and the global leaderboard.',
          },
          {
            icon: <Globe className="w-5 h-5 text-blue-300" />,
            title: 'Multi-Language & Mobile Ready',
            desc: 'Play in English, Spanish, French, or German with responsive touch-first canvas drawing on phones, tablets, and desktops.',
          },
        ].map((item) => (
          <Card key={item.title} className="p-6">
            <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-3">
              {item.icon}
            </div>
            <h2 className="font-display text-lg font-bold text-white">{item.title}</h2>
            <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{item.desc}</p>
          </Card>
        ))}
      </div>

      <Card className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-violet-500/20 border border-violet-400/30 flex items-center justify-center text-violet-300">
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <div className="font-display font-bold text-white">Tagline</div>
            <div className="text-sm text-cyan-300">Draw. Guess. Laugh. Repeat.</div>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Sparkles className="w-4 h-4 text-violet-400" />
          React • TypeScript • Socket.IO • Prisma • PostgreSQL
        </div>
      </Card>
    </div>
  );
}
