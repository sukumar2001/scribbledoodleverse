const MUTE_KEY = 'doodleverse_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean = localStorage.getItem(MUTE_KEY) === 'true';

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    localStorage.setItem(MUTE_KEY, String(next));
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', delay = 0, volume = 0.08) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJoin() {
    this.playTone(523.25, 0.12, 'triangle', 0, 0.06);
    this.playTone(659.25, 0.15, 'triangle', 0.08, 0.06);
  }

  playCorrectGuess() {
    this.playTone(587.33, 0.12, 'sine', 0, 0.08);
    this.playTone(783.99, 0.14, 'sine', 0.09, 0.08);
    this.playTone(1046.5, 0.22, 'sine', 0.18, 0.09);
  }

  playTickWarning() {
    this.playTone(880, 0.07, 'square', 0, 0.03);
  }

  playRoundEnd() {
    this.playTone(440, 0.14, 'triangle', 0, 0.07);
    this.playTone(554.37, 0.14, 'triangle', 0.1, 0.07);
    this.playTone(659.25, 0.25, 'triangle', 0.2, 0.08);
  }

  playWinner() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.24, 'triangle', idx * 0.1, 0.09);
    });
  }
}

export const soundEngine = new SoundEngine();
