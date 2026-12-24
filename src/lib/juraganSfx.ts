// SFX prosedural Juragan ISP (Web Audio API murni, tanpa file audio).

const STORAGE_KEY = 'nalarplay:sfx-muted';
const MASTER_GAIN = 0.55;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let muted: boolean | null = null;
const listeners = new Set<() => void>();

export function isSfxMuted(): boolean {
  if (muted !== null) return muted;
  if (typeof window === 'undefined') return false;
  try {
    muted = window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    muted = false;
  }
  return muted;
}

export function setSfxMuted(value: boolean): void {
  muted = value;
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
  } catch {
    // storage bisa diblokir; status tetap berlaku selama sesi ini
  }
  if (ctx && master) master.gain.setValueAtTime(value ? 0 : MASTER_GAIN, ctx.currentTime);
  listeners.forEach((listener) => listener());
}

export function toggleSfxMuted(): boolean {
  setSfxMuted(!isSfxMuted());
  return isSfxMuted();
}

export function subscribeSfxMuted(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Panggil hanya dari interaksi pengguna (klik/tap/tombol). */
export function unlockSfx(): void {
  if (typeof window === 'undefined') return;
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.ratio.value = 8;
    master = ctx.createGain();
    master.gain.value = isSfxMuted() ? 0 : MASTER_GAIN;
    master.connect(limiter).connect(ctx.destination);
  }
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
}

if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) {
    window.addEventListener(type, unlockSfx, { capture: true, passive: true });
  }
}

function play(render: (c: AudioContext, t: number) => void): void {
  if (isSfxMuted() || !ctx) return; // belum ada interaksi = diam
  const c = ctx;
  if (c.state === 'running') {
    render(c, c.currentTime + 0.01);
    return;
  }
  const requested = Date.now();
  void c
    .resume()
    .then(() => {
      // buang suara basi agar tidak menumpuk saat audio baru aktif lagi
      if (Date.now() - requested < 300) render(c, c.currentTime + 0.01);
    })
    .catch(() => undefined);
}

interface Env {
  at: number;
  dur: number;
  gain: number;
  attack?: number;
  decay?: number;
  sustain?: number;
  release?: number;
}

function envelope(c: AudioContext, e: Env): { node: GainNode; end: number } {
  const { at, dur, gain, attack = 0.004, decay = 0.04, sustain = 0.4, release = 0.05 } = e;
  const node = c.createGain();
  const hold = Math.max(at + dur, at + attack + decay);
  node.gain.setValueAtTime(0.0001, at);
  node.gain.linearRampToValueAtTime(gain, at + attack);
  node.gain.linearRampToValueAtTime(gain * sustain, at + attack + decay);
  node.gain.setValueAtTime(gain * sustain, hold);
  node.gain.exponentialRampToValueAtTime(0.0001, hold + release);
  return { node, end: hold + release };
}

interface Tone extends Env {
  freq: number;
  to?: number;
  type?: OscillatorType;
  lowpass?: number;
}

function tone(c: AudioContext, o: Tone): void {
  const osc = c.createOscillator();
  const env = envelope(c, o);
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, o.at);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur);
  const nodes: AudioNode[] = [osc, env.node];
  if (o.lowpass) {
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = o.lowpass;
    nodes.splice(1, 0, filter);
  }
  connectChain(nodes);
  osc.onended = () => nodes.forEach((n) => n.disconnect());
  osc.start(o.at);
  osc.stop(env.end + 0.02);
}

interface Noise extends Env {
  freq: number;
  to?: number;
  q?: number;
  filter?: BiquadFilterType;
}

function noise(c: AudioContext, o: Noise): void {
  if (!noiseBuffer) {
    noiseBuffer = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = c.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = o.filter ?? 'bandpass';
  filter.Q.value = o.q ?? 1;
  filter.frequency.setValueAtTime(o.freq, o.at);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, o.at + o.dur);
  const env = envelope(c, o);
  const nodes: AudioNode[] = [source, filter, env.node];
  connectChain(nodes);
  source.onended = () => nodes.forEach((n) => n.disconnect());
  source.start(o.at, Math.random() * 0.5);
  source.stop(env.end + 0.02);
}

function connectChain(nodes: AudioNode[]): void {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  if (master) nodes[nodes.length - 1].connect(master);
}

/** Tumbukan tiang + kunci ratchet mengencangkan baut. */
export function playPolePlant(): void {
  play((c, t) => {
    tone(c, { at: t, dur: 0.22, freq: 130, to: 42, gain: 0.9, decay: 0.12, release: 0.12 });
    noise(c, { at: t, dur: 0.12, freq: 500, filter: 'lowpass', gain: 0.6 });
    for (let i = 0; i < 4; i++) {
      const at = t + 0.28 + i * 0.075;
      noise(c, { at, dur: 0.025, freq: 2200 + i * 180, q: 6, gain: 0.5, release: 0.02 });
      tone(c, { at, dur: 0.03, freq: 620 + i * 70, type: 'triangle', gain: 0.18 });
    }
  });
}

/** Tarikan kawat baja lalu klik S-clamp. */
export function playCableSnap(): void {
  play((c, t) => {
    noise(c, { at: t, dur: 0.22, freq: 900, to: 4200, q: 8, gain: 0.35, attack: 0.08, sustain: 0.8 });
    tone(c, { at: t, dur: 0.22, freq: 180, to: 520, type: 'sawtooth', lowpass: 1800, gain: 0.14, attack: 0.05 });
    noise(c, { at: t + 0.25, dur: 0.02, freq: 3200, q: 3, gain: 0.7, release: 0.02 });
    tone(c, { at: t + 0.25, dur: 0.09, freq: 1450, type: 'triangle', gain: 0.3, release: 0.1 });
  });
}

