'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Activity,
  Crosshair,
  Play,
  CheckCircle2,
  AlertTriangle,
  X,
  Radio,
} from 'lucide-react';
import {
  playOpmOtdrScan,
  playLanTesterBeep,
  playWireSortTick,
  unlockSfx,
} from '@/lib/juraganSfx';

export interface OtdrLocatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (detectedDistanceM: number) => void;
  faultDistanceM?: number;
  totalSpanM?: number;
  cableLabel?: string;
  faultCause?: string;
}

type PulseWidth = '10ns' | '30ns' | '100ns';

const PULSE_CONFIG: Record<
  PulseWidth,
  { label: string; deadZoneM: number; noiseAmp: number; toleranceM: number; hint: string }
> = {
  '10ns': {
    label: '10 ns (Presisi)',
    deadZoneM: 12,
    noiseAmp: 0.45,
    toleranceM: 7,
    hint: 'Resolusi tinggi untuk distribusi & handhole jarak dekat (< 800 m).',
  },
  '30ns': {
    label: '30 ns (Standar)',
    deadZoneM: 28,
    noiseAmp: 0.25,
    toleranceM: 9,
    hint: 'Seimbang untuk jalur ducting antar-ODP hingga 1.500 m.',
  },
  '100ns': {
    label: '100 ns (Jarak Jauh)',
    deadZoneM: 65,
    noiseAmp: 0.12,
    toleranceM: 14,
    hint: 'Jangkauan jauh, namun dead-zone awal lebar (kurang akurat jarak dekat).',
  },
};

