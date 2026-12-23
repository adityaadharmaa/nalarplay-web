
'use client';

/**
 * Mesin suara prosedural NalarSpace (Web Audio API, tanpa aset).
 *
 * Alur sinyal: sumber -> filter -> amplop -> bus -> lowpass lembut -> kompresor -> speaker.
 * Speaker HP hampir tidak membunyikan frekuensi di bawah ~150 Hz, jadi setiap
 * dentuman bass selalu ditemani lapisan harmonik di rentang menengah.
 */

type NoiseColor = 'white' | 'pink' | 'brown';

interface ToneOptions {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  delay?: number;
  duration: number;
  gain: number;
  attack?: number;
  lowpass?: number;
}

interface NoiseOptions {
  color?: NoiseColor;
  delay?: number;
  duration: number;
  gain: number;
  attack?: number;
  filter?: BiquadFilterType;
  freq: number;
  endFreq?: number;
  q?: number;
}

interface RumbleVoice {
  master: GainNode;
  bodyFilter: BiquadFilterNode;
  roarFilter: BiquadFilterNode;
  roarGain: GainNode;
  subOsc: OscillatorNode;
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

const SILENT = 0.0001;
const MASTER_LEVEL = 0.8;

const clamp01 = (value: number) => Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

class SpaceSoundEngine {
  private ctx: AudioContext | null = null;
  private bus: GainNode | null = null;
  private busChain: AudioNode[] = [];
  private muted = false;
  private rumble: RumbleVoice | null = null;
  /** Intensitas yang diminta game; dipakai untuk memulihkan deru setelah unmute. */
  private rumbleWanted: number | null = null;
  private rumbleApplied = -1;
  private noiseBuffers: Partial<Record<NoiseColor, AudioBuffer>> = {};
  private activeSources = new Set<AudioScheduledSourceNode>();
  private lastBeepAt = -1;

  constructor() {
    this.installUnlockListeners();
  }

  // ------------------------------------------------------------------
  // Context, bus, dan unlock
  // ------------------------------------------------------------------