/** Tang crimping RJ45: dua klik mekanis. */
export function playCrimpClick(): void {
  play((c, t) => {
    noise(c, { at: t, dur: 0.03, freq: 1600, q: 2, gain: 0.7, release: 0.02 });
    tone(c, { at: t, dur: 0.05, freq: 240, to: 110, type: 'square', lowpass: 1200, gain: 0.25 });
    noise(c, { at: t + 0.11, dur: 0.02, freq: 3800, q: 4, gain: 0.8, release: 0.02 });
    tone(c, { at: t + 0.11, dur: 0.04, freq: 900, to: 500, type: 'triangle', gain: 0.25 });
  });
}

/** Klik urut warna T568B; step 0-7 menaikkan nada. */
export function playWireSortTick(step = 0): void {
  const index = Math.min(Math.max(step, 0), 7);
  play((c, t) => {
    const freq = 660 * Math.pow(2, (index * 2) / 12);
    tone(c, { at: t, dur: 0.035, freq, type: 'triangle', gain: 0.3, release: 0.03 });
    noise(c, { at: t, dur: 0.008, freq: 5000, q: 2, gain: 0.2, release: 0.01 });
  });
}

/** LAN tester: 8 beep naik bila benar, buzz rendah bila gagal. */
export function playLanTesterBeep(pass: boolean): void {
  play((c, t) => {
    if (pass) {
      for (let i = 0; i < 8; i++) {
        tone(c, { at: t + i * 0.09, dur: 0.05, freq: 1200 + i * 110, gain: 0.3, sustain: 0.8, release: 0.02 });
      }
      return;
    }
    for (const offset of [0, 0.24]) {
      tone(c, { at: t + offset, dur: 0.18, freq: 115, type: 'sawtooth', lowpass: 700, gain: 0.45, sustain: 0.9 });
      tone(c, { at: t + offset, dur: 0.18, freq: 122, type: 'square', lowpass: 700, gain: 0.2, sustain: 0.9 });
    }
  });
}

/** OPM/OTDR: chirp laser lalu dua beep hasil ukur. */
export function playOpmOtdrScan(): void {
  play((c, t) => {
    for (let i = 0; i < 3; i++) {
      tone(c, { at: t + i * 0.16, dur: 0.1, freq: 700, to: 2600, gain: 0.22, sustain: 0.7 });
    }
    tone(c, { at: t + 0.55, dur: 0.06, freq: 1760, gain: 0.3, sustain: 0.8 });
    tone(c, { at: t + 0.66, dur: 0.12, freq: 2093, gain: 0.3, sustain: 0.8 });
  });
}

/** Fusion splicer: dengung busur listrik lalu ding. */
export function playFusionSplice(): void {
  play((c, t) => {
    tone(c, { at: t, dur: 0.45, freq: 100, type: 'sawtooth', lowpass: 1400, gain: 0.28, attack: 0.05, sustain: 0.9 });
    noise(c, { at: t, dur: 0.45, freq: 3500, q: 1.5, gain: 0.16, attack: 0.05, sustain: 0.8 });
    tone(c, { at: t + 0.55, dur: 0.08, freq: 1568, gain: 0.35, sustain: 0.5, release: 0.5 });
    tone(c, { at: t + 0.55, dur: 0.08, freq: 3136, gain: 0.08, release: 0.35 });
  });
}

/** Chime digital saat konfigurasi Mikrotik diterapkan. */
export function playMikrotikApply(): void {
  play((c, t) => {
    [523.25, 783.99, 1046.5, 1318.51].forEach((freq, i) => {
      const at = t + i * 0.085;
      tone(c, { at, dur: 0.1, freq, type: 'triangle', gain: 0.3, release: 0.25 });
      tone(c, { at, dur: 0.08, freq: freq * 2.01, gain: 0.07, release: 0.2 });
    });
  });
}

/** Koin + laci kas. */
export function playCashRegister(): void {
  play((c, t) => {
    noise(c, { at: t, dur: 0.06, freq: 900, q: 1, gain: 0.45 });
    [0.08, 0.16].forEach((offset, i) => {
      const freq = i === 0 ? 1975.5 : 2637;
      tone(c, { at: t + offset, dur: 0.05, freq, type: 'triangle', gain: 0.3, release: 0.3 });
      tone(c, { at: t + offset, dur: 0.04, freq: freq * 1.49, gain: 0.08, release: 0.2 });
    });
    noise(c, { at: t + 0.16, dur: 0.1, freq: 6500, filter: 'highpass', gain: 0.12, release: 0.1 });
  });
}

let lastAlarm = 0;

/** Sirene 2 nada; dibatasi 1x per 1,5 detik agar event beruntun tidak bising. */
export function playEmergencyAlarm(): void {
  if (Date.now() - lastAlarm < 1500) return;
  play((c, t) => {
    lastAlarm = Date.now();
    for (let i = 0; i < 6; i++) {
      tone(c, { at: t + i * 0.18, dur: 0.15, freq: i % 2 ? 660 : 880, type: 'square', lowpass: 2000, gain: 0.22, sustain: 0.85, release: 0.02 });
    }
  });
}
