'use client';

import { useEffect, useRef, useState } from 'react';
import { Cable, Check, Scissors, Wrench, X, Zap } from 'lucide-react';
import type { LanCrimpingTask, T568BWireColor } from './types';
import { T568B_CORRECT_ORDER, T568B_WIRES, evaluateT568BOrder } from './constants';

export interface LanCrimpingModalProps {
  task: LanCrimpingTask;
  availableConnectors: number;
  onConsumeConnector: () => void;
  onComplete: (completedTask: LanCrimpingTask) => void;
  onClose: () => void;
}

type Step = LanCrimpingTask['currentStep'];

const STEPS: { id: Step; label: string }[] = [
  { id: 'strip', label: 'Kupas' },
  { id: 'sort', label: 'Urutkan' },
  { id: 'trim', label: 'Potong' },
  { id: 'crimp', label: 'Crimp' },
  { id: 'test', label: 'Tes' },
];

const BTN =
  'flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] px-4 py-3 font-bold text-[#051214] active:scale-95 disabled:opacity-40';

const wireSpec = (id: T568BWireColor) => T568B_WIRES.find((w) => w.id === id)!;

function wireBg(id: T568BWireColor) {
  const w = wireSpec(id);
  return w.stripeHex
    ? `repeating-linear-gradient(45deg, ${w.primaryHex} 0 6px, ${w.stripeHex} 6px 12px)`
    : w.primaryHex;
}

