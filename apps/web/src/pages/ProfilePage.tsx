import { useEffect, useState } from 'react';
import { LogOut, Save, Trophy, UserCheck, UserPlus } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AvatarSelector, PlayerAvatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

export function ProfilePage() {
  const { user, guestPrefs, login, register, continueAsGuest, updateProfile, logout } = useAuth();
  const { toast } = useToast();

  const [mode, setMode] = useState<'login' | 'register' | 'guest'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName ?? guestPrefs.displayName ?? '');
  const [password, setPassword] = useState('');
  const [avatarId, setAvatarId] = useState(user?.avatarId ?? guestPrefs.avatarId ?? 'astro');
  const [submitting, setSubmitting] = useState(false);

  const [matches, setMatches] = useState<
    Array<{
      gameId: string;
      roomCode: string;
      roomName: string;
      rank: number | null;
      finalScore: number;
      correctGuesses: number;
      endedAt: string;
    }>
  >([]);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName);
      setAvatarId(user.avatarId);
      api
        .getMyMatches()
        .then((res) => setMatches(res.matches))
        .catch(() => {});
    }
  }, [user]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(username, password);
        toast('Welcome back!', 'success');
      } else if (mode === 'register') {
        await register(username, displayName, password, avatarId);
        toast('Account created!', 'success');
      } else {
        await continueAsGuest(displayName, avatarId);
        toast('Guest profile saved!', 'success');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Authentication failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await updateProfile({ displayName, avatarId });
      toast('Profile updated!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to update profile', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (user) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <Card className="p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-white/10">
            <div className="flex items-center gap-4">
              <PlayerAvatar avatarId={user.avatarId} size="lg" isOnline />
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-white">{user.displayName}</h1>
                  <Badge tone={user.isGuest ? 'slate' : 'cyan'}>
                    {user.isGuest ? 'Guest' : `@${user.username}`}
                  </Badge>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Member since {new Date(user.createdAt).toLocaleDateString()}
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" icon={<LogOut className="w-4 h-4" />} onClick={logout}>
              Sign Out
            </Button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 my-6">
            {[
              { label: 'Total Score', value: user.totalScore.toLocaleString(), color: 'text-cyan-300' },
              { label: 'Games Played', value: user.gamesPlayed, color: 'text-white' },
              { label: 'Wins', value: user.gamesWon, color: 'text-amber-300' },
              { label: 'Correct Guesses', value: user.correctGuesses, color: 'text-emerald-300' },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl bg-surface-950/70 border border-white/10 p-4">
                <div className="text-xs text-slate-400">{stat.label}</div>
                <div className={`font-mono text-2xl font-bold mt-1 ${stat.color}`}>{stat.value}</div>
              </div>
            ))}
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <Input
              label="Display Name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              required
            />
            <AvatarSelector value={avatarId} onChange={setAvatarId} />
            <div className="flex justify-end">
              <Button type="submit" loading={submitting} icon={<Save className="w-4 h-4" />}>
                Save Changes
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="w-5 h-5 text-amber-300" />
            <h2 className="font-display text-lg font-bold text-white">Your Recent Matches</h2>
          </div>
          {matches.length === 0 ? (
            <p className="text-sm text-slate-400">No completed matches yet. Join a room and start drawing!</p>
          ) : (
            <div className="space-y-2.5">
              {matches.map((m) => (
                <div
                  key={m.gameId}
                  className="flex items-center justify-between rounded-xl bg-surface-950/60 border border-white/10 px-4 py-3 text-sm"
                >
                  <div>
                    <div className="font-semibold text-white">{m.roomName}</div>
                    <div className="text-xs text-slate-400">
                      Room #{m.roomCode} • {new Date(m.endedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-cyan-300">{m.finalScore} pts</div>
                    <div className="text-xs text-amber-300">
                      {m.rank ? `Rank #${m.rank}` : ''} • {m.correctGuesses} guesses
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
      <Card className="p-6 sm:p-8">
        <div className="text-center mb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">Player Profile</h1>
          <p className="text-sm text-slate-400 mt-1">
            Sign in to track your scores on the leaderboard or play as a guest.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-950/80 border border-white/10 mb-6">
          {[
            { id: 'login', label: 'Sign In' },
            { id: 'register', label: 'Register' },
            { id: 'guest', label: 'Guest' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id as 'login' | 'register' | 'guest')}
              className={`py-2 rounded-lg text-xs font-bold transition-all ${
                mode === t.id
                  ? 'bg-violet-600 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleAuthSubmit} className="space-y-4">
          {mode !== 'guest' && (
            <Input
              label="Username"
              placeholder="e.g. sketch_master"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          )}

          {mode !== 'login' && (
            <Input
              label="Display Name"
              placeholder="Name shown in rooms"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={24}
              required
            />
          )}

          {mode !== 'guest' && (
            <Input
              label="Password"
              type="password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}

          {mode !== 'login' && <AvatarSelector value={avatarId} onChange={setAvatarId} />}

          <Button
            type="submit"
            className="w-full"
            size="lg"
            loading={submitting}
            icon={mode === 'register' ? <UserPlus className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
          >
            {mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : 'Save Guest Nickname'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
