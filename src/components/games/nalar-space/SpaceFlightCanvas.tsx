'use client';

import React, { useEffect, useRef } from 'react';
import { getPartById, formatAltitude } from './constants';
import type { FlightTelemetry, RocketLoadout } from './types';

interface SpaceFlightCanvasProps {
  loadout: RocketLoadout;
  telemetry: FlightTelemetry;
  destinationName: string;
  satellitesInOrbit: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  kind: 'smoke' | 'flame' | 'spark';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function mixHex(hex1: string, hex2: string, t: number): string {
  const c1 = parseInt(hex1.replace('#', ''), 16);
  const c2 = parseInt(hex2.replace('#', ''), 16);
  const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t));
  const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t));
  const b = Math.round(lerp(c1 & 255, c2 & 255, t));
  return `rgb(${r},${g},${b})`;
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
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const particles: Particle[] = [];
    const stars = Array.from({ length: 65 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 137) % 100) / 100,
      r: (i % 3 === 0 ? 1.8 : 1.1),
      phase: i * 0.7,
    }));

    const clouds = [
      { x: 0.14, y: 0.28, w: 72, speed: 0.008 },
      { x: 0.56, y: 0.19, w: 94, speed: 0.005 },
      { x: 0.82, y: 0.34, w: 66, speed: 0.011 },
      { x: 0.32, y: 0.44, w: 80, speed: 0.007 },
    ];

    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const tel = telemetryRef.current;
      const curLoadout = loadoutRef.current;
      const nosePart = getPartById(curLoadout.nose);
      const upperPart = getPartById(curLoadout.upper);
      const corePart = getPartById(curLoadout.core);
      const enginePart = getPartById(curLoadout.engine);
      const boosterPart = getPartById(curLoadout.booster);

      // Altitude visual mapping:
      // 0..15km -> Troposphere (sky blue + clouds)
      // 15..100km -> Stratosphere -> Space transition
      // >100km -> Deep Space
      const alt = tel.altitudeKm;
      const spaceFactor =
        alt <= 15
          ? (alt / 15) * 0.35
          : alt <= 100
            ? 0.35 + ((alt - 15) / 85) * 0.65
            : 1;

      const topSky = mixHex('#0D3B66', '#030812', spaceFactor);
      const midSky = mixHex('#2B7BBA', '#061324', spaceFactor);
      const botSky = mixHex('#7CC6FE', '#081D31', spaceFactor);

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, topSky);
      skyGrad.addColorStop(0.58, midSky);
      skyGrad.addColorStop(1, botSky);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle blueprint grid overlay (signature tactical aesthetic)
      ctx.strokeStyle = `rgba(100, 247, 184, ${lerp(0.05, 0.09, spaceFactor)})`;
      ctx.lineWidth = 1;
      const gridStep = 28;
      for (let gx = 0; gx < w; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Twinkling stars (visible above clouds)
      const starAlpha = Math.max(0.08, spaceFactor);
      for (const st of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(now * 0.003 + st.phase);
        ctx.fillStyle = `rgba(226, 248, 255, ${starAlpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h * 0.85, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Celestial bodies in high altitude / deep space
      if (alt >= 80) {
        const moonProgress = Math.min(1, (alt - 80) / 380000);
        const moonR = lerp(16, 46, moonProgress);
        const moonX = w * 0.78;
        const moonY = lerp(h * 0.2, h * 0.28, moonProgress);
        const moonGrad = ctx.createRadialGradient(
          moonX - moonR * 0.3,
          moonY - moonR * 0.3,
          moonR * 0.1,
          moonX,
          moonY,
          moonR
        );
        moonGrad.addColorStop(0, '#F8FAFC');
        moonGrad.addColorStop(0.7, '#94A3B8');
        moonGrad.addColorStop(1, '#475569');
        ctx.fillStyle = moonGrad;
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (alt >= 500000) {
        const marsProgress = Math.min(1, (alt - 500000) / 54000000);
        const marsR = lerp(12, 54, marsProgress);
        const marsX = w * 0.24;
        const marsY = lerp(h * 0.16, h * 0.3, marsProgress);
        const marsGrad = ctx.createRadialGradient(
          marsX - marsR * 0.25,
          marsY - marsR * 0.25,
          2,
          marsX,
          marsY,
          marsR
        );
        marsGrad.addColorStop(0, '#FDBA74');
        marsGrad.addColorStop(0.55, '#EA580C');
        marsGrad.addColorStop(1, '#7C2D12');
        ctx.fillStyle = marsGrad;
        ctx.beginPath();
        ctx.arc(marsX, marsY, marsR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Orbiting satellites visual indicator when in space
      if (alt >= 95 && satCountRef.current > 0) {
        const satAngle = now * 0.0012;
        const sx = w * 0.5 + Math.cos(satAngle) * (w * 0.32);
        const sy = h * 0.22 + Math.sin(satAngle) * 14;
        ctx.fillStyle = '#64F7B8';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(sx - 11, sy - 1.5, 6, 3);
        ctx.fillRect(sx + 5, sy - 1.5, 6, 3);
      }

      // Ground scroll offset based on altitude
      const groundOffset = Math.min(h * 1.4, alt * 14);
      const groundY = h - 42 + groundOffset;

      // Drifting clouds (visible in troposphere < 25km)
      if (alt < 25) {
        const cloudOpacity = Math.max(0, 1 - alt / 25) * 0.85;
        for (const cl of clouds) {
          cl.x = (cl.x + cl.speed * dt) % 1.2;
          const cx = (cl.x - 0.1) * w;
          const cy = cl.y * h + groundOffset * 0.45;
          ctx.fillStyle = `rgba(241, 248, 255, ${cloudOpacity})`;
          ctx.beginPath();
          ctx.arc(cx, cy, cl.w * 0.22, 0, Math.PI * 2);
          ctx.arc(cx + cl.w * 0.2, cy - 6, cl.w * 0.26, 0, Math.PI * 2);
          ctx.arc(cx + cl.w * 0.42, cy, cl.w * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Curved Earth Horizon when in high altitude (> 40km)
      if (alt >= 40) {
        const earthRadius = w * 1.55;
        const earthCenterY = h + earthRadius - lerp(95, 28, Math.min(1, (alt - 40) / 5000));
        // Atmospheric glow
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(w * 0.5, earthCenterY, earthRadius + 2, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();

        const earthGrad = ctx.createRadialGradient(
          w * 0.5,
          earthCenterY - earthRadius * 0.8,
          20,
          w * 0.5,
          earthCenterY,
          earthRadius
        );
        earthGrad.addColorStop(0, '#0284C7');
        earthGrad.addColorStop(0.5, '#0F3D5E');
        earthGrad.addColorStop(1, '#041421');
        ctx.fillStyle = earthGrad;
        ctx.beginPath();
        ctx.arc(w * 0.5, earthCenterY, earthRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ground Facilities (VAB Building, Launch Pad, Offshore Barge)
      if (groundY < h + 110) {
        // Distant mountains
        ctx.fillStyle = 'rgba(13, 47, 66, 0.65)';
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(w * 0.16, groundY - 34);
        ctx.lineTo(w * 0.34, groundY - 12);
        ctx.lineTo(w * 0.52, groundY - 28);
        ctx.lineTo(w * 0.68, groundY);
        ctx.closePath();
        ctx.fill();

        // Land + Ocean split
        ctx.fillStyle = '#0A2830';
        ctx.fillRect(0, groundY, w * 0.68, h - groundY + 60);
        ctx.fillStyle = '#06374A';
        ctx.fillRect(w * 0.68, groundY + 4, w * 0.32, h - groundY + 60);

        // VAB Assembly Building (Left)
        const vabX = 18;
        const vabW = 48;
        const vabH = 82;
        const vabY = groundY - vabH;
        ctx.fillStyle = '#0B252C';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.4;
        ctx.fillRect(vabX, vabY, vabW, vabH);
        ctx.strokeRect(vabX, vabY, vabW, vabH);
        // VAB windows
        ctx.fillStyle = '#FBBF24';
        for (let row = 0; row < 4; row++) {
          ctx.fillRect(vabX + 8, vabY + 12 + row * 16, 12, 6);
          ctx.fillRect(vabX + 26, vabY + 12 + row * 16, 12, 6);
        }

        // Fuel Conveyor Line VAB -> Pad
        ctx.strokeStyle = '#64F7B8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(vabX + vabW, groundY - 10, w * 0.44 - (vabX + vabW), 8);

        // Launch Tower (Center-Left of Rocket)
        const towerX = w * 0.44 - 24;
        const towerH = 104;
        const towerY = groundY - towerH;
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.3;
        ctx.strokeRect(towerX, towerY, 14, towerH);
        for (let ty = towerY + 12; ty < groundY; ty += 12) {
          ctx.beginPath();
          ctx.moveTo(towerX, ty);
          ctx.lineTo(towerX + 14, ty - 8);
          ctx.stroke();
        }
        // Gantry clamp arms (open during flight)
        const armOpen = tel.phase === 'idle' || tel.phase === 'countdown' ? 0 : 10;
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(towerX + 14, towerY + 28);
        ctx.lineTo(towerX + 24 - armOpen, towerY + 28 - armOpen * 0.5);
        ctx.moveTo(towerX + 14, towerY + 56);
        ctx.lineTo(towerX + 24 - armOpen, towerY + 56 - armOpen * 0.5);
        ctx.stroke();

        // Offshore Landing Barge (Right)
        const bargeX = w * 0.74;
        const bargeW = 54;
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#A855F7';
        ctx.lineWidth = 1.4;
        ctx.fillRect(bargeX, groundY - 4, bargeW, 10);
        ctx.strokeRect(bargeX, groundY - 4, bargeW, 10);
        // Barge crane
        ctx.strokeStyle = '#64F7B8';
        ctx.beginPath();
        ctx.moveTo(bargeX + bargeW - 8, groundY - 4);
        ctx.lineTo(bargeX + bargeW - 8, groundY - 58);
        ctx.lineTo(bargeX + 14, groundY - 58);
        ctx.stroke();
      }

      // Rocket Screen Position
      const padRocketBottomY = groundY - 4;
      const flyingY = h * 0.58 + Math.sin(now * 0.008) * 2.5;
      const rocketBottomY =
        tel.phase === 'idle' || tel.phase === 'countdown'
          ? padRocketBottomY
          : tel.phase === 'landed'
            ? padRocketBottomY
            : Math.min(padRocketBottomY, flyingY);

      const rocketX =
        tel.phase === 'reentry' || tel.phase === 'landed'
          ? lerp(w * 0.48, w * 0.79, tel.phase === 'landed' ? 1 : 0.65)
          : w * 0.48;

      const shakeX =
        tel.phase === 'countdown' || tel.phase === 'ascent'
          ? (Math.random() - 0.5) * 2.2
          : 0;

      // Spawn exhaust particles during countdown / ascent / powered landing
      const thrusting =
        tel.phase === 'countdown' ||
        tel.phase === 'ascent' ||
        tel.phase === 'stage_sep' ||
        (tel.phase === 'reentry' && !tel.parachuteDeployed);

      if (thrusting) {
        for (let i = 0; i < 3; i++) {
          particles.push({
            x: rocketX + shakeX + (Math.random() - 0.5) * 8,
            y: rocketBottomY + 4,
            vx: (Math.random() - 0.5) * 26,
            vy: 45 + Math.random() * 55,
            size: 4 + Math.random() * 5,
            alpha: 0.9,
            color: i === 0 ? '#FEF08A' : i === 1 ? '#FB923C' : '#38BDF8',
            kind: 'flame',
          });
        }
        if (groundY < h + 40) {
          particles.push({
            x: rocketX + (Math.random() - 0.5) * 24,
            y: groundY - 2,
            vx: (Math.random() - 0.5) * 48,
            vy: -8 - Math.random() * 14,
            size: 9 + Math.random() * 10,
            alpha: 0.55,
            color: '#E2E8F0',
            kind: 'smoke',
          });
        }
      }

      // Update & draw particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.alpha -= dt * (pt.kind === 'flame' ? 2.4 : 1.1);
        pt.size += dt * (pt.kind === 'smoke' ? 14 : -4);
        if (pt.alpha <= 0 || pt.size <= 0.5) {
          particles.splice(i, 1);
          continue;
        }
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = Math.max(0, pt.alpha);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw Custom Assembled Rocket
      ctx.save();
      ctx.translate(rocketX + shakeX, rocketBottomY);
      const rad = (tel.pitchDeg * Math.PI) / 180;
      ctx.rotate(rad);

      const showStage1 = !tel.stageSeparated && tel.phase !== 'reentry' && tel.phase !== 'landed';
      const hasSideBoosters =
        showStage1 && (curLoadout.booster === 'booster-twin' || curLoadout.booster === 'booster-heavy-reusable');

      let cursorY = 0;

      // Engine Nozzle
      ctx.fillStyle = enginePart.bodyColor;
      ctx.beginPath();
      ctx.moveTo(-6, cursorY);
      ctx.lineTo(6, cursorY);
      ctx.lineTo(4, cursorY - 9);
      ctx.lineTo(-4, cursorY - 9);
      ctx.closePath();
      ctx.fill();
      cursorY -= 9;

      // Stage 1 Core Tank (if not separated)
      if (showStage1) {
        const coreH = curLoadout.core === 'core-mini' ? 34 : curLoadout.core === 'core-strato' ? 42 : 52;
        ctx.fillStyle = corePart.bodyColor;
        ctx.fillRect(-8, cursorY - coreH, 16, coreH);
        ctx.fillStyle = corePart.accentColor;
        ctx.fillRect(-8, cursorY - coreH + 6, 16, 4);
        ctx.fillRect(-8, cursorY - 10, 16, 4);

        // Delta Fins
        ctx.fillStyle = boosterPart.accentColor;
        ctx.beginPath();
        ctx.moveTo(-8, cursorY);
        ctx.lineTo(-15, cursorY + 3);
        ctx.lineTo(-8, cursorY - 14);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(8, cursorY);
        ctx.lineTo(15, cursorY + 3);
        ctx.lineTo(8, cursorY - 14);
        ctx.closePath();
        ctx.fill();

        // Twin Side Boosters
        if (hasSideBoosters) {
          const bstH = coreH * 0.78;
          for (const side of [-13, 13]) {
            ctx.fillStyle = boosterPart.bodyColor;
            ctx.fillRect(side - 3.5, cursorY - bstH, 7, bstH);
            ctx.fillStyle = boosterPart.accentColor;
            ctx.beginPath();
            ctx.moveTo(side - 3.5, cursorY - bstH);
            ctx.lineTo(side, cursorY - bstH - 8);
            ctx.lineTo(side + 3.5, cursorY - bstH);
            ctx.closePath();
            ctx.fill();
          }
        }

        cursorY -= coreH;
      }

      // Stage 2 Upper Tank (if equipped)
      if (upperPart.hasStage2) {
        const upH = 26;
        ctx.fillStyle = upperPart.bodyColor;
        ctx.fillRect(-7, cursorY - upH, 14, upH);
        ctx.fillStyle = upperPart.accentColor;
        ctx.fillRect(-7, cursorY - upH + 4, 14, 3);
        cursorY -= upH;
      }

      // Heat Shield Ring (if equipped)
      if (nosePart.hasHeatShield) {
        ctx.fillStyle = tel.heatShieldActive ? '#F97316' : '#78350F';
        ctx.fillRect(-9, cursorY - 3, 18, 3);
        cursorY -= 3;
      }

      // Nose Cone / Payload Fairing / Crew Capsule
      const noseH = nosePart.payloadKind === 'none' ? 20 : 24;
      ctx.fillStyle = nosePart.bodyColor;
      ctx.beginPath();
      ctx.moveTo(-8, cursorY);
      ctx.lineTo(8, cursorY);
      ctx.quadraticCurveTo(7, cursorY - noseH * 0.65, 0, cursorY - noseH);
      ctx.quadraticCurveTo(-7, cursorY - noseH * 0.65, -8, cursorY);
      ctx.closePath();
      ctx.fill();

      // Nose accent stripe or crew window
      ctx.fillStyle = nosePart.accentColor;
      if (nosePart.payloadKind === 'crew' || nosePart.payloadKind === 'lander') {
        ctx.beginPath();
        ctx.arc(0, cursorY - noseH * 0.45, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-6, cursorY - 7, 12, 3);
      }

      // Parachute during reentry
      if (tel.parachuteDeployed) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-4, cursorY - noseH);
        ctx.lineTo(-18, cursorY - noseH - 22);
        ctx.moveTo(4, cursorY - noseH);
        ctx.lineTo(18, cursorY - noseH - 22);
        ctx.stroke();

        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.arc(0, cursorY - noseH - 22, 18, Math.PI, 0);
        ctx.fill();
      }

      // Landing legs when landed
      if (tel.phase === 'landed') {
        ctx.strokeStyle = '#64F7B8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-7, -4);
        ctx.lineTo(-15, 4);
        ctx.moveTo(7, -4);
        ctx.lineTo(15, 4);
        ctx.stroke();
      }

      ctx.restore();

      // Live Telemetry PIP Card (Top-Left inside Canvas)
      const pipX = 10;
      const pipY = 10;
      const pipW = 114;
      const pipH = 66;
      ctx.fillStyle = 'rgba(5, 20, 23, 0.84)';
      ctx.strokeStyle = 'rgba(100, 247, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pipX, pipY, pipW, pipH, 10);
      ctx.fill();
      ctx.stroke();

      // LIVE dot
      ctx.fillStyle = tel.phase === 'idle' ? '#94A3B8' : '#F43F5E';
      ctx.beginPath();
      ctx.arc(pipX + 10, pipY + 12, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 9px monospace';
      ctx.fillText(
        tel.phase === 'idle'
          ? 'PAD READY'
          : tel.phase === 'countdown'
            ? `T-${Math.ceil(tel.countdownSec)}S`
            : tel.phase === 'stage_sep'
              ? 'STAGE SEP'
              : tel.phase === 'reentry'
                ? 'REENTRY'
                : 'TELEMETRY',
        pipX + 18,
        pipY + 15
      );

      ctx.fillStyle = '#64F7B8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(formatAltitude(tel.altitudeKm), pipX + 10, pipY + 32);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '9px monospace';
      ctx.fillText(`VEL ${tel.velocityKmS.toFixed(1)} km/s`, pipX + 10, pipY + 45);

      // Fuel bar inside PIP
      ctx.fillStyle = '#0F2E34';
      ctx.fillRect(pipX + 10, pipY + 52, pipW - 20, 6);
      ctx.fillStyle = tel.fuelPct > 25 ? '#38BDF8' : '#FB923C';
      ctx.fillRect(pipX + 10, pipY + 52, ((pipW - 20) * Math.max(0, tel.fuelPct)) / 100, 6);

      // Target Altitude Badge (Top-Right)
      const badgeW = 118;
      const badgeX = w - badgeW - 10;
      ctx.fillStyle = 'rgba(5, 20, 23, 0.84)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.roundRect(badgeX, 10, badgeW, 44, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('TARGET MISI', badgeX + 8, 23);
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(formatAltitude(tel.targetAltitudeKm), badgeX + 8, 36);
      ctx.fillStyle = '#FBBF24';
      ctx.font = '8px monospace';
      ctx.fillText(destinationName.slice(0, 18), badgeX + 8, 47);

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative h-64 w-full overflow-hidden rounded-2xl border border-[#1B525C] bg-[#041012] shadow-inner">
      <canvas ref={canvasRef} className="h-full w-full block" />
    </div>
  );
}
