import { describe, expect, it } from 'vitest';
import { calculateDrawerPoints, calculateGuesserPoints } from '../src/game/scoring.js';
import {
  buildWordHint,
  evaluateGuess,
  normalizeGuess,
  pickNextRevealIndex,
  selectWordChoices,
} from '../src/game/wordEngine.js';
import {
  hashPassword,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from '../src/utils/security.js';

describe('Scoring Engine', () => {
  it('awards descending points by guess order', () => {
    expect(calculateGuesserPoints(0)).toBe(100);
    expect(calculateGuesserPoints(1)).toBe(80);
    expect(calculateGuesserPoints(2)).toBe(60);
    expect(calculateGuesserPoints(3)).toBe(40);
    expect(calculateGuesserPoints(8)).toBe(40);
  });

  it('awards drawer points per guess plus all-guessed bonus', () => {
    expect(calculateDrawerPoints(0, 3)).toBe(0);
    expect(calculateDrawerPoints(2, 3)).toBe(50);
    expect(calculateDrawerPoints(3, 3)).toBe(105);
  });
});

describe('Word Engine', () => {
  it('normalizes accents, case, and whitespace', () => {
    expect(normalizeGuess('  ÉléPhant   ')).toBe('elephant');
    expect(evaluateGuess('WATERMELON', 'watermelon')).toBe('EXACT');
    expect(evaluateGuess('watermelom', 'watermelon')).toBe('CLOSE');
    expect(evaluateGuess('banana', 'watermelon')).toBe('MISS');
  });

  it('builds hints and limits progressive letter reveals', () => {
    const word = 'apple';
    const revealed = new Set<number>();
    expect(buildWordHint(word, revealed)).toBe('_ _ _ _ _');

    const idx1 = pickNextRevealIndex(word, revealed);
    expect(idx1).not.toBeNull();
    revealed.add(idx1!);

    const idx2 = pickNextRevealIndex(word, revealed);
    expect(idx2).not.toBeNull();
    revealed.add(idx2!);

    // 5 letters -> max 45% = 2 letters revealed
    expect(pickNextRevealIndex(word, revealed)).toBeNull();
  });

  it('avoids previously used words when selecting choices', () => {
    const used = new Set<string>(['apple', 'banana', 'cat']);
    const choices = selectWordChoices('en', 'EASY', used, undefined, 3);
    expect(choices).toHaveLength(3);
    for (const c of choices) {
      expect(used.has(normalizeGuess(c))).toBe(false);
    }
  });
});

describe('Security Utilities', () => {
  it('hashes and verifies passwords with bcrypt', async () => {
    const hash = await hashPassword('SecretPass123!');
    expect(hash).not.toBe('SecretPass123!');
    expect(await verifyPassword('SecretPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('signs and verifies HMAC session tokens and rejects tampering', () => {
    const token = signSessionToken({ userId: 'user_1', isGuest: false });
    const parsed = verifySessionToken(token);
    expect(parsed?.userId).toBe('user_1');
    expect(parsed?.isGuest).toBe(false);

    const tampered = `${token.slice(0, -3)}xxx`;
    expect(verifySessionToken(tampered)).toBeNull();
  });
});
