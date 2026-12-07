import type { GameLanguage, WordDifficulty } from '@doodleverse/shared';
import { WORD_BANK } from '../data/words.js';

export function normalizeGuess(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j]!;
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j]!, dp[j - 1]!);
      }
      prev = temp;
    }
  }
  return dp[n]!;
}

export function evaluateGuess(guessRaw: string, targetRaw: string): 'EXACT' | 'CLOSE' | 'MISS' {
  const guess = normalizeGuess(guessRaw);
  const target = normalizeGuess(targetRaw);

  if (!guess || !target) return 'MISS';
  if (guess === target) return 'EXACT';

  const threshold = target.length >= 8 ? 2 : target.length >= 4 ? 1 : 0;
  if (threshold > 0 && levenshteinDistance(guess, target) <= threshold) {
    return 'CLOSE';
  }
  return 'MISS';
}

export function selectWordChoices(
  language: GameLanguage,
  difficulty: WordDifficulty,
  usedWords: Set<string>,
  customWords?: string[],
  count = 3,
): string[] {
  const langBank = WORD_BANK[language] ?? WORD_BANK.en;
  const basePool = [...(langBank[difficulty] ?? langBank.NORMAL)];
  const customPool = (customWords ?? []).map((w) => w.trim()).filter((w) => w.length >= 2);
  const combined = Array.from(new Set([...customPool, ...basePool]));

  let available = combined.filter((w) => !usedWords.has(normalizeGuess(w)));
  if (available.length < count) {
    // Fallback to full pool if game exhausted unused words
    available = combined;
  }

  const shuffled = [...available];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }

  return shuffled.slice(0, count);
}

export function buildWordHint(word: string, revealedIndices: Set<number>): string {
  return [...word]
    .map((ch, idx) => {
      if (ch === ' ') return '  ';
      if (ch === '-') return '-';
      return revealedIndices.has(idx) ? ch : '_';
    })
    .join(' ');
}

export function pickNextRevealIndex(word: string, revealedIndices: Set<number>): number | null {
  const candidates: number[] = [];
  for (let i = 0; i < word.length; i++) {
    const ch = word[i]!;
    if (ch !== ' ' && ch !== '-' && !revealedIndices.has(i)) {
      candidates.push(i);
    }
  }
  const letterCount = [...word].filter((c) => c !== ' ' && c !== '-').length;
  // Never reveal more than ~45% of letters
  const maxRevealed = Math.max(1, Math.floor(letterCount * 0.45));
  if (candidates.length === 0 || revealedIndices.size >= maxRevealed) {
    return null;
  }
  return candidates[Math.floor(Math.random() * candidates.length)] ?? null;
}
