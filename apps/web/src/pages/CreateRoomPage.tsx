import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Palette, Plus, Sparkles } from 'lucide-react';
import {
  createRoomSchema,
  DIFFICULTIES,
  GAME_DEFAULTS,
  LANGUAGES,
  type GameLanguage,
  type WordDifficulty,
} from '@doodleverse/shared';
import { api } from '@/services/api';
import { saveRoomSession } from '@/services/socket';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/Card';
import { Input, Select, Toggle } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { AvatarSelector } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

export function CreateRoomPage() {
  const navigate = useNavigate();
  const { user, guestPrefs, setGuestPrefs } = useAuth();
  const { toast } = useToast();

  const [roomName, setRoomName] = useState('');
  const [hostName, setHostName] = useState(user?.displayName ?? guestPrefs.displayName ?? '');
  const [avatarId, setAvatarId] = useState(user?.avatarId ?? guestPrefs.avatarId ?? 'astro');
  const [password, setPassword] = useState('');
  const [maxPlayers, setMaxPlayers] = useState<number>(GAME_DEFAULTS.maxPlayers);
  const [rounds, setRounds] = useState<number>(GAME_DEFAULTS.rounds);
  const [drawTimeSeconds, setDrawTimeSeconds] = useState<number>(GAME_DEFAULTS.drawTimeSeconds);
  const [language, setLanguage] = useState<GameLanguage>(GAME_DEFAULTS.language);
  const [difficulty, setDifficulty] = useState<WordDifficulty>(GAME_DEFAULTS.difficulty);
  const [isPrivate, setIsPrivate] = useState<boolean>(GAME_DEFAULTS.isPrivate);
  const [wordHintsEnabled, setWordHintsEnabled] = useState<boolean>(GAME_DEFAULTS.wordHintsEnabled);
  const [customWordsRaw, setCustomWordsRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const customWords = customWordsRaw
      .split(',')
      .map((w) => w.trim())
      .filter((w) => w.length >= 2);

    const payload = {
      name: roomName,
      hostName,
      avatarId,
      password: password.trim() || undefined,
      maxPlayers,
      rounds,
      drawTimeSeconds,
      language,
      difficulty,
      isPrivate: Boolean(isPrivate || password.trim().length > 0),
      wordHintsEnabled,
      ...(customWords.length > 0 ? { customWords } : {}),
    };

    const parsed = createRoomSchema.safeParse(payload);
    if (!parsed.success) {
      const msg = parsed.error.errors[0]?.message ?? 'Please check your room settings';
      setFormError(msg);
      return;
    }

    setSubmitting(true);
    try {
      setGuestPrefs({ displayName: hostName.trim(), avatarId });
      const res = await api.createRoom(parsed.data);
      saveRoomSession({
        roomCode: res.roomCode,
        playerId: res.playerId,
        playerToken: res.playerToken,
        playerName: hostName.trim(),
      });
      toast(`Room ${res.roomCode} created!`, 'success');
      navigate(`/room/${res.roomCode}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create room';
      setFormError(msg);
      toast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-8">
        <Badge tone="purple">HOST AN ARENA</Badge>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white mt-2">
          Create a DoodleVerse Room
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure your rounds, timer, difficulty, and privacy before inviting friends.
        </p>
      </div>

      <Card className="p-6 sm:p-8">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Room Name"
              placeholder="e.g. Friday Night Sketch"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              maxLength={40}
              icon={<Palette className="w-4 h-4" />}
              required
            />
            <Input
              label="Host Player Name"
              placeholder="Your in-game nickname"
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              maxLength={24}
              required
            />
          </div>

          <AvatarSelector value={avatarId} onChange={setAvatarId} />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <Select
              label="Max Players"
              value={maxPlayers}
              onChange={(e) => setMaxPlayers(Number(e.target.value))}
              options={[2, 4, 6, 8, 10, 12, 16].map((n) => ({ value: n, label: `${n} players` }))}
            />
            <Select
              label="Rounds"
              value={rounds}
              onChange={(e) => setRounds(Number(e.target.value))}
              options={[1, 2, 3, 4, 5, 6, 8, 10].map((n) => ({
                value: n,
                label: `${n} ${n === 1 ? 'round' : 'rounds'}`,
              }))}
            />
            <Select
              label="Draw Time"
              value={drawTimeSeconds}
              onChange={(e) => setDrawTimeSeconds(Number(e.target.value))}
              options={[40, 60, 80, 100, 120, 150, 180].map((s) => ({
                value: s,
                label: `${s} seconds`,
              }))}
            />
            <Select
              label="Language"
              value={language}
              onChange={(e) => setLanguage(e.target.value as GameLanguage)}
              options={LANGUAGES.map((l) => ({ value: l.code, label: l.label }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Word Difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as WordDifficulty)}
              options={DIFFICULTIES.map((d) => ({
                value: d,
                label: d.charAt(0) + d.slice(1).toLowerCase(),
              }))}
            />
            <Input
              label="Room Password (Optional)"
              type="password"
              placeholder="Leave blank for open invite"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              icon={<Lock className="w-4 h-4" />}
              hint="Passwords are securely hashed with bcrypt."
            />
          </div>

          <Toggle
            checked={isPrivate || password.trim().length > 0}
            onChange={(next) => setIsPrivate(next)}
            label="Private Room"
            description="Private rooms are hidden from the public room browser and require an invite link or code."
          />

          <Toggle
            checked={wordHintsEnabled}
            onChange={setWordHintsEnabled}
            label="Word Hints"
            description="Gradually reveal letters during drawing and let the drawer share manual hint letters."
          />

          <Input
            label="Custom Words (Optional)"
            placeholder="e.g. lightsaber, avocado toast, pixel dragon"
            value={customWordsRaw}
            onChange={(e) => setCustomWordsRaw(e.target.value)}
            icon={<Sparkles className="w-4 h-4" />}
            hint="Comma-separated custom words mixed into your match."
          />

          {formError && (
            <div className="rounded-xl bg-rose-950/60 border border-rose-500/40 px-4 py-3 text-sm text-rose-200">
              {formError}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => navigate('/')}>
              Back
            </Button>
            <Button type="submit" size="lg" loading={submitting} icon={<Plus className="w-5 h-5" />}>
              Create Room & Open Lobby
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
