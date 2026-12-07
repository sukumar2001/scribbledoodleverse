import { SCORING_CONFIG } from '@doodleverse/shared';

export interface ScoringRules {
  guessOrderPoints: readonly number[];
  remainingGuessPoints: number;
  drawerPointsPerGuess: number;
  drawerAllGuessedBonus: number;
}

export function calculateGuesserPoints(
  correctOrderIndex: number,
  rules: ScoringRules = SCORING_CONFIG,
): number {
  if (correctOrderIndex < 0) return 0;
  if (correctOrderIndex < rules.guessOrderPoints.length) {
    return rules.guessOrderPoints[correctOrderIndex]!;
  }
  return rules.remainingGuessPoints;
}

export function calculateDrawerPoints(
  correctGuessCount: number,
  totalGuessers: number,
  rules: ScoringRules = SCORING_CONFIG,
): number {
  if (correctGuessCount <= 0) return 0;
  const base = correctGuessCount * rules.drawerPointsPerGuess;
  const allGuessed = totalGuessers > 0 && correctGuessCount >= totalGuessers;
  return base + (allGuessed ? rules.drawerAllGuessedBonus : 0);
}