export default function OtdrLocatorModal({
  isOpen,
  onClose,
  onSuccess,
  faultDistanceM = 342,
  totalSpanM = 600,
  cableLabel = 'Ducting HDPE Bawah Tanah — Segmen Utama',
  faultCause = 'Terkena Galian Proyek (Excavation Cut)',
}: OtdrLocatorModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pulseWidth, setPulseWidth] = useState<PulseWidth>('10ns');
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [hasScanned, setHasScanned] = useState(false);
  const [cursorM, setCursorM] = useState<number>(Math.round(totalSpanM * 0.25));
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [lockedSuccess, setLockedSuccess] = useState(false);

  const safeSpanM = Math.max(120, Math.round(totalSpanM));
  const actualFaultM = Math.min(safeSpanM - 25, Math.max(25, Math.round(faultDistanceM)));
  const activePulse = PULSE_CONFIG[pulseWidth];

  useEffect(() => {
    if (!isOpen) return;
    setPulseWidth(safeSpanM <= 750 ? '10ns' : '30ns');
    setIsScanning(false);
    setScanProgress(0);
    setHasScanned(false);
    setCursorM(Math.round(safeSpanM * 0.2));
    setFeedback(null);
    setLockedSuccess(false);
  }, [isOpen, safeSpanM, actualFaultM]);

  const evaluateDbAt = useCallback(
    (distM: number, pw: PulseWidth): number => {
      const cfg = PULSE_CONFIG[pw];
      const noiseFloor = -42;

      if (distM <= cfg.deadZoneM) {
        const dzRatio = 1 - distM / cfg.deadZoneM;
        return -1.2 + dzRatio * 5.4;
      }

      const deltaBreak = distM - actualFaultM;
      if (Math.abs(deltaBreak) <= 4) {
        const spike = (1 - Math.abs(deltaBreak) / 4.5) * 7.8;
        const baseAtten = -1.2 - (actualFaultM / 1000) * 0.36;
        return baseAtten + spike;
      }

      if (distM > actualFaultM + 4) {
        const pseudoNoise =
          Math.sin(distM * 0.47) * cfg.noiseAmp * 1.8 +
          Math.cos(distM * 1.13) * cfg.noiseAmp;
        return noiseFloor + pseudoNoise;
      }

      const midSpliceM = Math.round(actualFaultM * 0.45);
      const spliceLoss = distM >= midSpliceM ? 0.35 : 0;
      const microRipple = Math.sin(distM * 0.19) * cfg.noiseAmp * 0.45;
      return -1.2 - (distM / 1000) * 0.36 - spliceLoss + microRipple;
    },
    [actualFaultM]
  );

  const triggerScan = useCallback(() => {
    if (isScanning || lockedSuccess) return;
    unlockSfx();
    playOpmOtdrScan();
    setFeedback(null);
    setIsScanning(true);
    setScanProgress(0);

    const durationMs = 850;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      setScanProgress(t);
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        setIsScanning(false);
        setHasScanned(true);
      }
    };

    requestAnimationFrame(step);
  }, [isScanning, lockedSuccess]);

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(280, Math.floor(rect.width));
    const height = Math.max(180, Math.floor(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const padLeft = 36;
    const padRight = 12;
    const padTop = 14;
    const padBottom = 24;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const minDb = -46;
    const maxDb = 8;

    const toX = (m: number) => padLeft + (m / safeSpanM) * plotW;
    const toY = (db: number) =>
      padTop + ((maxDb - Math.max(minDb, Math.min(maxDb, db))) / (maxDb - minDb)) * plotH;

    ctx.fillStyle = '#041013';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(100, 247, 184, 0.12)';
    ctx.lineWidth = 1;
    ctx.font = '10px monospace';
    ctx.fillStyle = 'rgba(167, 243, 208, 0.65)';

    for (const db of [0, -10, -20, -30, -40]) {
      const y = toY(db);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
      ctx.fillText(`${db}dB`, 3, y + 3);
    }

    const stepM = Math.max(50, Math.round(safeSpanM / 5 / 10) * 10);
    for (let m = 0; m <= safeSpanM; m += stepM) {
      const x = toX(m);
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, height - padBottom);
      ctx.stroke();
      ctx.fillText(`${m}m`, Math.max(padLeft, x - 12), height - 7);
    }

    const dzX = toX(activePulse.deadZoneM);
    ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
    ctx.fillRect(padLeft, padTop, Math.max(2, dzX - padLeft), plotH);

    const visibleMaxM = isScanning ? safeSpanM * scanProgress : hasScanned ? safeSpanM : 0;

    if (visibleMaxM > 0) {
      ctx.save();
      ctx.strokeStyle = '#64F7B8';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(100, 247, 184, 0.55)';
      ctx.shadowBlur = 6;
      ctx.beginPath();

      const samples = 240;
      for (let i = 0; i <= samples; i++) {
        const m = (i / samples) * visibleMaxM;
        const db = evaluateDbAt(m, pulseWidth);
        const x = toX(m);
        const y = toY(db);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = 'rgba(100, 247, 184, 0.7)';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Tekan "Tembak Pulsa OTDR" untuk memindai kabel', padLeft + plotW / 2, padTop + plotH / 2);
      ctx.textAlign = 'left';
    }

    const cx = toX(cursorM);
    const isNearFault = hasScanned && Math.abs(cursorM - actualFaultM) <= activePulse.toleranceM;
    ctx.strokeStyle = isNearFault ? '#34D399' : '#38BDF8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(cx, padTop);
    ctx.lineTo(cx, height - padBottom);
    ctx.stroke();
    ctx.setLineDash([]);

    if (hasScanned) {
      const sampleDb = evaluateDbAt(cursorM, pulseWidth);
      const cy = toY(sampleDb);
      ctx.fillStyle = isNearFault ? '#64F7B8' : '#38BDF8';
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }, [
    isOpen,
    safeSpanM,
    activePulse,
    isScanning,
    scanProgress,
    hasScanned,
    cursorM,
    actualFaultM,
    pulseWidth,
    evaluateDbAt,
  ]);

  if (!isOpen) return null;

  const cursorDb = hasScanned ? evaluateDbAt(cursorM, pulseWidth) : 0;
  const distanceErrorM = Math.abs(cursorM - actualFaultM);
  const isTargetLocked = hasScanned && distanceErrorM <= activePulse.toleranceM;

  const adjustCursor = (delta: number) => {
    unlockSfx();
    playWireSortTick();
    setFeedback(null);
    setCursorM((prev) => Math.max(0, Math.min(safeSpanM, prev + delta)));
  };

  const handleConfirmLocation = () => {
    unlockSfx();
    if (!hasScanned) {
      setFeedback({
        type: 'error',
        text: 'Tembakkan pulsa laser OTDR terlebih dahulu untuk membaca grafik pantulan kabel.',
      });
      return;
    }

    if (!isTargetLocked) {
      setFeedback({
        type: 'error',
        text: `Koordinat belum tepat (selisih ${distanceErrorM} m). Arahkan kursor tepat ke lonjakan puncak sebelum garis jatuh ke -42 dB!`,
      });
      return;
    }

    playLanTesterBeep(true);
    setLockedSuccess(true);
    setFeedback({
      type: 'success',
      text: `Titik putus terkunci di ${cursorM} m (akurasi ±${distanceErrorM} m). Membuka meja Fusion Splicing...`,
    });

    setTimeout(() => {
      onSuccess(cursorM);
    }, 520);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-3 backdrop-blur-sm">
      <div className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-emerald-400/30 bg-[#07191C] text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-emerald-400/20 bg-[#051214] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-[#64F7B8]">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-wide text-white">
                OTDR Fault Locator (1550 nm)
              </h3>
              <p className="text-[11px] text-emerald-200/75">{cableLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Tutup OTDR"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between rounded-xl border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs">
            <div className="flex items-center gap-2 text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span>{faultCause}</span>
            </div>
            <span className="font-mono text-[11px] text-amber-300">
              Span: {safeSpanM} m
            </span>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-emerald-200/80">
              <span className="flex items-center gap-1 font-medium">
                <Radio className="h-3.5 w-3.5 text-[#64F7B8]" />
                Lebar Pulsa Laser (Pulse Width)
              </span>
              <span className="font-mono text-emerald-300/80">IOR 1.4682</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(Object.keys(PULSE_CONFIG) as PulseWidth[]).map((pw) => {
                const active = pulseWidth === pw;
                return (
                  <button
                    key={pw}
                    type="button"
                    disabled={isScanning || lockedSuccess}
                    onClick={() => {
                      unlockSfx();
                      playWireSortTick();
                      setPulseWidth(pw);
                      setFeedback(null);
                    }}
                    className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#64F7B8] bg-emerald-400/20 text-[#64F7B8]'
                        : 'border-white/10 bg-[#051214] text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {PULSE_CONFIG[pw].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[10px] text-slate-400">{activePulse.hint}</p>
          </div>

          <div className="relative overflow-hidden rounded-xl border border-emerald-400/30 bg-[#041013]">
            <canvas ref={canvasRef} className="block h-[195px] w-full" />
            <div className="flex items-center justify-between border-t border-emerald-400/15 bg-[#051214]/90 px-3 py-1.5 font-mono text-[11px]">
              <span className="text-sky-300">
                Kursor: <strong>{cursorM} m</strong>
              </span>
              <span className="text-emerald-200">
                Level: <strong>{hasScanned ? `${cursorDb.toFixed(2)} dB` : '-- dB'}</strong>
              </span>
              <span
                className={
                  isTargetLocked
                    ? 'font-bold text-[#64F7B8]'
                    : hasScanned
                      ? 'text-amber-300'
                      : 'text-slate-400'
                }
              >
                {isTargetLocked
                  ? 'BREAK LOCKED'
                  : hasScanned
                    ? 'CARI LONJAKAN'
                    : 'STANDBY'}
              </span>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border border-white/10 bg-[#051214] p-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-medium text-slate-200">
                <Crosshair className="h-3.5 w-3.5 text-sky-400" />
                Geser Marker Jarak Handhole
              </span>
              <span className="font-mono text-xs font-bold text-[#64F7B8]">
                {cursorM} / {safeSpanM} m
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={safeSpanM}
              step={1}
              value={cursorM}
              disabled={lockedSuccess}
              onChange={(e) => {
                setFeedback(null);
                setCursorM(Number(e.target.value));
              }}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-emerald-950 accent-[#64F7B8]"
            />

            <div className="grid grid-cols-4 gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={lockedSuccess}
                onClick={() => adjustCursor(-5)}
                className="rounded-lg border border-white/10 bg-white/5 py-1 font-mono text-xs text-slate-200 hover:bg-white/10"
              >
                -5 m
              </button>
              <button
                type="button"
                disabled={lockedSuccess}
                onClick={() => adjustCursor(-1)}
                className="rounded-lg border border-white/10 bg-white/5 py-1 font-mono text-xs text-slate-200 hover:bg-white/10"
              >
                -1 m
              </button>
              <button
                type="button"
                disabled={lockedSuccess}
                onClick={() => adjustCursor(1)}
                className="rounded-lg border border-white/10 bg-white/5 py-1 font-mono text-xs text-slate-200 hover:bg-white/10"
              >
                +1 m
              </button>
              <button
                type="button"
                disabled={lockedSuccess}
                onClick={() => adjustCursor(5)}
                className="rounded-lg border border-white/10 bg-white/5 py-1 font-mono text-xs text-slate-200 hover:bg-white/10"
              >
                +5 m
              </button>
            </div>
          </div>

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                feedback.type === 'success'
                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#64F7B8]" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={triggerScan}
              disabled={isScanning || lockedSuccess}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-sky-500/15 px-3 py-2.5 text-xs font-bold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isScanning ? 'Memindai...' : hasScanned ? 'Pindai Ulang' : 'Tembak Pulsa OTDR'}
            </button>

            <button
              type="button"
              onClick={handleConfirmLocation}
              disabled={isScanning || lockedSuccess}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#64F7B8] px-3 py-2.5 text-xs font-extrabold text-[#051214] shadow-lg shadow-emerald-500/20 transition hover:brightness-105 disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {lockedSuccess ? 'Terkunci!' : 'Kunci & Splicing'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
