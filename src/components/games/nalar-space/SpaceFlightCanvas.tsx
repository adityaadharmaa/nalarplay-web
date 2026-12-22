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

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  kind: 'smoke' | 'flame' | 'reentry' | 'spark';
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
    let lastTime = performance.now();
    const particles: Particle[] = [];

    let smoothAlt = 0;
    let smoothPitch = 0;
    let satOrbitAngle = -0.25;
    let satSolarUnfold = 0;
    let wasDeployed = false;
    let stageFlashTimer = 0;
    let prevStageSeparated = false;

    const stars = Array.from({ length: 80 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 137) % 100) / 100,
      r: i % 3 === 0 ? 1.8 : 1.1,
      phase: i * 0.7,
    }));

    const clouds = [
      { x: 0.12, y: 0.34, w: 76, speed: 0.008 },
      { x: 0.54, y: 0.22, w: 98, speed: 0.005 },
      { x: 0.81, y: 0.38, w: 70, speed: 0.011 },
      { x: 0.31, y: 0.48, w: 84, speed: 0.007 },
    ];

    const render = (now: number) => {
      const dt = Math.min(0.033, (now - lastTime) / 1000);
      lastTime = now;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));

      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
      }

      const tel = telemetryRef.current;
      const curLoadout = loadoutRef.current;

      smoothAlt += (tel.altitudeKm - smoothAlt) * Math.min(1, dt * 10);
      smoothPitch += (tel.pitchDeg - smoothPitch) * Math.min(1, dt * 8);

      if (tel.stageSeparated && !prevStageSeparated) {
        prevStageSeparated = true;
        stageFlashTimer = 0.75;
      } else if (!tel.stageSeparated) {
        prevStageSeparated = false;
      }
      if (stageFlashTimer > 0) {
        stageFlashTimer = Math.max(0, stageFlashTimer - dt);
      }

      if (tel.satelliteDeployed && !wasDeployed) {
        wasDeployed = true;
        satOrbitAngle = -0.08;
        satSolarUnfold = 0;
      } else if (!tel.satelliteDeployed && tel.phase === 'idle') {
        wasDeployed = false;
        satSolarUnfold = 0;
      }

      if (tel.satelliteDeployed) {
        satOrbitAngle += dt * 0.36;
        satSolarUnfold = Math.min(1, satSolarUnfold + dt * 1.25);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const nosePart = getPartById(curLoadout.nose);
      const upperPart = getPartById(curLoadout.upper);
      const corePart = getPartById(curLoadout.core);
      const enginePart = getPartById(curLoadout.engine);
      const boosterPart = getPartById(curLoadout.booster);

      // Sky gradient transition
      const alt = smoothAlt;
      const spaceFactor =
        alt <= 12
          ? (alt / 12) * 0.3
          : alt <= 90
            ? 0.3 + ((alt - 12) / 78) * 0.7
            : 1;

      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, mixHex('#0D3B66', '#030812', spaceFactor));
      skyGrad.addColorStop(0.58, mixHex('#2B7BBA', '#061324', spaceFactor));
      skyGrad.addColorStop(1, mixHex('#7CC6FE', '#081D31', spaceFactor));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Blueprint grid
      ctx.strokeStyle = `rgba(100, 247, 184, ${lerp(0.04, 0.08, spaceFactor)})`;
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Twinkling Stars (scroll gently during orbital cruise!)
      const starAlpha = Math.max(0.06, spaceFactor);
      const starScrollX =
        tel.phase === 'orbiting' || tel.phase === 'deploying'
          ? (tel.orbitProgress * 120) % w
          : 0;
      for (const st of stars) {
        const twinkle = 0.55 + 0.45 * Math.sin(now * 0.003 + st.phase);
        const sx = ((st.x * w - starScrollX) % w + w) % w;
        ctx.fillStyle = `rgba(226, 248, 255, ${starAlpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, st.y * h * 0.85, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Moon & Mars
      if (alt >= 75) {
        const moonProgress = Math.min(1, (alt - 75) / 380000);
        const moonR = lerp(16, 42, moonProgress);
        const moonX = w * 0.82;
        const moonY = lerp(h * 0.2, h * 0.26, moonProgress);
        const moonGrad = ctx.createRadialGradient(
          moonX - moonR * 0.3,
          moonY - moonR * 0.3,
          2,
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
        const marsR = lerp(12, 48, marsProgress);
        const marsX = w * 0.2;
        const marsY = lerp(h * 0.18, h * 0.28, marsProgress);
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

      // Ground drop calculation
      const visualGroundDrop =
        alt <= 3
          ? (alt / 3) * 115
          : alt <= 25
            ? 115 + ((alt - 3) / 22) * (h * 0.85)
            : 115 + h * 0.85 + Math.log10(alt - 24) * 90;

      const groundY = h - 42 + visualGroundDrop;

      // Clouds (0..28 km)
      if (alt < 28) {
        const cloudOpacity = Math.max(0, 1 - alt / 28) * 0.86;
        for (const cl of clouds) {
          cl.x = (cl.x + cl.speed * dt) % 1.25;
          const cx = (cl.x - 0.12) * w;
          const cy = cl.y * h + visualGroundDrop * 0.42;
          ctx.fillStyle = `rgba(241, 248, 255, ${cloudOpacity})`;
          ctx.beginPath();
          ctx.arc(cx, cy, cl.w * 0.22, 0, Math.PI * 2);
          ctx.arc(cx + cl.w * 0.2, cy - 6, cl.w * 0.26, 0, Math.PI * 2);
          ctx.arc(cx + cl.w * 0.42, cy, cl.w * 0.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Curved Earth Horizon & Orbital Ring in Space (> 30 km)
      const earthRadius = w * 1.48;
      const earthCenterY =
        h + earthRadius - lerp(88, 36, Math.min(1, Math.max(0, (alt - 30) / 5000)));
      const orbitRadius = earthRadius + 68;

      if (alt >= 30) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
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

        // Dashed orbital ring around curved Earth
        ctx.strokeStyle =
          tel.phase === 'orbiting' || tel.phase === 'deploying'
            ? 'rgba(100, 247, 184, 0.52)'
            : 'rgba(100, 247, 184, 0.22)';
        ctx.lineWidth = tel.phase === 'orbiting' || tel.phase === 'deploying' ? 1.5 : 1;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(w * 0.5, earthCenterY, orbitRadius, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();
        ctx.setLineDash([]);

        // Independent Orbiting Satellites along curved Earth orbit
        const totalVisibleSats = Math.min(
          4,
          satCountRef.current + (tel.satelliteDeployed ? 1 : 0)
        );
        for (let sIdx = 0; sIdx < totalVisibleSats; sIdx++) {
          const isJustDeployed = tel.satelliteDeployed && sIdx === 0;
          const basePhase = isJustDeployed
            ? satOrbitAngle
            : now * 0.00032 + sIdx * 0.42 - 0.5;
          const wrappedArc = ((((basePhase + 0.5) % 1) + 1) % 1) - 0.5;
          const theta = -Math.PI * 0.5 + wrappedArc * 0.92;
          const rOrb = orbitRadius + sIdx * 10;
          const sx = w * 0.5 + Math.cos(theta) * rOrb;
          const sy = earthCenterY + Math.sin(theta) * rOrb;

          if (sy > 12 && sy < h - 10) {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(theta + Math.PI * 0.5);

            const wingSpan = isJustDeployed ? lerp(2, 13, satSolarUnfold) : 13;
            ctx.fillStyle = '#0284C7';
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 0.8;
            ctx.fillRect(-4 - wingSpan, -2.5, wingSpan, 5);
            ctx.strokeRect(-4 - wingSpan, -2.5, wingSpan, 5);
            ctx.fillRect(4, -2.5, wingSpan, 5);
            ctx.strokeRect(4, -2.5, wingSpan, 5);

            ctx.fillStyle = '#FBBF24';
            ctx.fillRect(-3.5, -3.5, 7, 7);

            const pulse = (now * 0.003 + sIdx) % 1;
            ctx.strokeStyle = `rgba(100, 247, 184, ${(1 - pulse) * 0.65})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(0, 5, 4 + pulse * 10, 0.25 * Math.PI, 0.75 * Math.PI);
            ctx.stroke();

            ctx.restore();
          }
        }
      }

      // Ground Facilities (VAB, Launch Tower, Offshore Drone Ship)
      if (groundY < h + 130) {
        ctx.fillStyle = 'rgba(13, 47, 66, 0.65)';
        ctx.beginPath();
        ctx.moveTo(0, groundY);
        ctx.lineTo(w * 0.16, groundY - 34);
        ctx.lineTo(w * 0.34, groundY - 12);
        ctx.lineTo(w * 0.52, groundY - 28);
        ctx.lineTo(w * 0.66, groundY);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#0A2830';
        ctx.fillRect(0, groundY, w * 0.64, h - groundY + 80);
        ctx.fillStyle = '#06374A';
        ctx.fillRect(w * 0.64, groundY + 4, w * 0.36, h - groundY + 80);

        // VAB Building
        const vabX = 16;
        const vabW = 46;
        const vabH = 80;
        const vabY = groundY - vabH;
        ctx.fillStyle = '#0B252C';
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.4;
        ctx.fillRect(vabX, vabY, vabW, vabH);
        ctx.strokeRect(vabX, vabY, vabW, vabH);
        ctx.fillStyle = '#FBBF24';
        for (let row = 0; row < 4; row++) {
          ctx.fillRect(vabX + 8, vabY + 12 + row * 16, 11, 6);
          ctx.fillRect(vabX + 25, vabY + 12 + row * 16, 11, 6);
        }

        // Launch Pad & Tower
        const padCenterX = w * 0.44;
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(padCenterX - 24, groundY - 5, 48, 7);

        const towerX = padCenterX - 28;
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
        const armOpen = tel.phase === 'idle' || tel.phase === 'countdown' ? 0 : 12;
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(towerX + 14, towerY + 28);
        ctx.lineTo(towerX + 25 - armOpen, towerY + 28 - armOpen * 0.55);
        ctx.moveTo(towerX + 14, towerY + 56);
        ctx.lineTo(towerX + 25 - armOpen, towerY + 56 - armOpen * 0.55);
        ctx.stroke();

        // Offshore Drone Ship
        const bargeX = w * 0.72;
        const bargeW = 68;
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#64F7B8';
        ctx.lineWidth = 1.5;
        ctx.fillRect(bargeX, groundY - 3, bargeW, 11);
        ctx.strokeRect(bargeX, groundY - 3, bargeW, 11);
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 1.5;
        const deckMid = bargeX + bargeW * 0.5;
        ctx.beginPath();
        ctx.moveTo(deckMid - 10, groundY - 3);
        ctx.lineTo(deckMid + 10, groundY - 3);
        ctx.stroke();
      }

      // ======================================================================
      // FIXED ROCKET SCREEN POSITION:
      // Never dragged off bottom of screen! Stays visible in center viewport
      // during ascent, stage_sep, orbiting, deploying, and reentry!
      // ======================================================================
      const padRocketBottomY = groundY - 5;
      const droneShipDeckY = groundY - 3;
      const cruiseY = h * 0.54 + Math.sin(now * 0.005) * 2;

      let rocketX = w * 0.46;
      let rocketBottomY = cruiseY;
      let visualPitchDeg = smoothPitch;

      if (tel.phase === 'idle' || tel.phase === 'countdown') {
        rocketX = w * 0.44;
        rocketBottomY = padRocketBottomY;
        visualPitchDeg = 0;
      } else if (tel.phase === 'ascent' || tel.phase === 'stage_sep') {
        rocketX = w * 0.46;
        // As ground drops down, padRocketBottomY increases (> cruiseY);
        // Math.min(cruiseY, padRocketBottomY) keeps rocket pinned at cruiseY once off the pad!
        rocketBottomY = Math.min(cruiseY, padRocketBottomY);
        visualPitchDeg = smoothPitch;
      } else if (tel.phase === 'orbiting' || tel.phase === 'deploying') {
        // Rocket travels tangentially along the curved orbital trajectory around Earth!
        const orbArc = ((tel.orbitProgress % 1) - 0.5) * 0.72; // sweeps left -> center -> right along orbit
        const theta = -Math.PI * 0.5 + orbArc;
        const rCraft = alt >= 30 ? orbitRadius : earthRadius + 68;
        rocketX = w * 0.5 + Math.cos(theta) * rCraft;
        rocketBottomY = Math.max(54, Math.min(h * 0.58, earthCenterY + Math.sin(theta) * rCraft));
        visualPitchDeg = ((theta + Math.PI * 0.5) * 180) / Math.PI + 88;
      } else if (tel.phase === 'reentry' || tel.phase === 'landing_burn') {
        const targetX = tel.usesParachuteOnly ? w * 0.56 : w * 0.72 + 34;
        const descendProgress =
          tel.targetAltitudeKm > 0
            ? Math.max(0, Math.min(1, 1 - smoothAlt / Math.min(35, tel.targetAltitudeKm)))
            : 1;
        rocketX = lerp(w * 0.48, targetX, descendProgress);
        const deckTarget = tel.usesParachuteOnly ? padRocketBottomY : droneShipDeckY;
        // Smoothly descends onto deck only when ground comes back into view
        rocketBottomY = deckTarget < cruiseY ? cruiseY : Math.min(deckTarget, lerp(cruiseY, deckTarget, descendProgress));
        visualPitchDeg = 0;
      } else if (tel.phase === 'landed') {
        rocketX = tel.usesParachuteOnly ? w * 0.56 : w * 0.72 + 34;
        rocketBottomY = tel.usesParachuteOnly ? padRocketBottomY : droneShipDeckY;
        visualPitchDeg = 0;
      }

      const shakeX =
        tel.phase === 'countdown' && tel.countdownSec <= 1.2
          ? (Math.random() - 0.5) * 2.4
          : tel.phase === 'ascent' || tel.phase === 'landing_burn'
            ? (Math.random() - 0.5) * 1.5
            : 0;

      // Exhaust Flames & Smoke
      const ignitingOnPad = tel.phase === 'countdown' && tel.countdownSec <= 1.0;
      const thrusting =
        ignitingOnPad ||
        tel.phase === 'ascent' ||
        tel.phase === 'stage_sep' ||
        tel.phase === 'landing_burn' ||
        (tel.phase === 'orbiting' && tel.orbitProgress < 0.25);

      if (thrusting) {
        const rad = (visualPitchDeg * Math.PI) / 180;
        const exhaustDirX = -Math.sin(rad);
        const exhaustDirY = Math.cos(rad);
        const flameCount = tel.phase === 'landing_burn' ? 4 : 3;

        for (let i = 0; i < flameCount; i++) {
          const speed = 55 + Math.random() * 55;
          particles.push({
            x: rocketX + shakeX + exhaustDirX * 4 + (Math.random() - 0.5) * 5,
            y: rocketBottomY + exhaustDirY * 4 + (Math.random() - 0.5) * 5,
            vx: exhaustDirX * speed + (Math.random() - 0.5) * 14,
            vy: exhaustDirY * speed + (Math.random() - 0.5) * 14,
            size: 3.8 + Math.random() * 4.2,
            alpha: 0.92,
            color:
              tel.stageSeparated && tel.phase !== 'landing_burn'
                ? i === 0
                  ? '#E0F2FE'
                  : '#38BDF8'
                : i === 0
                  ? '#FEF08A'
                  : i === 1
                    ? '#FB923C'
                    : '#38BDF8',
            kind: 'flame',
          });
        }

        if (groundY < h + 45 && (tel.phase === 'countdown' || tel.phase === 'ascent' || tel.phase === 'landing_burn')) {
          for (let s = 0; s < 2; s++) {
            const dir = s === 0 ? -1 : 1;
            particles.push({
              x: rocketX + dir * (6 + Math.random() * 14),
              y: rocketBottomY,
              vx: dir * (35 + Math.random() * 45),
              vy: -6 - Math.random() * 14,
              size: 10 + Math.random() * 11,
              alpha: 0.65,
              color: '#E2E8F0',
              kind: 'smoke',
            });
          }
        }
      }

      // Reentry plasma particles
      if (tel.phase === 'reentry' && !tel.usesParachuteOnly && smoothAlt > 12) {
        particles.push({
          x: rocketX + (Math.random() - 0.5) * 14,
          y: rocketBottomY + 4,
          vx: (Math.random() - 0.5) * 18,
          vy: -30 - Math.random() * 25,
          size: 5 + Math.random() * 5,
          alpha: 0.6,
          color: '#F97316',
          kind: 'reentry',
        });
      }

      // Update & Draw Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.alpha -= dt * (pt.kind === 'flame' ? 2.8 : 1.1);
        pt.size += dt * (pt.kind === 'smoke' ? 16 : -2.5);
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

      // ======================================================================
      // DETACHED STAGE 1 & SIDE BOOSTERS FALLING AWAY (STAGING ANIMATION!)
      // ======================================================================
      const coreH =
        curLoadout.core === 'core-mini'
          ? 34
          : curLoadout.core === 'core-strato'
            ? 42
            : 52;

      if (
        tel.stageSeparated &&
        tel.stageSepAnimProgress > 0 &&
        tel.stageSepAnimProgress < 1 &&
        (tel.phase === 'ascent' || tel.phase === 'stage_sep')
      ) {
        const sepP = tel.stageSepAnimProgress;
        ctx.save();
        ctx.translate(rocketX, rocketBottomY);
        ctx.rotate((visualPitchDeg * Math.PI) / 180);

        // Pyrotechnic separation flash ring
        if (stageFlashTimer > 0) {
          ctx.strokeStyle = `rgba(253, 224, 71, ${stageFlashTimer})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 4, (1 - stageFlashTimer) * 28, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Detached Stage 1 Booster drifting backward & tilting away
        const dropDist = 14 + sepP * 145;
        ctx.save();
        ctx.translate(-sepP * 14, dropDist);
        ctx.rotate(-sepP * 0.45);
        ctx.fillStyle = corePart.bodyColor;
        ctx.fillRect(-8, 0, 16, coreH);
        ctx.fillStyle = corePart.accentColor;
        ctx.fillRect(-8, 6, 16, 4);
        // RCS cold gas puffs on detached booster
        ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
        ctx.beginPath();
        ctx.arc(-11, 4, 3.5, 0, Math.PI * 2);
        ctx.arc(11, 4, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Detached Twin Side Boosters peeling left & right!
        if (
          curLoadout.booster === 'booster-twin' ||
          curLoadout.booster === 'booster-heavy-reusable'
        ) {
          const bstH = coreH * 0.78;
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(side * (14 + sepP * 48), 10 + sepP * 125);
            ctx.rotate(side * sepP * 0.65);
            ctx.fillStyle = boosterPart.bodyColor;
            ctx.fillRect(-3.5, 0, 7, bstH);
            ctx.fillStyle = boosterPart.accentColor;
            ctx.fillRect(-3.5, 0, 7, 5);
            ctx.restore();
          }
        }

        ctx.restore();
      }

      // ======================================================================
      // MAIN ROCKET VEHICLE DRAWING
      // ======================================================================
      ctx.save();
      ctx.translate(rocketX + shakeX, rocketBottomY);
      ctx.rotate((visualPitchDeg * Math.PI) / 180);

      const isSpaceXRecoveryPhase =
        !tel.usesParachuteOnly &&
        (tel.phase === 'reentry' || tel.phase === 'landing_burn' || tel.phase === 'landed');

      const showMainBoosterBody = !tel.stageSeparated || isSpaceXRecoveryPhase;

      const hasAttachedSideBoosters =
        !tel.stageSeparated &&
        !isSpaceXRecoveryPhase &&
        (curLoadout.booster === 'booster-twin' ||
          curLoadout.booster === 'booster-heavy-reusable');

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

      // Stage 1 Core Tank (visible before staging OR during SpaceX Booster Recovery)
      if (showMainBoosterBody) {
        ctx.fillStyle = corePart.bodyColor;
        ctx.fillRect(-8, cursorY - coreH, 16, coreH);
        ctx.fillStyle = corePart.accentColor;
        ctx.fillRect(-8, cursorY - coreH + 6, 16, 4);
        ctx.fillRect(-8, cursorY - 10, 16, 4);

        if (isSpaceXRecoveryPhase) {
          // Titanium Grid Fins
          ctx.fillStyle = '#94A3B8';
          ctx.fillRect(-13, cursorY - coreH + 4, 5, 4);
          ctx.fillRect(8, cursorY - coreH + 4, 5, 4);
        } else {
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
        }

        if (hasAttachedSideBoosters) {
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

      // Stage 2 Upper Stage
      if (upperPart.hasStage2 && !isSpaceXRecoveryPhase) {
        const upH = 26;
        ctx.fillStyle = upperPart.bodyColor;
        ctx.fillRect(-7, cursorY - upH, 14, upH);
        ctx.fillStyle = upperPart.accentColor;
        ctx.fillRect(-7, cursorY - upH + 4, 14, 3);
        cursorY -= upH;
      }

      // Nose Cone / Payload Fairing Opening & Satellite Ejection Animation!
      if (isSpaceXRecoveryPhase && nosePart.payloadKind === 'satellite') {
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-8, cursorY - 10, 16, 10);
        ctx.fillStyle = '#64F7B8';
        ctx.fillRect(-8, cursorY - 10, 16, 2);
      } else {
        const noseH = nosePart.payloadKind === 'none' ? 20 : 24;
        const fairingOpen =
          tel.phase === 'deploying' || tel.satelliteDeployed
            ? Math.min(1, tel.deployAnimProgress * 2.2)
            : 0;

        // Draw emerging satellite inside/ejecting from fairing during 'deploying'!
        if (
          nosePart.payloadKind === 'satellite' &&
          tel.phase === 'deploying' &&
          tel.deployAnimProgress > 0.15
        ) {
          const ejectP = Math.min(1, (tel.deployAnimProgress - 0.15) / 0.85);
          const satY = cursorY - 10 - ejectP * 28;
          const wingW = lerp(1, 11, ejectP);
          ctx.fillStyle = '#0284C7';
          ctx.fillRect(-3 - wingW, satY - 2, wingW, 4);
          ctx.fillRect(3, satY - 2, wingW, 4);
          ctx.fillStyle = '#FBBF24';
          ctx.fillRect(-3, satY - 3, 6, 6);
        }

        // Left & Right Clamshell Fairing Halves
        for (const half of [-1, 1]) {
          ctx.save();
          ctx.translate(half * 8, cursorY);
          ctx.rotate(half * fairingOpen * 0.65);
          ctx.fillStyle = nosePart.bodyColor;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(-half * 8, 0);
          ctx.lineTo(-half * 8, -noseH);
          ctx.quadraticCurveTo(-half * 1, -noseH * 0.65, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        if (fairingOpen < 0.2) {
          ctx.fillStyle = nosePart.accentColor;
          if (nosePart.payloadKind === 'crew' || nosePart.payloadKind === 'lander') {
            ctx.beginPath();
            ctx.arc(0, cursorY - noseH * 0.45, 3, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-6, cursorY - 7, 12, 3);
          }
        }
        cursorY -= noseH;
      }

      // Parachute ONLY for small cloud-experiment rockets
      if (tel.usesParachuteOnly && tel.parachuteDeployed) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-4, cursorY);
        ctx.lineTo(-18, cursorY - 22);
        ctx.moveTo(4, cursorY);
        ctx.lineTo(18, cursorY - 22);
        ctx.stroke();

        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.arc(0, cursorY - 22, 18, Math.PI, 0);
        ctx.fill();
      }

      // SpaceX Telescopic Landing Legs
      if (!tel.usesParachuteOnly && tel.landingLegsProgress > 0.01) {
        const legP = Math.max(0, Math.min(1, tel.landingLegsProgress));
        const footX = lerp(8, 18, legP);
        const footY = lerp(-24, 3, legP);
        const strutX = lerp(8, 12, legP);
        const strutY = lerp(-14, -7, legP);

        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-8, -6);
        ctx.lineTo(-footX, footY);
        ctx.moveTo(8, -6);
        ctx.lineTo(footX, footY);
        ctx.stroke();

        ctx.strokeStyle = '#64F7B8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-8, -18);
        ctx.lineTo(-strutX, strutY);
        ctx.moveTo(8, -18);
        ctx.lineTo(strutX, strutY);
        ctx.stroke();
      }

      ctx.restore();

      // Staging Event Banner Overlay on Canvas
      if (stageFlashTimer > 0) {
        ctx.fillStyle = 'rgba(5, 20, 23, 0.88)';
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(w * 0.5 - 86, 12, 172, 24, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FBBF24';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('STAGE 1 SEP • STAGE 2 IGNITION', w * 0.5, 27);
        ctx.textAlign = 'left';
      }

      // Live Telemetry PIP Card (Top-Left)
      const pipX = 10;
      const pipY = 10;
      const pipW = 118;
      const pipH = 66;
      ctx.fillStyle = 'rgba(5, 20, 23, 0.85)';
      ctx.strokeStyle = 'rgba(100, 247, 184, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(pipX, pipY, pipW, pipH, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle =
        tel.phase === 'idle'
          ? '#94A3B8'
          : tel.phase === 'orbiting' || tel.phase === 'deploying'
            ? '#38BDF8'
            : '#F43F5E';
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
              : tel.phase === 'orbiting'
                ? 'ORBIT PASS'
                : tel.phase === 'deploying'
                  ? 'DEPLOYING'
                  : tel.phase === 'landing_burn'
                    ? 'LANDING BURN'
                    : tel.phase === 'reentry'
                      ? 'REENTRY'
                      : 'ASCENT',
        pipX + 18,
        pipY + 15
      );

      ctx.fillStyle = '#64F7B8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(formatAltitude(smoothAlt), pipX + 10, pipY + 32);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '9px monospace';
      ctx.fillText(`VEL ${tel.velocityKmS.toFixed(1)} km/s`, pipX + 10, pipY + 45);

      ctx.fillStyle = '#0F2E34';
      ctx.fillRect(pipX + 10, pipY + 52, pipW - 20, 6);
      ctx.fillStyle = tel.fuelPct > 25 ? '#38BDF8' : '#FB923C';
      ctx.fillRect(pipX + 10, pipY + 52, ((pipW - 20) * Math.max(0, tel.fuelPct)) / 100, 6);

      // Target Altitude Badge (Top-Right)
      const badgeW = 118;
      const badgeX = w - badgeW - 10;
      ctx.fillStyle = 'rgba(5, 20, 23, 0.85)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.roundRect(badgeX, 10, badgeW, 44, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('TARGET KONTRAK', badgeX + 8, 23);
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
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
