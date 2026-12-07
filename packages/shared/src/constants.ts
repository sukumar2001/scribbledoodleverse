export const LOGICAL_CANVAS_WIDTH = 960;
export const LOGICAL_CANVAS_HEIGHT = 600;

export const GAME_DEFAULTS = {
  maxPlayers: 8,
  rounds: 3,
  drawTimeSeconds: 80,
  language: 'en' as const,
  difficulty: 'NORMAL' as const,
  isPrivate: false,
  wordHintsEnabled: true,
  wordSelectionSeconds: 15,
  roundResultsSeconds: 7,
  reconnectGraceSeconds: 30,
};

export const SCORING_CONFIG = {
  guessOrderPoints: [100, 80, 60] as const,
  remainingGuessPoints: 40,
  drawerPointsPerGuess: 25,
  drawerAllGuessedBonus: 30,
};

export const BRUSH_COLORS = [
  '#FFFFFF',
  '#CBD5E1',
  '#64748B',
  '#0F172A',
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#A16207',
  '#7C2D12',
] as const;

export const BRUSH_SIZES = [3, 6, 12, 20, 32] as const;

export const ALLOWED_REACTIONS = ['🔥', '😂', '👏', '🤯', '❤️', '🎨'] as const;
export type AllowedEmoji = (typeof ALLOWED_REACTIONS)[number];

export const AVATAR_PRESETS = [
  { id: 'astro', label: 'Astro', emoji: '🚀', gradient: 'from-violet-500 to-cyan-400' },
  { id: 'neon-cat', label: 'Neon Cat', emoji: '🐱', gradient: 'from-pink-500 to-purple-600' },
  { id: 'cyber-fox', label: 'Cyber Fox', emoji: '🦊', gradient: 'from-orange-500 to-rose-500' },
  { id: 'pixel-bot', label: 'Pixel Bot', emoji: '🤖', gradient: 'from-cyan-400 to-blue-600' },
  { id: 'wizard', label: 'Ink Wizard', emoji: '🧙', gradient: 'from-indigo-500 to-purple-500' },
  { id: 'alien', label: 'Sketch Alien', emoji: '👾', gradient: 'from-emerald-400 to-teal-600' },
  { id: 'dragon', label: 'Doodle Dragon', emoji: '🐉', gradient: 'from-amber-400 to-red-500' },
  { id: 'unicorn', label: 'Prism Unicorn', emoji: '🦄', gradient: 'from-fuchsia-400 to-indigo-500' },
] as const;

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
] as const;

export const DIFFICULTIES = ['EASY', 'NORMAL', 'HARD'] as const;
export type WordDifficulty = (typeof DIFFICULTIES)[number];
export type GameLanguage = (typeof LANGUAGES)[number]['code'];
