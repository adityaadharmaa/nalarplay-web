import { playFusionSplice, playOpmOtdrScan } from '@/lib/juraganSfx';
'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Crosshair, Flame, RotateCcw, Scissors, Sparkles, X, Zap } from 'lucide-react';

export interface FusionSplicingModalProps {
  customerName: string;
  currentDbm: number;
  faultDistanceMeters?: number;
  skipOtdrStep?: boolean;
  onComplete: (newDbm: number) => void;
  onClose: () => void;
}

type SpliceStep = 'otdr_scan' | 'strip_clean' | 'cleave' | 'arc_splice' | 'done';

function createMatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#185944';
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(226, 252, 239, 0.16)';
  ctx.lineWidth = 1.5;
  for (let p = 32; p <= 992; p += 32) {
    ctx.beginPath();
    ctx.moveTo(p, 32);
    ctx.lineTo(p, 992);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(32, p);
    ctx.lineTo(992, p);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(226, 252, 239, 0.45)';
  ctx.lineWidth = 2.5;
  for (let p = 32; p <= 992; p += 128) {
    ctx.beginPath();
    ctx.moveTo(p, 32);
    ctx.lineTo(p, 992);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(32, p);
    ctx.lineTo(992, p);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(226, 252, 239, 0.72)';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('FTTH OTDR & FUSION SPLICING WORKBENCH', 48, 68);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

export function FusionSplicingModal({
  customerName,
  currentDbm,
  faultDistanceMeters,
  skipOtdrStep = false,
  onComplete,
  onClose,
}: FusionSplicingModalProps) {
  const hasOtdrFault = !skipOtdrStep && typeof faultDistanceMeters === 'number' && faultDistanceMeters > 0;
  const targetMeter = faultDistanceMeters ?? 45;

  const mountRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<SpliceStep>(hasOtdrFault ? 'otdr_scan' : 'strip_clean');
  const [otdrCursor, setOtdrCursor] = useState<number>(20);
  const [arcFiring, setArcFiring] = useState(false);
  const [finalDbm] = useState(() => Number(-(17.6 + Math.random() * 1.4).toFixed(1)));
  const [hint, setHint] = useState(() =>
    hasOtdrFault
      ? `Kabel LOS merah (${currentDbm.toFixed(1)} dBm)! Geser kursor OTDR ke lonjakan pantulan titik putus.`
      : `Redaman awal buruk (${currentDbm.toFixed(1)} dBm). Kupas jaket dropcore & usap alkohol.`,
  );

  const otdrDelta = Math.abs(otdrCursor - targetMeter);
  const otdrLocked = otdrDelta <= 3;

  const stepsList: { key: SpliceStep; label: string }[] = hasOtdrFault
    ? [
        { key: 'otdr_scan', label: '1. Lacak OTDR' },
        { key: 'strip_clean', label: '2. Kupas' },
        { key: 'cleave', label: '3. Cleaver' },
        { key: 'arc_splice', label: '4. ARC Splice' },
        { key: 'done', label: '5. Hasil OPM' },
      ]
    : [
        { key: 'strip_clean', label: '1. Kupas & Alkohol' },
        { key: 'cleave', label: '2. Fiber Cleaver' },
        { key: 'arc_splice', label: '3. ARC Splicer' },
        { key: 'done', label: '4. Hasil OPM' },
      ];

  const animRef = useRef({
    step,
    arcFiring: false,
    otdrCursor: 20,
    targetMeter,
    camYaw: 0,
    camPitch: 0.72,
    camDist: 7.2,
  });

  useEffect(() => {
    animRef.current.step = step;
    animRef.current.arcFiring = arcFiring;
    animRef.current.otdrCursor = otdrCursor;
  }, [step, arcFiring, otdrCursor]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1E2D30');
    scene.fog = new THREE.Fog('#1E2D30', 14, 28);

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      50,
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    container.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight('#FFFBEB', '#0F172A', 0.95));
    const dir = new THREE.DirectionalLight('#FFF7ED', 1.3);
    dir.position.set(4, 8, 5);
    dir.castShadow = true;
    scene.add(dir);

    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.5, 14),
      new THREE.MeshStandardMaterial({ color: '#B8895A', roughness: 0.78 }),
    );
    desk.position.y = -0.28;
    desk.receiveShadow = true;
    scene.add(desk);

    const matTex = createMatTexture();
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.06, 7.6),
      new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.55 }),
    );
    mat.receiveShadow = true;
    scene.add(mat);

    // Mesin Fusion Splicer / OTDR Analyzer
    const splicerGroup = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.95, 2.0),
      new THREE.MeshStandardMaterial({ color: '#EAB308', roughness: 0.38 }),
    );
    body.position.y = 0.5;
    body.castShadow = true;
    splicerGroup.add(body);

    const darkDeck = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.14, 1.3),
      new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.45 }),
    );
    darkDeck.position.set(0, 1.0, -0.15);
    splicerGroup.add(darkDeck);

    const screenCanvas = document.createElement('canvas');
    screenCanvas.width = 256;
    screenCanvas.height = 128;
    const sCtx = screenCanvas.getContext('2d')!;
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    const screenMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.55, 0.78),
      new THREE.MeshBasicMaterial({ map: screenTex }),
    );
    screenMesh.position.set(0, 1.05, 0.52);
    screenMesh.rotation.x = -0.95;
    splicerGroup.add(screenMesh);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 1.06, -0.75);
    const lidMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.14, 0.95),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.35 }),
    );
    lidMesh.position.set(0, 0.05, 0.45);
    lidPivot.add(lidMesh);
    splicerGroup.add(lidPivot);

    const arcLight = new THREE.PointLight('#38BDF8', 0, 5);
    arcLight.position.set(0, 1.18, -0.15);
    splicerGroup.add(arcLight);

    const arcCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 14, 14),
      new THREE.MeshBasicMaterial({ color: '#E0F2FE' }),
    );
    arcCore.position.set(0, 1.12, -0.15);
    arcCore.visible = false;
    splicerGroup.add(arcCore);

    splicerGroup.position.set(0, 0.03, -0.35);
    scene.add(splicerGroup);

    const cableMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.6,
    });

    const leftJacket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.3, 14), cableMat);
    leftJacket.rotation.z = Math.PI / 2;
    leftJacket.position.set(-2.35, 1.08, -0.5);
    scene.add(leftJacket);

    const rightJacket = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.3, 14), cableMat);
    rightJacket.rotation.z = Math.PI / 2;
    rightJacket.position.set(2.35, 1.08, -0.5);
    scene.add(rightJacket);

    const leftCore = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.2, 10), glassMat);
    leftCore.rotation.z = Math.PI / 2;
    leftCore.position.set(-0.62, 1.08, -0.5);
    scene.add(leftCore);

    const rightCore = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.2, 10), glassMat);
    rightCore.rotation.z = Math.PI / 2;
    rightCore.position.set(0.62, 1.08, -0.5);
    scene.add(rightCore);

    const cleaverGroup = new THREE.Group();
    const cleaverBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.28, 1.1),
      new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.7, roughness: 0.3 }),
    );
    cleaverBase.position.y = 0.14;
    const cleaverArm = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.14, 0.5),
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.35 }),
    );
    cleaverArm.position.set(0, 0.38, 0);
    cleaverGroup.add(cleaverBase, cleaverArm);
    cleaverGroup.position.set(-2.5, 0.03, 1.45);
    scene.add(cleaverGroup);

    const bottle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.9, 16),
      new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.3 }),
    );
    bottle.position.set(2.8, 0.48, 1.35);
    scene.add(bottle);

    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    const dom = renderer.domElement;

    const onDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onMove = (e: PointerEvent) => {
      if (!isDragging) return;
      animRef.current.camYaw = Math.max(
        -0.85,
        Math.min(0.85, animRef.current.camYaw - (e.clientX - prevX) * 0.006),
      );
      animRef.current.camPitch = Math.max(
        0.38,
        Math.min(1.2, animRef.current.camPitch + (e.clientY - prevY) * 0.005),
      );
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onUp = () => {
      isDragging = false;
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const st = animRef.current;

      sCtx.fillStyle = '#041214';
      sCtx.fillRect(0, 0, 256, 128);
      sCtx.strokeStyle = 'rgba(100, 247, 184, 0.25)';
      sCtx.strokeRect(8, 8, 240, 112);

      if (st.step === 'otdr_scan') {
        // Grafik pantulan laser OTDR 1550nm
        const faultX = 24 + (st.targetMeter / 120) * 204;
        const cursorX = 24 + (st.otdrCursor / 120) * 204;

        sCtx.strokeStyle = '#38BDF8';
        sCtx.lineWidth = 2.5;
        sCtx.beginPath();
        sCtx.moveTo(24, 42);
        sCtx.lineTo(faultX - 4, 52);
        sCtx.lineTo(faultX, 24);
        sCtx.lineTo(faultX + 5, 108);
        sCtx.lineTo(228, 112);
        sCtx.stroke();

        // Garis kursor pemain
        const locked = Math.abs(st.otdrCursor - st.targetMeter) <= 3;
        sCtx.strokeStyle = locked ? '#4ADE80' : '#FACC15';
        sCtx.lineWidth = 2;
        sCtx.beginPath();
        sCtx.moveTo(cursorX, 16);
        sCtx.lineTo(cursorX, 114);
        sCtx.stroke();

        sCtx.fillStyle = locked ? '#4ADE80' : '#FBBF24';
        sCtx.font = 'bold 13px monospace';
        sCtx.fillText(`OTDR 1550nm • KURSOR: ${st.otdrCursor}m`, 18, 22);
      } else {
        const gap = st.step === 'done' ? 0 : st.step === 'arc_splice' ? 6 : 26;
        const yOffset = st.step === 'strip_clean' ? 14 : st.step === 'cleave' ? 5 : 0;
        sCtx.fillStyle = '#38BDF8';
        sCtx.fillRect(24, 56 - yOffset, 104 - gap, 14);
        sCtx.fillRect(128 + gap, 56 + yOffset, 104 - gap, 14);

        sCtx.fillStyle = st.step === 'done' ? '#4ADE80' : '#FBBF24';
        sCtx.font = 'bold 15px monospace';
        sCtx.fillText(
          st.step === 'done'
            ? `LOSS: 0.02 dB | ${finalDbm} dBm`
            : st.arcFiring
              ? 'ARC DISCHARGE...'
              : 'X/Y CORE ALIGNMENT',
          22,
          28,
        );
      }
      screenTex.needsUpdate = true;

      const targetLidRot = st.arcFiring ? 0 : -1.15;
      lidPivot.rotation.x += (targetLidRot - lidPivot.rotation.x) * 0.18;

      arcCore.visible = st.arcFiring;
      arcLight.intensity = st.arcFiring ? 4.5 + Math.random() * 2 : 0;

      const coreX = st.step === 'done' ? 0.56 : 0.68;
      leftCore.position.x += (-coreX - leftCore.position.x) * 0.14;
      rightCore.position.x += (coreX - rightCore.position.x) * 0.14;

      const { camYaw, camPitch, camDist } = st;
      camera.position.x = Math.sin(camYaw) * Math.cos(camPitch) * camDist;
      camera.position.y = Math.sin(camPitch) * camDist;
      camera.position.z = Math.cos(camYaw) * Math.cos(camPitch) * camDist + 0.5;
      camera.lookAt(0, 0.55, 0.1);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      matTex.dispose();
      screenTex.dispose();
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, [finalDbm]);

  const triggerArcSplice = () => {
    setArcFiring(true);
    setHint('Menembakkan busur listrik ARC 2000°C untuk menyatukan inti serat kaca…');
    try {
      navigator.vibrate?.([30, 40, 60]);
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      setArcFiring(false);
      playFusionSplice(); setStep('done');
      setHint(`Sambungan inti sempurna! Redaman OPM turun ke ${finalDbm.toFixed(1)} dBm (IDEAL).`);
    }, 1200);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#162426] text-white select-none">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1E22] px-3.5 py-2.5 pt-[max(0.65rem,env(safe-area-inset-top))]">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-black text-[#FACC15]">
            <Flame size={14} />
            <span>
              {hasOtdrFault ? 'MEJA KERJA 3D • OTDR & SPLICING' : 'MEJA KERJA 3D • FUSION SPLICING'}
            </span>
          </div>
          <div className="text-[11px] font-semibold text-slate-300">
            {customerName} • Redaman Awal: {currentDbm.toFixed(1)} dBm
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup meja kerja"
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10"
        >
          <X size={16} />
        </button>
      </div>

      <div
        className={`grid gap-1 bg-[#0F262B] px-3 py-2 ${
          stepsList.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
        }`}
      >
        {stepsList.map((s, idx) => {
          const activeIdx = stepsList.findIndex((x) => x.key === step);
          const done = idx < activeIdx;
          const active = idx === activeIdx;
          return (
            <div
              key={s.key}
              className={`rounded-lg py-1 text-center text-[10px] font-black ${
                active
                  ? 'bg-[#FACC15] text-[#0B1E22]'
                  : done
                    ? 'bg-emerald-900/70 text-emerald-300'
                    : 'bg-white/5 text-slate-400'
              }`}
            >
              {s.label}
            </div>
          );
        })}
      </div>

      <div className="relative flex-1 overflow-hidden">
        <div ref={mountRef} className="h-full w-full touch-none" />

        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="rounded-xl border border-white/15 bg-[#0B1E22]/85 px-3 py-2 text-[11px] backdrop-blur-sm">
            <div className="font-black text-[#FACC15]">
              {step === 'otdr_scan' &&
                `OTDR Locator • Kursor ${otdrCursor}m ${otdrLocked ? '(TITIK PUTUS TERKUNCI!)' : ''}`}
              {step === 'strip_clean' && 'Fiber Stripper & Alkohol 99%'}
              {step === 'cleave' && 'Precision Fiber Cleaver'}
              {step === 'arc_splice' && 'Fusion Splicer • Siap Tembak ARC'}
              {step === 'done' && `OPM Digital: ${finalDbm.toFixed(1)} dBm (IDEAL)`}
            </div>
            <div className="mt-0.5 text-slate-200">{hint}</div>
          </div>

          <button
            type="button"
            onClick={() => {
              animRef.current.camYaw = 0;
              animRef.current.camPitch = 0.72;
            }}
            aria-label="Reset sudut kamera"
            className="pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#0B1E22]/85 text-white"
          >
            <RotateCcw size={15} />
          </button>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-white/10 bg-[#0B1E22] p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {step === 'otdr_scan' && (
          <>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOtdrCursor((v) => Math.max(5, v - 1))}
                className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-black"
              >
                -1m
              </button>
              <input
                type="range"
                min={5}
                max={120}
                step={1}
                value={otdrCursor}
                onChange={(e) => setOtdrCursor(+e.target.value)}
                className="flex-1 accent-[#FACC15]"
              />
              <button
                type="button"
                onClick={() => setOtdrCursor((v) => Math.min(120, v + 1))}
                className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-black"
              >
                +1m
              </button>
            </div>
            <button
              type="button"
              disabled={!otdrLocked}
              onClick={() => {
                playOpmOtdrScan(); setStep('strip_clean');
                setHint(`Titik putus ditemukan di meter ke-${targetMeter}! Kupas jaket & bersihkan serat.`);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95 disabled:opacity-40"
            >
              <Crosshair size={17} />
              {otdrLocked
                ? `Kunci Lokasi Putus (${otdrCursor}m) & Lanjut Kupas`
                : `Paskan Kursor ke Lonjakan Grafik (${otdrCursor}m)`}
            </button>
          </>
        )}

        {step === 'strip_clean' && (
          <button
            type="button"
            onClick={() => {
              setStep('cleave');
              setHint('Inti serat kaca bersih. Potong ujung serat pada sudut 90° di Fiber Cleaver.');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#38BDF8] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
          >
            <Sparkles size={17} />
            Kupas Dropcore & Usap Alkohol
          </button>
        )}

        {step === 'cleave' && (
          <button
            type="button"
            onClick={() => {
              setStep('arc_splice');
              setHint('Potongan sudut 90.0° presisi! Tekan Tembak ARC untuk menyambung inti.');
            }}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FACC15] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
          >
            <Scissors size={17} />
            Tekan Tuas Fiber Cleaver (90.0°)
          </button>
        )}

        {step === 'arc_splice' && (
          <button
            type="button"
            disabled={arcFiring}
            onClick={triggerArcSplice}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF5A5F] py-3.5 text-sm font-black text-white active:scale-95 disabled:opacity-50"
          >
            <Zap size={17} />
            {arcFiring ? 'Menyatukan Inti Serat (ARC)...' : 'Tembak ARC Fusion Splicer'}
          </button>
        )}

        {step === 'done' && (
          <button
            type="button"
            onClick={() => onComplete(finalDbm)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
          >
            <Check size={17} />
            Sahkan Redaman ({finalDbm.toFixed(1)} dBm)
          </button>
        )}
      </div>
    </div>
  );
}
