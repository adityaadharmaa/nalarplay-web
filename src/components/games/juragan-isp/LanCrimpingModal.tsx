import { playCrimpClick, playLanTesterBeep, playWireSortTick } from '@/lib/juraganSfx';
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, HelpCircle, RotateCcw, Scissors, Sparkles, Wifi, Wrench, X, Zap } from 'lucide-react';
import type { LanCrimpingTask, T568BWireColor } from './types';

export interface LanCrimpingModalProps {
  task: LanCrimpingTask;
  availableConnectors: number;
  onConsumeConnector: () => void;
  onComplete: () => void;
  onClose: () => void;
}

interface WireMeta {
  id: T568BWireColor;
  short: string;
  label: string;
  primary: string;
  stripe: string | null;
}

const T568B_WIRES: WireMeta[] = [
  { id: 'putih_oranye', short: 'P-Org', label: 'Putih - Oranye', primary: '#F8FAFC', stripe: '#F97316' },
  { id: 'oranye', short: 'Org', label: 'Oranye', primary: '#F97316', stripe: null },
  { id: 'putih_hijau', short: 'P-Hju', label: 'Putih - Hijau', primary: '#F8FAFC', stripe: '#22C55E' },
  { id: 'biru', short: 'Biru', label: 'Biru', primary: '#2563EB', stripe: null },
  { id: 'putih_biru', short: 'P-Biru', label: 'Putih - Biru', primary: '#F8FAFC', stripe: '#2563EB' },
  { id: 'hijau', short: 'Hju', label: 'Hijau', primary: '#22C55E', stripe: null },
  { id: 'putih_cokelat', short: 'P-Ckl', label: 'Putih - Cokelat', primary: '#F8FAFC', stripe: '#78350F' },
  { id: 'cokelat', short: 'Ckl', label: 'Cokelat', primary: '#78350F', stripe: null },
];

const WIRE_MAP: Record<T568BWireColor, WireMeta> = Object.fromEntries(
  T568B_WIRES.map((w) => [w.id, w]),
) as Record<T568BWireColor, WireMeta>;