function initialOrder(saved: T568BWireColor[]): T568BWireColor[] {
  if (saved.length === 8) return [...saved];
  const order = T568B_WIRES.map((w) => w.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (evaluateT568BOrder(order).isValid) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

export function LanCrimpingModal({
  task,
  availableConnectors,
  onConsumeConnector,
  onComplete,
  onClose,
}: LanCrimpingModalProps) {
  const [step, setStep] = useState<Step>(task.currentStep);
  const [order, setOrder] = useState(() => initialOrder(task.wireOrder));
  const [selected, setSelected] = useState<number | null>(null);
  const [needle, setNeedle] = useState({ pos: 0, dir: 1 });
  const [stripScore, setStripScore] = useState(task.stripScore);
  const [stripState, setStripState] = useState<'aim' | 'weak' | 'damaged' | 'empty'>('aim');
  const [failed, setFailed] = useState(task.failedConnectorsCount);
  const [busy, setBusy] = useState(false);
  const [lit, setLit] = useState(0);
  const [testRun, setTestRun] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);

  const result = evaluateT568BOrder(order);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (step !== 'strip' || stripState !== 'aim') return;
    const id = setInterval(() => {
      setNeedle(({ pos, dir }) => {
        const next = pos + dir * 2.5;
        if (next >= 100) return { pos: 100, dir: -1 };
        if (next <= 0) return { pos: 0, dir: 1 };
        return { pos: next, dir };
      });
    }, 30);
    return () => clearInterval(id);
  }, [step, stripState]);

  useEffect(() => {
    if (step !== 'test') return;
    let count = 0;
    const id = setInterval(() => {
      count += 1;
      setLit(count);
      if (count >= 8) clearInterval(id);
    }, 350);
    return () => clearInterval(id);
  }, [step, testRun]);

  const goTest = () => {
    setLit(0);
    setTestRun((n) => n + 1);
    setStep('test');
  };

  const strip = () => {
    const score = Math.max(0, Math.round(100 - Math.abs(needle.pos - 50) * 2.5));
    setStripScore(score);
    if (score >= 65) {
      setStep('sort');
    } else if (score >= 50) {
      setStripState('weak');
    } else if (availableConnectors > 0) {
      onConsumeConnector();
      setFailed((n) => n + 1);
      setStripState('damaged');
    } else {
      setStripState('empty');
    }
  };

  const tapWire = (i: number) => {
    if (selected === null) return setSelected(i);
    const next = [...order];
    [next[selected], next[i]] = [next[i], next[selected]];
    setOrder(next);
    setSelected(null);
  };

  const animateThen = (next: () => void) => {
    setBusy(true);
    timer.current = setTimeout(() => {
      setBusy(false);
      next();
    }, 800);
  };

  const recut = () => {
    if (availableConnectors <= 0) return;
    onConsumeConnector();
    setFailed((n) => n + 1);
    setStripState('aim');
    setStep('strip');
  };

  const finish = () => {
    if (done.current) return;
    done.current = true;
    onComplete({
      ...task,
      currentStep: 'test',
      stripScore,
      wireOrder: order,
      trimAligned: true,
      crimped: true,
      testerPassed: true,
      failedConnectorsCount: failed,
    });
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Krimping kabel LAN"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#64F7B8]/30 bg-[#051214] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-slate-100 sm:rounded-3xl"
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#64F7B8]">
              <Cable size={20} /> Krimping LAN
            </h2>
            <p className="text-xs text-slate-400">
              {task.customerName} · {task.cableLengthMeters} m · Konektor: {availableConnectors}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-2">
            <X size={20} />
          </button>
        </div>

        <div className="mb-4 grid grid-cols-5 gap-1 text-center text-[10px]">
          {STEPS.map((s, i) => (
            <div key={s.id} className={i <= stepIndex ? 'text-[#64F7B8]' : 'text-slate-500'}>
              <div className={`mb-1 h-1 rounded ${i <= stepIndex ? 'bg-[#64F7B8]' : 'bg-slate-700'}`} />
              {s.label}
            </div>
          ))}
        </div>

        {step === 'strip' && (
          <div className="space-y-4">
            <p className="text-sm">Hentikan jarum di zona hijau untuk mengupas jaket kabel.</p>
            <div className="relative h-10 overflow-hidden rounded-lg bg-slate-800">
              <div className="absolute inset-y-0 left-[36%] w-[28%] bg-[#64F7B8]/40" />
              <div className="absolute inset-y-0 w-1 -translate-x-1/2 bg-white" style={{ left: `${needle.pos}%` }} />
            </div>
            {stripState === 'aim' ? (
              <button type="button" className={BTN} onClick={strip}>
                <Scissors size={18} /> Kupas!
              </button>
            ) : (
              <>
                <p className="text-sm text-amber-300">
                  Skor {stripScore}.{' '}
                  {stripState === 'weak' && 'Jaket belum terkupas bersih, coba lagi.'}
                  {stripState === 'damaged' && 'Tembaga tergores! 1 konektor terpakai.'}
                  {stripState === 'empty' && 'Tembaga tergores dan konektor habis. Beli konektor dulu.'}
                </p>
                <button
                  type="button"
                  className={BTN}
                  disabled={stripState === 'empty' && availableConnectors <= 0}
                  onClick={() => setStripState('aim')}
                >
                  Ulangi
                </button>
              </>
            )}
          </div>
        )}

        {step === 'sort' && (
          <div className="space-y-4">
            <p className="text-sm">Tap satu kabel, lalu tap posisi tujuan untuk menukar.</p>
            <div className="grid grid-cols-8 gap-1">
              {order.map((id, i) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => tapWire(i)}
                  aria-label={`Pin ${i + 1}: ${wireSpec(id).label}`}
                  className={`flex flex-col items-center gap-1 rounded-lg border-2 p-0.5 ${selected === i ? 'border-[#64F7B8] bg-[#64F7B8]/20' : 'border-transparent'}`}
                >
                  <span className="text-[10px]">{i + 1}</span>
                  <span className="h-28 w-4 rounded" style={{ background: wireBg(id) }} />
                  <span className="w-full break-words text-[8px] leading-tight">{wireSpec(id).shortLabel}</span>
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-[#64F7B8]/20 p-3">
              <p className="mb-2 text-xs font-bold text-[#64F7B8]">Panduan T568B</p>
              <ol className="grid grid-cols-2 gap-1 text-xs">
                {T568B_CORRECT_ORDER.map((id, i) => (
                  <li key={id} className="flex items-center gap-2">
                    <span className="h-3 w-5 rounded-sm" style={{ background: wireBg(id) }} />
                    {i + 1}. {wireSpec(id).label}
                  </li>
                ))}
              </ol>
            </div>
            <button type="button" className={BTN} onClick={() => setStep('trim')}>
              <Check size={18} /> Susunan Selesai
            </button>
          </div>
        )}

        {step === 'trim' && (
          <div className="space-y-4">
            <p className="text-sm">Ratakan ujung kedelapan kabel.</p>
            <div className="relative flex h-40 items-end justify-center gap-2">
              {order.map((id, i) => (
                <span
                  key={id}
                  className="w-4 rounded-t transition-all duration-700"
                  style={{ background: wireBg(id), height: busy ? 96 : 104 + ((i * 17) % 40) }}
                />
              ))}
              <div
                className="absolute inset-x-6 h-1 bg-slate-200 transition-all duration-500"
                style={{ top: busy ? 60 : 0 }}
              />
            </div>
            <button type="button" className={BTN} disabled={busy} onClick={() => animateThen(() => setStep('crimp'))}>
              <Scissors size={18} /> Potong Rata
            </button>
          </div>
        )}

        {step === 'crimp' && (
          <div className="space-y-4">
            <p className="text-sm">Kabel sudah masuk konektor. Tekan tang crimping.</p>
            <div className="mx-auto w-56 rounded-xl border-2 border-white/40 bg-white/10 p-3">
              <div className="grid grid-cols-8 gap-1">
                {order.map((id, i) => (
                  <div key={id} className="flex flex-col items-center">
                    <span className="text-[10px]">{i + 1}</span>
                    <span
                      className="h-5 w-3 bg-amber-300 transition-transform duration-500"
                      style={{ transform: busy ? 'translateY(10px)' : 'none' }}
                    />
                    <span className="h-24 w-3" style={{ background: wireBg(id) }} />
                  </div>
                ))}
              </div>
            </div>
            <button type="button" className={BTN} disabled={busy} onClick={() => animateThen(goTest)}>
              <Wrench size={18} /> Tekan Tang Crimping
            </button>
          </div>
        )}

        {step === 'test' && (
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-sm">
              <Zap size={16} className="text-[#64F7B8]" /> LAN Tester
            </p>
            <div className="grid grid-cols-8 gap-1 text-center text-xs">
              {result.pinResults.map((ok, i) => (
                <div key={i}>
                  <div
                    className={`mx-auto mb-1 h-6 w-6 rounded-full ${i >= lit ? 'bg-slate-700' : ok ? 'bg-[#64F7B8] shadow-[0_0_10px_#64F7B8]' : 'bg-red-500 shadow-[0_0_10px_#ef4444]'}`}
                  />
                  {i + 1}
                </div>
              ))}
            </div>
            {lit >= 8 && result.isValid && (
              <button type="button" className={BTN} onClick={finish}>
                <Check size={18} /> Kabel Lolos, Selesai
              </button>
            )}
            {lit >= 8 && !result.isValid && (
              <>
                <ul className="rounded-xl bg-red-950/60 p-3 text-xs text-red-200">
                  {result.pinResults.map((ok, i) =>
                    ok ? null : (
                      <li key={i}>
                        Pin {i + 1} tertukar: terpasang {wireSpec(order[i]).label}, seharusnya{' '}
                        {wireSpec(T568B_CORRECT_ORDER[i]).label}
                      </li>
                    ),
                  )}
                </ul>
                <button type="button" className={BTN} disabled={availableConnectors <= 0} onClick={recut}>
                  <Scissors size={18} /> {availableConnectors > 0 ? 'Potong Ulang (1 konektor)' : 'Konektor Habis'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
