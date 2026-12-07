import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Palette, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { PlayerAvatar } from '@/components/ui/Avatar';
import { soundEngine } from '@/utils/sound';

export function Navbar() {
  const { user, guestPrefs } = useAuth();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [muted, setMuted] = useState(soundEngine.isMuted());

  const toggleMute = () => {
    const next = !muted;
    soundEngine.setMuted(next);
    setMuted(next);
  };

  const navLinks = [
    { to: '/how-to-play', label: 'How to Play' },
    { to: '/leaderboard', label: 'Leaderboard' },
    { to: '/about', label: 'About' },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-[#08091A]/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-glow group-hover:scale-105 transition-transform">
            <Palette className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="font-display font-bold text-lg tracking-tight text-white block leading-none">
              DOODLEVERSE
            </span>
            <span className="text-[10px] font-semibold tracking-widest uppercase text-cyan-400">
              Draw. Guess. Laugh.
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                isActive(link.to)
                  ? 'bg-white/10 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-white/5'
              }`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleMute}
            title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-cyan-400" />}
          </button>

          <Link
            to="/leaderboard"
            className="hidden sm:inline-flex md:hidden p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-amber-300"
            title="Leaderboard"
          >
            <Trophy className="w-4 h-4" />
          </Link>

          <Link
            to="/profile"
            className="flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-surface-850 hover:bg-surface-800 border border-white/10 hover:border-violet-400/40 transition-all"
          >
            <PlayerAvatar avatarId={user?.avatarId ?? guestPrefs.avatarId} size="xs" />
            <span className="text-xs sm:text-sm font-semibold text-white max-w-[110px] truncate">
              {user ? user.displayName : guestPrefs.displayName || 'Login / Profile'}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-xl bg-white/5 border border-white/10 text-slate-200"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-surface-950/95 px-4 py-3 space-y-1">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2.5 rounded-xl text-sm font-medium text-slate-200 hover:bg-white/10"
            >
              {link.label}
            </Link>
          ))}
          <Link
            to="/create"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-cyan-300 hover:bg-white/10"
          >
            Create Room
          </Link>
          <Link
            to="/join"
            onClick={() => setMobileOpen(false)}
            className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-violet-300 hover:bg-white/10"
          >
            Join Room
          </Link>
        </div>
      )}
    </header>
  );
}
