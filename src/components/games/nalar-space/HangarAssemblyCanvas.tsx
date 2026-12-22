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

export default function HangarAssemblyCanvas({
  loadout,
  selectedSlot,
  assemblyPulseId,
  lastAssembledSlot,
}: HangarAssemblyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadoutRef = useRef(loadout);
  const slotRef = useRef(selectedSlot);
  const animStateRef = useRef({
    dropOffset: 0,
    weldTimer: 0,
    targetSlot: selectedSlot as RocketPartSlot,
  });

  useEffect(() => {
    loadoutRef.current = loadout;
  }, [loadout]);

  useEffect(() => {
    slotRef.current = selectedSlot;
    animStateRef.current.targetSlot = selectedSlot;
  }, [selectedSlot]);

  useEffect(() => {
    if (assemblyPulseId > 0) {
      animStateRef.current.dropOffset = -42;
      animStateRef.current.weldTimer = 1.35;
      if (lastAssembledSlot) {
        animStateRef.current.targetSlot = lastAssembledSlot;
      }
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

    const render = (now: number) => {
      const dt = Math.min(0.033, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(190, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      // Smooth spring recovery for part installation drop
      animStateRef.current.dropOffset *= Math.pow(0.04, dt);
      if (Math.abs(animStateRef.current.dropOffset) < 0.2) {
        animStateRef.current.dropOffset = 0;
      }
      if (animStateRef.current.weldTimer > 0) {
        animStateRef.current.weldTimer = Math.max(0, animStateRef.current.weldTimer - dt);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Hangar interior background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#06181D');
      bgGrad.addColorStop(0.75, '#092229');
      bgGrad.addColorStop(1, '#051215');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Hangar structural wall ribs & floodlight beams
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 36) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h - 24);
        ctx.stroke();
      }

      // Overhead Bridge Crane Rail
      const craneY = 18;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(12, craneY, w - 24, 6);
      ctx.fillStyle = '#F59E0B';
      for (let hx = 16; hx < w - 24; hx += 18) {
        ctx.fillRect(hx, craneY + 1, 8, 4);
      }

      // Moving Overhead Crane Trolley
      const trolleyX =
        w * 0.5 +
        (animStateRef.current.weldTimer > 0
          ? 0
          : Math.sin(now * 0.0012) * 34);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(trolleyX - 14, craneY - 3, 28, 11);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(trolleyX, craneY + 8);
      ctx.lineTo(trolleyX, craneY + 24 + animStateRef.current.dropOffset * 0.3);
      ctx.stroke();

      // Hangar Floor & Hazard Stripes
      const floorY = h - 24;
      ctx.fillStyle = '#0F2930';
      ctx.fillRect(0, floorY, w, 24);
      ctx.fillStyle = '#FBBF24';
      for (let sx = 0; sx < w; sx += 22) {
        ctx.beginPath();
        ctx.moveTo(sx, floorY);
        ctx.lineTo(sx + 10, floorY);
        ctx.lineTo(sx + 4, floorY + 5);
        ctx.lineTo(sx - 6, floorY + 5);
        ctx.closePath();
        ctx.fill();
      }

      // Left & Right Steel Gantry Towers
      const centerX = w * 0.5;
      const leftGantryX = centerX - 78;
      const rightGantryX = centerX + 64;
      ctx.strokeStyle = '#1E5964';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(leftGantryX, 34, 14, floorY - 34);
      ctx.strokeRect(rightGantryX, 34, 14, floorY - 34);
      for (let gy = 48; gy < floorY; gy += 16) {
        ctx.beginPath();
        ctx.moveTo(leftGantryX, gy);
        ctx.lineTo(leftGantryX + 14, gy - 10);
        ctx.moveTo(rightGantryX, gy);
        ctx.lineTo(rightGantryX + 14, gy - 10);
        ctx.stroke();
      }

      // Draw Rocket inside Hangar
      const cur = loadoutRef.current;
      const nosePart = getPartById(cur.nose);
      const upperPart = getPartById(cur.upper);
      const corePart = getPartById(cur.core);
      const enginePart = getPartById(cur.engine);
      const boosterPart = getPartById(cur.booster);

      const activeSlot = animStateRef.current.targetSlot;
      const dropY = animStateRef.current.dropOffset;

      let cursorY = floorY - 8;
      const slotCenterY: Record<RocketPartSlot, number> = {
        engine: cursorY - 6,
        booster: cursorY - 22,
        core: cursorY - 34,
        upper: cursorY - 64,
        nose: cursorY - 86,
      };

      // Engine
      const engOffset = activeSlot === 'engine' ? dropY : 0;
      ctx.fillStyle = enginePart.bodyColor;
      ctx.beginPath();
      ctx.moveTo(centerX - 8, cursorY + engOffset);
      ctx.lineTo(centerX + 8, cursorY + engOffset);
      ctx.lineTo(centerX + 5, cursorY - 12 + engOffset);
      ctx.lineTo(centerX - 5, cursorY - 12 + engOffset);
      ctx.closePath();
      ctx.fill();
      slotCenterY.engine = cursorY - 6;
      cursorY -= 12;

      // Core Tank
      const coreH = cur.core === 'core-mini' ? 40 : cur.core === 'core-strato' ? 48 : 56;
      const coreOffset = activeSlot === 'core' ? dropY : 0;
      ctx.fillStyle = corePart.bodyColor;
      ctx.fillRect(centerX - 11, cursorY - coreH + coreOffset, 22, coreH);
      ctx.fillStyle = corePart.accentColor;
      ctx.fillRect(centerX - 11, cursorY - coreH + 7 + coreOffset, 22, 4);
      ctx.fillRect(centerX - 11, cursorY - 11 + coreOffset, 22, 4);
      slotCenterY.core = cursorY - coreH * 0.5;

      // Fins & Side Boosters
      const bstOffset = activeSlot === 'booster' ? dropY : 0;
      ctx.fillStyle = boosterPart.accentColor;
      ctx.beginPath();
      ctx.moveTo(centerX - 11, cursorY + bstOffset);
      ctx.lineTo(centerX - 20, cursorY + 4 + bstOffset);
      ctx.lineTo(centerX - 11, cursorY - 16 + bstOffset);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(centerX + 11, cursorY + bstOffset);
      ctx.lineTo(centerX + 20, cursorY + 4 + bstOffset);
      ctx.lineTo(centerX + 11, cursorY - 16 + bstOffset);
      ctx.closePath();
      ctx.fill();

      if (cur.booster === 'booster-twin' || cur.booster === 'booster-heavy-reusable') {
        const bstH = coreH * 0.78;
        for (const side of [-16, 16]) {
          ctx.fillStyle = boosterPart.bodyColor;
          ctx.fillRect(centerX + side - 4, cursorY - bstH + bstOffset, 8, bstH);
          ctx.fillStyle = boosterPart.accentColor;
          ctx.beginPath();
          ctx.moveTo(centerX + side - 4, cursorY - bstH + bstOffset);
          ctx.lineTo(centerX + side, cursorY - bstH - 9 + bstOffset);
          ctx.lineTo(centerX + side + 4, cursorY - bstH + bstOffset);
          ctx.closePath();
          ctx.fill();
        }
      }
      slotCenterY.booster = cursorY - 18;
      cursorY -= coreH;

      // Upper Stage
      if (upperPart.hasStage2) {
        const upH = 26;
        const upOffset = activeSlot === 'upper' ? dropY : 0;
        ctx.fillStyle = upperPart.bodyColor;
        ctx.fillRect(centerX - 9.5, cursorY - upH + upOffset, 19, upH);
        ctx.fillStyle = upperPart.accentColor;
        ctx.fillRect(centerX - 9.5, cursorY - upH + 5 + upOffset, 19, 3);
        slotCenterY.upper = cursorY - upH * 0.5;
        cursorY -= upH;
      } else {
        slotCenterY.upper = cursorY;
      }

      // Nose Cone / Capsule
      const noseH = nosePart.payloadKind === 'none' ? 24 : 28;
      const noseOffset = activeSlot === 'nose' ? dropY : 0;
      ctx.fillStyle = nosePart.bodyColor;
      ctx.beginPath();
      ctx.moveTo(centerX - 11, cursorY + noseOffset);
      ctx.lineTo(centerX + 11, cursorY + noseOffset);
      ctx.quadraticCurveTo(
        centerX + 9,
        cursorY - noseH * 0.65 + noseOffset,
        centerX,
        cursorY - noseH + noseOffset
      );
      ctx.quadraticCurveTo(
        centerX - 9,
        cursorY - noseH * 0.65 + noseOffset,
        centerX - 11,
        cursorY + noseOffset
      );
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = nosePart.accentColor;
      if (nosePart.payloadKind === 'crew' || nosePart.payloadKind === 'lander') {
        ctx.beginPath();
        ctx.arc(centerX, cursorY - noseH * 0.45 + noseOffset, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(centerX - 8, cursorY - 8 + noseOffset, 16, 3.5);
      }
      slotCenterY.nose = cursorY - noseH * 0.5;

      // Highlight ring around selected slot
      const focusY = slotCenterY[slotRef.current] ?? centerX;
      ctx.strokeStyle = 'rgba(100, 247, 184, 0.55)';
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(centerX - 26, focusY - 12, 52, 24);
      ctx.setLineDash([]);

      // Articulated Robotic Assembly Arms (Left & Right Gantries)
      const targetArmY = slotCenterY[activeSlot] ?? floorY - 50;
      const isWelding =
        animStateRef.current.weldTimer > 0 || Math.sin(now * 0.0025) > 0.72;

      const drawRoboticArm = (baseX: number, baseY: number, tipX: number, tipY: number) => {
        const elbowX = (baseX + tipX) * 0.5 + (baseX < tipX ? -12 : 12);
        const elbowY = (baseY + tipY) * 0.5 - 12 + Math.sin(now * 0.005) * 2;
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(baseX, baseY);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();

        // Joint circles
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(baseX, baseY, 4, 0, Math.PI * 2);
        ctx.arc(elbowX, elbowY, 3.5, 0, Math.PI * 2);
        ctx.fill();

        // Welder torch tip
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.arc(tipX, tipY, 2.5, 0, Math.PI * 2);
        ctx.fill();

        if (isWelding && Math.random() > 0.35) {
          for (let s = 0; s < 2; s++) {
            sparks.push({
              x: tipX,
              y: tipY,
              vx: (Math.random() - 0.5) * 75,
              vy: -15 - Math.random() * 45,
              life: 0.35 + Math.random() * 0.25,
              color: Math.random() > 0.4 ? '#FDE047' : '#38BDF8',
            });
          }
        }
      };

      const leftBaseY = Math.max(48, Math.min(floorY - 24, targetArmY - 6));
      const rightBaseY = Math.max(48, Math.min(floorY - 24, targetArmY + 4));
      drawRoboticArm(leftGantryX + 14, leftBaseY, centerX - 13, targetArmY);
      drawRoboticArm(rightGantryX, rightBaseY, centerX + 13, targetArmY + 2);

      // Animated Human Space Engineers on Hangar Floor
      const drawEngineer = (x: number, y: number, suitColor: string, facingRight: boolean, wave: boolean) => {
        // Legs (walking stride)
        const stride = Math.sin(now * 0.008 + x) * 3;
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(x, y - 9);
        ctx.lineTo(x - stride, y);
        ctx.moveTo(x, y - 9);
        ctx.lineTo(x + stride, y);
        ctx.stroke();

        // Torso
        ctx.fillStyle = suitColor;
        ctx.fillRect(x - 3.5, y - 19, 7, 10);

        // Arm holding tablet / pointing up
        ctx.strokeStyle = suitColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y - 17);
        if (wave) {
          ctx.lineTo(x + (facingRight ? 7 : -7), y - 24 + Math.sin(now * 0.01) * 2);
        } else {
          ctx.lineTo(x + (facingRight ? 6 : -6), y - 14);
        }
        ctx.stroke();

        // Helmet & Visor
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(x, y - 23, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(facingRight ? x : x - 3.5, y - 24.5, 3.5, 2.2);
      };

      const eng1X = 36 + Math.sin(now * 0.0011) * 18;
      const eng2X = w - 42 + Math.cos(now * 0.0009) * 16;
      drawEngineer(eng1X, floorY, '#F97316', true, true);
      drawEngineer(eng2X, floorY, '#38BDF8', false, false);

      // Update & draw welding sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 160 * dt; // gravity
        sp.life -= dt;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.max(0, sp.life * 2);
        ctx.fillRect(sp.x, sp.y, 2, 2);
      }
      ctx.globalAlpha = 1;

      // HUD Label
      ctx.fillStyle = 'rgba(5, 20, 23, 0.8)';
      ctx.fillRect(8, 28, 126, 18);
      ctx.fillStyle = '#64F7B8';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('VAB ROBOTIC ASSEMBLY', 14, 40);

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-[#1B525C] bg-[#041012]">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
