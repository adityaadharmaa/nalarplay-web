
'use client';

import React, { useEffect, useRef } from 'react';
import { getPartById } from './constants';
import type { RocketLoadout, RocketPartSlot } from './types';

interface HangarAssemblyCanvasProps {
  loadout: RocketLoadout;
  selectedSlot: RocketPartSlot;
  assemblyPulseId: number;
  lastAssembledSlot: RocketPartSlot | null;
}

interface WeldSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface SlotBox {
  top: number;
  bottom: number;
  half: number;
  seam: number;
}

/** Linimasa animasi perakitan (detik). */
const LOWER_END = 0.95;
const SLIDE_END = 1.4;
const LASER_END = 1.85;
const WELD_END = 2.9;
const COOL_END = 4.8;

const TAU = Math.PI * 2;
const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t);
const ease = (t: number) => {
  const k = clamp(t);
  return k * k * (3 - 2 * k);
};
/** Pegas teredam: sedikit melewati target lalu menetap. */
const spring = (t: number) => {
  const k = clamp(t);
  return 1 - Math.exp(-6 * k) * Math.cos(9 * k) * (1 - k);
};

function shade(hex: string, target: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(c + (target - c) * amount);
  return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

function metal(c: CanvasRenderingContext2D, x: number, width: number, base: string): CanvasGradient {
  const g = c.createLinearGradient(x, 0, x + width, 0);
  g.addColorStop(0, shade(base, 8, 0.65));
  g.addColorStop(0.3, shade(base, 255, 0.7));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, 8, 0.72));
  return g;
}

