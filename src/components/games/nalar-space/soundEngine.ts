'use client';

class SpaceSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private rumbleGain: GainNode | null = null;
  private rumbleFilter: BiquadFilterNode | null = null;
  private rumbleOsc: OscillatorNode | null = null;
  private rumbleNoise: AudioBufferSourceNode | null = null;
  private rumbleActive = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute) {
      this.stopEngineRumble();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playUiClick(freq = 640): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.055);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playAssembleSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Heavy metallic clank
    const clankOsc = ctx.createOscillator();
    const clankGain = ctx.createGain();
    clankOsc.type = 'sawtooth';
    clankOsc.frequency.setValueAtTime(190, now);
    clankOsc.frequency.exponentialRampToValueAtTime(68, now + 0.14);
    clankGain.gain.setValueAtTime(0.18, now);
    clankGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    clankOsc.connect(clankGain);
    clankGain.connect(ctx.destination);
    clankOsc.start(now);
    clankOsc.stop(now + 0.17);

    // 2. Pneumatic torque ratchet pulses
    [0.14, 0.22, 0.3].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(420 + idx * 90, now + offset);
      osc.frequency.exponentialRampToValueAtTime(220, now + offset + 0.045);
      gain.gain.setValueAtTime(0.08, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.055);
    });

    // 3. Electric arc weld crackle
    const bufferSize = Math.floor(ctx.sampleRate * 0.28);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (Math.random() > 0.65 ? 1 : 0.25);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800, now + 0.12);
    filter.Q.setValueAtTime(2.5, now + 0.12);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now + 0.12);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now + 0.12);
  }

  public playCountdownBeep(isFinal = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isFinal ? 880 : 520, now);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isFinal ? 0.42 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isFinal ? 0.45 : 0.2));
  }

  public startEngineRumble(intensity = 0.7): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.rumbleActive) {
      this.updateEngineRumble(intensity);
      return;
    }

    const now = ctx.currentTime;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      output[i] = (lastOut + 0.04 * white) / 1.04;
      lastOut = output[i];
      output[i] *= 3.2;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(140 + intensity * 240, now);

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(48 + intensity * 22, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.18 * Math.max(0.25, intensity), now + 0.35);

    noise.connect(filter);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    osc.start(now);

    this.rumbleNoise = noise;
    this.rumbleOsc = osc;
    this.rumbleFilter = filter;
    this.rumbleGain = gain;
    this.rumbleActive = true;
  }

  public updateEngineRumble(intensity: number): void {
    if (!this.ctx || !this.rumbleActive || !this.rumbleGain || !this.rumbleFilter) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.05, Math.min(1.2, intensity));
    this.rumbleGain.gain.setTargetAtTime(0.17 * clamped, now, 0.08);
    this.rumbleFilter.frequency.setTargetAtTime(120 + clamped * 280, now, 0.08);
    if (this.rumbleOsc) {
      this.rumbleOsc.frequency.setTargetAtTime(44 + clamped * 26, now, 0.08);
    }
  }

  public stopEngineRumble(): void {
    if (!this.rumbleActive) return;
    try {
      if (this.ctx && this.rumbleGain) {
        this.rumbleGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.06);
      }
      window.setTimeout(() => {
        try {
          this.rumbleNoise?.stop();
          this.rumbleOsc?.stop();
          this.rumbleNoise?.disconnect();
          this.rumbleOsc?.disconnect();
        } catch {}
      }, 150);
    } catch {}
    this.rumbleNoise = null;
    this.rumbleOsc = null;
    this.rumbleFilter = null;
    this.rumbleGain = null;
    this.rumbleActive = false;
  }

  public playStageSep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playSatelliteDeploy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.12, now + i * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.38);
    });
  }

  public playTouchdown(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.26);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playSuccessFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.12, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.48);
    });
  }
}

export const spaceSound = new SpaceSoundEngine();
