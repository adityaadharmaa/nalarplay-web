class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.08, delay = 0) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playTap() {
    this.playTone(520, 0.06, 'sine', 0.05);
  }

  playOrderPing() {
    this.playTone(880, 0.12, 'sine', 0.06, 0);
    this.playTone(1174.66, 0.18, 'sine', 0.06, 0.09);
  }

  playCoinCash() {
    this.playTone(987.77, 0.09, 'triangle', 0.08, 0);
    this.playTone(1318.51, 0.22, 'triangle', 0.08, 0.07);
  }

  playSuccess() {
    this.playTone(523.25, 0.1, 'sine', 0.07, 0);
    this.playTone(659.25, 0.1, 'sine', 0.07, 0.08);
    this.playTone(783.99, 0.22, 'sine', 0.08, 0.16);
  }

  playError() {
    this.playTone(220, 0.14, 'sawtooth', 0.06, 0);
    this.playTone(175, 0.22, 'sawtooth', 0.06, 0.11);
  }

  playAlert() {
    this.playTone(660, 0.1, 'square', 0.04, 0);
    this.playTone(660, 0.12, 'square', 0.04, 0.14);
  }
}

export const sfx = new SoundEngine();

export * from './juraganSfx';
