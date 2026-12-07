import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, Globe, Lock, RefreshCw, Search, Users } from 'lucide-react';
import type { PublicRoomListItem } from '@doodleverse/shared';
import { api, ApiError, type RoomPreviewDTO } from '@/services/api';
import { saveRoomSession } from '@/services/socket';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AvatarSelector } from '@/components/ui/Avatar';
import { Badge, EmptyState, Spinner } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

export function JoinRoomPage() {
  const navigate = useNavigate();
  const { code: paramCode } = useParams();
  const [searchParams] = useSearchParams();
  const { user, guestPrefs, setGuestPrefs } = useAuth();
  const { toast } = useToast();

  const initialCode = paramCode || searchParams.get('code') || '';

  const [codeOrName, setCodeOrName] = useState(initialCode);
  const [playerName, setPlayerName] = useState(user?.displayName ?? guestPrefs.displayName ?? '');
  const [avatarId, setAvatarId] = useState(user?.avatarId ?? guestPrefs.avatarId ?? 'neon-cat');
  const [password, setPassword] = useState('');
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [preview, setPreview] = useState<RoomPreviewDTO | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [publicRooms, setPublicRooms] = useState<PublicRoomListItem[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [filterText, setFilterText] = useState('');

  const fetchPublicRooms = useCallback(async () => {
    setLoadingRooms(true);
    try {
      const res = await api.listPublicRooms();
      setPublicRooms(res.rooms);
    } catch {
      // ignore
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    void fetchPublicRooms();
  }, [fetchPublicRooms]);

  useEffect(() => {
    const trimmed = codeOrName.trim();
    if (trimmed.length < 3) {
      setPreview(null);
      return;
    }
    const timer = setTimeout(() => {
      api
        .getRoomPreview(trimmed)
        .then((res) => {
          setPreview(res.room);
          setRequiresPassword(res.room.hasPassword);
          setJoinError(null);
        })
        .catch(() => {
          setPreview(null);
        });
    }, 250);
    return () => clearTimeout(timer);
  }, [codeOrName]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);

    if (codeOrName.trim().length < 2) {
      setJoinError('Enter a valid room code or room name');
      return;
    }
    if (playerName.trim().length < 2) {
      setJoinError('Nickname must be at least 2 characters');
      return;
    }

    setJoining(true);
    try {
      setGuestPrefs({ displayName: playerName.trim(), avatarId });
      const res = await api.joinRoom({
        codeOrName: codeOrName.trim(),
        playerName: playerName.trim(),
        avatarId,
        password: password || undefined,
      });
      saveRoomSession({
        roomCode: res.roomCode,
        playerId: res.playerId,
        playerToken: res.playerToken,
        playerName: playerName.trim(),
      });
      toast(`Joined room ${res.roomCode}!`, 'success');
      navigate(`/room/${res.roomCode}`);
    } catch (err) {
      if (err instanceof ApiError && err.requiresPassword) {
        setRequiresPassword(true);
      }
      const msg = err instanceof Error ? err.message : 'Unable to join room';
      setJoinError(msg);
      toast(msg, 'error');
    } finally {
      setJoining(false);
    }
  };

  const filteredRooms = publicRooms.filter(
    (r) =>
      r.name.toLowerCase().includes(filterText.toLowerCase()) ||
      r.code.toLowerCase().includes(filterText.toLowerCase()),
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <Badge tone="cyan">JOIN A MATCH</Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2">
          Join Room
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Enter a room code, room name, or pick an active public arena below.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Direct Join Form */}
        <Card className="lg:col-span-5 p-6 h-fit">
          <h2 className="font-display text-xl font-bold text-white mb-4">Direct Join</h2>
          <form onSubmit={handleJoin} className="space-y-4">
            <Input
              label="Room Code or Name"
              placeholder="e.g. AB12CD or Friday Night Sketch"
              value={codeOrName}
              onChange={(e) => setCodeOrName(e.target.value)}
              required
            />

            {preview && (
              <div className="rounded-xl bg-surface-950/80 border border-cyan-400/30 p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white text-sm">{preview.name}</span>
                  <Badge tone={preview.hasPassword ? 'amber' : 'emerald'}>
                    {preview.hasPassword ? 'Password Protected' : 'Open'}
                  </Badge>
                </div>
                <div className="text-slate-400">
                  Host: {preview.hostName} • {preview.playerCount}/{preview.maxPlayers} players •{' '}
                  {preview.rounds} rounds
                </div>
              </div>
            )}

            <Input
              label="Your Nickname"
              placeholder="e.g. NeonArtist"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              maxLength={24}
              required
            />

            <AvatarSelector value={avatarId} onChange={setAvatarId} />

            {(requiresPassword || preview?.hasPassword) && (
              <Input
                label="Room Password"
                type="password"
                placeholder="Enter private room password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                icon={<Lock className="w-4 h-4" />}
                required
              />
            )}

            {joinError && (
              <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-3.5 py-2.5 text-sm text-rose-200">
                {joinError}
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={joining}
              icon={<ArrowRight className="w-4 h-4" />}
            >
              Join Room
            </Button>
          </form>
        </Card>

        {/* Public Room Browser */}
        <Card className="lg:col-span-7 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-cyan-400" />
              <h2 className="font-display text-xl font-bold text-white">Public Rooms</h2>
            </div>
            <div className="flex items-center gap-2">
              <Input
                placeholder="Search rooms..."
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                icon={<Search className="w-4 h-4" />}
                className="py-2 text-xs"
              />
              <Button
                variant="secondary"
                size="sm"
                icon={<RefreshCw className="w-4 h-4" />}
                onClick={fetchPublicRooms}
                aria-label="Refresh public rooms"
              />
            </div>
          </div>

          {loadingRooms ? (
            <Spinner label="Scanning active public rooms..." />
          ) : filteredRooms.length === 0 ? (
            <EmptyState
              icon={<Users className="w-6 h-6" />}
              title="No public rooms found"
              description="No open public rooms match right now. Create your own or click Play With Random Players!"
              action={
                <Button size="sm" onClick={() => navigate('/create')}>
                  Create Public Room
                </Button>
              }
            />
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto custom-scrollbar pr-1">
              {filteredRooms.map((room) => {
                const isFull = room.playerCount >= room.maxPlayers;
                return (
                  <div
                    key={room.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-surface-950/70 border border-white/10 hover:border-violet-400/40 p-4 transition-all"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display font-bold text-white">{room.name}</span>
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-white/10 text-cyan-300">
                          #{room.code}
                        </span>
                        <Badge tone={room.status === 'LOBBY' || room.status === 'WAITING_FOR_PLAYERS' ? 'emerald' : 'purple'}>
                          {room.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                      <div className="text-xs text-slate-400">
                        Host: {room.hostName} • {room.rounds} rounds • {room.drawTimeSeconds}s •{' '}
                        {room.difficulty} ({room.language.toUpperCase()})
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-xs font-mono font-bold text-slate-200 flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-cyan-400" />
                        {room.playerCount}/{room.maxPlayers}
                      </div>
                      <Button
                        size="sm"
                        disabled={isFull}
                        onClick={() => {
                          setCodeOrName(room.code);
                          setRequiresPassword(false);
                          toast(`Selected room #${room.code}. Enter nickname & click Join Room!`, 'info');
                        }}
                      >
                        {isFull ? 'Full' : 'Select'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
