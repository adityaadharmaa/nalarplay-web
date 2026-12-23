
'use client';

import React, { useEffect, useRef } from 'react';
import { formatAltitude, getPartById } from './constants';
import type { FlightTelemetry, RocketLoadout } from './types';

interface SpaceFlightCanvasProps {
  loadout: RocketLoadout;
  telemetry: FlightTelemetry;
  destinationName: string;
  satellitesInOrbit: number;
}

type ParticleKind = 'smoke' | 'vapor' | 'fire' | 'ion' | 'plasma' | 'rcs' | 'spark';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  grow: number;
  life: number;
  maxLife: number;
  kind: ParticleKind;
}

const TAU = Math.PI * 2;
const MAX_PARTICLES = 320;

const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
const smooth = (edge0: number, edge1: number, v: number) => {
  const t = clamp((v - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
};
const rand = (min: number, max: number) => min + Math.random() * (max - min);

function mixHex(hex1: string, hex2: string, t: number): string {
  const a = parseInt(hex1.slice(1), 16);
  const b = parseInt(hex2.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, t));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, t));
  const bl = Math.round(lerp(a & 255, b & 255, t));
  return `rgb(${r},${g},${bl})`;
}

/** Sama seperti mixHex, tetapi mengembalikan hex agar bisa dicampur lagi. */
function mixHexToHex(hex1: string, hex2: string, t: number): string {
  const rgb = mixHex(hex1, hex2, t).match(/\d+/g) ?? ['0', '0', '0'];
  return `#${rgb.map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`;
}

function roundedPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function circle(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fill();
}

function poly(c: CanvasRenderingContext2D, pts: number[], fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}

function line(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number) {
  if (r <= 0 || alpha <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  circle(c, x, y, r, g);
}

/** Gradien metalik horizontal agar bidang datar terlihat seperti silinder. */
function metal(c: CanvasRenderingContext2D, x: number, width: number, base: string): CanvasGradient {
  const g = c.createLinearGradient(x, 0, x + width, 0);
  g.addColorStop(0, mixHex(base, '#020617', 0.62));
  g.addColorStop(0.22, mixHex(base, '#020617', 0.18));
  g.addColorStop(0.36, mixHex(base, '#FFFFFF', 0.75));
  g.addColorStop(0.55, base);
  g.addColorStop(1, mixHex(base, '#020617', 0.7));
  return g;
}

/** Sprite partikel lembut dibuat sekali agar tetap ringan di 60 FPS. */
function makeSprite(inner: string, outer: string): HTMLCanvasElement {
  const s = document.createElement('canvas');
  s.width = 64;
  s.height = 64;
  const c = s.getContext('2d');
  if (c) {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, `rgba(${inner},1)`);
    g.addColorStop(0.45, `rgba(${outer},0.65)`);
    g.addColorStop(1, `rgba(${outer},0)`);
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }
  return s;
}

