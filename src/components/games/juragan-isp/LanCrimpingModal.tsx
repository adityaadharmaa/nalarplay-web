'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Check,
  HelpCircle,
  RotateCcw,
  Scissors,
  Sparkles,
  Wifi,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  playCableSnap,
  playCrimpClick,
  playLanTesterBeep,
  playWireSortTick,
} from '@/lib/juraganSfx';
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

  ctx.fillStyle = '#185A45';
  ctx.fillRect(0, 0, 1024, 1024);

  ctx.strokeStyle = 'rgba(226, 252, 239, 0.72)';
  ctx.lineWidth = 6;
  ctx.strokeRect(36, 36, 952, 952);

  ctx.strokeStyle = 'rgba(226, 252, 239, 0.13)';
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

  ctx.strokeStyle = 'rgba(226, 252, 239, 0.38)';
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

  // Garis penggaris potong 1.3 cm di tengah matras
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.setLineDash([12, 8]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(220, 385);
  ctx.lineTo(804, 385);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('BATAS POTONG RATA 1.3 CM', 540, 374);

  ctx.fillStyle = 'rgba(226, 252, 239, 0.72)';
  ctx.font = 'bold 21px monospace';
  ctx.fillText('NALARPLAY WORKBENCH • T568B CUTTING MAT', 54, 72);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

function createPhoneGuideTexture(currentWires: T568BWireColor[]): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = 580;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#091518';
  ctx.fillRect(0, 0, 360, 580);

  // Header layar HP
  ctx.fillStyle = '#112A30';
  ctx.fillRect(16, 18, 328, 66);
  ctx.fillStyle = '#64F7B8';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('DIAGRAM T568B', 32, 52);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 15px sans-serif';
  ctx.fillText('Pin 1 (Kiri) → Pin 8 (Kanan)', 32, 74);

  // Ilustrasi kepala RJ45 & 8 pin kuningan
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(46, 102, 268, 72);
  for (let i = 0; i < 8; i++) {
    const px = 62 + i * 31;
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(px, 110, 18, 36);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(String(i + 1), px + 4, 164);
  }

  // Daftar 8 warna standar T568B + status kecocokan live
  T568B_WIRES.forEach((w, idx) => {
    const y = 194 + idx * 45;
    const isMatched = currentWires[idx] === w.id;

    ctx.fillStyle = isMatched ? 'rgba(16, 185, 129, 0.24)' : 'rgba(255, 255, 255, 0.06)';
    ctx.fillRect(18, y, 324, 38);

    // Strip warna kabel
    ctx.fillStyle = w.primary;
    ctx.fillRect(28, y + 7, 36, 24);
    if (w.stripe) {
      ctx.fillStyle = w.stripe;
      ctx.fillRect(28, y + 14, 36, 10);
    }

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`${idx + 1}. ${w.label}`, 76, y + 25);

    if (isMatched) {
      ctx.fillStyle = '#64F7B8';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText('✓', 314, y + 25);
    }
  });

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
    for (let y = -64; y < 320; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y + 22);
      ctx.lineTo(64, y + 38);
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
  const [hint, setHint] = useState('Ketuk tombol Kupas Jaket untuk mengupas selubung kabel UTP.');

  const animState = useRef({
    step: 'strip' as StepKey,
    wires,
    selectedSlot: null as number | null,
    stripProgress: 0,
    trimProgress: 0,
    crimpProgress: 0,
    shake: 0,
    testerLit: 0,
    camYaw: 0,
    camPitch: 1.32,
    camDist: 7.2,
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

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1E2D30');
    scene.fog = new THREE.Fog('#1E2D30', 15, 30);

    const camera = new THREE.PerspectiveCamera(
      40,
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

    // Pencahayaan studio top-down ala video referensi
    const hemi = new THREE.HemisphereLight('#FFFBEB', '#0F172A', 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF7ED', 1.4);
    keyLight.position.set(3.5, 9.5, 4.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#64F7B8', 0.45);
    rimLight.position.set(-4.5, 5, -4);
    scene.add(rimLight);

    // Meja Kayu & Cutting Mat
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.5, 14),
      new THREE.MeshStandardMaterial({ color: '#B8895A', roughness: 0.78 }),
    );
    desk.position.y = -0.28;
    desk.receiveShadow = true;
    scene.add(desk);

    const matTex = createCuttingMatTexture();
    const cuttingMat = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.06, 7.6),
      new THREE.MeshStandardMaterial({ map: matTex, roughness: 0.55 }),
    );
    cuttingMat.receiveShadow = true;
    scene.add(cuttingMat);

    // 1. Smartphone Panduan T568B di kiri atas meja kerja (seperti di video)
    const phoneGroup = new THREE.Group();
    const phoneBody = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.1, 2.75),
      new THREE.MeshStandardMaterial({ color: '#0F172A', metalness: 0.6, roughness: 0.3 }),
    );
    phoneBody.castShadow = true;
    phoneGroup.add(phoneBody);

    let phoneTex = createPhoneGuideTexture(animState.current.wires);
    const phoneScreenMat = new THREE.MeshBasicMaterial({ map: phoneTex });
    const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.56), phoneScreenMat);
    phoneScreen.rotation.x = -Math.PI / 2;
    phoneScreen.position.y = 0.055;
    phoneGroup.add(phoneScreen);
    phoneGroup.position.set(-2.55, 0.08, -1.75);
    phoneGroup.rotation.y = 0.08;
    scene.add(phoneGroup);

    // 2. Tumpukan Konektor RJ45 Transparan di kanan bawah meja (seperti di video)
    const pileCoords: [number, number, number][] = [
      [2.25, 1.35, 0.45],
      [2.85, 1.75, -0.35],
      [1.95, 2.05, 1.15],
      [2.65, 2.35, 0.18],
      [3.15, 1.15, -0.85],
    ];
    const sparePlugMat = new THREE.MeshStandardMaterial({
      color: '#E0F2FE',
      transparent: true,
      opacity: 0.62,
      roughness: 0.15,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      metalness: 0.88,
      roughness: 0.22,
    });
    pileCoords.forEach(([px, pz, rot]) => {
      const mini = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.78), sparePlugMat);
      b.castShadow = true;
      const g = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.2), copperMat);
      g.position.set(0, 0.1, -0.22);
      mini.add(b, g);
      mini.position.set(px, 0.15, pz);
      mini.rotation.y = rot;
      scene.add(mini);
    });

    // 3. Batang Utama Kabel UTP Cat6 + Selubung Jaket yang Dikupas
    const jacketMat = new THREE.MeshStandardMaterial({ color: '#0284C7', roughness: 0.38 });
    const jacketMain = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 3.1, 20), jacketMat);
    jacketMain.rotation.x = Math.PI / 2;
    jacketMain.position.set(0, 0.28, 2.05);
    jacketMain.castShadow = true;
    scene.add(jacketMain);

    const strippedSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.268, 0.268, 1.55, 20),
      new THREE.MeshStandardMaterial({ color: '#0369A1', roughness: 0.38 }),
    );
    strippedSleeve.rotation.x = Math.PI / 2;
    strippedSleeve.position.set(0, 0.28, -0.25);
    strippedSleeve.castShadow = true;
    scene.add(strippedSleeve);

    // 4. 8 Kawat Tembaga Individual + Potongan Ujung Kawat (terbang saat dipotong rata)
    const wireTextures: Record<T568BWireColor, THREE.CanvasTexture> = {} as Record<
      T568BWireColor,
      THREE.CanvasTexture
    >;
    T568B_WIRES.forEach((w) => {
      wireTextures[w.id] = createWireTexture(w);
    });

    const wireMeshes: THREE.Mesh[] = [];
    const wireTipMeshes: THREE.Mesh[] = [];
    const tipFlyOffsets = [
      { vx: -0.9, vz: -1.4, rot: 1.6 },
      { vx: -0.4, vz: -1.8, rot: -1.2 },
      { vx: 0.2, vz: -1.6, rot: 2.1 },
      { vx: 0.8, vz: -1.9, rot: -1.8 },
      { vx: -0.7, vz: -1.3, rot: 1.4 },
      { vx: 0.5, vz: -1.5, rot: -2.0 },
      { vx: -0.2, vz: -1.7, rot: 1.9 },
      { vx: 1.0, vz: -1.3, rot: -1.5 },
    ];

    for (let i = 0; i < 8; i++) {
      const geo = new THREE.CylinderGeometry(0.044, 0.044, 1.75, 12);
      const mat = new THREE.MeshStandardMaterial({
        map: wireTextures[wires[i]],
        roughness: 0.32,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.castShadow = true;
      mesh.userData = { slotIndex: i };
      scene.add(mesh);
      wireMeshes.push(mesh);

      const tipGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.48, 10);
      const tipMat = new THREE.MeshStandardMaterial({
        map: wireTextures[wires[i]],
        roughness: 0.35,
      });
      const tipMesh = new THREE.Mesh(tipGeo, tipMat);
      tipMesh.rotation.x = Math.PI / 2;
      scene.add(tipMesh);
      wireTipMeshes.push(tipMesh);
    }

    // 5. Konektor RJ45 Transparan Aktif + 8 Pin Kuningan Bergerak
    const rj45Group = new THREE.Group();
    const plugBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.36, 1.18),
      new THREE.MeshStandardMaterial({
        color: '#E0F2FE',
        transparent: true,
        opacity: 0.54,
        roughness: 0.12,
      }),
    );
    plugBody.castShadow = true;
    rj45Group.add(plugBody);

    const clipLatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.12, 0.72),
      new THREE.MeshStandardMaterial({ color: '#BAE6FD', transparent: true, opacity: 0.72 }),
    );
    clipLatch.position.set(0, 0.22, 0.15);
    rj45Group.add(clipLatch);

    const pinMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const pin = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.14, 0.34), copperMat);
      pin.position.set((i - 3.5) * 0.1, 0.18, -0.32);
      rj45Group.add(pin);
      pinMeshes.push(pin);
    }
    rj45Group.position.set(2.25, 0.22, 1.35);
    scene.add(rj45Group);

    // 6. Tang Crimping & Pemotong Berengsel (rahang membuka/menutup nyata)
    const toolGroup = new THREE.Group();
    const handleMat = new THREE.MeshStandardMaterial({ color: '#FACC15', roughness: 0.4 });
    const steelMat = new THREE.MeshStandardMaterial({
      color: '#94A3B8',
      metalness: 0.85,
      roughness: 0.22,
    });

    const upperArm = new THREE.Group();
    const jawTop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.34), steelMat);
    jawTop.position.set(-0.36, 0, -0.14);
    const gripTop = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.2, 0.26), handleMat);
    gripTop.position.set(0.78, 0, -0.24);
    gripTop.rotation.y = -0.16;
    upperArm.add(jawTop, gripTop);

    const lowerArm = new THREE.Group();
    const jawBot = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.34), steelMat);
    jawBot.position.set(-0.36, 0, 0.14);
    const gripBot = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.2, 0.26), handleMat);
    gripBot.position.set(0.78, 0, 0.24);
    gripBot.rotation.y = 0.16;
    lowerArm.add(jawBot, gripBot);

    const pivotBolt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 14), steelMat);
    toolGroup.add(upperArm, lowerArm, pivotBolt);
    toolGroup.position.set(2.4, 0.38, -0.25);
    scene.add(toolGroup);

    // 7. Kotak LAN Cable Tester (LED 1-8)
    const testerGroup = new THREE.Group();
    const testerBox = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.5, 1.4),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.38 }),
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
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), lm);
      led.position.set((i - 3.5) * 0.26, 0.27, 0.15);
      testerGroup.add(led);
      ledMats.push(lm);
    }
    testerGroup.position.set(0, 0.26, -2.55);
    testerGroup.visible = false;
    scene.add(testerGroup);

    // Raycaster untuk ketuk kawat langsung di kanvas 3D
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
        0.45,
        Math.min(1.42, animState.current.camPitch + dy * 0.005),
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

    let lastRenderedWiresKey = animState.current.wires.join(',');
    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const st = animState.current;

      // Perbarui layar HP T568B jika urutan kabel berubah
      const wiresKey = st.wires.join(',');
      if (wiresKey !== lastRenderedWiresKey) {
        lastRenderedWiresKey = wiresKey;
        const nextTex = createPhoneGuideTexture(st.wires);
        phoneScreenMat.map = nextTex;
        phoneScreenMat.needsUpdate = true;
        phoneTex.dispose();
        phoneTex = nextTex;
      }

      // Kemajuan animasi tiap fase secara mulus
      if (st.step !== 'strip') {
        st.stripProgress = Math.min(1, st.stripProgress + dt * 3.4);
      }
      if (st.step === 'crimp' || st.step === 'test') {
        st.trimProgress = Math.min(1, st.trimProgress + dt * 3.6);
      }
      if (st.step === 'test') {
        st.crimpProgress = Math.min(1, st.crimpProgress + dt * 3.2);
      }
      st.shake = Math.max(0, st.shake - dt * 4.5);

      // Animasi jaket terlepas & berputar ke kiri
      const sp = st.stripProgress;
      strippedSleeve.position.set(-1.95 * sp, 0.28 + Math.sin(sp * Math.PI) * 0.25, -0.25 - 0.35 * sp);
      strippedSleeve.rotation.y = sp * 1.15;
      strippedSleeve.rotation.z = sp * 0.35;

      // Lebar kipas kabel: mengembang saat sort, menyempit rapat saat masuk RJ45
      const fanSpread =
        st.step === 'sort'
          ? 0.25
          : st.step === 'crimp' || st.step === 'test'
            ? 0.095
            : 0.18;

      for (let i = 0; i < 8; i++) {
        const mesh = wireMeshes[i];
        const mat = mesh.material as THREE.MeshStandardMaterial;
        const wId = st.wires[i];
        if (mat.map !== wireTextures[wId]) {
          mat.map = wireTextures[wId];
          mat.needsUpdate = true;
        }

        const isSel = st.step === 'sort' && st.selectedSlot === i;
        const targetX = (i - 3.5) * fanSpread * sp;
        const targetY = isSel ? 0.58 : 0.25;
        const targetZ = st.step === 'crimp' || st.step === 'test' ? -0.62 : -0.35;

        mesh.position.x += (targetX - mesh.position.x) * 0.22;
        mesh.position.y += (targetY - mesh.position.y) * 0.22;
        mesh.position.z += (targetZ - mesh.position.z) * 0.22;
        mesh.rotation.y = ((i - 3.5) * 0.06) * (st.step === 'sort' ? 1 : 0.15);
        mesh.visible = sp > 0.05;

        // Potongan ujung kawat berlebih: sebelum potong menyatu di ujung, sesudah potong terpental ke meja
        const tip = wireTipMeshes[i];
        const tipMat = tip.material as THREE.MeshStandardMaterial;
        if (tipMat.map !== wireTextures[wId]) {
          tipMat.map = wireTextures[wId];
          tipMat.needsUpdate = true;
        }

        if (sp <= 0.15) {
          tip.visible = false;
        } else if (st.trimProgress <= 0.01) {
          tip.visible = true;
          tip.position.set(mesh.position.x, mesh.position.y, mesh.position.z - 0.98);
          tip.rotation.set(Math.PI / 2, mesh.rotation.y, 0);
        } else {
          const tp = st.trimProgress;
          const fly = tipFlyOffsets[i];
          tip.visible = true;
          tip.position.set(
            mesh.position.x + fly.vx * tp,
            0.06 + Math.sin(tp * Math.PI) * 0.42,
            -1.35 + fly.vz * tp,
          );
          tip.rotation.set(Math.PI / 2, fly.rot * tp, tp * 1.4);
        }
      }

      // Posisi konektor RJ45: meluncur dari tumpukan kanan bawah ke ujung 8 kabel
      testerGroup.visible = st.step === 'test';
      if (st.step === 'crimp' || st.step === 'test') {
        const targetZ = st.step === 'test' ? -1.62 : -1.36;
        rj45Group.position.lerp(new THREE.Vector3(0, 0.26, targetZ), 0.2);
        rj45Group.rotation.y += (0 - rj45Group.rotation.y) * 0.2;
      } else {
        rj45Group.position.lerp(new THREE.Vector3(2.25, 0.22, 1.35), 0.15);
        rj45Group.rotation.y += (0.45 - rj45Group.rotation.y) * 0.15;
      }

      // 8 Pin kuningan RJ45 turun tertekan ke dalam kawat saat crimp selesai
      const pinY = 0.18 - st.crimpProgress * 0.065;
      for (let i = 0; i < 8; i++) {
        pinMeshes[i].position.y = pinY;
      }

      // Gerakan Tang Pengupas / Tang Potong / Tang Crimping dari sisi kanan
      if (st.step === 'strip') {
        toolGroup.visible = true;
        toolGroup.position.lerp(new THREE.Vector3(1.15, 0.36, -0.25), 0.18);
        upperArm.rotation.y = 0.18;
        lowerArm.rotation.y = -0.18;
      } else if (st.step === 'trim') {
        toolGroup.visible = true;
        toolGroup.position.lerp(new THREE.Vector3(0.82, 0.36, -1.18), 0.2);
        upperArm.rotation.y = 0.22;
        lowerArm.rotation.y = -0.22;
      } else if (st.step === 'crimp') {
        toolGroup.visible = true;
        toolGroup.position.lerp(new THREE.Vector3(0.68, 0.38, -1.36), 0.2);
        upperArm.rotation.y = 0.24;
        lowerArm.rotation.y = -0.24;
      } else if (st.step === 'test' && st.crimpProgress < 0.95) {
        toolGroup.visible = true;
        const clampRatio = 1 - Math.sin(st.crimpProgress * Math.PI);
        upperArm.rotation.y = 0.24 * clampRatio;
        lowerArm.rotation.y = -0.24 * clampRatio;
      } else {
        toolGroup.visible = false;
      }

      // LED LAN Tester 1-8
      for (let i = 0; i < 8; i++) {
        const lit = st.step === 'test' && i < st.testerLit;
        ledMats[i].color.set(lit ? '#4ADE80' : '#1E293B');
        ledMats[i].emissive.set(lit ? '#22C55E' : '#000000');
        ledMats[i].emissiveIntensity = lit ? 1.9 : 0;
      }

      // Kamera top-down dengan micro-shake saat jepit tang
      const shakeX = (Math.random() - 0.5) * 0.14 * st.shake;
      const shakeZ = (Math.random() - 0.5) * 0.14 * st.shake;
      const { camYaw, camPitch, camDist } = st;
      camera.position.x = Math.sin(camYaw) * Math.cos(camPitch) * camDist + shakeX;
      camera.position.y = Math.sin(camPitch) * camDist;
      camera.position.z = Math.cos(camYaw) * Math.cos(camPitch) * camDist + 0.15 + shakeZ;
      camera.lookAt(shakeX, 0.2, -0.35 + shakeZ);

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
      phoneTex.dispose();
      Object.values(wireTextures).forEach((t) => t.dispose());
      renderer.dispose();
      if (dom.parentNode === container) container.removeChild(dom);
    };
  }, []);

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
    playWireSortTick(idx);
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
        ? 'Sempurna! Semua 8 kawat sesuai diagram HP T568B.'
        : `Posisi ditukar • ${ok}/8 kawat sudah sesuai diagram T568B.`,
    );
  };

  const runStrip = () => {
    vibrate(35);
    playCrimpClick();
    setTimeout(() => playCableSnap(), 160);
    animState.current.shake = 0.65;
    setStep('sort');
    setHint('Cocokkan warna kabel dengan layar HP di meja kerja (ketuk 2 kawat untuk tukar).');
  };

  const runTrim = () => {
    vibrate(40);
    playCrimpClick();
    animState.current.shake = 0.85;
    setStep('crimp');
    setHint('Ujung tembaga terpotong rata 1.3 cm! Sekarang masukkan konektor RJ45 & jepit.');
  };

  const runCrimp = () => {
    if (availableConnectors < 1) {
      setHint('Stok konektor RJ45 habis! Beli dulu di Toko & NOC.');
      return;
    }
    vibrate(55);
    playCableSnap();
    setTimeout(() => playCrimpClick(), 180);
    animState.current.shake = 1.15;
    onConsumeConnector();
    setStep('test');
    setTesterLitCount(0);
    setHint('Pin kuningan RJ45 terkunci rapat! Nyalakan LAN Tester untuk uji 8 pin.');
  };

  const runTester = () => {
    vibrate(25);
    setTesterLitCount(0);
    let count = 0;
    const iv = setInterval(() => {
      count += 1;
      setTesterLitCount(count);
      playWireSortTick(count - 1);
      if (count >= 8) {
        clearInterval(iv);
        vibrate(50);
        playLanTesterBeep(true);
        setHint('LED 1–8 menyala hijau berurutan! Kabel LAN lulus uji.');
      }
    }, 130);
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
              animState.current.camPitch = 1.32;
            }}
            aria-label="Reset sudut kamera"
            className="pointer-events-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-[#0B1E22]/85 text-white"
          >
            <RotateCcw size={15} />
          </button>
        </div>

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
                playWireSortTick(7);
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
