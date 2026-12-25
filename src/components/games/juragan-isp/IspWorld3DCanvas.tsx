'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type {
  BackboneCutEvent,
  CustomerHouse,
  FleetTier,
  IspCompanyProfile,
  PoleNode,
  RegionId,
  TechnicianUnit,
  WeatherType,
} from './types';
import { NOC_COORDINATES } from './constants';

export interface IspWorld3DCanvasProps {
  company: IspCompanyProfile | null;
  regionId?: RegionId;
  poles: PoleNode[];
  customers: CustomerHouse[];
  weather: WeatherType;
  selectedPoleId: string | null;
  selectedCustomerId: string | null;
  cablingModeActive: boolean;
  draftPolePath: string[];
  onSelectPole: (poleId: string) => void;
  onSelectCustomer: (customerId: string) => void;
  placingPoleMode?: boolean;
  draftPolePos?: XZ | null;
  onSelectGroundPoint?: (pt: XZ) => void;
  backboneCut?: BackboneCutEvent | null;
  technicians?: TechnicianUnit[];
  fleetTier?: FleetTier;
  fleetLivery?: 'default' | 'cyber_mint' | 'royal_gold' | 'crimson_turbo';
  olt100gUnlocked?: boolean;
  wirelessLinks?: Array<{ id: string; x: number; z: number; frequency: string }>;
}

export type XZ = { x: number; z: number };
type Pick = { type: 'pole' | 'customer'; id: string };
type Anim = (t: number) => void;

const rec = (o: unknown) => (o ?? {}) as Record<string, unknown>;

const xz = (o: unknown): XZ => {
  const r = rec(o);
  const p = rec(r.position ?? r.coordinates ?? r);
  return { x: Number(p.x ?? 0), z: Number(p.z ?? p.y ?? 0) };
};

export function getStreetAxes(occupied: XZ[]) {
  const clear = (axis: 'x' | 'z') => {
    const cands = [-18, -15, -12, -9, -6, 6, 9, 12, 15, 18].map(
      (o) => NOC_COORDINATES[axis] + o,
    );
    const gap = (v: number) =>
      Math.min(99, ...occupied.map((o) => Math.abs(o[axis] - v)));
    return cands.reduce((a, b) => (gap(b) > gap(a) ? b : a));
  };
  return { rx: clear('x'), rz: clear('z') };
}

export function validatePolePlacement(
  pt: XZ,
  poles: PoleNode[],
  customers: CustomerHouse[],
  streets: { rx: number; rz: number },
): { valid: boolean; reason: string } {
  if (pt.x < -40 || pt.x > 40 || pt.z < -36 || pt.z > 32) {
    return { valid: false, reason: 'Di luar batas area jaringan.' };
  }
  if (Math.abs(pt.x - streets.rx) < 3.2 || Math.abs(pt.z - streets.rz) < 3.2) {
    return { valid: false, reason: 'Tidak bisa menanam tiang di atas jalan raya.' };
  }
  if (Math.hypot(pt.x - NOC_COORDINATES.x, pt.z - NOC_COORDINATES.z) < 4.5) {
    return { valid: false, reason: 'Terlalu dekat dengan gedung NOC.' };
  }
  if (poles.some((p) => Math.hypot(xz(p).x - pt.x, xz(p).z - pt.z) < 4.5)) {
    return { valid: false, reason: 'Terlalu dekat dengan tiang lain (min 4,5m).' };
  }
  if (customers.some((c) => Math.hypot(xz(c).x - pt.x, xz(c).z - pt.z) < 3.8)) {
    return { valid: false, reason: 'Terlalu dekat dengan bangunan pelanggan.' };
  }
  return { valid: true, reason: 'Lokasi lahan valid untuk tiang ODP ✓' };
}

export function segmentCrossesStreet(
  a: XZ,
  b: XZ,
  streets: { rx: number; rz: number },
): boolean {
  const crossVertical = (a.x - streets.rx) * (b.x - streets.rx) < 0;
  const crossHorizontal = (a.z - streets.rz) * (b.z - streets.rz) < 0;
  return crossVertical || crossHorizontal;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const POLE_H = 5.4;

const mat = (color: number, glow = 0) =>
  new THREE.MeshStandardMaterial({
    color,
    roughness: 0.8,
    emissive: color,
    emissiveIntensity: glow,
  });

function add(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const box = (
  p: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
) => add(p, new THREE.BoxGeometry(w, h, d), m, x, y, z);

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    mesh.geometry?.dispose();
    const list = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    list.forEach((m) => {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    });
  });
  root.clear();
}

function cable(
  parent: THREE.Object3D,
  pts: THREE.Vector3[],
  color: number,
  radius = 0.04,
  sag = 0.6,
  glow = 0.25,
) {
  if (pts.length < 2) return;
  const out: THREE.Vector3[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const s = Math.min(sag, a.distanceTo(b) * 0.1);
    [0.25, 0.5, 0.75, 1].forEach((t) => {
      const v = a.clone().lerp(b, t);
      v.y -= s * 4 * t * (1 - t);
      out.push(v);
    });
  }
  const curve = new THREE.CatmullRomCurve3(out, false, 'centripetal');
  add(
    parent,
    new THREE.TubeGeometry(curve, out.length * 5, radius, 5),
    mat(color, glow),
    0,
    0,
    0,
  );
}

function buildPoleHanger(parent: THREE.Object3D, p: PoleNode, color: number) {
  const { x, z } = xz(p);
  const clampBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.22, 0.045, 6, 16),
    mat(color, 0.7),
  );
  clampBand.rotation.x = Math.PI / 2;
  clampBand.position.set(x, 4.6, z);
  parent.add(clampBand);

  const slackCoil = new THREE.Mesh(
    new THREE.TorusGeometry(0.28, 0.03, 6, 18),
    mat(0x111827, 0.1),
  );
  slackCoil.position.set(x + 0.26, 4.35, z);
  slackCoil.rotation.y = Math.PI / 2;
  parent.add(slackCoil);
}