function line(c: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

function poly(c: CanvasRenderingContext2D, pts: number[], fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string | CanvasGradient) {
  c.fillStyle = fill;
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fill();
}

function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number) {
  if (r <= 0 || alpha <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  dot(c, x, y, r, g);
}

export default function HangarAssemblyCanvas({
  loadout,
  selectedSlot,
  assemblyPulseId,
  lastAssembledSlot,
}: HangarAssemblyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadoutRef = useRef(loadout);
  const slotRef = useRef(selectedSlot);
  const animRef = useRef<{ t: number; slot: RocketPartSlot }>({ t: COOL_END, slot: selectedSlot });

  useEffect(() => {
    loadoutRef.current = loadout;
  }, [loadout]);

  useEffect(() => {
    slotRef.current = selectedSlot;
  }, [selectedSlot]);

  useEffect(() => {
    if (assemblyPulseId > 0) {
      animRef.current = { t: 0, slot: lastAssembledSlot ?? slotRef.current };
    }
  }, [assemblyPulseId, lastAssembledSlot]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();
    const sparks: WeldSpark[] = [];
    const dust = Array.from({ length: 46 }, (_, i) => ({
      x: ((i * 61.8) % 100) / 100,
      y: ((i * 37.3) % 100) / 100,
      r: 0.5 + (i % 4) * 0.3,
      speed: 0.006 + (i % 5) * 0.003,
      phase: i * 1.7,
    }));

    const render = (now: number) => {
      const dt = clamp((now - lastTime) / 1000, 0, 0.033);
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(220, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const anim = animRef.current;
      anim.t = Math.min(COOL_END, anim.t + dt);
      const t = anim.t;
      const busy = t < WELD_END;
      const focus = busy ? anim.slot : slotRef.current;

      const cur = loadoutRef.current;
      const parts = {
        nose: getPartById(cur.nose),
        upper: getPartById(cur.upper),
        core: getPartById(cur.core),
        engine: getPartById(cur.engine),
        booster: getPartById(cur.booster),
      };
      const twin = cur.booster === 'booster-twin' || cur.booster === 'booster-heavy-reusable';
      const hasUpper = Boolean(parts.upper.hasStage2);

      const cx = w * 0.5;
      const floorY = h - 34;
      const railY = 42;

      // Geometri tumpukan roket (dari bawah ke atas)
      const engineBottom = floorY - 6;
      const engineTop = engineBottom - 12;
      const coreH = cur.core === 'core-mini' ? 40 : cur.core === 'core-strato' ? 48 : 56;
      const coreTop = engineTop - coreH;
      const upperTop = hasUpper ? coreTop - 26 : coreTop;
      const noseH = parts.nose.payloadKind === 'none' ? 24 : 28;
      const noseTop = upperTop - noseH;
      const boxes: Record<RocketPartSlot, SlotBox> = {
        engine: { top: engineTop, bottom: engineBottom, half: 9, seam: engineTop },
        booster: { top: engineTop - coreH * 0.78 - 9, bottom: engineTop + 5, half: 21, seam: engineTop - 20 },
        core: { top: coreTop, bottom: engineTop, half: 11, seam: engineTop },
        upper: { top: hasUpper ? upperTop : coreTop - 8, bottom: coreTop, half: 10, seam: coreTop },
        nose: { top: noseTop, bottom: upperTop, half: 11, seam: upperTop },
      };

      const drawPart = (slot: RocketPartSlot) => {
        const p = parts[slot];
        if (slot === 'engine') {
          poly(ctx, [cx - 9, engineBottom, cx + 9, engineBottom, cx + 5, engineTop, cx - 5, engineTop],
            metal(ctx, cx - 9, 18, p.bodyColor));
          line(ctx, cx - 9, engineBottom, cx + 9, engineBottom, p.accentColor, 2);
        } else if (slot === 'core') {
          ctx.fillStyle = metal(ctx, cx - 11, 22, p.bodyColor);
          ctx.fillRect(cx - 11, coreTop, 22, coreH);
          ctx.fillStyle = metal(ctx, cx - 11, 22, p.accentColor);
          ctx.fillRect(cx - 11, coreTop + 7, 22, 4);
          ctx.fillRect(cx - 11, engineTop - 11, 22, 4);
          for (let y = coreTop + 20; y < engineTop - 14; y += 11) line(ctx, cx - 11, y, cx + 11, y, 'rgba(15,23,42,0.3)', 0.7);
        } else if (slot === 'booster') {
          for (const s of [-1, 1]) {
            if (twin) {
              const x = cx + s * 16 - 4.5;
              const top = engineTop - coreH * 0.78;
              ctx.fillStyle = metal(ctx, x, 9, p.bodyColor);
              ctx.fillRect(x, top, 9, coreH * 0.78);
              poly(ctx, [x, top, x + 4.5, top - 9, x + 9, top], metal(ctx, x, 9, p.accentColor));
              poly(ctx, [x + 2, engineTop, x + 7, engineTop, x + 9, engineTop + 5, x, engineTop + 5], '#334155');
              ctx.fillStyle = p.accentColor;
              ctx.fillRect(x, top + 8, 9, 2.5);
            } else {
              poly(ctx, [cx + s * 11, engineTop, cx + s * 21, engineTop + 5, cx + s * 11, engineTop - 17],
                shade(p.accentColor, 8, s > 0 ? 0.35 : 0));
            }
          }
        } else if (slot === 'upper') {
          if (!hasUpper) return;
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(cx - 11, coreTop - 3, 22, 3);
          ctx.fillStyle = metal(ctx, cx - 10, 20, p.bodyColor);
          ctx.fillRect(cx - 10, upperTop, 20, 23);
          ctx.fillStyle = metal(ctx, cx - 10, 20, p.accentColor);
          ctx.fillRect(cx - 10, upperTop + 5, 20, 3);
        } else {
          ctx.fillStyle = metal(ctx, cx - 11, 22, p.bodyColor);
          ctx.beginPath();
          ctx.moveTo(cx - 11, upperTop);
          ctx.quadraticCurveTo(cx - 10, upperTop - noseH * 0.75, cx, noseTop);
          ctx.quadraticCurveTo(cx + 10, upperTop - noseH * 0.75, cx + 11, upperTop);
          ctx.closePath();
          ctx.fill();
          if (p.payloadKind === 'crew' || p.payloadKind === 'lander') {
            dot(ctx, cx, upperTop - noseH * 0.42, 3.8, '#0F172A');
            dot(ctx, cx - 1, upperTop - noseH * 0.42 - 1, 2, '#67E8F9');
          }
          ctx.fillStyle = p.accentColor;
          ctx.fillRect(cx - 10.5, upperTop - 6, 21, 3);
        }
      };

      // Posisi komponen yang sedang dibawa derek: turun di samping, lalu bergeser masuk
      const moving = t < SLIDE_END && (anim.slot !== 'upper' || hasUpper);
      const box = boxes[anim.slot];
      const sideX = 46;
      const startDrop = Math.min(0, railY + 14 - box.top);
      const partDx = t < LOWER_END ? sideX : sideX * (1 - ease((t - LOWER_END) / (SLIDE_END - LOWER_END)));
      const partDy = t < LOWER_END ? startDrop * (1 - spring(t / LOWER_END)) : 0;
      const stackOrder: RocketPartSlot[] = ['engine', 'core', 'booster', 'upper', 'nose'];
      const drawStack = () => {
        for (const slot of stackOrder) if (!(moving && slot === anim.slot)) drawPart(slot);
      };

      // ---------------- INTERIOR HANGAR ----------------
      const bg = ctx.createLinearGradient(0, 0, 0, floorY);
      bg.addColorStop(0, '#030712');
      bg.addColorStop(1, '#0B1B30');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Panel dinding belakang & jendela ruang kontrol
      for (let x = (cx % 40) - 40; x < w; x += 40) {
        line(ctx, x, 0, x, floorY, 'rgba(56,189,248,0.07)');
        ctx.fillStyle = 'rgba(103,232,249,0.14)';
        ctx.fillRect(x + 8, 66, 24, 5);
      }
      for (let y = 80; y < floorY; y += 30) line(ctx, 0, y, w, y, 'rgba(56,189,248,0.05)');

      // Rangka baja atap
      line(ctx, 0, 8, w, 8, '#1E3A52', 2);
      line(ctx, 0, 28, w, 28, '#1E3A52', 2);
      for (let x = 0; x < w; x += 24) {
        line(ctx, x, 8, x + 12, 28, '#17304A');
        line(ctx, x + 12, 28, x + 24, 8, '#17304A');
      }

      // Lampu sorot volumetrik
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const [sx, tx, spread] of [[w * 0.14, cx - 36, 34], [cx, cx, 52], [w * 0.86, cx + 36, 34]]) {
        const flicker = 0.92 + Math.sin(now * 0.002 + sx) * 0.08;
        const g = ctx.createLinearGradient(0, 28, 0, floorY);
        g.addColorStop(0, `rgba(165,243,252,${0.2 * flicker})`);
        g.addColorStop(1, 'rgba(165,243,252,0.01)');
        poly(ctx, [sx - 5, 30, sx + 5, 30, tx + spread, floorY, tx - spread, floorY], g);
        glow(ctx, sx, 30, 11, '224,242,254', 0.9 * flicker);
      }
      ctx.restore();

      // Menara gantry baja
      for (const gx of [cx - 92, cx + 78]) {
        ctx.fillStyle = '#081120';
        ctx.fillRect(gx, 52, 14, floorY - 52);
        line(ctx, gx, 52, gx, floorY, '#3B5B78', 2);
        line(ctx, gx + 14, 52, gx + 14, floorY, '#2A4560', 2);
        for (let y = 52; y < floorY - 8; y += 16) {
          line(ctx, gx, y, gx + 14, y + 16, '#1F3A55');
          line(ctx, gx + 14, y, gx, y + 16, '#1F3A55');
          line(ctx, gx, y, gx + 14, y, '#2A4560');
        }
        dot(ctx, gx + 7, 49, 2, now % 1200 < 600 ? '#FBBF24' : '#78350F');
      }

      // ---------------- LANTAI REFLEKTIF ----------------
      const floor = ctx.createLinearGradient(0, floorY, 0, h);
      floor.addColorStop(0, '#132A44');
      floor.addColorStop(1, '#040A14');
      ctx.fillStyle = floor;
      ctx.fillRect(0, floorY, w, h - floorY);

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, floorY, w, h - floorY);
      ctx.clip();
      ctx.globalAlpha = 0.22;
      ctx.translate(0, floorY * 2);
      ctx.scale(1, -1);
      drawStack();
      ctx.restore();

      for (let i = -5; i <= 5; i++) line(ctx, cx + i * 26, floorY, cx + i * 62, h, 'rgba(34,211,238,0.09)');
      glow(ctx, cx, floorY + 4, 70, '34,211,238', 0.16);
      line(ctx, 0, floorY, w, floorY, 'rgba(34,211,238,0.6)');

      // Garis hazard menyala lembut
      const pulse = 0.55 + Math.sin(now * 0.003) * 0.2;
      for (let x = 0; x < w; x += 18) {
        poly(ctx, [x, h - 10, x + 9, h - 10, x + 3, h - 4, x - 6, h - 4], `rgba(251,191,36,${pulse})`);
      }
      line(ctx, 0, h - 11, w, h - 11, `rgba(251,191,36,${pulse * 0.35})`, 2);

      // Dudukan roket
      poly(ctx, [cx - 30, floorY + 3, cx - 22, engineBottom, cx + 22, engineBottom, cx + 30, floorY + 3], '#334155');
      line(ctx, cx - 22, engineBottom, cx + 22, engineBottom, '#94A3B8', 1.5);

      // ---------------- ROKET ----------------
      drawStack();

      // Hologram posisi kosong selama komponen masih dibawa
      if (moving) {
        ctx.setLineDash([3, 3]);
        ctx.lineDashOffset = -now * 0.02;
        ctx.strokeStyle = 'rgba(52,211,153,0.85)';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - box.half, box.top, box.half * 2, box.bottom - box.top);
        ctx.setLineDash([]);
      }

      // ---------------- BLUEPRINT HOLOGRAM ----------------
      const sel = boxes[slotRef.current];
      const selPart = parts[slotRef.current];
      const emptySlot = slotRef.current === 'upper' && !hasUpper;
      const flick = 0.85 + Math.sin(now * 0.009) * 0.1;
      const bx0 = cx - sel.half - 7;
      const bx1 = cx + sel.half + 7;
      const by0 = sel.top - 4;
      const by1 = sel.bottom + 4;

      ctx.save();
      ctx.globalAlpha = flick;
      ctx.fillStyle = 'rgba(34,211,238,0.07)';
      ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
      for (let x = bx0 + 7; x < bx1; x += 7) line(ctx, x, by0, x, by1, 'rgba(34,211,238,0.16)', 0.5);
      for (let y = by0 + 7; y < by1; y += 7) line(ctx, bx0, y, bx1, y, 'rgba(34,211,238,0.16)', 0.5);
      const scan = by0 + ((now * 0.03) % (by1 - by0));
      line(ctx, bx0, scan, bx1, scan, 'rgba(165,243,252,0.8)', 1);

      // Penanda target: siku sudut
      for (const [x, y, sx, sy] of [[bx0, by0, 1, 1], [bx1, by0, -1, 1], [bx0, by1, 1, -1], [bx1, by1, -1, -1]]) {
        line(ctx, x, y, x + sx * 7, y, '#22D3EE', 1.6);
        line(ctx, x, y, x, y + sy * 7, '#22D3EE', 1.6);
      }

      // Garis ukur tinggi (kiri) & lebar (bawah)
      const dimX = bx0 - 10;
      line(ctx, dimX, sel.top, dimX, sel.bottom, '#67E8F9', 0.8);
      line(ctx, dimX - 4, sel.top, bx0, sel.top, '#67E8F9', 0.8);
      line(ctx, dimX - 4, sel.bottom, bx0, sel.bottom, '#67E8F9', 0.8);
      line(ctx, cx - sel.half, by1 + 5, cx + sel.half, by1 + 5, '#67E8F9', 0.8);
      line(ctx, cx - sel.half, by1 + 2, cx - sel.half, by1 + 8, '#67E8F9', 0.8);
      line(ctx, cx + sel.half, by1 + 2, cx + sel.half, by1 + 8, '#67E8F9', 0.8);

      // Garis penunjuk ke kartu info
      const midY = (sel.top + sel.bottom) / 2;
      line(ctx, bx1, midY, cx + 46, midY, 'rgba(34,211,238,0.6)', 0.8);
      line(ctx, cx + 46, midY, cx + 56, 56, 'rgba(34,211,238,0.6)', 0.8);
      dot(ctx, bx1, midY, 2, '#22D3EE');
      ctx.restore();

      // ---------------- LENGAN ROBOTIK ----------------
      const work = boxes[anim.slot];
      const engaged = ease((t - LOWER_END) / 0.45) * (1 - ease((t - WELD_END) / 0.5));
      const jointY = lerp((sel.top + sel.bottom) / 2, work.seam, engaged);
      const lasering = t >= SLIDE_END && t < LASER_END;
      const welding = t >= LASER_END && t < WELD_END;

      for (const s of [-1, 1]) {
        const baseX = cx + s * 78;
        const baseY = clamp(jointY + 6 + s * 5, 70, floorY - 16);
        const sweep = welding ? Math.sin(now * 0.012 + s) * 0.5 + 0.5 : 0;
        const tipX = lerp(cx + s * 52, cx + s * (work.half + 10 - sweep * 6), engaged);
        const tipY = lerp(jointY - 14 + Math.sin(now * 0.002 + s) * 3, work.seam, engaged);

        // Inverse kinematics dua sendi
        const l1 = 36;
        const l2 = 34;
        const dx = tipX - baseX;
        const dy = tipY - baseY;
        const d = clamp(Math.hypot(dx, dy), 6, l1 + l2 - 0.5);
        const a = Math.atan2(dy, dx) + s * -Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
        const ex = baseX + Math.cos(a) * l1;
        const ey = baseY + Math.sin(a) * l1;

        line(ctx, baseX, baseY, ex, ey, '#64748B', 6);
        line(ctx, baseX, baseY, ex, ey, '#FBBF24', 3);
        line(ctx, ex, ey, tipX, tipY, '#475569', 4.5);
        line(ctx, ex, ey, tipX, tipY, '#E2E8F0', 2);
        for (const [jx, jy, r] of [[baseX, baseY, 4.5], [ex, ey, 3.8], [tipX, tipY, 3]]) {
          dot(ctx, jx, jy, r, '#0F172A');
          dot(ctx, jx, jy, r * 0.5, '#22D3EE');
        }

        if (lasering) {
          const aimY = work.seam + Math.sin(now * 0.02 + s) * 7;
          const color = s < 0 ? '52,211,153' : '34,211,238';
          line(ctx, tipX, tipY, cx + s * work.half, aimY, `rgba(${color},0.3)`, 4);
          line(ctx, tipX, tipY, cx + s * work.half, aimY, `rgba(${color},1)`, 1);
          glow(ctx, cx + s * work.half, aimY, 7, color, 0.9);
        }

        if (welding) {
          const wx = cx + s * work.half * (1 - sweep * 0.8);
          line(ctx, tipX, tipY, wx, work.seam, '#E0F2FE', 1.4);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          glow(ctx, wx, work.seam, 10 + Math.random() * 12, '186,230,253', 0.85);
          ctx.restore();
          for (let i = 0; i < 2 && sparks.length < 140; i++) {
            sparks.push({
              x: wx,
              y: work.seam,
              vx: s * (10 + Math.random() * 70) - 15 * Math.random(),
              vy: -70 * Math.random() + 10,
              life: 0.35 + Math.random() * 0.55,
              color: Math.random() > 0.35 ? '#FDE68A' : '#FB923C',
            });
          }
        }
      }

      // Sambungan logam panas yang mendingin
      if (t >= LASER_END && t < COOL_END) {
        const grown = ease((t - LASER_END) / (WELD_END - LASER_END));
        const cool = clamp((t - WELD_END) / (COOL_END - WELD_END));
        const g = Math.round(lerp(236, 60, cool));
        const b = Math.round(lerp(170, 40, cool));
        const half = work.half * grown;
        glow(ctx, cx, work.seam, work.half + 10, `255,${g},${b}`, 0.45 * (1 - cool));
        line(ctx, cx - half, work.seam, cx + half, work.seam, `rgba(255,${g},${b},${1 - cool * cool})`, 2.4);
      }

      // ---------------- DEREK JEMBATAN ----------------
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(8, railY - 4, w - 16, 7);
      for (let x = 14; x < w - 20; x += 16) {
        poly(ctx, [x, railY - 3, x + 6, railY - 3, x + 2, railY + 2, x - 4, railY + 2], 'rgba(251,191,36,0.75)');
      }
      const idleX = cx - 52 + Math.sin(now * 0.0007) * 10;
      const carryX = cx + partDx;
      const trolleyX = t < SLIDE_END ? carryX : lerp(cx, idleX, ease((t - SLIDE_END) / 1));
      const hookIdle = railY + 14;
      const holdY = anim.slot === 'upper' && !hasUpper ? hookIdle : box.top + partDy - 5;
      const hookY = t < SLIDE_END ? holdY : lerp(holdY, hookIdle, ease((t - SLIDE_END) / 0.6));

      ctx.fillStyle = metal(ctx, trolleyX - 16, 32, '#38BDF8');
      ctx.fillRect(trolleyX - 16, railY - 7, 32, 13);
      line(ctx, trolleyX - 6, railY + 6, trolleyX - 6, hookY - 5, '#94A3B8', 1);
      line(ctx, trolleyX + 6, railY + 6, trolleyX + 6, hookY - 5, '#94A3B8', 1);
      ctx.fillStyle = '#FBBF24';
      ctx.fillRect(trolleyX - 9, hookY - 5, 18, 5);

      if (moving) {
        ctx.save();
        ctx.translate(partDx, partDy);
        const spread = box.half;
        line(ctx, cx, box.top - 5, cx - spread, (box.top + box.bottom) / 2, 'rgba(203,213,225,0.6)', 0.8);
        line(ctx, cx, box.top - 5, cx + spread, (box.top + box.bottom) / 2, 'rgba(203,213,225,0.6)', 0.8);
        drawPart(anim.slot);
        ctx.restore();
      }

      // ---------------- TEKNISI ----------------
      const technician = (x: number, suit: string, face: number, signaling: boolean) => {
        const y = floorY + 8;
        const breathe = Math.sin(now * 0.003 + x) * 0.6;
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.beginPath();
        ctx.ellipse(x, y + 1, 9, 2.5, 0, 0, TAU);
        ctx.fill();
        line(ctx, x - 1, y - 10, x - 4, y, '#CBD5E1', 2.8);
        line(ctx, x + 1, y - 10, x + 4, y, '#CBD5E1', 2.8);
        ctx.fillStyle = metal(ctx, x - 4.5, 9, suit);
        ctx.fillRect(x - 4.5, y - 22 + breathe, 9, 13);
        line(ctx, x - 4.5, y - 14 + breathe, x + 4.5, y - 14 + breathe, '#F8FAFC', 1.2);
        dot(ctx, x, y - 27 + breathe, 5, '#F1F5F9');
        ctx.fillStyle = '#0EA5E9';
        ctx.fillRect(face > 0 ? x : x - 5, y - 29 + breathe, 5, 3.4);

        if (signaling) {
          const swing = Math.sin(now * (busy ? 0.009 : 0.003)) * 0.5;
          const hx = x + face * (9 + swing * 3);
          const hy = y - 29 - swing * 8;
          line(ctx, x + face * 3, y - 19, hx, hy, suit, 2.6);
          line(ctx, hx, hy, hx + face * 4, hy - 9, welding ? '#FBBF24' : '#34D399', 2);
          glow(ctx, hx + face * 4, hy - 9, 8, welding ? '251,191,36' : '52,211,153', 0.85);
        } else {
          const tx = x + face * 13;
          const ty = y - 17 + breathe;
          line(ctx, x + face * 3, y - 19, tx - face * 3, ty + 2, suit, 2.6);
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(tx - 5, ty, 10, 3);
          poly(ctx, [tx - 3, ty, tx + 3, ty, tx + 10, ty - 16, tx - 10, ty - 16], 'rgba(34,211,238,0.14)');
          ctx.strokeStyle = 'rgba(103,232,249,0.85)';
          ctx.lineWidth = 0.8;
          ctx.strokeRect(tx - 9, ty - 16, 18, 11);
          for (let i = 0; i < 3; i++) {
            const bar = 4 + Math.abs(Math.sin(now * 0.002 + i * 2)) * 10;
            line(ctx, tx - 7, ty - 13 + i * 3, tx - 7 + bar, ty - 13 + i * 3, '#A7F3D0', 0.9);
          }
        }
      };
      technician(Math.max(22, cx - 122), '#F97316', 1, false);
      technician(Math.min(w - 22, cx + 122), '#0EA5E9', -1, true);

      // ---------------- PERCIKAN ----------------
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.life -= dt;
        sp.vy += 220 * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        if (sp.y > floorY) {
          sp.y = floorY;
          sp.vy *= -0.35;
          sp.vx *= 0.7;
        }
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = clamp(sp.life * 2.2);
        line(ctx, sp.x, sp.y, sp.x - sp.vx * 0.035, sp.y - sp.vy * 0.035, sp.color, 1.3);
      }
      ctx.restore();

      // Debu bercahaya di udara
      for (const d of dust) {
        d.y = (d.y + d.speed * dt) % 1;
        const x = d.x * w + Math.sin(now * 0.0006 + d.phase) * 7;
        const alpha = 0.12 + 0.3 * Math.abs(Math.sin(now * 0.0011 + d.phase));
        dot(ctx, x, 30 + d.y * (floorY - 30), d.r, `rgba(186,230,253,${alpha})`);
      }

      // ---------------- HUD ----------------
      const card = (x: number, cw: number) => {
        ctx.fillStyle = 'rgba(6,13,26,0.85)';
        ctx.fillRect(x, 4, cw, 30);
        ctx.strokeStyle = 'rgba(34,211,238,0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, 4.5, cw - 1, 29);
        line(ctx, x, 4.5, x + 18, 4.5, '#22D3EE', 2);
      };
      const fit = (text: string, max: number) => {
        if (ctx.measureText(text).width <= max) return text;
        let out = text;
        while (out.length > 1 && ctx.measureText(`${out}…`).width > max) out = out.slice(0, -1);
        return `${out}…`;
      };
      const status =
        t < SLIDE_END
          ? 'DEREK AKTIF'
          : lasering
            ? 'KALIBRASI LASER'
            : welding
              ? 'PENGELASAN'
              : t < COOL_END
                ? 'PENDINGINAN'
                : 'SIAGA';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';

      card(8, 112);
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('VAB · BAY 01', 15, 16);
      ctx.fillStyle = t < COOL_END ? '#FBBF24' : '#34D399';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(status, 15, 28);

      const infoW = Math.min(150, w - 136);
      const infoX = w - infoW - 8;
      card(infoX, infoW);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(fit(emptySlot ? 'Tanpa Stage-2' : selPart.name, infoW - 14), infoX + 7, 16);
      ctx.fillStyle = '#67E8F9';
      ctx.font = '8px monospace';
      const thrust = selPart.thrustKn > 0 ? ` · ${selPart.thrustKn} kN` : '';
      ctx.fillText(emptySlot ? 'SLOT KOSONG' : `${selPart.massTon} t${thrust}`, infoX + 7, 28);

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-60 w-full overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#030712]">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}

