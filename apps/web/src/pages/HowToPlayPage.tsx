import { Link } from 'react-router-dom';
import { Brush, CheckCircle2, Clock, MessageSquare, ShieldCheck, Trophy } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/States';

export function HowToPlayPage() {
  const rules = [
    {
      icon: <Brush className="w-5 h-5 text-violet-300" />,
      title: '1. Choose a Word & Draw',
      desc: 'On your turn, pick 1 of 3 secret words within 15 seconds. Use the pencil, eraser, color palette, brush sizes, undo, and redo to sketch your clue.',
    },
    {
      icon: <MessageSquare className="w-5 h-5 text-cyan-300" />,
      title: '2. Type Guesses in Chat',
      desc: 'Watch the canvas update live! Type your guesses in the chat box. Close guesses get a private hint, and exact matches score points immediately without spoiling the word.',
    },
    {
      icon: <Clock className="w-5 h-5 text-amber-300" />,
      title: '3. Progressive Letter Hints',
      desc: 'Need a nudge? Server-authoritative hints gradually reveal letters partway through the round so nobody gets stuck.',
    },
    {
      icon: <Trophy className="w-5 h-5 text-emerald-300" />,
      title: '4. Speed & Accuracy Scoring',
      desc: '1st correct guess earns 100 pts, 2nd earns 80 pts, 3rd earns 60 pts, and everyone else earns 40 pts. Drawers earn 25 pts per guesser plus a +30 all-guessed bonus!',
    },
    {
      icon: <ShieldCheck className="w-5 h-5 text-blue-300" />,
      title: '5. Fair Play & Reconnection',
      desc: 'All timers, drawing permissions, and guesses are verified on the server. If your browser refreshes, you reconnect right back into your seat.',
    },
    {
      icon: <CheckCircle2 className="w-5 h-5 text-pink-300" />,
      title: '6. Play Private or Public',
      desc: 'Host password-protected rooms for friends with custom words, or jump into public lobbies and random matchmaking.',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <div className="text-center mb-10">
        <Badge tone="purple">GAME GUIDE</Badge>
        <h1 className="font-display text-3xl sm:text-5xl font-bold text-white mt-3">
          How to Play DoodleVerse
        </h1>
        <p className="text-slate-300 mt-3 max-w-2xl mx-auto">
          Easy to learn in 10 seconds, endlessly replayable with friends or random players.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {rules.map((r) => (
          <Card key={r.title} className="p-6">
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                {r.icon}
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">{r.title}</h2>
                <p className="text-sm text-slate-300 mt-1.5 leading-relaxed">{r.desc}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="mt-10 flex justify-center gap-4">
        <Link to="/create">
          <Button size="lg">Create a Room</Button>
        </Link>
        <Link to="/join">
          <Button size="lg" variant="secondary">
            Browse Public Rooms
          </Button>
        </Link>
      </div>
    </div>
  );
}