function signTexture(text: string) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#0b2233';
  g.fillRect(0, 0, 512, 128);
  g.font = 'bold 46px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = '#22e5ff';
  g.shadowBlur = 18;
  g.fillStyle = '#bff8ff';
  g.fillText(text, 256, 64, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildNoc(world: THREE.Group, name: string, anims: Anim[]) {
  const g = new THREE.Group();
  g.position.set(NOC_COORDINATES.x, 0, NOC_COORDINATES.z);
  world.add(g);

  box(g, 5, 3.6, 3.6, mat(0xf1e7d0), 0, 1.8, 0);
  box(g, 5.3, 0.3, 3.9, mat(0x0f766e), 0, 3.75, 0);
  box(g, 2.8, 1.5, 0.05, mat(0x14323f, 0.4), -0.7, 0.9, 1.83);
  add(
    g,
    new THREE.PlaneGeometry(4.6, 1.1),
    new THREE.MeshBasicMaterial({ map: signTexture(name) }),
    0,
    2.65,
    1.84,
  );

  box(g, 0.9, 1.7, 0.5, mat(0x1f2937), 1.7, 0.85, 2.1);
  for (let i = 0; i < 10; i++) {
    const led = box(
      g,
      0.12,
      0.07,
      0.04,
      mat(i % 3 ? 0x22c55e : 0x38bdf8, 1),
      1.45 + (i % 2) * 0.4,
      0.25 + Math.floor(i / 2) * 0.3,
      2.37,
    );
    anims.push((t) => (led.visible = Math.sin(t * 5 + i * 1.7) > -0.5));
  }

  const steel = mat(0xd9dde3);
  [-0.4, 0.4].forEach((x) =>
    [-0.4, 0.4].forEach((z) => {
      const leg = add(
        g,
        new THREE.CylinderGeometry(0.05, 0.05, 4.6, 5),
        steel,
        -1.5 + x * 0.6,
        6.1,
        z * 0.6,
      );
      leg.rotation.set(-z * 0.1, 0, x * 0.1);
    }),
  );
  for (let y = 4.6; y < 8; y += 1.1) {
    box(g, 0.55, 0.06, 0.55, mat(0xdc2626), -1.5, y, 0);
  }
  add(g, new THREE.SphereGeometry(0.35, 12, 8), steel, -1.5, 7.4, 0.4).scale.z = 0.3;
  const tip = add(
    g,
    new THREE.SphereGeometry(0.14, 8, 8),
    mat(0xff3b30, 1.5),
    -1.5,
    8.55,
    0,
  );
  anims.push((t) => (tip.visible = t % 1.4 < 0.7));
}

function buildPole(world: THREE.Group, p: PoleNode, hasRogueOnt: boolean, anims: Anim[]) {
  const g = new THREE.Group();
  const { x, z } = xz(p);
  g.position.set(x, 0, z);
  g.userData.pick = { type: 'pole', id: p.id } satisfies Pick;

  if (p.poleType === 'ducting_hdpe') {
    // Bak Kontrol Handhole Beton Trotoar + Tutup Besi Cor + Patok Marker HDPE Oranye
    box(g, 1.4, 0.22, 1.4, mat(0x94a3b8), 0, 0.11, 0);
    box(
      g,
      0.98,
      0.06,
      0.98,
      mat(hasRogueOnt ? 0xef4444 : 0x1e293b, hasRogueOnt ? 0.6 : 0.12),
      0,
      0.23,
      0,
    );
    // Patok marker HDPE oranye di samping handhole
    add(g, new THREE.CylinderGeometry(0.08, 0.08, 1.15, 8), mat(0xf97316, 0.25), 0.74, 0.58, 0.56);
    add(
      g,
      new THREE.CylinderGeometry(0.086, 0.086, 0.18, 8),
      mat(hasRogueOnt ? 0xef4444 : 0x64f7b8, 1.25),
      0.74,
      1.02,
      0.56,
    );
    if (!p.unlocked) {
      box(g, 0.45, 0.45, 0.45, mat(0xf59e0b, 0.3), 0, 0.45, 0);
    }
    add(
      g,
      new THREE.CylinderGeometry(1.15, 1.15, 1.6, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
      0,
      0.8,
      0,
    );
    world.add(g);
    return;
  }

  const isMandiri = p.poleType === 'mandiri';
  const bodyColor = !p.unlocked ? 0x5b4b6b : isMandiri ? 0x475569 : 0x9ca3af;
  const body = mat(bodyColor);
  add(g, new THREE.CylinderGeometry(0.13, 0.2, POLE_H, 8), body, 0, POLE_H / 2, 0);
  box(g, 1.4, 0.12, 0.14, body, 0, POLE_H - 0.2, 0);
  [-0.6, 0.6].forEach((o) =>
    box(g, 0.1, 0.18, 0.1, mat(0xe5e7eb), o, POLE_H - 0.05, 0),
  );

  // Sabuk identitas Tiang Mandiri (hijau) vs Tiang Sewa (kuning)
  box(g, 0.36, 0.16, 0.36, mat(isMandiri ? 0x10b981 : 0xf59e0b, 0.25), 0, 2.4, 0);
  box(g, 0.34, 0.14, 0.34, mat(0x334155), 0, 4.6, 0);

  if (p.hasOdp) {
    const isUpgraded = (p.odpCapacity ?? 8) >= 16;
    box(g, isUpgraded ? 0.72 : 0.55, 0.8, 0.34, mat(0x111827), 0, 3.6, 0.3);
    const led = box(
      g,
      0.36,
      0.12,
      0.04,
      mat(hasRogueOnt ? 0xef4444 : isUpgraded ? 0xfacc15 : 0x22d3ee, 1.1),
      0,
      3.75,
      0.49,
    );
    if (hasRogueOnt) {
      anims.push((t) => {
        led.visible = Math.sin(t * 14) > 0;
      });
    }
  }
  if (!p.unlocked) {
    box(g, 0.45, 0.45, 0.45, mat(0xf59e0b, 0.3), 0, 1.8, 0);
  }

  add(
    g,
    new THREE.CylinderGeometry(1.05, 1.05, POLE_H, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
    0,
    POLE_H / 2,
    0,
  );
  world.add(g);
}

function buildTechnicianCrew(
  world: THREE.Group,
  technicians: TechnicianUnit[],
  fleetTier: FleetTier,
  fleetLivery: "default" | "cyber_mint" | "royal_gold" | "crimson_turbo" = "default",
  targets: XZ[],
  anims: Anim[],
) {
  technicians.forEach((tech, idx) => {
    const g = new THREE.Group();
    const home = { x: NOC_COORDINATES.x + 3.8 + idx * 1.55, z: NOC_COORDINATES.z + 2.4 };
    g.position.set(home.x, 0, home.z);
    world.add(g);

    const liveryColor =
      fleetLivery === 'cyber_mint'
        ? 0x64f7b8
        : fleetLivery === 'royal_gold'
          ? 0xfacc15
          : fleetLivery === 'crimson_turbo'
            ? 0xf43f5e
            : null;
    const roleColor =
      liveryColor ??
      (tech.role === 'jointer' ? 0xf59e0b : tech.role === 'mikrotik' ? 0x38bdf8 : 0x10b981);

    if (fleetTier === 'pickup') {
      // Mobil Pick-Up Tangga Hidrolik
      box(g, 1.15, 0.65, 2.2, mat(0xf8fafc), 0, 0.48, 0);
      box(g, 1.1, 0.55, 0.95, mat(roleColor), 0, 0.98, 0.45);
      // Tangga fiberglass di atas bak
      box(g, 0.52, 0.14, 2.45, mat(0xfacc15, 0.3), 0, 1.38, -0.1);
      // Roda
      [-0.56, 0.56].forEach((wx) =>
        [-0.7, 0.7].forEach((wz) => {
          const w = add(g, new THREE.CylinderGeometry(0.24, 0.24, 0.16, 10), mat(0x111827), wx, 0.24, wz);
          w.rotation.z = Math.PI / 2;
        }),
      );
      const beacon = add(g, new THREE.SphereGeometry(0.11, 8, 8), mat(0xff9f1c, 1.4), 0, 1.35, 0.55);
      anims.push((t) => {
        beacon.visible = Math.sin(t * 9 + idx) > 0;
      });
    } else {
      // Motor Box Teknisi Lapangan
      box(g, 0.42, 0.45, 1.25, mat(roleColor), 0, 0.42, 0);
      box(g, 0.48, 0.44, 0.48, mat(0x1e293b), 0, 0.76, -0.35);
      // Kepala helm teknisi
      add(g, new THREE.SphereGeometry(0.2, 10, 10), mat(0xfacc15), 0, 1.15, 0.15);
      [-0.45, 0.45].forEach((wz) => {
        const w = add(g, new THREE.CylinderGeometry(0.2, 0.2, 0.12, 10), mat(0x111827), 0, 0.2, wz);
        w.rotation.z = Math.PI / 2;
      });
    }

    const fallbackTarget = targets[idx % Math.max(1, targets.length)];
    const phase = tech.phase ?? (fallbackTarget ? 'en_route' : 'idle');
    const tx = tech.targetX ?? fallbackTarget?.x ?? home.x;
    const tz = tech.targetZ ?? fallbackTarget?.z ?? home.z;
    const stopX = tx + (tx >= home.x ? -1.1 : 1.1);
    const stopZ = tz + 0.9;

    if (phase === 'en_route') {
      g.position.set(home.x, 0, home.z);
      anims.push((t) => {
        const speed = fleetTier === 'pickup' ? 5.5 : 3.8;
        const dx = stopX - g.position.x;
        const dz = stopZ - g.position.z;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ > 0.12) {
          g.rotation.y = Math.atan2(dx, dz);
          const step = Math.min(distXZ, speed * 0.016);
          g.position.x += (dx / distXZ) * step;
          g.position.z += (dz / distXZ) * step;
        } else {
          g.position.set(stopX, 0, stopZ);
          g.rotation.y = Math.atan2(tx - stopX, tz - stopZ);
        }
        void t;
      });
    } else if (phase === 'repairing') {
      g.position.set(stopX, 0, stopZ);
      g.rotation.y = Math.atan2(tx - stopX, tz - stopZ);
      const workPulse = add(
        g,
        new THREE.RingGeometry(0.45, 0.72, 16),
        mat(0x64f7b8, 1.3),
        0,
        0.08,
        0,
      );
      workPulse.rotation.x = -Math.PI / 2;
      anims.push((t) => {
        const s = 0.85 + Math.sin(t * 8 + idx) * 0.25;
        workPulse.scale.set(s, s, 1);
      });
    } else if (phase === 'returning') {
      g.position.set(stopX, 0, stopZ);
      anims.push(() => {
        const speed = fleetTier === 'pickup' ? 5.5 : 3.8;
        const dx = home.x - g.position.x;
        const dz = home.z - g.position.z;
        const distXZ = Math.hypot(dx, dz);
        if (distXZ > 0.12) {
          g.rotation.y = Math.atan2(dx, dz);
          const step = Math.min(distXZ, speed * 0.016);
          g.position.x += (dx / distXZ) * step;
          g.position.z += (dz / distXZ) * step;
        } else {
          g.position.set(home.x, 0, home.z);
        }
      });
    }
  });
}

function houseSize(segment: string) {
  if (segment === 'rumah_tingkat') return { w: 2.6, h: 3.4, d: 2.6 };
  if (segment === 'kos_kosan') return { w: 4.2, h: 3, d: 2.4 };
  if (segment === 'kafe_ruko') return { w: 3.4, h: 2.6, d: 2.8 };
  if (segment === 'villa_hotel') return { w: 4.6, h: 3.2, d: 3.2 };
  if (segment === 'tower_bts') return { w: 2.4, h: 6.2, d: 2.4 };
  return { w: 2.6, h: 1.8, d: 2.4 };
}

const STATUS: Record<string, [number, number]> = {
  available: [0x3b82f6, 3],
  cabling: [0xfacc15, 5],
  opm_check: [0xfacc15, 5],
  mikrotik_setup: [0xfacc15, 5],
  active: [0x22c55e, 0],
  outage_cable: [0xef4444, 10],
  outage_device: [0xef4444, 10],
  upsell_pending: [0xa855f7, 3],
};

function buildHouse(
  world: THREE.Group,
  c: CustomerHouse,
  i: number,
  isBlindedByOdp: boolean,
  anims: Anim[],
) {
  const segment = c.segment as string;
  const { w, h, d } = houseSize(segment);
  const { x, z } = xz(c);
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.userData.pick = { type: 'customer', id: c.id } satisfies Pick;
  world.add(g);

  if (segment === 'tower_bts') {
    box(g, 2.2, 1.6, 2.0, mat(0xe2e8f0), 0, 0.8, 0.5);
    box(g, 2.35, 0.16, 2.15, mat(0x0f766e), 0, 1.68, 0.5);
    const steel = mat(0xf8fafc);
    [-0.45, 0.45].forEach((ox) =>
      [-0.45, 0.45].forEach((oz) => {
        const leg = add(
          g,
          new THREE.CylinderGeometry(0.06, 0.09, 5.4, 6),
          steel,
          ox,
          4.3,
          -0.4 + oz,
        );
        leg.rotation.set(-oz * 0.07, 0, ox * 0.07);
      }),
    );
    for (let y = 2.6; y <= 6.5; y += 1.3) {
      box(g, 0.9, 0.08, 0.9, mat(0xef4444), 0, y, -0.4);
    }
    const beacon = add(
      g,
      new THREE.SphereGeometry(0.24, 10, 10),
      mat(isBlindedByOdp ? 0xef4444 : (STATUS[c.status]?.[0] ?? 0x3b82f6), 1.4),
      0,
      7.3,
      -0.4,
    );
    anims.push((t) => {
      beacon.scale.setScalar(1 + Math.sin(t * 4) * 0.25);
    });
    return;
  }

  const walls = [0xfde7c2, 0xcfe8dc, 0xf6cdbd, 0xd6def5];
  box(g, w, h, d, mat(segment === 'villa_hotel' ? 0xfef3c7 : walls[i % 4]), 0, h / 2, 0);

  const glass = mat(0x3b6478, 0.35);
  const floors = h > 2.8 ? 2 : 1;
  for (let f = 0; f < floors; f++) {
    const cols = segment === 'kos_kosan' || segment === 'villa_hotel' ? 4 : 2;
    for (let k = 0; k < cols; k++) {
      box(
        g,
        0.45,
        0.6,
        0.05,
        glass,
        -w / 2 + ((k + 0.5) * w) / cols,
        1.1 + f * 1.45,
        d / 2 + 0.02,
      );
    }
  }

  if (segment === 'villa_hotel') {
    const roof = add(
      g,
      new THREE.ConeGeometry(0.78, 1.2, 4),
      mat(0xb45309),
      0,
      h + 0.6,
      0,
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w, 1, d);
    box(g, 2.4, 0.12, 1.2, mat(0x38bdf8, 0.45), 0, 0.08, d / 2 + 1.05);
  } else if (segment === 'rumah_biasa' || segment === 'rumah_tingkat') {
    const roof = add(
      g,
      new THREE.ConeGeometry(0.75, 1.1, 4),
      mat(i % 2 ? 0xc2532f : 0x9f3a2c),
      0,
      h + 0.55,
      0,
    );
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(w, 1, d);
  } else {
    box(g, w + 0.2, 0.2, d + 0.2, mat(0x475569), 0, h + 0.1, 0);
    if (segment === 'kafe_ruko') {
      const awning = box(
        g,
        w,
        0.12,
        0.9,
        mat(0xea580c),
        0,
        1.75,
        d / 2 + 0.4,
      );
      awning.rotation.x = 0.25;
      [-1, 1].forEach((s) =>
        add(
          g,
          new THREE.CylinderGeometry(0.35, 0.35, 0.08, 10),
          mat(0x8b5e34),
          s,
          0.6,
          d / 2 + 1,
        ),
      );
    } else {
      add(
        g,
        new THREE.CylinderGeometry(0.45, 0.45, 0.8, 10),
        mat(0xf97316),
        w / 2 - 0.7,
        h + 0.6,
        0,
      );
    }
  }

  const [color, speed] = isBlindedByOdp
    ? [0xef4444, 10]
    : (STATUS[c.status as string] ?? STATUS.available);
  const beacon = add(
    g,
    new THREE.OctahedronGeometry(0.38),
    mat(color, 1),
    0,
    h + 2.1,
    0,
  );
  anims.push((t) => {
    beacon.rotation.y = t;
    beacon.position.y = h + 2.1 + Math.sin(t * 2 + i) * 0.15;
    beacon.scale.setScalar(speed ? 1 + Math.sin(t * speed) * 0.25 : 1);
    if (speed === 10) beacon.visible = Math.sin(t * speed) > -0.3;
  });
}

function backboneLinks(poles: PoleNode[]) {
  const links = new Map<string, [PoleNode, PoleNode]>();
  const byId = new Map(poles.map((p) => [p.id, p]));
  const link = (a: PoleNode, b: PoleNode) =>
    links.set([a.id, b.id].sort().join('|'), [a, b]);

  poles.forEach((p, i) => {
    if (p.connectedFromPoleId) {
      const parentPole = byId.get(p.connectedFromPoleId);
      if (parentPole) {
        link(p, parentPole);
        return;
      }
    }
    if (i > 0) {
      const a = xz(p);
      const dist = (q: PoleNode) => Math.hypot(xz(q).x - a.x, xz(q).z - a.z);
      link(
        p,
        poles.slice(0, i).reduce((best, q) => (dist(q) < dist(best) ? q : best)),
      );
    }
  });
  return [...links.values()];
}

function buildStreets(world: THREE.Group, streets: { rx: number; rz: number }, occupied: XZ[]) {
  const { rx, rz } = streets;
  const asphalt = mat(0x33363d);
  const walk = mat(0xbdb6a8);
  const line = mat(0xfde68a, 0.2);

  box(world, 120, 0.06, 4, asphalt, 0, 0.03, rz);
  box(world, 4, 0.07, 120, asphalt, rx, 0.035, 0);

  [-2.5, 2.5].forEach((o) => {
    box(world, 120, 0.12, 1, walk, 0, 0.02, rz + o);
    box(world, 1, 0.11, 120, walk, rx + o, 0.02, 0);
  });

  for (let v = -56; v <= 56; v += 4) {
    if (Math.abs(v - rx) > 3) box(world, 1.6, 0.02, 0.15, line, v, 0.08, rz);
    if (Math.abs(v - rz) > 3) box(world, 0.15, 0.02, 1.6, line, rx, 0.09, v);
  }

  for (let v = -36; v <= 36; v += 12) {
    if (Math.abs(v - rx) < 4) continue;
    box(world, 0.14, 3.6, 0.14, mat(0x374151), v, 1.8, rz + 2.7);
    box(world, 0.12, 0.12, 1.1, mat(0x374151), v, 3.6, rz + 2.2);
    box(world, 0.35, 0.15, 0.45, mat(0xffd98a, 1), v, 3.5, rz + 1.7);
  }

  for (let i = 0; i < 70; i++) {
    const x = ((i * 37) % 83) - 41;
    const z = ((i * 53) % 79) - 39;
    if (
      Math.abs(x - rx) < 4 ||
      Math.abs(z - rz) < 4 ||
      occupied.some((o) => Math.hypot(o.x - x, o.z - z) < 4)
    ) {
      continue;
    }
    add(world, new THREE.CylinderGeometry(0.15, 0.2, 1, 6), mat(0x7c4a21), x, 0.5, z);
    add(
      world,
      new THREE.IcosahedronGeometry(0.9, 0),
      mat(i % 2 ? 0x2f7d45 : 0x3f9650),
      x,
      1.6,
      z,
    );
  }
}

export function IspWorld3DCanvas(props: IspWorld3DCanvasProps) {
  const {
    company,
    regionId = 'kota_utama',
    poles,
    customers,
    weather,
    selectedPoleId,
    selectedCustomerId,
    cablingModeActive,
    draftPolePath,
    placingPoleMode = false,
    draftPolePos = null,
    backboneCut = null,
    technicians = [],
    fleetTier = 'motor',
    fleetLivery = 'default',
    olt100gUnlocked = false,
    wirelessLinks = [],
  } = props;

  const hostRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Pick | null>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  const ctx = useRef<{
    world: THREE.Group;
    overlay: THREE.Group;
    groundMat: THREE.MeshStandardMaterial;
    anims: Anim[];
    weather: string;
  } | null>(null);

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.shadowMap.enabled = true;
    renderer.domElement.style.cssText = 'display:block;touch-action:none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const sky = new THREE.Color(0x9fd6f2);
    scene.background = sky;
    const fog = new THREE.Fog(sky.getHex(), 60, 150);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(48, 1, 0.5, 300);
    const hemi = new THREE.HemisphereLight(0xffffff, 0x4d6b3c, 1.4);
    const sun = new THREE.DirectionalLight(0xfff0d0, 2);
    sun.position.set(20, 35, 15);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -45,
      right: 45,
      top: 45,
      bottom: -45,
    });
    scene.add(hemi, sun);

    const env = new THREE.Group();
    const groundMat = mat(0x6fae54);
    const ground = add(
      env,
      new THREE.PlaneGeometry(240, 240),
      groundMat,
      0,
      -0.05,
      0,
    );
    ground.rotation.x = -Math.PI / 2;

    const drops = new Float32Array(4500);
    for (let i = 0; i < drops.length; i += 3) {
      drops.set(
        [Math.random() * 70 - 35, Math.random() * 30, Math.random() * 70 - 35],
        i,
      );
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(drops, 3));
    const rain = new THREE.Points(
      rainGeo,
      new THREE.PointsMaterial({
        color: 0xcfe4ff,
        size: 0.12,
        transparent: true,
        opacity: 0.75,
      }),
    );
    rain.frustumCulled = false;
    env.add(rain);

    const world = new THREE.Group();
    const overlay = new THREE.Group();
    scene.add(env, world, overlay);

    const c = {
      world,
      overlay,
      groundMat,
      anims: [] as Anim[],
      weather: propsRef.current.weather as string,
    };
    ctx.current = c;

    const target = V(NOC_COORDINATES.x, 1, NOC_COORDINATES.z);
    const view = { r: 38, theta: 0.6, phi: 0.9 };
    const cur = { ...view, t: target.clone() };
    const zoom = (f: number) =>
      (view.r = THREE.MathUtils.clamp(view.r * f, 10, 80));

    const pan = (dx: number, dy: number) => {
      const k = view.r * 0.0016;
      const cos = Math.cos(view.theta);
      const sin = Math.sin(view.theta);
      target.x = THREE.MathUtils.clamp(
        target.x - (dx * cos + dy * sin) * k,
        -45,
        45,
      );
      target.z = THREE.MathUtils.clamp(
        target.z + (dx * sin - dy * cos) * k,
        -45,
        45,
      );
    };

    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const pickAt = (e: PointerEvent): Pick | null => {
      const b = renderer.domElement.getBoundingClientRect();
      ndc.set(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        -((e.clientY - b.top) / b.height) * 2 + 1,
      );
      ray.setFromCamera(ndc, camera);
      for (const hit of ray.intersectObjects(world.children, true)) {
        let o: THREE.Object3D | null = hit.object;
        while (o && !o.userData.pick) o = o.parent;
        if (o) return o.userData.pick as Pick;
      }
      return null;
    };

    const pointers = new Map<number, { x: number; y: number }>();
    let travel = 0;
    let multi = false;
    const gesture = () => {
      const [a, b] = [...pointers.values()];
      return {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
      };
    };

    const down = (e: PointerEvent) => {
      renderer.domElement.setPointerCapture(e.pointerId);
      if (!pointers.size) {
        travel = 0;
        multi = false;
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size > 1) multi = true;
    };

    const move = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) {
        if (e.pointerType === 'mouse' && propsRef.current.cablingModeActive) {
          const next = pickAt(e);
          setHover((h) =>
            h?.id === next?.id && h?.type === next?.type ? h : next,
          );
        }
        return;
      }
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      const before = pointers.size === 2 ? gesture() : null;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      travel += Math.abs(dx) + Math.abs(dy);

      if (before) {
        const after = gesture();
        if (after.d > 0) zoom(before.d / after.d);
        pan(after.x - before.x, after.y - before.y);
      } else if (pointers.size === 1) {
        if (e.shiftKey || e.buttons === 2) pan(dx, dy);
        else {
          view.theta -= dx * 0.006;
          view.phi = THREE.MathUtils.clamp(view.phi - dy * 0.005, 0.25, 1.35);
        }
      }
    };

    const up = (e: PointerEvent) => {
      if (
        !pointers.delete(e.pointerId) ||
        e.type !== 'pointerup' ||
        pointers.size ||
        multi ||
        travel > 10
      ) {
        return;
      }
      if (propsRef.current.placingPoleMode) {
        const b = renderer.domElement.getBoundingClientRect();
        ndc.set(
          ((e.clientX - b.left) / b.width) * 2 - 1,
          -((e.clientY - b.top) / b.height) * 2 + 1,
        );
        ray.setFromCamera(ndc, camera);
        const groundHits = ray.intersectObject(ground, false);
        if (groundHits.length > 0) {
          const p = groundHits[0].point;
          propsRef.current.onSelectGroundPoint?.({
            x: Math.round(p.x),
            z: Math.round(p.z),
          });
        }
        return;
      }
      const hit = pickAt(e);
      if (!hit) return;
      setHover(hit);
      if (hit.type === 'pole') propsRef.current.onSelectPole(hit.id);
      else propsRef.current.onSelectCustomer(hit.id);
    };

    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom(Math.exp(e.deltaY * 0.001));
    };

    const menu = (e: Event) => e.preventDefault();
    const el = renderer.domElement;
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('contextmenu', menu);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const skies = {
      cerah: new THREE.Color(0x9fd6f2),
      mendung: new THREE.Color(0x8b99a6),
      badai: new THREE.Color(0x26313f),
    };
    const clock = new THREE.Clock();
    let flash = 0;

    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const storm = c.weather === 'hujan_badai';
      const cloudy = !storm && c.weather.includes('mendung');

      if (storm && Math.random() < dt * 0.18) flash = 1;
      flash = Math.max(0, flash - dt * 4);

      sky.lerp(
        storm ? skies.badai : cloudy ? skies.mendung : skies.cerah,
        0.05,
      );
      fog.color.copy(sky);
      sun.intensity = storm ? 0.4 : cloudy ? 0.9 : 2;
      hemi.intensity = (storm ? 0.8 : 1.4) + flash * 4;
      rain.visible = storm;

      if (storm) {
        for (let i = 1; i < drops.length; i += 3) {
          drops[i] = drops[i] < 0 ? 30 : drops[i] - dt * 28;
        }
        rainGeo.attributes.position.needsUpdate = true;
        rain.position.set(cur.t.x, 0, cur.t.z);
      }

      cur.r += (view.r - cur.r) * 0.15;
      cur.theta += (view.theta - cur.theta) * 0.15;
      cur.phi += (view.phi - cur.phi) * 0.15;
      cur.t.lerp(target, 0.15);

      camera.position
        .setFromSphericalCoords(cur.r, cur.phi, cur.theta)
        .add(cur.t);
      camera.lookAt(cur.t);

      c.anims.forEach((a) => a(t));
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('contextmenu', menu);
      disposeTree(scene);
      sun.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      el.remove();
      ctx.current = null;
    };
  }, []);

  useEffect(() => {
    if (ctx.current) ctx.current.weather = weather as string;
  }, [weather]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    disposeTree(c.world);
    c.anims = [];
    c.groundMat.color.setHex(regionId === 'kawasan_villa' ? 0x5ea864 : 0x6fae54);

    const occupied = [
      NOC_COORDINATES,
      ...poles.map(xz),
      ...customers.map(xz),
    ];
    const streets = getStreetAxes(occupied);

    // Cari ODP yang sedang dibutakan oleh Rogue ONT
    const blindedOdpIds = new Set<string>();
    customers.forEach((h) => {
      if (h.isRogueOnt && !h.isolatedOnOdp && h.cablePathPoleIds?.[0]) {
        blindedOdpIds.add(h.cablePathPoleIds[0]);
      }
    });

    buildStreets(c.world, streets, occupied);
    const nocTitle =
      regionId === 'kawasan_villa'
        ? `${company?.companyName ?? 'Juragan ISP'} • VILLA`
        : (company?.companyName ?? 'Juragan ISP');
    buildNoc(c.world, nocTitle, c.anims);
    poles.forEach((p) => buildPole(c.world, p, blindedOdpIds.has(p.id), c.anims));
    customers.forEach((h, i) => {
      const rootOdp = h.cablePathPoleIds?.[0];
      const blinded = Boolean(rootOdp && blindedOdpIds.has(rootOdp) && !h.isolatedOnOdp);
      buildHouse(c.world, h, i, blinded, c.anims);
    });

    const top = (p: PoleNode, y = POLE_H - 0.1) =>
      p.poleType === 'ducting_hdpe' ? V(xz(p).x, 0.06, xz(p).z) : V(xz(p).x, y, xz(p).z);
    backboneLinks(poles).forEach(([a, b]) => {
      const isUndergroundLink = a.poleType === 'ducting_hdpe' || b.poleType === 'ducting_hdpe';
      const isSevered =
        backboneCut &&
        backboneCut.regionId === regionId &&
        ((backboneCut.fromPoleId === a.id && backboneCut.toPoleId === b.id) ||
          (backboneCut.fromPoleId === b.id && backboneCut.toPoleId === a.id));

      if (isSevered) {
        const pa = top(a);
        const pb = top(b);
        const mid = pa.clone().lerp(pb, 0.5);
        if (isUndergroundLink) {
          box(c.world, 1.9, 0.14, 1.3, mat(0x78350f), mid.x, 0.05, mid.z);
          box(c.world, 1.8, 0.45, 0.12, mat(0xf59e0b, 0.6), mid.x, 0.55, mid.z + 0.72);
          cable(c.world, [V(xz(a).x, 0.05, xz(a).z), V(mid.x - 0.5, 0.05, mid.z)], 0xef4444, 0.075, 0, 1.1);
          cable(c.world, [V(xz(b).x, 0.05, xz(b).z), V(mid.x + 0.5, 0.05, mid.z)], 0xef4444, 0.075, 0, 1.1);
        } else {
          cable(c.world, [pa, V(mid.x - 0.6, 0.25, mid.z)], 0xef4444, 0.08, 1.4, 1.1);
          cable(c.world, [pb, V(mid.x + 0.6, 0.25, mid.z + 0.5)], 0xef4444, 0.08, 1.4, 1.1);
        }
        const alertGem = add(
          c.world,
          new THREE.OctahedronGeometry(0.55),
          mat(0xef4444, 1.3),
          mid.x,
          2.6,
          mid.z,
        );
        c.anims.push((t) => {
          alertGem.rotation.y = t * 2.5;
          alertGem.visible = Math.sin(t * 10) > -0.3;
        });
        return;
      }

      if (isUndergroundLink) {
        const ga = V(xz(a).x, 0.05, xz(a).z);
        const gb = V(xz(b).x, 0.05, xz(b).z);
        const mid = ga.clone().lerp(gb, 0.5);
        cable(c.world, [ga, gb], 0xf97316, 0.075, 0, 0.45);
        box(c.world, 0.85, 0.16, 0.85, mat(0x94a3b8), mid.x, 0.08, mid.z);
        box(c.world, 0.58, 0.05, 0.58, mat(0x1e293b), mid.x, 0.17, mid.z);
        return;
      }

      cable(
        c.world,
        [top(a), top(b)],
        a.unlocked && b.unlocked ? 0x111827 : 0x6b5b7b,
        0.06,
        0.7,
        0.05,
      );
    });

    const byId = new Map(poles.map((p) => [p.id, p]));
    customers.forEach((h) => {
      if (cablingModeActive && h.id === selectedCustomerId) return;

      const poleObjs = (h.cablePathPoleIds ?? []).flatMap((id) => {
        const p = byId.get(id);
        return p ? [p] : [];
      });
      if (!poleObjs.length) return;

      const pts = poleObjs.map((p) => top(p, 4.6));
      const size = houseSize(h.segment as string);
      const housePt = xz(h);
      const end = V(housePt.x, Math.min(4.8, size.h * 0.9), housePt.z);
      const status = h.status as string;
      const lastPole = poleObjs[poleObjs.length - 1];
      const isUndergroundDrop = Boolean(
        h.isUnderground || poleObjs.some((p) => p.poleType === 'ducting_hdpe'),
      );
      const crossesRoad = !isUndergroundDrop && segmentCrossesStreet(xz(lastPole), housePt, streets);

      poleObjs.forEach((p) => {
        if (p.poleType !== 'ducting_hdpe') {
          buildPoleHanger(c.world, p, crossesRoad ? 0xf97316 : 0x38bdf8);
        }
      });

      if (isUndergroundDrop) {
        const groundPts = poleObjs.map((p) => V(xz(p).x, 0.045, xz(p).z));
        const houseHandhole = V(
          housePt.x + (xz(lastPole).x >= housePt.x ? 1.5 : -1.5),
          0.045,
          housePt.z + 1.1,
        );
        box(c.world, 0.68, 0.15, 0.68, mat(0x94a3b8), houseHandhole.x, 0.075, houseHandhole.z);
        box(c.world, 0.46, 0.04, 0.46, mat(0x1e293b), houseHandhole.x, 0.16, houseHandhole.z);
        cable(
          c.world,
          [...groundPts, houseHandhole, V(housePt.x, 0.2, housePt.z)],
          status === 'outage_cable' ? 0xef4444 : 0xf97316,
          0.055,
          0,
          status === 'outage_cable' ? 1.0 : 0.45,
        );
      } else if (status === 'outage_cable') {
        const last = pts[pts.length - 1];
        const mid = last.clone().lerp(end, 0.5);
        cable(c.world, pts, 0xef4444, 0.05, 0.6, 1);
        cable(c.world, [last, V(mid.x - 0.4, 0.15, mid.z)], 0xef4444, 0.07, 1.5, 1);
        cable(
          c.world,
          [end, V(mid.x + 0.4, 0.15, mid.z + 0.4)],
          0xef4444,
          0.07,
          1,
          1,
        );
      } else if (crossesRoad) {
        cable(c.world, [...pts, end], 0xf97316, 0.05, 1.1, 0.85);
      } else {
        const working = ['cabling', 'opm_check', 'mikrotik_setup'].includes(status);
        cable(c.world, [...pts, end], working ? 0xfacc15 : 0x0ea5e9, 0.04, 0.75);
      }

      const backupObjs = (h.backupCablePathPoleIds ?? []).flatMap((id) => {
        const p = byId.get(id);
        return p ? [p] : [];
      });
      if (backupObjs.length) {
        const bPts = backupObjs.map((p) => top(p, 4.35));
        const bEnd = V(housePt.x + 0.35, Math.min(4.5, size.h * 0.85), housePt.z + 0.25);
        backupObjs.forEach((p) => buildPoleHanger(c.world, p, 0xc084fc));
        cable(c.world, [...bPts, bEnd], 0xc084fc, 0.038, 0.85, 0.55);
      }
    });

    // Render kru teknisi 3D & armada kendaraan
    if (technicians.length > 0) {
      const targetCoords: XZ[] = [];
      if (backboneCut && backboneCut.regionId === regionId) {
        const pa = poles.find((p) => p.id === backboneCut.fromPoleId);
        const pb = poles.find((p) => p.id === backboneCut.toPoleId);
        if (pa && pb) {
          targetCoords.push({
            x: (xz(pa).x + xz(pb).x) / 2,
            z: (xz(pa).z + xz(pb).z) / 2,
          });
        }
      }
      customers.forEach((cust) => {
        if (cust.status.startsWith('outage') || cust.isRogueOnt) {
          targetCoords.push(xz(cust));
        }
      });
      buildTechnicianCrew(c.world, technicians, fleetTier, fleetLivery, targetCoords, c.anims);
    }

    if (olt100gUnlocked) {
      const rackGlow = box(c.world, 1.1, 2.1, 0.65, mat(0x22d3ee, 1.1), NOC_COORDINATES.x + 2.5, 1.05, NOC_COORDINATES.z + 1.9);
      c.anims.push((t) => {
        rackGlow.scale.y = 0.96 + Math.sin(t * 4) * 0.04;
      });
    }

    wirelessLinks.forEach((wl) => {
      const wg = new THREE.Group();
      wg.position.set(wl.x, 0, wl.z);
      box(wg, 0.5, 6.2, 0.5, mat(0xe2e8f0), 0, 3.1, 0);
      add(wg, new THREE.SphereGeometry(0.45, 10, 8), mat(0x38bdf8, 0.9), 0, 6.3, 0);
      c.world.add(wg);
      cable(
        c.world,
        [V(NOC_COORDINATES.x - 1.5, 7.6, NOC_COORDINATES.z), V(wl.x, 6.3, wl.z)],
        0x38bdf8,
        0.03,
        0.1,
        0.85,
      );
    });
  }, [
    company?.companyName,
    regionId,
    poles,
    customers,
    cablingModeActive,
    selectedCustomerId,
    backboneCut,
    technicians,
    fleetTier,
    fleetLivery,
    olt100gUnlocked,
    wirelessLinks,
  ]);

  useEffect(() => {
    if (!cablingModeActive) setHover(null);
  }, [cablingModeActive]);

  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    disposeTree(c.overlay);

    const occupied = [
      NOC_COORDINATES,
      ...poles.map(xz),
      ...customers.map(xz),
    ];
    const streets = getStreetAxes(occupied);

    const find = (s: Pick) =>
      (s.type === 'pole' ? poles : customers).find((o) => o.id === s.id);
    const ring = (s: Pick, color: number, radius: number, y = 0.2) => {
      const o = find(s);
      if (!o) return;
      const m = add(
        c.overlay,
        new THREE.TorusGeometry(radius, 0.1, 8, 40),
        mat(color, 1),
        xz(o).x,
        y,
        xz(o).z,
      );
      m.rotation.x = Math.PI / 2;
    };

    if (selectedPoleId) ring({ type: 'pole', id: selectedPoleId }, 0x22d3ee, 1);
    if (selectedCustomerId) {
      ring({ type: 'customer', id: selectedCustomerId }, 0xffffff, 2.6);
    }

    if (placingPoleMode && draftPolePos) {
      const check = validatePolePlacement(draftPolePos, poles, customers, streets);
      const ghostColor = check.valid ? 0x4ade80 : 0xef4444;
      const ghostMat = new THREE.MeshStandardMaterial({
        color: ghostColor,
        emissive: ghostColor,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.82,
      });

      const ghostGroup = new THREE.Group();
      ghostGroup.position.set(draftPolePos.x, 0, draftPolePos.z);
      add(ghostGroup, new THREE.CylinderGeometry(0.14, 0.21, POLE_H, 8), ghostMat, 0, POLE_H / 2, 0);
      box(ghostGroup, 1.4, 0.12, 0.14, ghostMat, 0, POLE_H - 0.2, 0);
      box(ghostGroup, 0.55, 0.8, 0.34, mat(0x111827), 0, 3.6, 0.3);
      const baseRing = add(
        ghostGroup,
        new THREE.TorusGeometry(1.45, 0.12, 8, 40),
        mat(ghostColor, 1),
        0,
        0.2,
        0,
      );
      baseRing.rotation.x = Math.PI / 2;
      c.overlay.add(ghostGroup);

      const unlocked = poles.filter((p) => p.unlocked);
      if (unlocked.length) {
        const nearest = unlocked.reduce((best, p) => {
          const dP = Math.hypot(xz(p).x - draftPolePos.x, xz(p).z - draftPolePos.z);
          const dB = Math.hypot(xz(best).x - draftPolePos.x, xz(best).z - draftPolePos.z);
          return dP < dB ? p : best;
        });
        cable(
          c.overlay,
          [
            V(xz(nearest).x, POLE_H - 0.1, xz(nearest).z),
            V(draftPolePos.x, POLE_H - 0.1, draftPolePos.z),
          ],
          check.valid ? 0x22d3ee : 0xef4444,
          0.07,
          0.6,
          0.9,
        );
      }
    }

    if (!cablingModeActive) return;

    poles.forEach((p) => {
      if (!p.unlocked) return;
      const inPath = draftPolePath.includes(p.id);
      ring(
        { type: 'pole', id: p.id },
        inPath ? 0x4ade80 : p.hasOdp ? 0x22d3ee : 0xfacc15,
        inPath ? 1.25 : 0.95,
        0.18,
      );
      if (inPath) {
        buildPoleHanger(c.overlay, p, 0x4ade80);
      }
    });

    const draftPoleObjs = draftPolePath.flatMap((id) => {
      const o = poles.find((p) => p.id === id);
      return o ? [o] : [];
    });

    const pts = draftPoleObjs.map((o) => V(xz(o).x, 4.65, xz(o).z));

    const to: Pick | null =
      hover ??
      (selectedCustomerId
        ? { type: 'customer', id: selectedCustomerId }
        : selectedPoleId
          ? { type: 'pole', id: selectedPoleId }
          : null);

    let previewCrossesRoad = false;
    const dest = to && find(to);
    if (dest && pts.length && !(to.type === 'pole' && draftPolePath.includes(to.id))) {
      const lastPole = draftPoleObjs[draftPoleObjs.length - 1];
      previewCrossesRoad = segmentCrossesStreet(xz(lastPole), xz(dest), streets);
      pts.push(
        V(xz(dest).x, to.type === 'pole' ? 4.65 : 2.5, xz(dest).z),
      );
      ring(to, previewCrossesRoad ? 0xf97316 : 0x4ade80, to.type === 'pole' ? 1.3 : 2.9);
    }

    cable(
      c.overlay,
      pts,
      previewCrossesRoad ? 0xf97316 : 0x4ade80,
      0.085,
      0.55,
      1,
    );
  }, [
    hover,
    selectedPoleId,
    selectedCustomerId,
    cablingModeActive,
    draftPolePath,
    placingPoleMode,
    draftPolePos,
    poles,
    customers,
  ]);

  return (
    <div
      ref={hostRef}
      className="relative h-full min-h-[420px] w-full overflow-hidden"
    />
  );
}
