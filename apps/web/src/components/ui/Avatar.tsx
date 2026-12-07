import { AVATAR_PRESETS } from '@doodleverse/shared';

interface AvatarProps {
  avatarId?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  isOnline?: boolean;
  className?: string;
}

const sizeMap = {
  xs: 'w-7 h-7 text-sm',
  sm: 'w-9 h-9 text-base',
  md: 'w-11 h-11 text-xl',
  lg: 'w-16 h-16 text-3xl',
};

export function PlayerAvatar({ avatarId = 'astro', size = 'md', isOnline, className = '' }: AvatarProps) {
  const preset = AVATAR_PRESETS.find((a) => a.id === avatarId) ?? AVATAR_PRESETS[0];

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      <div
        className={`${sizeMap[size]} rounded-full bg-gradient-to-br ${preset.gradient} flex items-center justify-center shadow-lg ring-2 ring-white/15 select-none`}
        title={preset.label}
      >
        <span>{preset.emoji}</span>
      </div>
      {typeof isOnline === 'boolean' && (
        <span
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-surface-900 ${
            isOnline ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
          }`}
          title={isOnline ? 'Online' : 'Reconnecting'}
        />
      )}
    </div>
  );
}

export function AvatarSelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (avatarId: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
        Choose Avatar
      </span>
      <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
        {AVATAR_PRESETS.map((preset) => {
          const selected = preset.id === value;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChange(preset.id)}
              title={preset.label}
              className={`flex flex-col items-center justify-center p-2 rounded-xl border transition-all ${
                selected
                  ? 'border-cyan-400 bg-violet-500/20 shadow-glow scale-105'
                  : 'border-white/10 bg-surface-950/60 hover:border-white/25'
              }`}
            >
              <span className="text-xl">{preset.emoji}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