  private installUnlockListeners(): void {
    if (typeof window === 'undefined') return;

    const events = ['pointerdown', 'touchend', 'keydown'] as const;
    const unlock = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      void ctx
        .resume()
        .then(() => {
          events.forEach((name) => window.removeEventListener(name, unlock, true));
        })
        .catch(() => {});
    };
    events.forEach((name) => window.addEventListener(name, unlock, true));

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend().catch(() => {});
        else if (!this.muted) void this.ctx.resume().catch(() => {});
      });
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;

    if (!this.ctx || this.ctx.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
      this.bus = null;
      this.noiseBuffers = {};
    }

    // Mencakup 'suspended' dan status 'interrupted' milik iOS Safari.
    if (this.ctx.state !== 'running' && !(typeof document !== 'undefined' && document.hidden)) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getBus(ctx: AudioContext): GainNode {
    if (this.bus) return this.bus;

    const bus = ctx.createGain();
    bus.gain.value = MASTER_LEVEL;

    const soften = ctx.createBiquadFilter();
    soften.type = 'lowpass';
    soften.frequency.value = 9000;
    soften.Q.value = 0.5;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.22;

    bus.connect(soften);
    soften.connect(comp);
    comp.connect(ctx.destination);

    this.bus = bus;
    this.busChain = [bus, soften, comp];
    return bus;
  }

  // ------------------------------------------------------------------
  // Blok penyusun
  // ------------------------------------------------------------------

  private getNoise(ctx: AudioContext, color: NoiseColor): AudioBuffer {
    const cached = this.noiseBuffers[color];
    if (cached) return cached;

    const length = Math.floor(ctx.sampleRate * 2.5);
    const fade = Math.floor(ctx.sampleRate * 0.1);
    const raw = new Float32Array(length + fade);

    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let brown = 0;
    for (let i = 0; i < raw.length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (color === 'white') {
        raw[i] = white * 0.6;
      } else if (color === 'pink') {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        raw[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
      } else {
        brown = (brown + 0.02 * white) / 1.02;
        raw[i] = brown * 3.2;
      }
    }

    // Crossfade ekor ke awal agar loop tidak berbunyi "tik".
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    data.set(raw.subarray(0, length));
    for (let i = 0; i < fade; i += 1) {
      const mix = i / fade;
      data[i] = raw[i] * Math.sqrt(mix) + raw[length + i] * Math.sqrt(1 - mix);
    }

    this.noiseBuffers[color] = buffer;
    return buffer;
  }

  private envelope(
    ctx: AudioContext,
    start: number,
    duration: number,
    peak: number,
    attack: number
  ): GainNode {
    const env = ctx.createGain();
    env.gain.setValueAtTime(SILENT, start);
    env.gain.linearRampToValueAtTime(peak, start + Math.min(attack, duration * 0.5));
    env.gain.exponentialRampToValueAtTime(SILENT, start + duration);
    return env;
  }

  private track(source: AudioScheduledSourceNode, nodes: AudioNode[]): void {
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      source.disconnect();
      nodes.forEach((node) => node.disconnect());
    };
  }

  private tone(ctx: AudioContext, options: ToneOptions): void {
    const {
      freq, endFreq, type = 'sine', delay = 0, duration, gain, attack = 0.008, lowpass,
    } = options;
    const start = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);

    const env = this.envelope(ctx, start, duration, gain, attack);
    const nodes: AudioNode[] = [env];

    if (lowpass) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass;
      osc.connect(filter);
      filter.connect(env);
      nodes.push(filter);
    } else {
      osc.connect(env);
    }

    env.connect(this.getBus(ctx));
    this.track(osc, nodes);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private noise(ctx: AudioContext, options: NoiseOptions): void {
    const {
      color = 'white', delay = 0, duration, gain, attack = 0.004,
      filter = 'bandpass', freq, endFreq, q = 0.8,
    } = options;
    const start = ctx.currentTime + delay;

    const source = ctx.createBufferSource();
    source.buffer = this.getNoise(ctx, color);
    source.loop = true;

    const biquad = ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.Q.value = q;
    biquad.frequency.setValueAtTime(freq, start);
    if (endFreq) biquad.frequency.exponentialRampToValueAtTime(endFreq, start + duration);

    const env = this.envelope(ctx, start, duration, gain, attack);
    source.connect(biquad);
    biquad.connect(env);
    env.connect(this.getBus(ctx));

    this.track(source, [biquad, env]);
    source.start(start, Math.random() * 2);
    source.stop(start + duration + 0.03);
  }

  /** Dentuman empuk: sapuan nada turun + harmonik yang terdengar di HP. */
  private thump(ctx: AudioContext, delay: number, gain: number, duration = 0.32): void {
    this.tone(ctx, { freq: 130, endFreq: 42, delay, duration, gain });
    this.tone(ctx, {
      freq: 260, endFreq: 90, type: 'triangle', delay,
      duration: duration * 0.6, gain: gain * 0.5, lowpass: 700,
    });
    this.noise(ctx, {
      color: 'brown', delay, duration: duration * 0.8, gain: gain * 0.7,
      filter: 'lowpass', freq: 650, endFreq: 140,
    });
  }

  /** Klik logam: nada tidak harmonis yang meluruh cepat. */
  private metalClick(ctx: AudioContext, delay: number, gain: number): void {
    [1180, 1870, 2930].forEach((freq, i) => {
      this.tone(ctx, {
        freq, type: 'triangle', delay, duration: 0.09 - i * 0.018,
        gain: gain / (i + 1), attack: 0.002,
      });
    });
    this.noise(ctx, {
      delay, duration: 0.025, gain: gain * 0.8, filter: 'highpass', freq: 2400, attack: 0.001,
    });
  }

  // ------------------------------------------------------------------
  // API publik
  // ------------------------------------------------------------------

  public setMuted(muted: boolean): void {
    if (this.muted === muted) return;
    this.muted = muted;

    if (!muted) {
      const ctx = this.ensureContext();
      if (ctx && this.rumbleWanted !== null) this.startEngineRumble(this.rumbleWanted);
      return;
    }

    const ctx = this.ctx;
    const bus = this.bus;
    const chain = this.busChain;
    const sources = Array.from(this.activeSources);
    if (this.rumble) sources.push(...this.rumble.sources);

    this.bus = null;
    this.busChain = [];
    this.rumble = null;
    this.rumbleApplied = -1;
    this.activeSources.clear();

    if (!ctx || !bus) return;
    const now = ctx.currentTime;
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(0, now + 0.04);
    sources.forEach((source) => {
      try {
        source.stop(now + 0.05);
      } catch {}
    });
    window.setTimeout(() => chain.forEach((node) => node.disconnect()), 120);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playUiClick(freq = 640): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const base = Math.min(1100, Math.max(180, freq));
    this.tone(ctx, {
      freq: base, endFreq: base * 0.72, duration: 0.065, gain: 0.16, attack: 0.003,
    });
    this.noise(ctx, { duration: 0.018, gain: 0.07, freq: 2600, q: 1.2, attack: 0.001 });
  }

  public playAssembleSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Kunci pas pneumatik: desis udara + tiga hentakan ratchet.
    this.noise(ctx, { duration: 0.3, gain: 0.11, freq: 1900, endFreq: 3200, q: 1.1, attack: 0.02 });
    for (let i = 0; i < 3; i += 1) {
      const delay = 0.02 + i * 0.085;
      this.tone(ctx, {
        freq: 190 + i * 35, endFreq: 150 + i * 35, type: 'sawtooth', delay,
        duration: 0.065, gain: 0.11, lowpass: 1100,
      });
      this.noise(ctx, { color: 'pink', delay, duration: 0.05, gain: 0.18, freq: 900, q: 2 });
    }

    // Pengunci logam.
    this.thump(ctx, 0.31, 0.22, 0.16);
    this.metalClick(ctx, 0.31, 0.17);
  }

  public playCountdownBeep(isLiftoff = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!isLiftoff) {
      // Game bisa memanggil dua kali hampir bersamaan saat tombol luncur ditekan.
      if (this.lastBeepAt >= 0 && ctx.currentTime - this.lastBeepAt < 0.18) return;
      this.lastBeepAt = ctx.currentTime;
      this.tone(ctx, { freq: 880, duration: 0.17, gain: 0.22 });
      this.tone(ctx, { freq: 1320, type: 'triangle', duration: 0.11, gain: 0.06 });
      return;
    }

    this.tone(ctx, { freq: 1320, duration: 0.6, gain: 0.2, attack: 0.012 });
    this.tone(ctx, { freq: 660, type: 'triangle', duration: 0.6, gain: 0.1 });
    this.thump(ctx, 0.03, 0.55, 0.7);
    this.noise(ctx, {
      color: 'pink', delay: 0.03, duration: 1.3, gain: 0.3, attack: 0.08,
      filter: 'lowpass', freq: 2200, endFreq: 320,
    });
  }

  public startEngineRumble(intensity = 0.6): void {
    this.rumbleWanted = clamp01(intensity);
    if (this.rumble) {
      this.updateEngineRumble(intensity);
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(this.getBus(ctx));

    const loop = (color: NoiseColor) => {
      const source = ctx.createBufferSource();
      source.buffer = this.getNoise(ctx, color);
      source.loop = true;
      return source;
    };

    // Lapisan 1: badan deru (brown noise).
    const body = loop('brown');
    const bodyFilter = ctx.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.value = 300;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.85;
    body.connect(bodyFilter);
    bodyFilter.connect(bodyGain);
    bodyGain.connect(master);

    // Lapisan 2: raungan menengah (pink noise), inilah yang terdengar di HP.
    const roar = loop('pink');
    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.frequency.value = 520;
    roarFilter.Q.value = 0.7;
    const roarGain = ctx.createGain();
    roarGain.gain.value = 0.4;
    roar.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(master);

    // Lapisan 3: sub-bass bergetar.
    const subOsc = ctx.createOscillator();
    subOsc.type = 'triangle';
    subOsc.frequency.value = 52;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.22;
    subOsc.connect(subGain);
    subGain.connect(master);

    // LFO: getaran sub-bass dan gemeretak raungan.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 11;
    const lfoSub = ctx.createGain();
    lfoSub.gain.value = 0.1;
    const lfoRoar = ctx.createGain();
    lfoRoar.gain.value = 90;
    lfo.connect(lfoSub);
    lfo.connect(lfoRoar);
    lfoSub.connect(subGain.gain);
    lfoRoar.connect(roarFilter.frequency);

    const sources = [body, roar, subOsc, lfo];
    sources.forEach((source) => source.start());

    this.rumble = {
      master,
      bodyFilter,
      roarFilter,
      roarGain,
      subOsc,
      sources,
      nodes: [bodyFilter, bodyGain, roarFilter, roarGain, subGain, lfoSub, lfoRoar, master],
    };
    this.rumbleApplied = -1;
    this.applyRumble(ctx, this.rumbleWanted, 0.14);
  }

  public updateEngineRumble(intensity: number): void {
    const level = clamp01(intensity);
    if (this.rumbleWanted !== null) this.rumbleWanted = level;
    const ctx = this.ctx;
    if (!ctx || !this.rumble || this.muted) return;
    // Dipanggil tiap frame; abaikan perubahan yang tidak terdengar.
    if (Math.abs(level - this.rumbleApplied) < 0.02) return;
    this.applyRumble(ctx, level, 0.12);
  }

  private applyRumble(ctx: AudioContext, level: number, timeConstant: number): void {
    const voice = this.rumble;
    if (!voice) return;
    this.rumbleApplied = level;
    const now = ctx.currentTime;
    const glide = (param: AudioParam, value: number) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(value, now, timeConstant);
    };
    glide(voice.master.gain, level * 0.62);
    glide(voice.bodyFilter.frequency, 160 + level * 520);
    glide(voice.roarFilter.frequency, 320 + level * 640);
    glide(voice.roarGain.gain, 0.16 + level * 0.38);
    glide(voice.subOsc.frequency, 40 + level * 22);
  }

  public stopEngineRumble(): void {
    this.rumbleWanted = null;
    this.rumbleApplied = -1;
    const voice = this.rumble;
    const ctx = this.ctx;
    this.rumble = null;
    if (!voice || !ctx) return;

    const now = ctx.currentTime;
    const gain = voice.master.gain;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.linearRampToValueAtTime(0, now + 0.45);

    voice.sources.forEach((source) => {
      try {
        source.stop(now + 0.5);
      } catch {}
    });
    voice.sources[0].onended = () => {
      voice.sources.forEach((source) => source.disconnect());
      voice.nodes.forEach((node) => node.disconnect());
    };
  }

  public playStageSep(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Dua baut piroteknik.
    [0, 0.07].forEach((delay) => {
      this.noise(ctx, {
        delay, duration: 0.07, gain: 0.32, filter: 'lowpass', freq: 4200, endFreq: 600,
        attack: 0.001,
      });
      this.thump(ctx, delay, 0.3, 0.2);
    });
    this.metalClick(ctx, 0.12, 0.09);

    // Desis gas pendorong.
    this.noise(ctx, {
      delay: 0.12, duration: 0.95, gain: 0.17, attack: 0.05,
      filter: 'bandpass', freq: 4200, endFreq: 1100, q: 0.6,
    });
  }

  public playSatelliteDeploy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Motor servo membuka fairing.
    this.tone(ctx, {
      freq: 210, endFreq: 430, type: 'sawtooth', duration: 0.55, gain: 0.07,
      attack: 0.06, lowpass: 1400,
    });
    this.tone(ctx, {
      freq: 424, endFreq: 868, type: 'triangle', duration: 0.55, gain: 0.035, attack: 0.06,
    });
    this.noise(ctx, { color: 'pink', duration: 0.55, gain: 0.07, freq: 1500, q: 3, attack: 0.05 });
    this.metalClick(ctx, 0.56, 0.11);

    // Chime telemetri dengan gema ringan.
    [1046.5, 1568, 2093].forEach((freq, i) => {
      const delay = 0.75 + i * 0.13;
      this.tone(ctx, { freq, delay, duration: 0.5, gain: 0.13 });
      this.tone(ctx, { freq, delay: delay + 0.22, duration: 0.4, gain: 0.04 });
    });
  }

  public playTouchdown(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Hantaman kaki pendarat.
    this.thump(ctx, 0, 0.55, 0.45);
    this.metalClick(ctx, 0.02, 0.1);

    // Peredam hidrolik.
    this.noise(ctx, {
      delay: 0.09, duration: 0.5, gain: 0.13, attack: 0.03, freq: 2600, endFreq: 800, q: 1,
    });
    this.tone(ctx, {
      freq: 170, endFreq: 95, type: 'sawtooth', delay: 0.08, duration: 0.4, gain: 0.08,
      lowpass: 600,
    });

    // Mesin mati perlahan.
    this.noise(ctx, {
      color: 'brown', delay: 0.05, duration: 1.7, gain: 0.3, attack: 0.04,
      filter: 'lowpass', freq: 620, endFreq: 80,
    });
    this.tone(ctx, {
      freq: 110, endFreq: 36, type: 'triangle', delay: 0.05, duration: 1.4, gain: 0.14,
    });
  }

  public playSuccessFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Arpeggio C mayor, ditutup akor hangat.
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const delay = i * 0.11;
      this.tone(ctx, { freq, type: 'triangle', delay, duration: 0.35, gain: 0.17 });
      this.tone(ctx, { freq: freq * 2, delay, duration: 0.2, gain: 0.035 });
    });
    [261.63, 523.25, 659.25, 783.99].forEach((freq) => {
      this.tone(ctx, {
        freq, type: 'triangle', delay: 0.46, duration: 1.1, gain: 0.09, attack: 0.03,
        lowpass: 2600,
      });
    });
  }
}

export const spaceSound = new SpaceSoundEngine();

