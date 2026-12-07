import { Link } from 'react-router-dom';
import { Palette } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-white/10 bg-surface-950/80 py-10 mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-cyan-400 flex items-center justify-center">
            <Palette className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="font-display font-bold text-sm text-white">DOODLEVERSE</div>
            <div className="text-xs text-slate-400">Draw. Guess. Laugh. Repeat.</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-400">
          <Link to="/create" className="hover:text-white transition-colors">
            Create Room
          </Link>
          <Link to="/join" className="hover:text-white transition-colors">
            Join Room
          </Link>
          <Link to="/how-to-play" className="hover:text-white transition-colors">
            How to Play
          </Link>
          <Link to="/leaderboard" className="hover:text-white transition-colors">
            Leaderboard
          </Link>
          <Link to="/about" className="hover:text-white transition-colors">
            About
          </Link>
        </div>

        <p className="text-xs text-slate-500">
          Built for real-time multiplayer fun.
        </p>
      </div>
    </footer>
  );
}