function shuffleWires(): T568BWireColor[] {
  const arr = T568B_WIRES.map((w) => w.id);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  if (arr.every((id, idx) => id === T568B_WIRES[idx].id)) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

function createCuttingMatTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#195E48';
  ctx.fillRect(0, 0, 1024, 1024);

  // Border frame
  ctx.strokeStyle = 'rgba(226, 252, 239, 0.75)';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 952, 952);

  // Sub-grid
  ctx.strokeStyle = 'rgba(226, 252, 239, 0.14)';
  ctx.lineWidth = 1.5;
  for (let p = 36; p <= 988; p += 28) {
    ctx.beginPath();
    ctx.moveTo(p, 36);
    ctx.lineTo(p, 988);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(36, p);
    ctx.lineTo(988, p);
    ctx.stroke();
  }

  // Major grid
  ctx.strokeStyle = 'rgba(226, 252, 239, 0.42)';
  ctx.lineWidth = 2.5;
  for (let p = 36; p <= 988; p += 112) {
    ctx.beginPath();
    ctx.moveTo(p, 36);
    ctx.lineTo(p, 988);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(36, p);
    ctx.lineTo(988, p);
    ctx.stroke();
  }

  // Angle guide lines in center
  ctx.save();
  ctx.translate(512, 560);
  ctx.strokeStyle = 'rgba(226, 252, 239, 0.28)';
  ctx.setLineDash([10, 8]);
  [-60, -45, -30, 30, 45, 60].forEach((deg) => {
    const rad = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.sin(rad) * 320, -Math.cos(rad) * 320);
    ctx.stroke();
  });
  ctx.restore();

  // Labels
  ctx.fillStyle = 'rgba(226, 252, 239, 0.72)';
  ctx.font = 'bold 22px monospace';
  ctx.fillText('NALARPLAY WORKBENCH • T568B CUTTING MAT (CM)', 54, 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function createWireTexture(meta: WireMeta): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = meta.primary;
  ctx.fillRect(0, 0, 64, 256);

  if (meta.stripe) {
    ctx.fillStyle = meta.stripe;
    for (let y = -64; y < 320; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 24);
      ctx.lineTo(64, y + 40);
      ctx.lineTo(0, y + 16);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

type StepKey = 'strip' | 'sort' | 'trim' | 'crimp' | 'test';

const STEPS: { key: StepKey; label: string }[] = [
  { key: 'strip', label: '1. Kupas' },
  { key: 'sort', label: '2. Urutkan' },
  { key: 'trim', label: '3. Potong' },
  { key: 'crimp', label: '4. Crimp' },
  { key: 'test', label: '5. Tester' },
];

export function LanCrimpingModal({
  task,
  availableConnectors,
  onConsumeConnector,
  onComplete,
  onClose,
}: LanCrimpingModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [step, setStep] = useState<StepKey>('strip');
  const [wires, setWires] = useState<T568BWireColor[]>(() =>
    task.wireOrder && task.wireOrder.length === 8 ? [...task.wireOrder] : shuffleWires(),
  );
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [testerLitCount, setTesterLitCount] = useState(0);
  const [hint, setHint] = useState('Ketuk tombol Kupas Jaket untuk mengupas pelindung kabel UTP.');

  // Ref state untuk loop animasi Three.js tanpa re-mount scene
  const animState = useRef({
    step: 'strip' as StepKey,
    wires: wires,
    selectedSlot: null as number | null,
    actionPulse: 0,
    testerLit: 0,
    camYaw: 0,
    camPitch: 0.78,
    camDist: 7.4,
  });

  useEffect(() => {
    animState.current.step = step;
    animState.current.wires = wires;
    animState.current.selectedSlot = selectedSlot;
    animState.current.testerLit = testerLitCount;
  }, [step, wires, selectedSlot, testerLitCount]);

  const matchedCount = useMemo(
    () => wires.filter((id, idx) => id === T568B_WIRES[idx].id).length,
    [wires],
  );
  const isOrderValid = matchedCount === 8;

  const vibrate = (ms = 25) => {
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* ignore */
    }
  };

  // Setup Three.js 3D Workbench Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#27383B');
    scene.fog = new THREE.Fog('#27383B', 14, 28);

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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Lighting
    const hemi = new THREE.HemisphereLight('#FFFBEB', '#1E293B', 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.35);
    keyLight.position.set(4.5, 8.5, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#64F7B8', 0.45);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);

    // Meja Kayu & Cutting Mat
    const deskGeo = new THREE.BoxGeometry(18, 0.5, 14);
    const deskMat = new THREE.MeshStandardMaterial({ color: '#B8895A', roughness: 0.78 });
    const desk = new THREE.Mesh(deskGeo, deskMat);
    desk.position.y = -0.28;
    desk.receiveShadow = true;
    scene.add(desk);

    const matTex = createCuttingMatTexture();
    const matGeo = new THREE.BoxGeometry(9.2, 0.06, 7.6);
    const matMaterial = new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.55 });
    const cuttingMat = new THREE.Mesh(matGeo, matMaterial);
    cuttingMat.position.y = 0;
    cuttingMat.receiveShadow = true;
    scene.add(cuttingMat);

    // Properti dekoratif di pinggir meja (gulungan kabel, konektor cadangan)
    const spoolGroup = new THREE.Group();
    const spoolFlange = new THREE.CylinderGeometry(0.95, 0.95, 0.06, 24);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#D6B288', roughness: 0.7 });
    const topFlange = new THREE.Mesh(spoolFlange, woodMat);
    topFlange.position.y = 0.75;
    const botFlange = new THREE.Mesh(spoolFlange, woodMat);
    botFlange.position.y = 0.06;
    const coilMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.76, 0.76, 0.65, 24),
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.45 }),
    );
    coilMesh.position.y = 0.4;
    spoolGroup.add(topFlange, botFlange, coilMesh);
    spoolGroup.position.set(-3.3, 0.03, -2.2);
    scene.add(spoolGroup);

    // Batang utama Kabel UTP Biru
    const jacketMain = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 3.2, 20),
      new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.4 }),
    );
    jacketMain.rotation.x = Math.PI / 2;
    jacketMain.position.set(0, 0.28, 2.1);
    jacketMain.castShadow = true;
    scene.add(jacketMain);

    // Potongan jaket yang dikupas (akan terlepas saat tahap strip)
    const strippedSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.265, 0.265, 1.5, 20),
      new THREE.MeshStandardMaterial({ color: '#0369A1', roughness: 0.4 }),
    );
    strippedSleeve.rotation.x = Math.PI / 2;
    strippedSleeve.position.set(0, 0.28, -0.2);
    strippedSleeve.castShadow = true;
    scene.add(strippedSleeve);

    // 8 Kawat Tembaga Individual (Interaktif di 3D)
    const wireTextures: Record<T568BWireColor, THREE.CanvasTexture> = {} as Record<
      T568BWireColor,
      THREE.CanvasTexture
    >;
    T568B_WIRES.forEach((w) => {
      wireTextures[w.id] = createWireTexture(w);
    });

    const wireMeshes: THREE.Mesh[] = [];
    const wireTipMeshes: THREE.Mesh[] = [];
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      metalness: 0.85,
      roughness: 0.25,
    });

    const jitterLengths = [1.85, 2.05, 1.75, 2.15, 1.9, 2.1, 1.8, 2.0];

    for (let i = 0; i < 8; i++) {
      const geo = new THREE.CylinderGeometry(0.042, 0.042, 1.8, 12);
      const mat = new THREE.MeshStandardMaterial({
        map: wireTextures[wires[i]],
        roughness: 0.35,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.castShadow = true;
      mesh.userData = { slotIndex: i };
      scene.add(mesh);
      wireMeshes.push(mesh);

      // Potongan ujung kawat berlebih (jatuh saat tahap trim)
      const tipGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.45, 10);
      const tipMesh = new THREE.Mesh(tipGeo, copperMat);
      tipMesh.rotation.x = Math.PI / 2;
      tipMesh.userData = { jitter: jitterLengths[i] };
      scene.add(tipMesh);
      wireTipMeshes.push(tipMesh);
    }

    // Konektor RJ45 Transparan + 8 Pin Kuningan
    const rj45Group = new THREE.Group();
    const plugBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.36, 1.15),
      new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        transparent: true,
        opacity: 0.58,
        roughness: 0.15,
      }),
    );
    plugBody.castShadow = true;
    rj45Group.add(plugBody);

    const clipLatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.7),
      new THREE.MeshStandardMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.7 }),
    );
    clipLatch.position.set(0, 0.22, 0.15);
    rj45Group.add(clipLatch);

    const pinMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.32), copperMat);
      pin.position.set((i - 3.5) * 0.1, 0.16, -0.32);
      rj45Group.add(pin);
      pinMeshes.push(pin);
    }
    rj45Group.position.set(0, 0.26, -2.5);
    scene.add(rj45Group);

    // Tang Alat Kerja 3D (Tang Pengupas / Tang Potong / Tang Krimping)
    const toolGroup = new THREE.Group();
    const handleMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      metalness: 0.8,
      roughness: 0.25,
    });
    const jawLeft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.32), steelMat);
    jawLeft.position.set(-0.34, 0, 0);
    const jawRight = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.32), steelMat);
    jawRight.position.set(0.34, 0, 0);
    const gripLeft = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.26), handleMat);
    gripLeft.position.set(-1.15, 0, 0.18);
    gripLeft.rotation.y = 0.22;
    const gripRight = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.22, 0.26), handleMat);
    gripRight.position.set(1.15, 0, 0.18);
    gripRight.rotation.y = -0.22;
    toolGroup.add(jawLeft, jawRight, gripLeft, gripRight);
    toolGroup.position.set(2.4, 0.35, -0.3);
    scene.add(toolGroup);

    // Kotak LAN Cable Tester (LED 1-8)
    const testerGroup = new THREE.Group();
    const testerBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 0.48, 1.35),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4 }),
    );
    testerBox.castShadow = true;
    testerGroup.add(testerBox);

    const ledMats: THREE.MeshStandardMaterial[] = [];
    for (let i = 0; i < 8; i++) {
      const lm = new THREE.MeshStandardMaterial({
        color: '#1E293B',
        emissive: '#000000',
        emissiveIntensity: 0,
      });
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), lm);
      led.position.set((i - 3.5) * 0.26, 0.26, 0.15);
      testerGroup.add(led);
      ledMats.push(lm);
    }
    testerGroup.position.set(0, 0.26, -2.55);
    testerGroup.visible = false;
    scene.add(testerGroup);

    // Raycaster untuk klik langsung kawat 3D saat mengurutkan
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let dragMoved = false;
    let prevX = 0;
    let prevY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragMoved = false;
      prevX = e.clientX;
      prevY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      if (Math.hypot(dx, dy) > 4) dragMoved = true;
      prevX = e.clientX;
      prevY = e.clientY;
      animState.current.camYaw = Math.max(-0.85, Math.min(0.85, animState.current.camYaw - dx * 0.006));
      animState.current.camPitch = Math.max(
        0.38,
        Math.min(1.22, animState.current.camPitch + dy * 0.005),
      );
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasTap = isDragging && !dragMoved;
      isDragging = false;
      if (!wasTap || animState.current.step !== 'sort') return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(wireMeshes, false);
      if (hits.length > 0) {
        const clickedIdx = hits[0].object.userData.slotIndex as number;
        window.dispatchEvent(new CustomEvent('nalarplay-wire-tap', { detail: clickedIdx }));
      }
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const st = animState.current;
      st.actionPulse = Math.max(0, st.actionPulse - dt * 2.5);

      // Update tekstur & posisi 8 kawat
      const spread = st.step === 'sort' ? 0.24 : st.step === 'crimp' || st.step === 'test' ? 0.1 : 0.16;
      const isStripped = st.step !== 'strip';
      const isTrimmed = st.step === 'crimp' || st.step === 'test';

      // Animasi jaket terkupas
      const targetSleevePos = isStripped
        ? new THREE.Vector3(-1.85, 0.26, -0.55)
        : new THREE.Vector3(0, 0.28, -0.2);
      strippedSleeve.position.lerp(targetSleevePos, 0.14);
      strippedSleeve.rotation.y += ((isStripped ? 0.85 : 0) - strippedSleeve.rotation.y) * 0.14;

      for (let i = 0; i < 8; i++) {
        const mesh = wireMeshes[i];
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const wId = st.wires[i];
        if (mat.map !== wireTextures[wId]) {
          mat.map = wireTextures[wId];
          mat.needsUpdate = true;
        }

        const isSel = st.step === 'sort' && st.selectedSlot === i;
        const targetX = (i - 3.5) * spread;
        const targetY = isSel ? 0.56 : 0.24;
        const targetZ = st.step === 'crimp' || st.step === 'test' ? -0.55 : -0.35;

        mesh.position.x += (targetX - mesh.position.x) * 0.18;
        mesh.position.y += (targetY - mesh.position.y) * 0.18;
        mesh.position.z += (targetZ - mesh.position.z) * 0.18;
        mesh.visible = isStripped;

        const tip = wireTipMeshes[i];
        if (!isStripped) {
          tip.visible = false;
        } else if (!isTrimmed) {
          tip.visible = true;
          tip.position.set(mesh.position.x, mesh.position.y, mesh.position.z - 0.95);
          tip.rotation.set(Math.PI / 2, 0, 0);
        } else {
          tip.visible = true;
          tip.position.lerp(new THREE.Vector3((i - 3.5) * 0.35, 0.06, -1.75), 0.12);
          tip.rotation.y = i * 0.5;
        }
      }

      // Posisi RJ45 & Tester
      testerGroup.visible = st.step === 'test';
      if (st.step === 'crimp' || st.step === 'test') {
        rj45Group.position.lerp(new THREE.Vector3(0, 0.26, -1.35), 0.16);
      } else {
        rj45Group.position.lerp(new THREE.Vector3(-2.1, 0.22, -1.9), 0.12);
      }

      // Animasi alat potong / krimping
      if (st.step === 'strip') {
        toolGroup.visible = true;
        toolGroup.position.lerp(new THREE.Vector3(0.95 - st.actionPulse * 0.7, 0.34, -0.2), 0.16);
      } else if (st.step === 'trim') {
        toolGroup.visible = true;
        toolGroup.position.lerp(new THREE.Vector3(0.85 - st.actionPulse * 0.65, 0.34, -1.15), 0.16);
      } else if (st.step === 'crimp') {
        toolGroup.visible = true;
        toolGroup.position.lerp(new THREE.Vector3(0.75 - st.actionPulse * 0.55, 0.38, -1.35), 0.16);
      } else {
        toolGroup.visible = false;
      }

      // LED Tester
      for (let i = 0; i < 8; i++) {
        const lit = st.step === 'test' && i < st.testerLit;
        ledMats[i].color.set(lit ? '#4ADE80' : '#1E293B');
        ledMats[i].emissive.set(lit ? '#22C55E' : '#000000');
        ledMats[i].emissiveIntensity = lit ? 1.8 : 0;
      }

      // Kamera orbit halus
      const { camYaw, camPitch, camDist } = st;
      camera.position.x = Math.sin(camYaw) * Math.cos(camPitch) * camDist;
      camera.position.y = Math.sin(camPitch) * camDist;
      camera.position.z = Math.cos(camYaw) * Math.cos(camPitch) * camDist + 0.2;
      camera.lookAt(0, 0.2, -0.35);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      matTex.dispose();
      Object.values(wireTextures).forEach((t) => t.dispose());
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, []);

  // Event listener klik kawat langsung di 3D
  useEffect(() => {
    const handler = (e: Event) => {
      const idx = (e as CustomEvent<number>).detail;
      handleWireSelect(idx);
    };
    window.addEventListener('nalarplay-wire-tap', handler);
    return () => window.removeEventListener('nalarplay-wire-tap', handler);
  });

  const handleWireSelect = (idx: number) => {
    if (step !== 'sort') return;
    vibrate(18);
    if (selectedSlot === null) {
      setSelectedSlot(idx);
      setHint(`Kawat #${idx + 1} (${WIRE_MAP[wires[idx]].label}) dipilih. Ketuk kawat tujuan.`);
      return;
    }
    if (selectedSlot === idx) {
      setSelectedSlot(null);
      return;
    }
    const next = [...wires];
    [next[selectedSlot], next[idx]] = [next[idx], next[selectedSlot]];
    setWires(next);
    setSelectedSlot(null);
    const ok = next.filter((id, i) => id === T568B_WIRES[i].id).length;
    setHint(
      ok === 8
        ? 'Sempurna! Semua 8 kawat sesuai standar T568B.'
        : `Posisi ditukar • ${ok}/8 kawat sudah pada posisi T568B.`,
    );
  };

  const runStrip = () => {
    vibrate(35);
    animState.current.actionPulse = 1;
    setStep('sort');
    setHint('Ketuk dua kawat (di 3D atau tombol bawah) untuk mengurutkan standar T568B.');
  };

  const runTrim = () => {
    vibrate(35);
    animState.current.actionPulse = 1;
    setStep('crimp');
    setHint('Ujung kawat terpotong rata 1.3 cm. Sekarang tekan tang krimping RJ45.');
  };

  const runCrimp = () => {
    if (availableConnectors < 1) {
      setHint('Stok konektor RJ45 habis! Beli dulu di Toko & NOC.');
      return;
    }
    vibrate(45);
    animState.current.actionPulse = 1;
    onConsumeConnector();
    setStep('test');
    setTesterLitCount(0);
    setHint('RJ45 terkunci! Nyalakan LAN Tester untuk mengecek 8 pin.');
  };

  const runTester = () => {
    vibrate(25);
    setTesterLitCount(0);
    let count = 0;
    const iv = setInterval(() => {
      count += 1;
      setTesterLitCount(count);
      if (count >= 8) {
        clearInterval(iv);
        vibrate(50);
        setHint('LED 1–8 menyala hijau berurutan! Kabel LAN lulus uji.');
      }
    }, 140);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#162426] text-white select-none">
      {/* Header Atas Meja Kerja */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0B1E22] px-3.5 py-2.5 pt-[max(0.65rem,env(safe-area-inset-top))]">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-black text-[#64F7B8]">
            <Wrench size={14} />
            <span>MEJA KERJA 3D • KRIMPING LAN</span>
          </div>
          <div className="text-[11px] font-semibold text-slate-300">
            {task.customerName} • Stok RJ45: {availableConnectors} pcs
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="flex items-center gap-1 rounded-xl border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold"
          >
            <HelpCircle size={13} />
            T568B
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup meja kerja"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/20 bg-white/10"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Stepper 5 Tahap */}
      <div className="grid grid-cols-5 gap-1 bg-[#0F262B] px-3 py-2">
        {STEPS.map((s, idx) => {
          const activeIdx = STEPS.findIndex((x) => x.key === step);
          const done = idx < activeIdx;
          const active = idx === activeIdx;
          return (
            <div
              key={s.key}
              className={`rounded-lg py-1 text-center text-[10px] font-black ${
                active
                  ? 'bg-[#64F7B8] text-[#0B1E22]'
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

      {/* Viewport Kanvas 3D Interaktif */}
      <div className="relative flex-1 overflow-hidden">
        <div ref={mountRef} className="h-full w-full touch-none" />

        {/* Crosshair & Floating Context Card ala Video FRAY */}
        <div className="pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <div className="rounded-xl border border-white/15 bg-[#0B1E22]/85 px-3 py-2 text-[11px] backdrop-blur-sm">
            <div className="font-black text-[#64F7B8]">
              {step === 'strip' && 'Tang Pengupas UTP'}
              {step === 'sort' && `Urutan T568B (${matchedCount}/8 Cocok)`}
              {step === 'trim' && 'Flush Cutter • Presisi 1.3 cm'}
              {step === 'crimp' && 'Konektor RJ45 Cat6'}
              {step === 'test' && `LAN Tester (${testerLitCount}/8 Pin)`}
            </div>
            <div className="mt-0.5 text-slate-200">{hint}</div>
          </div>

          <button
            type="button"
            onClick={() => {
              animState.current.camYaw = 0;
              animState.current.camPitch = 0.78;
            }}
            aria-label="Reset sudut kamera"
            className="pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#0B1E22]/85 text-white"
          >
            <RotateCcw size={15} />
          </button>
        </div>

        {/* Kartu Panduan T568B Opsional */}
        {showGuide && (
          <div className="absolute inset-x-3 bottom-3 rounded-2xl border border-[#64F7B8]/40 bg-[#0B1E22]/95 p-3 text-xs shadow-xl backdrop-blur">
            <div className="mb-2 flex items-center justify-between font-black text-[#64F7B8]">
              <span>Standar Urutan Kabel T568B (Pin 1 → 8)</span>
              <button type="button" onClick={() => setShowGuide(false)}>
                <X size={14} />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {T568B_WIRES.map((w, idx) => (
                <div key={w.id} className="flex items-center gap-2 rounded bg-white/5 px-2 py-1">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full border border-white/40"
                    style={{ backgroundColor: w.stripe ?? w.primary }}
                  />
                  <span>
                    {idx + 1}. {w.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Panel Kontrol Aksi Bawah */}
      <div className="space-y-2.5 border-t border-white/10 bg-[#0B1E22] p-3.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {step === 'strip' && (
          <button
            type="button"
            onClick={runStrip}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FACC15] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
          >
            <Scissors size={17} />
            Kupas Jaket Kabel UTP (2.0 cm)
          </button>
        )}

        {step === 'sort' && (
          <>
            <div className="grid grid-cols-8 gap-1">
              {wires.map((id, idx) => {
                const meta = WIRE_MAP[id];
                const isRight = id === T568B_WIRES[idx].id;
                const isSel = selectedSlot === idx;
                return (
                  <button
                    type="button"
                    key={`${id}-${idx}`}
                    onClick={() => handleWireSelect(idx)}
                    className={`flex flex-col items-center rounded-xl border py-1.5 text-[9px] font-black transition-transform ${
                      isSel
                        ? '-translate-y-1 border-white bg-amber-400 text-[#0B1E22]'
                        : isRight
                          ? 'border-emerald-400 bg-emerald-950/80 text-emerald-200'
                          : 'border-white/20 bg-white/10 text-white'
                    }`}
                  >
                    <span>#{idx + 1}</span>
                    <span
                      className="my-1 h-4 w-2 rounded-full border border-black/30"
                      style={{
                        background: meta.stripe
                          ? `repeating-linear-gradient(45deg, ${meta.primary}, ${meta.primary} 3px, ${meta.stripe} 3px, ${meta.stripe} 6px)`
                          : meta.primary,
                      }}
                    />
                    <span>{meta.short}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={!isOrderValid}
              onClick={() => {
                setStep('trim');
                setHint('Urutan T568B valid! Sekarang potong rata ujung tembaga.');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#0B1E22] disabled:opacity-40"
            >
              <Check size={17} />
              {isOrderValid ? 'Kunci Urutan & Lanjut Potong' : `Urutkan Dulu (${matchedCount}/8 Benar)`}
            </button>
          </>
        )}

        {step === 'trim' && (
          <button
            type="button"
            onClick={runTrim}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#38BDF8] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
          >
            <Scissors size={17} />
            Potong Rata Ujung Kawat (1.3 cm)
          </button>
        )}

        {step === 'crimp' && (
          <button
            type="button"
            disabled={availableConnectors < 1}
            onClick={runCrimp}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF9F1C] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95 disabled:opacity-40"
          >
            <Zap size={17} />
            {availableConnectors > 0
              ? 'Masukkan RJ45 & Tekan Tang Krimping'
              : 'Stok Konektor RJ45 Habis'}
          </button>
        )}

        {step === 'test' &&
          (testerLitCount < 8 ? (
            <button
              type="button"
              onClick={runTester}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
            >
              <Sparkles size={17} />
              Nyalakan LAN Cable Tester (1–8)
            </button>
          ) : (
            <button
              type="button"
              onClick={onComplete}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#0B1E22] active:scale-95"
            >
              <Wifi size={17} />
              Lulus Uji! Lanjut Setup MikroTik
            </button>
          ))}
      </div>
    </div>
  );
}