export default function SpaceFlightCanvas({
  loadout,
  telemetry,
  destinationName,
  satellitesInOrbit,
}: SpaceFlightCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const telemetryRef = useRef<FlightTelemetry>(telemetry);
  const loadoutRef = useRef<RocketLoadout>(loadout);
  const satCountRef = useRef<number>(satellitesInOrbit);
  const destinationRef = useRef<string>(destinationName);

  useEffect(() => {
    telemetryRef.current = telemetry;
  }, [telemetry]);

  useEffect(() => {
    loadoutRef.current = loadout;
  }, [loadout]);

  useEffect(() => {
    satCountRef.current = satellitesInOrbit;
  }, [satellitesInOrbit]);

  useEffect(() => {
    destinationRef.current = destinationName;
  }, [destinationName]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    const particles: Particle[] = [];
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let smoothAlt = telemetryRef.current.altitudeKm;
    let smoothPitch = telemetryRef.current.pitchDeg;
    let satAngle = -0.08;
    let satUnfold = 0;
    let wasDeployed = false;
    let stageFlash = 0;
    let wasSeparated = false;
    let armOpen = 0;
    let starDrift = 0;
    let lastGroundDrop = 0;

    const sprites: Record<ParticleKind, HTMLCanvasElement> = {
      smoke: makeSprite('226,232,240', '148,163,184'),
      vapor: makeSprite('255,255,255', '186,230,253'),
      fire: makeSprite('255,241,180', '249,115,22'),
      ion: makeSprite('224,242,254', '56,189,248'),
      plasma: makeSprite('254,215,170', '234,88,12'),
      rcs: makeSprite('255,255,255', '203,213,225'),
      spark: makeSprite('255,255,255', '251,191,36'),
    };

    // Tiga lapis bintang untuk efek parallax
    const stars = Array.from({ length: 130 }, (_, i) => {
      const depth = i % 10 === 0 ? 2 : i % 3 === 0 ? 1 : 0;
      return {
        x: ((i * 73.13) % 101) / 101,
        y: ((i * 137.77) % 97) / 97,
        r: [0.55, 0.95, 1.5][depth],
        speed: [0.25, 0.6, 1.3][depth],
        phase: i * 0.83,
      };
    });

    const clouds = [
      { x: 0.1, y: 0.4, s: 1, speed: 0.008 },
      { x: 0.52, y: 0.3, s: 1.3, speed: 0.005 },
      { x: 0.83, y: 0.46, s: 0.85, speed: 0.011 },
      { x: 0.33, y: 0.57, s: 1.1, speed: 0.007 },
    ];

    const emit = (
      kind: ParticleKind,
      x: number,
      y: number,
      vx: number,
      vy: number,
      size: number,
      life: number,
      grow = 0
    ) => {
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({ kind, x, y, vx, vy, size, life, maxLife: life, grow });
    };

    const drawSatellite = (x: number, y: number, angle: number, unfold: number, scale: number, now: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(scale, scale);
      const wing = lerp(1, 16, unfold);
      for (const side of [-1, 1]) {
        const x0 = side < 0 ? -5 - wing : 5;
        line(ctx, side * 3, 0, side * 5, 0, '#CBD5E1', 1.2);
        const g = ctx.createLinearGradient(x0, -3.5, x0 + wing, 3.5);
        g.addColorStop(0, '#1E3A8A');
        g.addColorStop(0.5, '#38BDF8');
        g.addColorStop(1, '#1D4ED8');
        ctx.fillStyle = g;
        ctx.fillRect(x0, -3.5, wing, 7);
        for (let k = 1; k < 4; k++) line(ctx, x0 + (wing * k) / 4, -3.5, x0 + (wing * k) / 4, 3.5, '#0F172A', 0.6);
      }
      ctx.fillStyle = metal(ctx, -4, 8, '#FBBF24');
      ctx.fillRect(-4, -4.5, 8, 9);
      line(ctx, 0, -4.5, 0, -9, '#E2E8F0', 0.8);
      circle(ctx, 0, -9, 1.3, now % 900 < 450 ? '#34D399' : '#065F46');
      ctx.restore();
    };

    /** Sinyal laser satelit menuju stasiun di permukaan Bumi. */
    const drawLaser = (x: number, y: number, tx: number, ty: number, now: number, strength: number) => {
      if (strength <= 0) return;
      line(ctx, x, y, tx, ty, `rgba(52,211,153,${0.18 * strength})`, 4);
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -now * 0.05;
      line(ctx, x, y, tx, ty, `rgba(167,243,208,${0.85 * strength})`, 1.1);
      ctx.setLineDash([]);
      const p = (now * 0.0012) % 1;
      ctx.strokeStyle = `rgba(52,211,153,${(1 - p) * strength})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(tx, ty, 3 + p * 15, 1 + p * 5, 0, 0, TAU);
      ctx.stroke();
    };

    /** Semburan berlapis dengan shock diamonds, digambar ke arah +Y lokal. */
    const drawPlume = (y: number, width: number, length: number, vacuum: boolean, now: number, power: number) => {
      const flicker = 1 + Math.sin(now * 0.047) * 0.07 + Math.sin(now * 0.113) * 0.05;
      const len = length * flicker * power;
      if (len < 2) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, 0, y + 6, width * 4.2, vacuum ? '56,189,248' : '251,146,60', 0.5 * power);
      const layers = vacuum
        ? [
            { w: 2.1, l: 1.15, c: '37,99,235', a: 0.45 },
            { w: 1.25, l: 0.85, c: '103,232,249', a: 0.7 },
            { w: 0.55, l: 0.55, c: '255,255,255', a: 0.95 },
          ]
        : [
            { w: 1.55, l: 1.1, c: '234,88,12', a: 0.6 },
            { w: 1.05, l: 0.8, c: '251,191,36', a: 0.8 },
            { w: 0.55, l: 0.5, c: '255,251,235', a: 0.98 },
          ];
      for (const layer of layers) {
        const hw = width * layer.w;
        const ll = len * layer.l;
        const g = ctx.createLinearGradient(0, y, 0, y + ll);
        g.addColorStop(0, `rgba(${layer.c},${layer.a})`);
        g.addColorStop(1, `rgba(${layer.c},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-width * 0.75, y);
        ctx.quadraticCurveTo(-hw, y + ll * 0.35, 0, y + ll);
        ctx.quadraticCurveTo(hw, y + ll * 0.35, width * 0.75, y);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < (vacuum ? 5 : 4); i++) {
        const dy = y + 6 + i * len * 0.13;
        const s = width * (0.72 - i * 0.11);
        const a = (0.95 - i * 0.18) * power;
        poly(ctx, [0, dy - s * 0.95, s * 0.75, dy, 0, dy + s * 0.95, -s * 0.75, dy],
          vacuum ? `rgba(224,242,254,${a})` : `rgba(255,247,214,${a})`);
      }
      ctx.restore();
    };

    const render = (now: number) => {
      const dt = clamp((now - lastTime) / 1000, 0, 0.033);
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const tel = telemetryRef.current;
      const cur = loadoutRef.current;
      const phase = tel.phase;
      const inOrbit = phase === 'orbiting' || phase === 'deploying';

      smoothAlt += (tel.altitudeKm - smoothAlt) * Math.min(1, dt * 10);
      smoothPitch += (tel.pitchDeg - smoothPitch) * Math.min(1, dt * 8);
      const alt = smoothAlt;

      if (tel.stageSeparated && !wasSeparated) {
        // Kilatan hanya saat momen pemisahan, bukan saat kanvas baru dipasang
        if (tel.stageSepAnimProgress < 0.5) stageFlash = 0.8;
        wasSeparated = true;
      } else if (!tel.stageSeparated) {
        wasSeparated = false;
      }
      stageFlash = Math.max(0, stageFlash - dt);

      if (tel.satelliteDeployed && !wasDeployed) {
        wasDeployed = true;
        satAngle = -0.08;
        satUnfold = 0;
      } else if (!tel.satelliteDeployed) {
        wasDeployed = false;
        satUnfold = 0;
      }
      if (tel.satelliteDeployed) {
        satAngle += dt * 0.09;
        satUnfold = Math.min(1, satUnfold + dt * 0.9);
      }

      const nosePart = getPartById(cur.nose);
      const upperPart = getPartById(cur.upper);
      const corePart = getPartById(cur.core);
      const enginePart = getPartById(cur.engine);
      const boosterPart = getPartById(cur.booster);
      const hasSideBoosters = cur.booster === 'booster-twin' || cur.booster === 'booster-heavy-reusable';

      // ---------------- LANGIT & ATMOSFER ----------------
      const spaceF = alt <= 12 ? (alt / 12) * 0.32 : 0.32 + smooth(12, 95, alt) * 0.68;
      const dawn = 1 - smooth(2, 22, alt);

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, mixHex('#0B2A5B', '#02040B', spaceF));
      sky.addColorStop(0.5, mixHex('#2563A8', '#040916', spaceF));
      sky.addColorStop(0.78, mixHex(mixHexToHex('#6DB7E8', '#B98CA8', dawn * 0.6), '#07132A', spaceF));
      sky.addColorStop(1, mixHex(mixHexToHex('#9BD8FF', '#FFB877', dawn), '#0A1E3A', spaceF));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      if (dawn > 0) glow(ctx, w * 0.9, h * 0.82, w * 0.55, '255,186,116', 0.55 * dawn);

      const deepSpace = smooth(45, 180, alt);
      if (deepSpace > 0) {
        glow(ctx, w * 0.18, h * 0.3, w * 0.45, '76,29,149', 0.24 * deepSpace);
        glow(ctx, w * 0.78, h * 0.55, w * 0.4, '14,116,144', 0.2 * deepSpace);
        glow(ctx, w * 0.56, h * 0.12, w * 0.3, '157,23,77', 0.11 * deepSpace);
      }

      // Bintang: hanyut ke bawah saat mendaki, ke samping saat mengorbit
      if (phase === 'ascent' || phase === 'stage_sep') starDrift += dt * 0.035;
      if (phase === 'reentry' || phase === 'landing_burn') starDrift -= dt * 0.03;
      const orbitScroll = inOrbit ? tel.orbitProgress * 90 : 0;
      for (const st of stars) {
        const sx = (((st.x * w - orbitScroll * st.speed) % w) + w) % w;
        const sy = ((((st.y + starDrift * st.speed) % 1) + 1) % 1) * h * 0.9;
        const tw = 0.6 + 0.4 * Math.sin(now * 0.0028 + st.phase);
        const a = Math.max(0.05, smooth(0.35, 0.95, spaceF)) * tw;
        circle(ctx, sx, sy, st.r, `rgba(226,244,255,${a})`);
        if (st.r > 1.2 && a > 0.55) {
          line(ctx, sx - 3.5, sy, sx + 3.5, sy, `rgba(165,243,252,${a * 0.35})`, 0.6);
          line(ctx, sx, sy - 3.5, sx, sy + 3.5, `rgba(165,243,252,${a * 0.35})`, 0.6);
        }
      }

      // Aurora tipis di termosfer
      const aurora = smooth(65, 130, alt) * (1 - smooth(900, 6000, alt));
      if (aurora > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let band = 0; band < 2; band++) {
          for (let x = 0; x < w; x += 7) {
            const top = h * (0.4 + band * 0.08) + Math.sin(x * 0.022 + now * 0.0007 + band * 2) * 15;
            const tall = 30 + Math.sin(x * 0.061 - now * 0.0011 + band) * 14;
            const a = aurora * (0.07 + 0.05 * Math.sin(x * 0.047 + now * 0.0013));
            const g = ctx.createLinearGradient(0, top, 0, top + tall);
            g.addColorStop(0, 'rgba(167,139,250,0)');
            g.addColorStop(0.55, `rgba(${band ? '34,211,238' : '52,211,153'},${a})`);
            g.addColorStop(1, 'rgba(52,211,153,0)');
            ctx.fillStyle = g;
            ctx.fillRect(x, top, 7, tall);
          }
        }
        ctx.restore();
      }

      // ---------------- BULAN & MARS ----------------
      const moonA = smooth(75, 110, alt);
      if (moonA > 0) {
        const grow = smooth(100, 384000, alt);
        const r = lerp(14, 34, grow);
        const mx = w * 0.84;
        const my = lerp(88, 104, grow);
        ctx.save();
        ctx.globalAlpha = moonA;
        glow(ctx, mx, my, r * 2.2, '203,213,225', 0.2);
        const g = ctx.createRadialGradient(mx - r * 0.35, my - r * 0.35, 1, mx, my, r);
        g.addColorStop(0, '#F8FAFC');
        g.addColorStop(0.65, '#A8B4C4');
        g.addColorStop(1, '#3F4A5C');
        circle(ctx, mx, my, r, g);
        const craters = [[-0.3, -0.1, 0.2], [0.28, 0.3, 0.16], [0.12, -0.42, 0.11], [-0.12, 0.45, 0.13], [0.48, -0.08, 0.09]];
        for (const [cx, cy, cr] of craters) {
          circle(ctx, mx + cx * r, my + cy * r, cr * r, 'rgba(51,65,85,0.45)');
          ctx.strokeStyle = 'rgba(248,250,252,0.4)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.arc(mx + cx * r, my + cy * r, cr * r, 0.1, Math.PI * 0.9);
          ctx.stroke();
        }
        ctx.restore();
      }

      const interplanetary = tel.targetAltitudeKm >= 1_000_000 || alt >= 500000;
      if (interplanetary && spaceF > 0.8) {
        const grow = smooth(500000, 55000000, alt);
        const r = lerp(9, 40, grow);
        const mx = w * 0.14;
        const my = lerp(104, 122, grow);
        glow(ctx, mx, my, r * 2, '251,113,60', 0.28);
        const g = ctx.createRadialGradient(mx - r * 0.35, my - r * 0.35, 1, mx, my, r);
        g.addColorStop(0, '#FDBA74');
        g.addColorStop(0.55, '#D9480F');
        g.addColorStop(1, '#4A1305');
        circle(ctx, mx, my, r, g);
        ctx.save();
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, TAU);
        ctx.clip();
        circle(ctx, mx - r * 0.2, my + r * 0.2, r * 0.38, 'rgba(124,45,18,0.5)');
        circle(ctx, mx + r * 0.42, my - r * 0.15, r * 0.24, 'rgba(124,45,18,0.45)');
        circle(ctx, mx, my - r * 0.95, r * 0.32, 'rgba(255,237,213,0.85)');
        ctx.restore();
      }

      // ---------------- PERMUKAAN: posisi ----------------
      const groundDrop =
        alt <= 3
          ? (alt / 3) * 115
          : alt <= 25
            ? 115 + ((alt - 3) / 22) * (h * 0.85)
            : 115 + h * 0.85 + Math.log10(alt - 24) * 90;
      const groundY = h - 42 + groundDrop;
      const groundShift = groundDrop - lastGroundDrop;
      lastGroundDrop = groundDrop;

      // ---------------- LENGKUNG BUMI ----------------
      const earthR = w * 1.48;
      const earthCY = h + earthR - lerp(84, 40, (alt - 30) / 5000);
      const orbitR = earthR + 62;
      const earthA = smooth(28, 55, alt);
      const earthX = w * 0.5;

      if (earthA > 0) {
        ctx.save();
        ctx.globalAlpha = earthA;
        const halo = ctx.createRadialGradient(earthX, earthCY, earthR - 6, earthX, earthCY, earthR + 30);
        halo.addColorStop(0, 'rgba(125,211,252,0.95)');
        halo.addColorStop(0.3, 'rgba(56,189,248,0.45)');
        halo.addColorStop(1, 'rgba(37,99,235,0)');
        circle(ctx, earthX, earthCY, earthR + 30, halo);

        const body = ctx.createLinearGradient(0, earthCY - earthR, 0, h);
        body.addColorStop(0, '#1274B8');
        body.addColorStop(0.5, '#0B3A66');
        body.addColorStop(1, '#03101F');
        circle(ctx, earthX, earthCY, earthR, body);

        ctx.save();
        ctx.beginPath();
        ctx.arc(earthX, earthCY, earthR, 0, TAU);
        ctx.clip();
        const spin = (now * 0.004 + orbitScroll * 1.5) % (w * 1.6);
        for (let i = 0; i < 9; i++) {
          const lx = (((i * w * 0.23 - spin) % (w * 1.6)) + w * 1.6) % (w * 1.6) - w * 0.3;
          const ly = earthCY - earthR + 20 + ((i * 29) % 56);
          ctx.fillStyle = i % 3 === 0 ? 'rgba(236,254,255,0.2)' : 'rgba(34,139,110,0.34)';
          ctx.beginPath();
          ctx.ellipse(lx, ly, 26 + ((i * 17) % 30), 5 + (i % 4) * 2, (i % 5) * 0.08 - 0.16, 0, TAU);
          ctx.fill();
        }
        ctx.restore();

        ctx.strokeStyle = 'rgba(186,230,253,0.9)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(earthX, earthCY, earthR, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        ctx.strokeStyle = inOrbit ? 'rgba(52,211,153,0.6)' : 'rgba(34,211,238,0.22)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 6]);
        ctx.lineDashOffset = -now * 0.012;
        ctx.beginPath();
        ctx.arc(earthX, earthCY, orbitR, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
        ctx.setLineDash([]);

        const total = Math.min(4, satCountRef.current + (tel.satelliteDeployed ? 1 : 0));
        for (let i = 0; i < total; i++) {
          const fresh = tel.satelliteDeployed && i === 0;
          const base = fresh ? satAngle : now * 0.00003 + i * 0.27 - 0.4;
          const arc = ((((base + 0.5) % 1) + 1) % 1) - 0.5;
          const theta = -Math.PI / 2 + arc * 0.8;
          const r = orbitR + (fresh ? 14 : (i % 2) * 14);
          const sx = earthX + Math.cos(theta) * r;
          const sy = earthCY + Math.sin(theta) * r;
          if (sy < 12 || sy > h) continue;
          if (fresh) {
            const gx = earthX + Math.cos(theta) * (earthR - 14);
            const gy = earthCY + Math.sin(theta) * (earthR - 14);
            drawLaser(sx, sy, gx, gy, now, satUnfold);
          }
          drawSatellite(sx, sy, theta + Math.PI / 2, fresh ? satUnfold : 1, fresh ? 1 : 0.65, now);
        }
        ctx.restore();
      }

      // ---------------- AWAN ----------------
      if (alt < 30) {
        const a = 1 - smooth(14, 30, alt);
        for (const cl of clouds) {
          cl.x = (cl.x + cl.speed * dt) % 1.3;
          const cx = (cl.x - 0.15) * w;
          const cy = cl.y * h + groundDrop * 0.42;
          if (cy > h + 30) continue;
          glow(ctx, cx, cy, 24 * cl.s, '255,237,225', 0.75 * a);
          glow(ctx, cx + 20 * cl.s, cy - 6, 29 * cl.s, '255,255,255', 0.8 * a);
          glow(ctx, cx + 42 * cl.s, cy + 1, 22 * cl.s, '224,242,254', 0.7 * a);
        }
      }

      // ---------------- KOMPLEKS PELUNCURAN & DRONE SHIP ----------------
      const padX = w * 0.44;
      const bargeX = w * 0.72;
      const bargeW = 68;
      const deckX = bargeX + bargeW / 2;
      const bob = Math.sin(now * 0.0016) * 1.2;
      const armTarget = phase === 'idle' || (phase === 'countdown' && tel.countdownSec > 1.6) ? 0 : 1;
      armOpen += (armTarget - armOpen) * Math.min(1, dt * 3.5);
      const towerX = padX - 34;

      if (groundY < h + 140) {
        // Perbukitan jauh
        poly(ctx, [0, groundY, w * 0.13, groundY - 30, w * 0.3, groundY - 10, w * 0.5, groundY - 24, w * 0.66, groundY],
          'rgba(15,45,74,0.6)');

        const land = ctx.createLinearGradient(0, groundY, 0, groundY + 42);
        land.addColorStop(0, '#123244');
        land.addColorStop(1, '#050E17');
        ctx.fillStyle = land;
        ctx.fillRect(0, groundY, w * 0.62, h);
        line(ctx, 0, groundY, w * 0.62, groundY, 'rgba(34,211,238,0.55)', 1);

        // Gedung VAB modern
        const vx = 12;
        const vy = groundY - 76;
        ctx.fillStyle = metal(ctx, vx, 48, '#475569');
        ctx.fillRect(vx, vy, 48, 76);
        ctx.fillStyle = metal(ctx, vx + 48, 16, '#334155');
        ctx.fillRect(vx + 48, vy + 30, 16, 46);
        ctx.fillStyle = '#0B1220';
        ctx.fillRect(vx + 16, vy + 16, 16, 60);
        for (let row = 0; row < 7; row++) {
          line(ctx, vx + 17, vy + 22 + row * 8, vx + 31, vy + 22 + row * 8, 'rgba(34,211,238,0.6)', 1);
          ctx.fillStyle = 'rgba(253,230,138,0.85)';
          ctx.fillRect(vx + 5, vy + 14 + row * 8, 6, 2);
          ctx.fillRect(vx + 37, vy + 14 + row * 8, 6, 2);
        }
        circle(ctx, vx + 24, vy - 3, 1.8, now % 1400 < 700 ? '#FB7185' : '#7F1D1D');

        // Landasan & saluran api
        poly(ctx, [padX - 34, groundY + 2, padX - 24, groundY - 6, padX + 24, groundY - 6, padX + 34, groundY + 2], '#334155');
        ctx.fillStyle = '#020617';
        ctx.fillRect(padX - 8, groundY - 4, 16, 6);

        // Lampu sorot menara
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const [sx, tx] of [[padX - 58, padX + 12], [padX + 56, padX - 10]]) {
          const g = ctx.createLinearGradient(sx, groundY, tx, groundY - 110);
          g.addColorStop(0, 'rgba(186,230,253,0.34)');
          g.addColorStop(1, 'rgba(186,230,253,0)');
          poly(ctx, [sx, groundY - 3, tx - 17, groundY - 112, tx + 17, groundY - 112], g);
          circle(ctx, sx, groundY - 3, 2.4, '#E0F2FE');
        }
        ctx.restore();

        // Menara peluncuran
        const towerTop = groundY - 120;
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(towerX, towerTop, 14, 120);
        line(ctx, towerX, towerTop, towerX, groundY, '#94A3B8', 1.6);
        line(ctx, towerX + 14, towerTop, towerX + 14, groundY, '#64748B', 1.6);
        for (let y = towerTop; y < groundY - 6; y += 12) {
          line(ctx, towerX, y, towerX + 14, y + 12, '#475569', 1);
          line(ctx, towerX + 14, y, towerX, y + 12, '#475569', 1);
          line(ctx, towerX, y, towerX + 14, y, '#64748B', 1);
        }
        line(ctx, towerX + 7, towerTop, towerX + 7, towerTop - 14, '#CBD5E1', 1);
        circle(ctx, towerX + 7, towerTop - 15, 2, now % 1000 < 500 ? '#F43F5E' : '#881337');

        // Lengan umbilikal terlipat ke menara menjelang liftoff
        const armLen = lerp(padX - 8 - (towerX + 14), 4, armOpen);
        for (const ay of [groundY - 38, groundY - 76]) {
          const ex = towerX + 14 + armLen;
          const ey = ay - armOpen * 9;
          line(ctx, towerX + 14, ay, ex, ey, '#FBBF24', 2.4);
          line(ctx, towerX + 14, ay + 9, ex - 3, ey + 1, '#92400E', 1.2);
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(ex - 2, ey - 3, 4, 6);
        }

        // Laut berombak
        const sea = ctx.createLinearGradient(0, groundY, 0, groundY + 42);
        sea.addColorStop(0, '#0C4A6E');
        sea.addColorStop(1, '#031525');
        ctx.fillStyle = sea;
        ctx.fillRect(w * 0.62, groundY + 2, w * 0.38, h);
        const wave = (offset: number, amp: number, color: string) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = w * 0.62; x <= w + 4; x += 4) {
            const y = groundY + offset + Math.sin(x * 0.12 + now * 0.002 + offset) * amp;
            if (x === w * 0.62) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };
        wave(3, 1.3, 'rgba(125,211,252,0.7)');

        // Drone ship
        const dy = groundY - 3 + bob;
        poly(ctx, [bargeX - 4, dy, bargeX + bargeW + 4, dy, bargeX + bargeW - 6, dy + 12, bargeX + 6, dy + 12], '#1E293B');
        line(ctx, bargeX - 4, dy, bargeX + bargeW + 4, dy, '#94A3B8', 2);
        line(ctx, bargeX + 4, dy + 6, bargeX + bargeW - 4, dy + 6, 'rgba(34,211,238,0.65)', 1);
        line(ctx, deckX - 13, dy - 1, deckX + 13, dy - 1, '#FBBF24', 2);
        for (let i = 0; i < 6; i++) {
          const lx = bargeX + 2 + i * ((bargeW - 4) / 5);
          const on = Math.floor(now / 260) % 2 === i % 2;
          if (on) glow(ctx, lx, dy - 2, 7, '52,211,153', 0.8);
          circle(ctx, lx, dy - 2, 1.4, on ? '#A7F3D0' : '#065F46');
        }
        wave(11, 2, 'rgba(56,189,248,0.55)');
        wave(21, 2.4, 'rgba(56,189,248,0.3)');
        wave(32, 2.8, 'rgba(56,189,248,0.18)');
      }

      // ---------------- POSISI ROKET ----------------
      const cruiseY = h * 0.54 + Math.sin(now * 0.004) * 2;
      const padBottomY = groundY - 6;
      const deckY = groundY - 6 + bob;
      let rocketX = w * 0.46;
      let rocketY = cruiseY;
      let pitch = smoothPitch;

      if (phase === 'idle' || phase === 'countdown') {
        rocketX = padX;
        rocketY = padBottomY;
        pitch = 0;
      } else if (phase === 'ascent' || phase === 'stage_sep') {
        rocketX = lerp(padX, w * 0.46, alt / 3);
        rocketY = Math.min(cruiseY, padBottomY);
      } else if (inOrbit) {
        const theta = -Math.PI / 2 + ((tel.orbitProgress % 1) - 0.5) * 0.72;
        const r = alt >= 30 ? orbitR : earthR + 68;
        rocketX = earthX + Math.cos(theta) * r;
        rocketY = clamp(earthCY + Math.sin(theta) * r, 72, h * 0.58);
        pitch = ((theta + Math.PI / 2) * 180) / Math.PI + 88;
      } else {
        const targetX = tel.usesParachuteOnly ? w * 0.56 : deckX;
        const surface = tel.usesParachuteOnly ? padBottomY : deckY;
        const p = phase === 'landed' || tel.targetAltitudeKm <= 0 ? 1 : clamp(1 - alt / Math.min(35, tel.targetAltitudeKm));
        rocketX = lerp(w * 0.48, targetX, p);
        // Roket tetap terlihat di layar walau permukaan belum masuk bingkai
        rocketY = Math.min(surface, lerp(cruiseY, Math.min(surface, h - 40), p));
        pitch = 0;
      }

      const shaking =
        (phase === 'countdown' && tel.countdownSec <= 1.2) || phase === 'ascent' || phase === 'landing_burn';
      const shakeX = shaking && !reducedMotion ? rand(-0.9, 0.9) : 0;
      rocketX += shakeX;

      const recovery =
        !tel.usesParachuteOnly && (phase === 'reentry' || phase === 'landing_burn' || phase === 'landed');
      const staged = tel.stageSeparated && !recovery;
      const showCore = !staged || !upperPart.hasStage2;
      const sideAttached = hasSideBoosters && !tel.stageSeparated && !recovery;
      const coreH = cur.core === 'core-mini' ? 34 : cur.core === 'core-strato' ? 42 : 52;
      const vacuum = staged && Boolean(upperPart.hasStage2);

      const ignition = phase === 'countdown' && tel.countdownSec <= 1;
      const thrusting =
        ignition ||
        phase === 'ascent' ||
        phase === 'stage_sep' ||
        phase === 'landing_burn' ||
        (phase === 'orbiting' && tel.orbitProgress < 0.25);

      const rad = (pitch * Math.PI) / 180;
      const dirX = -Math.sin(rad);
      const dirY = Math.cos(rad);

      // ---------------- EMISI PARTIKEL ----------------
      const onPad = phase === 'idle' || phase === 'countdown';
      if (onPad && groundY < h + 20) {
        if (Math.random() < (phase === 'countdown' ? 0.7 : 0.22)) {
          const side = Math.random() < 0.5 ? -1 : 1;
          emit('vapor', padX + side * 8, rocketY - rand(20, 70), side * rand(6, 18), rand(6, 20), rand(2.5, 4.5), rand(0.9, 1.6), 7);
        }
      }
      if (thrusting && !inOrbit) {
        const kind: ParticleKind = vacuum ? 'ion' : 'fire';
        const speed = rand(80, 140);
        emit(kind, rocketX + dirX * 16 + rand(-3, 3), rocketY + dirY * 16, dirX * speed + rand(-12, 12), dirY * speed, rand(3, 6), rand(0.18, 0.4), -4);
        if (!vacuum && alt < 14 && Math.random() < 0.6) {
          emit('smoke', rocketX + dirX * 30, rocketY + dirY * 30, rand(-14, 14), rand(18, 45), rand(5, 9), rand(0.8, 1.5), 15);
        }
      }
      const nearSurface = groundY - rocketY < 34;
      if (thrusting && nearSurface && groundY < h + 45) {
        for (let i = 0; i < 3; i++) {
          const side = Math.random() < 0.5 ? -1 : 1;
          emit('smoke', rocketX + side * rand(4, 18), groundY - 2, side * rand(30, 95), rand(-22, -3), rand(7, 13), rand(0.8, 1.7), 17);
        }
      }

      const plasmaPower = phase === 'reentry' && !tel.usesParachuteOnly ? smooth(12, 30, alt) : 0;
      if (plasmaPower > 0 && Math.random() < 0.9) {
        emit('plasma', rocketX + rand(-13, 13), rocketY + rand(-4, 6), rand(-14, 14), rand(-150, -80), rand(3, 7), rand(0.25, 0.55), -5);
      }

      // Partikel digambar di belakang roket
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'smoke' || p.kind === 'vapor') {
          p.y += groundShift;
          p.vx *= 1 - dt * 1.4;
        }
        p.size += p.grow * dt;
        if (p.life <= 0 || p.size <= 0.3 || p.y > h + 80) {
          particles.splice(i, 1);
          continue;
        }
        const k = p.life / p.maxLife;
        const additive = p.kind === 'fire' || p.kind === 'ion' || p.kind === 'plasma' || p.kind === 'spark';
        ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over';
        ctx.globalAlpha = clamp(k * (p.kind === 'smoke' ? 0.75 : p.kind === 'vapor' ? 0.55 : 0.95));
        ctx.drawImage(sprites[p.kind], p.x - p.size, p.y - p.size, p.size * 2, p.size * 2);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      // Speed lines saat supersonik
      if ((phase === 'ascent' || phase === 'stage_sep' || phase === 'reentry') && tel.velocityKmS > 0.34 && !reducedMotion) {
        const a = smooth(0.34, 2.5, tel.velocityKmS) * 0.42;
        const flow = phase === 'reentry' ? -1 : 1;
        for (let i = 0; i < 18; i++) {
          const x = (i * 61.7) % w;
          const len = 14 + ((i * 13) % 26);
          const travel = (now * (0.35 + (i % 5) * 0.07) + i * 97) % (h + 60);
          const y = flow > 0 ? travel - 30 : h + 30 - travel;
          if (Math.abs(x - rocketX) < 24) continue;
          line(ctx, x, y, x + dirX * len, y + dirY * len, `rgba(186,230,253,${a})`, 1);
        }
      }

      // ---------------- BOOSTER & STAGE YANG TERLEPAS ----------------
      const sep = tel.stageSepAnimProgress;
      if (tel.stageSeparated && sep > 0 && sep < 1 && (phase === 'ascent' || phase === 'stage_sep')) {
        ctx.save();
        ctx.translate(rocketX, rocketY);
        ctx.rotate(rad);

        const rcsJet = (x: number, y: number, side: number) => {
          if (Math.sin(now * 0.03 + side * 2) < -0.2) return;
          poly(ctx, [x, y, x + side * 14, y - 4, x + side * 14, y + 4], 'rgba(226,232,240,0.6)');
          glow(ctx, x + side * 13, y, 7, '255,255,255', 0.6);
        };

        if (upperPart.hasStage2) {
          ctx.save();
          ctx.translate(-sep * 16, 8 + sep * 150);
          ctx.rotate(-sep * 0.5);
          ctx.fillStyle = metal(ctx, -8, 16, corePart.bodyColor);
          ctx.fillRect(-8, 0, 16, coreH);
          ctx.fillStyle = corePart.accentColor;
          ctx.fillRect(-8, 6, 16, 4);
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(-8, 0, 16, 3);
          rcsJet(-8, 7, -1);
          rcsJet(8, coreH - 7, 1);
          ctx.restore();
        }

        if (hasSideBoosters) {
          const bh = coreH * 0.8;
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(side * (13 + sep * 58), -bh + sep * 115);
            ctx.rotate(side * sep * 0.8);
            ctx.fillStyle = metal(ctx, -4, 8, boosterPart.bodyColor);
            ctx.fillRect(-4, 0, 8, bh);
            poly(ctx, [-4, 0, 0, -10, 4, 0], metal(ctx, -4, 8, boosterPart.accentColor));
            rcsJet(-side * 4, 8, -side);
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // Kilatan piroteknik pemisahan
      if (stageFlash > 0) {
        const k = stageFlash / 0.8;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, rocketX, rocketY, 30 + (1 - k) * 60, '254,240,138', k);
        ctx.strokeStyle = `rgba(254,249,195,${k})`;
        ctx.lineWidth = 2.5 * k;
        ctx.beginPath();
        ctx.arc(rocketX, rocketY, (1 - k) * 56, 0, TAU);
        ctx.stroke();
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU;
          const r0 = 8 + (1 - k) * 34;
          line(ctx, rocketX + Math.cos(a) * r0, rocketY + Math.sin(a) * r0,
            rocketX + Math.cos(a) * (r0 + 12 * k), rocketY + Math.sin(a) * (r0 + 12 * k), `rgba(251,191,36,${k})`, 1.4);
        }
        ctx.restore();
      }

      // ---------------- ROKET UTAMA ----------------
      ctx.save();
      ctx.translate(rocketX, rocketY);
      ctx.rotate(rad);

      if (thrusting) {
        const power = ignition ? clamp(1.2 - tel.countdownSec) : phase === 'orbiting' ? 1 - tel.orbitProgress * 3.4 : 1;
        const length = vacuum ? 58 : phase === 'landing_burn' ? 40 : nearSurface ? 26 : 66;
        drawPlume(0, 5.5, length, vacuum, now, power);
        if (sideAttached) {
          for (const side of [-13, 13]) {
            ctx.save();
            ctx.translate(side, 0);
            drawPlume(-2, 3, length * 0.68, false, now + side * 9, power);
            ctx.restore();
          }
        }
      }

      // Nosel mesin (bel lebih panjang untuk mesin vakum)
      const bell = vacuum ? 7.5 : 6.5;
      poly(ctx, [-bell, 1, bell, 1, 3.5, -9, -3.5, -9], metal(ctx, -bell, bell * 2, enginePart.bodyColor));
      line(ctx, -bell, 1, bell, 1, thrusting ? '#FDE68A' : enginePart.accentColor, 1.4);
      let y = -9;

      if (showCore) {
        if (sideAttached) {
          const bh = coreH * 0.8;
          for (const side of [-13, 13]) {
            ctx.fillStyle = metal(ctx, side - 4, 8, boosterPart.bodyColor);
            ctx.fillRect(side - 4, y - bh, 8, bh);
            poly(ctx, [side - 4, y - bh, side, y - bh - 10, side + 4, y - bh], metal(ctx, side - 4, 8, boosterPart.accentColor));
            poly(ctx, [side - 2.5, y, side + 2.5, y, side + 4, y + 7, side - 4, y + 7], '#334155');
            line(ctx, side < 0 ? side + 4 : 8, y - bh * 0.7, side < 0 ? -8 : side - 4, y - bh * 0.7, '#64748B', 1.5);
          }
        }

        ctx.fillStyle = metal(ctx, -8, 16, corePart.bodyColor);
        ctx.fillRect(-8, y - coreH, 16, coreH);
        ctx.fillStyle = metal(ctx, -8, 16, corePart.accentColor);
        ctx.fillRect(-8, y - coreH + 6, 16, 4);
        ctx.fillRect(-8, y - 10, 16, 4);
        line(ctx, -8, y - coreH * 0.5, 8, y - coreH * 0.5, 'rgba(15,23,42,0.35)', 0.7);

        if (recovery) {
          // Grid fin titanium
          for (const side of [-1, 1]) {
            const x0 = side < 0 ? -15 : 8;
            ctx.fillStyle = metal(ctx, x0, 7, '#94A3B8');
            ctx.fillRect(x0, y - coreH + 3, 7, 6);
            line(ctx, x0 + 2.3, y - coreH + 3, x0 + 2.3, y - coreH + 9, '#1E293B', 0.7);
            line(ctx, x0 + 4.6, y - coreH + 3, x0 + 4.6, y - coreH + 9, '#1E293B', 0.7);
            line(ctx, x0, y - coreH + 6, x0 + 7, y - coreH + 6, '#1E293B', 0.7);
          }
        } else if (!sideAttached) {
          for (const side of [-1, 1]) {
            poly(ctx, [side * 8, y, side * 15, y + 4, side * 8, y - 15], mixHex(boosterPart.accentColor, '#020617', side > 0 ? 0.4 : 0.1));
          }
        }
        y -= coreH;
      }

      if (upperPart.hasStage2 && !recovery) {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-8, y - 2, 16, 2);
        ctx.fillStyle = metal(ctx, -7, 14, upperPart.bodyColor);
        ctx.fillRect(-7, y - 26, 14, 24);
        ctx.fillStyle = metal(ctx, -7, 14, upperPart.accentColor);
        ctx.fillRect(-7, y - 22, 14, 3);
        y -= 26;
      }

      const carriesSat = nosePart.payloadKind === 'satellite' || nosePart.payloadKind === 'lander';

      if (recovery && nosePart.payloadKind === 'satellite') {
        ctx.fillStyle = metal(ctx, -8, 16, '#334155');
        ctx.fillRect(-8, y - 9, 16, 9);
        ctx.fillStyle = '#34D399';
        ctx.fillRect(-8, y - 9, 16, 1.5);
      } else {
        const noseH = nosePart.payloadKind === 'none' ? 20 : 24;
        const open =
          carriesSat && (phase === 'deploying' || (tel.satelliteDeployed && !recovery))
            ? smooth(0, 0.45, tel.deployAnimProgress)
            : 0;

        if (open > 0) {
          ctx.fillStyle = '#334155';
          ctx.fillRect(-4, y - 4, 8, 4);
        }

        for (const half of [-1, 1]) {
          ctx.save();
          ctx.translate(half * (7.5 + open * 7), y - open * 3);
          ctx.rotate(half * open * 0.95);
          ctx.fillStyle = metal(ctx, half < 0 ? 0 : -7.5, 7.5, nosePart.bodyColor);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -noseH * 0.4);
          ctx.quadraticCurveTo(-half * 1.5, -noseH * 0.85, -half * 7.5, -noseH);
          ctx.lineTo(-half * 7.5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        if (open < 0.05) {
          if (nosePart.payloadKind === 'crew' || nosePart.payloadKind === 'lander') {
            circle(ctx, 0, y - noseH * 0.42, 3.4, '#0F172A');
            circle(ctx, -0.8, y - noseH * 0.42 - 0.8, 1.8, '#67E8F9');
          }
          ctx.fillStyle = nosePart.accentColor;
          ctx.fillRect(-7.5, y - 4, 15, 2.5);
        }
        y -= noseH;

        // Satelit keluar dari fairing, panel surya terbentang
        if (carriesSat && phase === 'deploying' && tel.deployAnimProgress > 0.2) {
          const eject = smooth(0.2, 1, tel.deployAnimProgress);
          drawSatellite(0, y + 16 - eject * 40, 0, smooth(0.45, 0.95, tel.deployAnimProgress), 1, now);
        }
      }

      // Parasut untuk roket eksperimen kecil
      if (tel.usesParachuteOnly && tel.parachuteDeployed) {
        const sway = Math.sin(now * 0.003) * 3;
        for (const x of [-20, -7, 7, 20]) line(ctx, 0, y, x + sway, y - 24, '#CBD5E1', 0.7);
        ctx.fillStyle = metal(ctx, -22 + sway, 44, '#FB7185');
        ctx.beginPath();
        ctx.ellipse(sway, y - 24, 22, 17, 0, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        line(ctx, sway - 8, y - 39, sway - 11, y - 24, '#FFF1F2', 1.2);
        line(ctx, sway + 8, y - 39, sway + 11, y - 24, '#FFF1F2', 1.2);
      }

      // Kaki pendarat teleskopik
      if (!tel.usesParachuteOnly && tel.landingLegsProgress > 0.01) {
        const k = smooth(0, 1, tel.landingLegsProgress);
        for (const side of [-1, 1]) {
          const hx = side * 8;
          const fx = side * lerp(9, 21, k);
          const fy = lerp(-30, 4, k);
          const mx = lerp(hx, fx, 0.55);
          const my = lerp(-16, fy, 0.55);
          line(ctx, hx, -16, mx, my, '#475569', 3.6);
          line(ctx, mx, my, fx, fy, '#E2E8F0', 2);
          line(ctx, side * 7, -6, mx, my, '#34D399', 1.2);
          line(ctx, fx - 3, fy, fx + 3, fy, '#F8FAFC', 2);
        }
      }

      // Selubung plasma reentry di bagian bawah roket
      if (plasmaPower > 0) {
        ctx.globalCompositeOperation = 'lighter';
        const pulse = 1 + Math.sin(now * 0.03) * 0.08;
        glow(ctx, 0, 2, 34 * pulse, '249,115,22', 0.75 * plasmaPower);
        for (const [r, color, width] of [[21, '253,186,116', 3], [27, '234,88,12', 2]] as Array<[number, string, number]>) {
          ctx.strokeStyle = `rgba(${color},${0.85 * plasmaPower})`;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.arc(0, -13, r * pulse, 0.12 * Math.PI, 0.88 * Math.PI);
          ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();

      if (phase === 'deploying' && tel.deployAnimProgress > 0.7) {
        const sx = rocketX - y * Math.sin(rad) * 0.9;
        const sy = rocketY + y * Math.cos(rad) * 0.9;
        drawLaser(sx, sy, w * 0.5, h - 30, now, smooth(0.7, 1, tel.deployAnimProgress));
      }

      // ---------------- HUD ----------------
      const card = (x: number, cy: number, cw: number, ch: number) => {
        roundedPath(ctx, x, cy, cw, ch, 10);
        ctx.fillStyle = 'rgba(6,13,26,0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(34,211,238,0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
        line(ctx, x + 10, cy, x + 30, cy, '#22D3EE', 1.5);
      };
      const fit = (text: string, max: number) => {
        if (ctx.measureText(text).width <= max) return text;
        let out = text;
        while (out.length > 1 && ctx.measureText(`${out}…`).width > max) out = out.slice(0, -1);
        return `${out}…`;
      };
      const label: Record<FlightTelemetry['phase'], string> = {
        idle: 'PAD READY',
        countdown: `T-${Math.ceil(tel.countdownSec)}S`,
        ascent: 'ASCENT',
        stage_sep: 'STAGE SEP',
        orbiting: 'ORBIT PASS',
        deploying: 'DEPLOYING',
        reentry: 'REENTRY',
        landing_burn: 'LANDING BURN',
        landed: 'LANDED',
      };
      const dot = phase === 'idle' || phase === 'landed' ? '#34D399' : inOrbit ? '#22D3EE' : '#FBBF24';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      card(10, 10, 122, 70);
      glow(ctx, 21, 22, 8, phase === 'idle' || phase === 'landed' ? '52,211,153' : '251,191,36', 0.6);
      circle(ctx, 21, 22, 2.8, dot);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(label[phase], 29, 25);
      ctx.fillStyle = '#67E8F9';
      ctx.font = 'bold 14px monospace';
      ctx.fillText(fit(formatAltitude(alt), 102), 20, 43);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '9px monospace';
      ctx.fillText(`VEL ${tel.velocityKmS.toFixed(1)} km/s`, 20, 57);
      ctx.fillText('FUEL', 20, 71);
      const fuel = clamp(tel.fuelPct / 100);
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i < Math.ceil(fuel * 12) ? (fuel > 0.25 ? '#34D399' : '#FBBF24') : 'rgba(51,65,85,0.8)';
        ctx.fillRect(48 + i * 6.2, 65, 4.6, 6);
      }

      const bw = 122;
      const bx = w - bw - 10;
      card(bx, 10, bw, 48);
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('TARGET KONTRAK', bx + 9, 23);
      ctx.fillStyle = '#22D3EE';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(formatAltitude(tel.targetAltitudeKm), bx + 9, 37);
      ctx.fillStyle = '#FBBF24';
      ctx.font = '8px monospace';
      ctx.fillText(fit(destinationRef.current, bw - 18), bx + 9, 50);

      // Banner pemisahan stage diletakkan di bawah agar tidak menutupi kartu HUD
      if (stageFlash > 0) {
        const text = upperPart.hasStage2 ? 'STAGE 1 SEP • STAGE 2 IGNITION' : 'BOOSTER SEPARATION';
        card(w / 2 - 92, h - 34, 184, 24);
        ctx.fillStyle = '#FBBF24';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(text, w / 2, h - 19);
        ctx.textAlign = 'left';
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#030712]">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

