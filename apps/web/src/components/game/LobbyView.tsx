import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Globe,
  Link2,
  Lock,
  LogOut,
  Play,
  Settings,
  Trash2,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  DIFFICULTIES,
  LANGUAGES,
  type GameLanguage,
  type PublicRoomSnapshot,
  type WordDifficulty,
} from '@doodleverse/shared';
import type { DoodleSocket } from '@/services/socket';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/States';
import { PlayerAvatar } from '@/components/ui/Avatar';
import { ConfirmModal, Modal } from '@/components/ui/Modal';
import { Input, Select, Toggle } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';

interface LobbyViewProps {
  room: PublicRoomSnapshot;
  myPlayerId: string;
  socket: DoodleSocket;
  onLeave: () => void;
}

export function LobbyView({ room, myPlayerId, socket, onLeave }: LobbyViewProps) {
  const { toast } = useToast();
  const me = room.players.find((p) => p.id === myPlayerId);
  const isHost = Boolean(me?.isHost);
  const onlineCount = room.players.filter((p) => p.isOnline).length;

  const [starting, setStarting] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);

  // Settings modal state
  const [editName, setEditName] = useState(room.settings.name);
  const [editMaxPlayers, setEditMaxPlayers] = useState(room.settings.maxPlayers);
  const [editRounds, setEditRounds] = useState(room.settings.rounds);
  const [editDrawTime, setEditDrawTime] = useState(room.settings.drawTimeSeconds);
  const [editLanguage, setEditLanguage] = useState<GameLanguage>(room.settings.language);
  const [editDifficulty, setEditDifficulty] = useState<WordDifficulty>(room.settings.difficulty);
  const [editPrivate, setEditPrivate] = useState(room.settings.isPrivate);
  const [editWordHints, setEditWordHints] = useState(room.settings.wordHintsEnabled);

  const inviteLink = `${window.location.origin}/join/${room.code}`;

  const copyCode = async () => {
    await navigator.clipboard.writeText(room.code);
    toast(`Room code #${room.code} copied!`, 'success');
  };

  const copyInvite = async () => {
    await navigator.clipboard.writeText(inviteLink);
    toast('Invitation link copied!', 'success');
  };

  const handleToggleReady = () => {
    if (!me) return;
    socket.emit('room:ready', { isReady: !me.isReady }, (res) => {
      if (!res?.ok && res?.error) {
        toast(res.error, 'error');
      }
    });
  };

  const handleStartGame = () => {
    setStarting(true);
    socket.emit('room:start', (res) => {
      setStarting(false);
      if (!res?.ok) {
        toast(res?.error ?? 'Could not start game', 'error');
      }
    });
  };

  const handleKick = (targetPlayerId: string) => {
    socket.emit('room:kick', { targetPlayerId }, (res) => {
      if (!res?.ok && res?.error) {
        toast(res.error, 'error');
      }
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    socket.emit(
      'room:updateSettings',
      {
        name: editName,
        maxPlayers: editMaxPlayers,
        rounds: editRounds,
        drawTimeSeconds: editDrawTime,
        language: editLanguage,
        difficulty: editDifficulty,
        isPrivate: editPrivate,
        wordHintsEnabled: editWordHints,
      },
      (res) => {
        if (!res?.ok) {
          toast(res?.error ?? 'Failed to update settings', 'error');
          return;
        }
        toast('Room settings updated!', 'success');
        setSettingsOpen(false);
      },
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Banner */}
      <Card variant="highlight" className="p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Badge tone={room.settings.isPrivate ? 'amber' : 'cyan'}>
                {room.settings.isPrivate ? (
                  <>
                    <Lock className="w-3 h-3" /> Private Room
                  </>
                ) : (
                  <>
                    <Globe className="w-3 h-3" /> Public Room
                  </>
                )}
              </Badge>
              <Badge tone="purple">
                <Users className="w-3 h-3" /> {room.players.length} / {room.settings.maxPlayers} Players
              </Badge>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              {room.settings.name}
            </h1>
            <div className="flex items-center gap-2 flex-wrap text-xs text-slate-300">
              <span>{room.settings.rounds} Rounds</span>
              <span>•</span>
              <span>{room.settings.drawTimeSeconds}s Draw Time</span>
              <span>•</span>
              <span>{room.settings.difficulty}</span>
              <span>•</span>
              <span>{room.settings.language.toUpperCase()}</span>
              <span>•</span>
              <span>{room.settings.wordHintsEnabled ? 'Hints On' : 'Hints Off'}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={copyCode}
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-950/80 border border-white/15 hover:border-cyan-400/50 transition-colors"
            >
              <span className="text-xs text-slate-400">CODE</span>
              <span className="font-mono font-bold text-cyan-300 tracking-wider">{room.code}</span>
              <Copy className="w-3.5 h-3.5 text-slate-400" />
            </button>
            <Button variant="secondary" size="sm" icon={<Link2 className="w-4 h-4" />} onClick={copyInvite}>
              Copy Invite Link
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Players List */}
        <Card className="lg:col-span-8 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-white">
              Players in Lobby ({room.players.length})
            </h2>
            <span className="text-xs text-slate-400">
              {onlineCount < 2 ? 'Waiting for at least 2 players...' : 'Ready to start!'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {room.players.map((p) => (
              <div
                key={p.id}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-all ${
                  p.id === myPlayerId
                    ? 'bg-violet-500/15 border-violet-400/40'
                    : 'bg-surface-950/70 border-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <PlayerAvatar avatarId={p.avatarId} size="sm" isOnline={p.isOnline} />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-white flex items-center gap-1.5 truncate">
                      <span className="truncate">{p.name}</span>
                      {p.id === myPlayerId && (
                        <span className="text-[10px] text-cyan-300 font-bold">(You)</span>
                      )}
                      {p.isHost && (
                        <span title="Room Host">
                          <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        </span>
                      )}
                    </div>
                    <div className="text-xs mt-0.5">
                      {p.isReady ? (
                        <span className="text-emerald-300 font-semibold flex items-center gap-1">
                          <Check className="w-3 h-3" /> Ready
                        </span>
                      ) : (
                        <span className="text-slate-400">Not ready</span>
                      )}
                    </div>
                  </div>
                </div>

                {isHost && p.id !== myPlayerId && (
                  <button
                    type="button"
                    onClick={() => handleKick(p.id)}
                    title={`Remove ${p.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 transition-colors"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </Card>

        {/* Controls Panel */}
        <Card className="lg:col-span-4 p-6 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white">Lobby Controls</h2>

            <Button
              variant={me?.isReady ? 'secondary' : 'cyan'}
              size="lg"
              className="w-full"
              icon={<Check className="w-4 h-4" />}
              onClick={handleToggleReady}
            >
              {me?.isReady ? 'Cancel Ready' : 'Ready Up'}
            </Button>

            {isHost && (
              <>
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  loading={starting}
                  disabled={onlineCount < 2}
                  icon={<Play className="w-4 h-4" />}
                  onClick={handleStartGame}
                >
                  Start Game
                </Button>
                {onlineCount < 2 && (
                  <p className="text-xs text-amber-300/90 text-center">
                    Need at least 2 online players to start.
                  </p>
                )}

                <Button
                  variant="secondary"
                  className="w-full"
                  icon={<Settings className="w-4 h-4" />}
                  onClick={() => {
                    setEditName(room.settings.name);
                    setEditMaxPlayers(room.settings.maxPlayers);
                    setEditRounds(room.settings.rounds);
                    setEditDrawTime(room.settings.drawTimeSeconds);
                    setEditLanguage(room.settings.language);
                    setEditDifficulty(room.settings.difficulty);
                    setEditPrivate(room.settings.isPrivate);
                    setEditWordHints(room.settings.wordHintsEnabled);
                    setSettingsOpen(true);
                  }}
                >
                  Change Settings
                </Button>

                <Button
                  variant="danger"
                  className="w-full"
                  icon={<Trash2 className="w-4 h-4" />}
                  onClick={() => setConfirmCloseOpen(true)}
                >
                  Close Room
                </Button>
              </>
            )}
          </div>

          <Button
            variant="ghost"
            className="w-full text-slate-300"
            icon={<LogOut className="w-4 h-4" />}
            onClick={() => setConfirmLeaveOpen(true)}
          >
            Leave Room
          </Button>
        </Card>
      </div>

      {/* Edit Settings Modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Room Settings"
        subtitle="Update match rules before starting."
      >
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <Input
            label="Room Name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            maxLength={40}
            required
          />
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Max Players"
              value={editMaxPlayers}
              onChange={(e) => setEditMaxPlayers(Number(e.target.value))}
              options={[2, 4, 6, 8, 10, 12, 16].map((n) => ({ value: n, label: `${n} players` }))}
            />
            <Select
              label="Rounds"
              value={editRounds}
              onChange={(e) => setEditRounds(Number(e.target.value))}
              options={[1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({ value: n, label: `${n} rounds` }))}
            />
            <Select
              label="Draw Time"
              value={editDrawTime}
              onChange={(e) => setEditDrawTime(Number(e.target.value))}
              options={[40, 60, 80, 100, 120, 150, 180].map((s) => ({ value: s, label: `${s}s` }))}
            />
            <Select
              label="Language"
              value={editLanguage}
              onChange={(e) => setEditLanguage(e.target.value as GameLanguage)}
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
            />
          </div>
          <Select
            label="Difficulty"
            value={editDifficulty}
            onChange={(e) => setEditDifficulty(e.target.value as WordDifficulty)}
            options={DIFFICULTIES.map((d) => ({ value: d, label: d }))}
          />
          <Toggle
            checked={editPrivate}
            onChange={setEditPrivate}
            label="Private Room"
            description="Hide room from the public room browser"
          />
          <Toggle
            checked={editWordHints}
            onChange={setEditWordHints}
            label="Word Hints"
            description="Allow progressive and manual hint letters while drawing"
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSettingsOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Save Settings</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={confirmCloseOpen}
        onClose={() => setConfirmCloseOpen(false)}
        onConfirm={() => {
          socket.emit('room:close');
        }}
        title="Close Room?"
        message="This will disconnect all players and permanently close this room."
        confirmLabel="Close Room"
      />

      <ConfirmModal
        open={confirmLeaveOpen}
        onClose={() => setConfirmLeaveOpen(false)}
        onConfirm={onLeave}
        title="Leave Room?"
        message="Are you sure you want to leave this lobby?"
        confirmLabel="Leave Room"
      />
    </div>
  );
}
