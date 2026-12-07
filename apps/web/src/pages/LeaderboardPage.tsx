import { useEffect, useState } from 'react';
import { Award, History, RefreshCw, Trophy } from 'lucide-react';
import type { GameHistoryEntryDTO, LeaderboardEntryDTO } from '@doodleverse/shared';
import { api } from '@/services/api';
import { Card } from '@/components/ui/Card';
import { PlayerAvatar } from '@/components/ui/Avatar';
import { Badge, EmptyState, ErrorState, Spinner } from '@/components/ui/States';
import { Button } from '@/components/ui/Button';

export function LeaderboardPage() {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntryDTO[]>([]);
  const [history, setHistory] = useState<GameHistoryEntryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'leaders' | 'history'>('leaders');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lbRes, histRes] = await Promise.all([api.getLeaderboard(), api.getHistory()]);
      setLeaderboard(lbRes.leaderboard);
      setHistory(histRes.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load leaderboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchData();
  }, []);

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Badge tone="amber">HALL OF FAME</Badge>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2">
            Global Leaderboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Top artists and fastest guessers across all completed DoodleVerse matches.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={tab === 'leaders' ? 'primary' : 'secondary'}
            size="sm"
            icon={<Trophy className="w-4 h-4" />}
            onClick={() => setTab('leaders')}
          >
            Top Players
          </Button>
          <Button
            variant={tab === 'history' ? 'primary' : 'secondary'}
            size="sm"
            icon={<History className="w-4 h-4" />}
            onClick={() => setTab('history')}
          >
            Recent Games
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={<RefreshCw className="w-4 h-4" />}
            onClick={fetchData}
            aria-label="Refresh leaderboard"
          />
        </div>
      </div>

      {loading ? (
        <Spinner label="Loading rankings..." />
      ) : error ? (
        <ErrorState message={error} onRetry={fetchData} />
      ) : tab === 'leaders' ? (
        leaderboard.length === 0 ? (
          <EmptyState
            icon={<Trophy className="w-6 h-6" />}
            title="No ranked players yet"
            description="Create a profile and finish a multiplayer game to appear on the global leaderboard!"
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-white/5 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Rank</th>
                    <th className="px-5 py-3.5">Player</th>
                    <th className="px-5 py-3.5 text-right">Total Score</th>
                    <th className="px-5 py-3.5 text-right">Wins</th>
                    <th className="px-5 py-3.5 text-right">Games</th>
                    <th className="px-5 py-3.5 text-right">Correct Guesses</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {leaderboard.map((entry) => (
                    <tr key={entry.userId} className="hover:bg-white/[0.03] transition-colors">
                      <td className="px-5 py-3.5 font-mono font-bold">
                        {entry.rank <= 3 ? (
                          <span
                            className={
                              entry.rank === 1
                                ? 'text-amber-300'
                                : entry.rank === 2
                                  ? 'text-slate-200'
                                  : 'text-orange-300'
                            }
                          >
                            #{entry.rank}
                          </span>
                        ) : (
                          <span className="text-slate-400">#{entry.rank}</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <PlayerAvatar avatarId={entry.avatarId} size="xs" />
                          <span className="font-semibold text-white">{entry.displayName}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-bold text-cyan-300">
                        {entry.totalScore.toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5 text-right text-slate-200">{entry.gamesWon}</td>
                      <td className="px-5 py-3.5 text-right text-slate-400">{entry.gamesPlayed}</td>
                      <td className="px-5 py-3.5 text-right text-emerald-300">{entry.correctGuesses}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : history.length === 0 ? (
        <EmptyState
          icon={<Award className="w-6 h-6" />}
          title="No completed games yet"
          description="Finish a match with friends to record your victory in DoodleVerse history."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {history.map((g) => (
            <Card key={g.id} className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                <PlayerAvatar avatarId={g.winnerAvatarId ?? 'astro'} size="md" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-white truncate">{g.roomName}</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Winner: <span className="text-amber-300 font-semibold">{g.winnerName ?? 'N/A'}</span> •{' '}
                    {g.playerCount} players • {g.rounds} rounds
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono font-bold text-cyan-300">{g.topScore} pts</div>
                <div className="text-[11px] text-slate-500">
                  {new Date(g.endedAt).toLocaleDateString()}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
