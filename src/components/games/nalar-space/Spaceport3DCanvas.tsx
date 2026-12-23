'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { findPart, formatDuration, getPartById, splitStages } from './constants';
import type {
  ActiveConstruction,
  FacilityId,
  FlightTelemetry,
  RadialBooster,
  RocketPart,
  SimSpeed,
} from './types';

interface Spaceport3DCanvasProps {
  rocketStack: string[];
  radialBooster: RadialBooster;
  telemetry: FlightTelemetry;
  facilityLevels: Record<FacilityId, number>;
  constructions: ActiveConstruction[];
  simSpeed: SimSpeed;
  followBooster: boolean;
  onSelectFacility: (id: FacilityId) => void;
}

type V3 = [number, number, number];

const SITE: Record<FacilityId, V3> = {
  pad_alpha: [8, 0, 2],
  pad_beta: [6, 0, -18],
  hangar_vab: [-14, 0, -4],
  fuel_depot: [-2, 0, 16],
  mission_control: [-16, 0, 14],
  drone_ship: [40, -0.4, 8],
  landing_zone: [12, 0, 21],
};

/** Garis pantai rumput [x, z], berurutan mengelilingi pulau. */
const ISLAND_OUTLINE: Array<[number, number]> = [
  [-46, -6], [-44, -24], [-36, -35], [-22, -42], [-6, -39], [8, -41], [19, -33], [23, -21],
  [20, -10], [26, 1], [24, 15], [18, 24], [19, 33], [7, 42], [-10, 39], [-24, 42],
  [-37, 34], [-44, 22], [-42, 8],
];
const ISLAND_CENTER: [number, number] = [-10, 0];
const BEACH_WIDTH = 3.2;

/** Pantai pasir: garis rumput yang didorong keluar dari pusat pulau. */
const BEACH_OUTLINE: Array<[number, number]> = ISLAND_OUTLINE.map(([x, z]) => {
  const dx = x - ISLAND_CENTER[0];
  const dz = z - ISLAND_CENTER[1];
  const len = Math.hypot(dx, dz) || 1;
  return [x + (dx / len) * BEACH_WIDTH, z + (dz / len) * BEACH_WIDTH];
});

const HILLS: Array<{ x: number; z: number; radius: number }> = [
  { x: -32, z: -22, radius: 8 },
  { x: -34, z: 16, radius: 7 },
];

const ROADS: Array<[FacilityId, FacilityId]> = [
  ['hangar_vab', 'pad_alpha'],
  ['hangar_vab', 'pad_beta'],
  ['fuel_depot', 'pad_alpha'],
  ['mission_control', 'hangar_vab'],
  ['fuel_depot', 'landing_zone'],
];

function isOnIsland(x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = ISLAND_OUTLINE.length - 1; i < ISLAND_OUTLINE.length; j = i, i += 1) {
    const [xi, zi] = ISLAND_OUTLINE[i];
    const [xj, zj] = ISLAND_OUTLINE[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToRoad(x: number, z: number, from: V3, to: V3): number {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const t = Math.min(1, Math.max(0, ((x - from[0]) * dx + (z - from[2]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - from[0] - dx * t, z - from[2] - dz * t);
}

/** Lahan aman untuk pohon: cukup jauh dari pantai, gedung, bukit, dan jalan. */
function isClearForTree(x: number, z: number): boolean {
  const margin = 2;
  const awayFromCoast = [[margin, 0], [-margin, 0], [0, margin], [0, -margin]].every(([ox, oz]) =>
    isOnIsland(x + ox, z + oz)
  );
  if (!awayFromCoast) return false;
  const nearSite = (Object.keys(SITE) as FacilityId[]).some(
    (id) => Math.hypot(SITE[id][0] - x, SITE[id][2] - z) < (id === 'hangar_vab' ? 11 : 7.5)
  );
  if (nearSite) return false;
  if (HILLS.some((h) => Math.hypot(h.x - x, h.z - z) < h.radius + 1.5)) return false;
  return ROADS.every(([a, b]) => distanceToRoad(x, z, SITE[a], SITE[b]) > 2.8);
}

const PAD_TOP = 0.9;
const DECK_TOP = 0.7;
const CAMERA_DEFAULT = { theta: 0.58, phi: 1.0, radius: 62 };
const MIN_RADIUS = 24;
const MAX_RADIUS = 145;
/** Titik pandang saat diam: sekitar tengah kawasan fasilitas. */
const HOME_TARGET: V3 = [-4, 1, 2];
const EARTH_R = 48;
const ORBIT_R = 60;
const ORBIT_CENTER = new THREE.Vector3(0, 600, 0);
const DAY_SKY = new THREE.Color('#CBEFE5');
const SPACE_SKY = new THREE.Color('#070B1E');

interface StageMesh {
  group: THREE.Group;
  baseY: number;
  topY: number;
  radius: number;
  legs: THREE.Group[];
}

interface RocketRig {
  root: THREE.Group;
  stages: StageMesh[];
  boosters: THREE.Group[];
  fairings: THREE.Mesh[];
  nose: THREE.Group | null;
  height: number;
}

interface LabelInfo {
  id: FacilityId;
  anchor: THREE.Vector3;
}

interface Puff {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  vel: THREE.Vector3;
  life: number;
}

function labelText(id: FacilityId, levels: Record<FacilityId, number>): string {
  switch (id) {
    case 'hangar_vab':
      return 'VAB Hangar • Tap Rakit';
    case 'pad_alpha':
      return `Pad Alpha Lv.${levels.pad_alpha}`;
    case 'pad_beta':
      return levels.pad_beta > 0 ? `Pad Beta Lv.${levels.pad_beta}` : 'Pad Beta • Proyek';
    case 'fuel_depot':
      return `Fuel Depot Lv.${levels.fuel_depot}`;
    case 'mission_control':
      return `Mission Control Lv.${levels.mission_control}`;
    case 'landing_zone':
      return `Recovery Pad Lv.${levels.landing_zone}`;
    default:
      return 'Drone Ship';
  }
}

/** Membuang geometry milik sebuah cabang scene. Material dikelola terpusat. */
function disposeGeometries(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const geo = (child as THREE.Mesh).geometry;
    if (geo) geo.dispose();
  });
}

export default function Spaceport3DCanvas(props: Spaceport3DCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const labelRefs = useRef<Partial<Record<FacilityId, HTMLButtonElement | null>>>({});
  const propsRef = useRef(props);
  propsRef.current = props;
  const cameraRef = useRef({ ...CAMERA_DEFAULT });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const sky = DAY_SKY.clone();
    scene.background = sky;
    const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x6b8f7a, 1.6));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2);
    sun.position.set(25, 45, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    Object.assign(sun.shadow.camera, { left: -62, right: 62, top: 62, bottom: -62, far: 160 });
    scene.add(sun);

    // ---------- Material & helper mesh ----------
    const materials = new Map<string, THREE.MeshLambertMaterial>();
    const mat = (color: string) => {
      let m = materials.get(color);
      if (!m) {
        m = new THREE.MeshLambertMaterial({ color, flatShading: true });
        materials.set(color, m);
      }
      return m;
    };
    const extraMaterials: THREE.Material[] = [];

    const mesh = (parent: THREE.Object3D, geo: THREE.BufferGeometry, color: string, pos: V3) => {
      const m = new THREE.Mesh(geo, mat(color));
      m.position.set(...pos);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const box = (p: THREE.Object3D, size: V3, color: string, pos: V3) =>
      mesh(p, new THREE.BoxGeometry(...size), color, pos);
    const cyl = (p: THREE.Object3D, rt: number, rb: number, h: number, color: string, pos: V3, seg = 10) =>
      mesh(p, new THREE.CylinderGeometry(rt, rb, h, seg), color, pos);
    const ball = (p: THREE.Object3D, r: number, color: string, pos: V3, detail = 1) =>
      mesh(p, new THREE.IcosahedronGeometry(r, detail), color, pos);

    // ---------- Daratan, laut, jalan, pohon ----------
    const world = new THREE.Group();
    scene.add(world);

    const landLayer = (
      outline: Array<[number, number]>,
      bottom: number,
      top: number,
      color: string
    ) => {
      const shape = new THREE.Shape();
      outline.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
      const geo = new THREE.ExtrudeGeometry(shape, { depth: top - bottom, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      mesh(world, geo, color, [0, bottom, 0]).castShadow = false;
    };
    landLayer(BEACH_OUTLINE, -2.2, -0.35, '#EED9A3');
    landLayer(ISLAND_OUTLINE, -1.6, 0, '#A9C4A0');

    // Bukit bertingkat di sisi barat
    for (const hill of HILLS) {
      const tiers: Array<[number, string]> = [[1, '#97B88F'], [0.68, '#86AA80'], [0.38, '#C3D3B4']];
      tiers.forEach(([scale, color], i) => {
        const r = hill.radius * scale;
        const tier = cyl(world, r * 0.74, r, 1.5, color, [hill.x, 0.75 + i * 1.5, hill.z], 7);
        tier.rotation.y = i * 0.45;
      });
    }

    const seaGeo = new THREE.PlaneGeometry(640, 640, 110, 110);
    seaGeo.rotateX(-Math.PI / 2);
    const sea = mesh(world, seaGeo, '#4FA9D6', [ISLAND_CENTER[0], -0.9, ISLAND_CENTER[1]]);
    sea.castShadow = false;
    const seaBase = Float32Array.from(seaGeo.attributes.position.array as Float32Array);

    for (const [fromId, toId] of ROADS) {
      const from = SITE[fromId];
      const to = SITE[toId];
      const dx = to[0] - from[0];
      const dz = to[2] - from[2];
      const r = box(world, [Math.hypot(dx, dz), 0.08, 2.2], '#8E9793', [
        (from[0] + to[0]) / 2,
        0.04,
        (from[2] + to[2]) / 2,
      ]);
      r.rotation.y = -Math.atan2(dz, dx);
    }

    // Pohon: posisi pseudo-acak yang tetap, dua ukuran dan dua warna
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    let planted = 0;
    for (let attempt = 0; planted < 95 && attempt < 4000; attempt += 1) {
      const x = -46 + rand() * 72;
      const z = -42 + rand() * 84;
      if (!isClearForTree(x, z)) continue;
      const size = planted % 3 === 0 ? 1.25 : 0.8;
      cyl(world, 0.15 * size, 0.2 * size, size, '#8A6A4A', [x, size / 2, z], 6);
      ball(world, 0.85 * size, rand() > 0.5 ? '#5E9C6B' : '#77B37A', [x, 1.45 * size, z], 0);
      planted += 1;
    }

    // ---------- Fasilitas ----------
    const facilities = new THREE.Group();
    world.add(facilities);
    let labels: LabelInfo[] = [];
    let radar: THREE.Group | null = null;
    let umbilical: THREE.Group | null = null;
    let droneShip: THREE.Group | null = null;
    let levelsKey = '';

    const siteGroup = (id: FacilityId) => {
      const g = new THREE.Group();
      g.position.set(...SITE[id]);
      g.userData.facilityId = id;
      facilities.add(g);
      return g;
    };

    const buildPad = (g: THREE.Group, level: number, withArm: boolean) => {
      box(g, [8, 0.6, 8], '#B9C0BD', [0, 0.3, 0]);
      cyl(g, 2.6, 2.8, 0.3, '#59636B', [0, 0.75, 0], 8);
      const tiers = 3 + level * 2;
      const tierH = 1.6;
      const tower = new THREE.Group();
      tower.position.set(-3, 0.6, 0);
      g.add(tower);
      for (let t = 0; t < tiers; t += 1) {
        const y = t * tierH;
        for (const [x, z] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
          box(tower, [0.18, tierH, 0.18], '#E4572E', [x, y + tierH / 2, z]);
        }
        box(tower, [1.7, 0.14, 1.7], '#F4F1E8', [0, y + tierH, 0]);
        for (const z of [-0.7, 0.7]) {
          const brace = box(tower, [0.09, 2.1, 0.09], '#E4572E', [0, y + tierH / 2, z]);
          brace.rotation.z = t % 2 ? 0.72 : -0.72;
        }
      }
      cyl(tower, 0.05, 0.05, 2.4, '#1E293B', [0, tiers * tierH + 1.2, 0], 5);
      const arm = new THREE.Group();
      arm.position.set(0.7, Math.min(tiers * tierH - 0.8, 5.6), 0);
      box(arm, [2, 0.25, 0.4], '#59636B', [1, 0, 0]);
      tower.add(arm);
      if (withArm) umbilical = arm;
      return tiers * tierH + 3;
    };

    const rebuildFacilities = (levels: Record<FacilityId, number>, underConstruction: FacilityId[]) => {
      disposeGeometries(facilities);
      facilities.clear();
      labels = [];
      const addLabel = (id: FacilityId, height: number) =>
        labels.push({ id, anchor: new THREE.Vector3(SITE[id][0], height, SITE[id][2]) });

      // VAB Hangar
      const vab = siteGroup('hangar_vab');
      const k = 1 + (levels.hangar_vab - 1) * 0.14;
      box(vab, [7 * k, 6 * k, 6 * k], '#F4F1E8', [0, 3 * k, 0]);
      box(vab, [7.4 * k, 0.5, 6.4 * k], '#59636B', [0, 6 * k + 0.25, 0]);
      box(vab, [0.15, 4.8 * k, 2.4 * k], '#334155', [3.5 * k + 0.05, 2.4 * k, 0]);
      box(vab, [0.18, 0.7, 6 * k], '#E4572E', [3.5 * k + 0.02, 5.4 * k, 0]);
      box(vab, [3, 2.4, 6.4 * k], '#D5DDD9', [-3.5 * k - 1.4, 1.2, 0]);
      addLabel('hangar_vab', 6 * k + 2);

      // Pad Alpha
      addLabel('pad_alpha', buildPad(siteGroup('pad_alpha'), levels.pad_alpha, true));

      // Pad Beta: proyek konstruksi saat level 0
      const beta = siteGroup('pad_beta');
      if (levels.pad_beta > 0) {
        addLabel('pad_beta', buildPad(beta, levels.pad_beta, false));
      } else {
        box(beta, [8, 0.2, 8], '#C9B68F', [0, 0.1, 0]);
        for (let i = -4; i <= 4; i += 1) {
          const color = i % 2 ? '#1E293B' : '#FACC15';
          box(beta, [0.9, 0.7, 0.2], color, [i * 0.9, 0.55, 4]);
          box(beta, [0.9, 0.7, 0.2], color, [i * 0.9, 0.55, -4]);
          box(beta, [0.2, 0.7, 0.9], color, [4, 0.55, i * 0.9]);
          box(beta, [0.2, 0.7, 0.9], color, [-4, 0.55, i * 0.9]);
        }
        box(beta, [0.4, 5, 0.4], '#FACC15', [-1.5, 2.6, -1]);
        box(beta, [4.6, 0.3, 0.3], '#FACC15', [0.2, 5, -1]);
        cyl(beta, 0.04, 0.04, 2, '#1E293B', [2.2, 4, -1], 4);
        ball(beta, 1, '#A68A64', [1.5, 0.5, 1.5], 0);
        addLabel('pad_beta', 6.5);
      }

      // Cryo Fuel Depot
      const fuel = siteGroup('fuel_depot');
      const tanks = Math.min(5, 1 + levels.fuel_depot);
      for (let i = 0; i < tanks; i += 1) {
        const x = (i % 3) * 2.4 - 2.4;
        const z = Math.floor(i / 3) * 2.6 - 0.8;
        cyl(fuel, 0.95, 0.95, 2.4, '#EAF4F8', [x, 1.2, z]);
        ball(fuel, 0.95, '#EAF4F8', [x, 2.4, z]);
        cyl(fuel, 1, 1, 0.3, '#38BDF8', [x, 1.5, z]);
      }
      box(fuel, [6.5, 0.2, 0.2], '#59636B', [0, 0.4, -2.4]);
      addLabel('fuel_depot', 5);

      // Mission Control + radar
      const mc = siteGroup('mission_control');
      const mh = 2 + levels.mission_control * 0.4;
      box(mc, [6, mh, 4], '#F4F1E8', [0, mh / 2, 0]);
      box(mc, [6.05, 0.6, 4.05], '#2B6C8F', [0, mh * 0.62, 0]);
      cyl(mc, 0.2, 0.2, 1.2, '#59636B', [1.6, mh + 0.6, 0]);
      const dish = new THREE.Group();
      dish.position.set(1.6, mh + 1.4, 0);
      const bowl = cyl(dish, 1.2, 0.3, 0.5, '#D5DDD9', [0, 0, 0.2], 10);
      bowl.rotation.x = Math.PI / 2.6;
      mc.add(dish);
      radar = dish;
      addLabel('mission_control', mh + 4);

      // Drone ship
      const ship = siteGroup('drone_ship');
      box(ship, [8, 0.8, 6], '#475569', [0, 0.3, 0]);
      cyl(ship, 2.3, 2.3, 0.08, '#FACC15', [0, DECK_TOP + 0.02, 0], 20);
      cyl(ship, 1.9, 1.9, 0.1, '#334155', [0, DECK_TOP + 0.04, 0], 20);
      for (const x of [-3.6, 3.6]) {
        for (const z of [-2.6, 2.6]) box(ship, [0.5, 0.6 + levels.drone_ship * 0.18, 0.5], '#E4572E', [x, 1, z]);
      }
      droneShip = ship;
      addLabel('drone_ship', 4);

      // Recovery Landing Pad
      const zone = siteGroup('landing_zone');
      const zr = 3 + levels.landing_zone * 0.12;
      cyl(zone, zr + 0.5, zr + 0.7, 0.5, '#B9C0BD', [0, 0.25, 0], 8);
      cyl(zone, zr * 0.82, zr * 0.82, 0.3, '#38BDF8', [0, 0.65, 0], 20);
      cyl(zone, zr * 0.66, zr * 0.66, 0.34, '#475569', [0, 0.68, 0], 20);
      box(zone, [0.35, 0.05, 2], '#F8FAFC', [-0.55, 0.87, 0]);
      box(zone, [0.35, 0.05, 2], '#F8FAFC', [0.55, 0.87, 0]);
      box(zone, [1.1, 0.05, 0.35], '#F8FAFC', [0, 0.87, 0]);
      for (let i = 0; i < levels.landing_zone; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        cyl(zone, 0.08, 0.12, 1.1, '#E4572E', [Math.cos(a) * (zr + 0.2), 0.9, Math.sin(a) * (zr + 0.2)], 6);
        ball(zone, 0.18, '#FACC15', [Math.cos(a) * (zr + 0.2), 1.55, Math.sin(a) * (zr + 0.2)], 0);
      }
      addLabel('landing_zone', 3.5);

      // Perancah & derek di lokasi yang sedang dibangun
      for (const id of underConstruction) {
        const site = siteGroup(id);
        for (const [x, z] of [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]]) {
          box(site, [0.22, 4.4, 0.22], '#FACC15', [x, 2.2, z]);
        }
        for (const y of [1.8, 4.3]) {
          box(site, [9.2, 0.12, 0.12], '#1E293B', [0, y, 4.6]);
          box(site, [9.2, 0.12, 0.12], '#1E293B', [0, y, -4.6]);
          box(site, [0.12, 0.12, 9.2], '#1E293B', [4.6, y, 0]);
          box(site, [0.12, 0.12, 9.2], '#1E293B', [-4.6, y, 0]);
        }
        box(site, [0.35, 9, 0.35], '#F97316', [5.4, 4.5, 0]);
        box(site, [6, 0.25, 0.25], '#F97316', [3, 9, 0]);
        cyl(site, 0.04, 0.04, 2.6, '#1E293B', [1, 7.6, 0], 4);
      }
    };

    // ---------- Roket modular ----------
    const rocketHolder = new THREE.Group();
    const boosterHolder = new THREE.Group();
    scene.add(rocketHolder, boosterHolder);
    let rig: RocketRig | null = null;
    let stackKey = '';

    const makeLegs = (parent: THREE.Group, radius: number, baseY: number) => {
      const legs: THREE.Group[] = [];
      for (let i = 0; i < 4; i += 1) {
        const pivot = new THREE.Group();
        pivot.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
        const hinge = new THREE.Group();
        hinge.name = 'leg';
        hinge.position.set(radius, baseY + 0.9, 0);
        box(hinge, [0.12, 1.25, 0.12], '#1E293B', [0, -0.6, 0]);
        box(hinge, [0.34, 0.09, 0.34], '#1E293B', [0, -1.2, 0]);
        hinge.visible = false;
        pivot.add(hinge);
        parent.add(pivot);
        legs.push(hinge);
      }
      return legs;
    };

    const addPart = (group: THREE.Group, part: RocketPart, y: number, fairings: THREE.Mesh[]) => {
      const r = part.diameter / 2;
      const h = part.height;
      if (part.category === 'tank') {
        cyl(group, r, r, h - 0.06, part.bodyColor, [0, y + h / 2, 0], 12);
        cyl(group, r + 0.025, r + 0.025, 0.18, part.accentColor, [0, y + h * 0.78, 0], 12);
      } else if (part.category === 'engine') {
        cyl(group, r * 0.75, r * 0.75, h * 0.3, '#334155', [0, y + h * 0.85, 0], 10);
        const offsets = part.id === 'engine-raptor' ? [-0.34, 0, 0.34] : [0];
        for (const x of offsets) {
          const bell = offsets.length > 1 ? r * 0.36 : r * 0.78;
          cyl(group, bell * 0.45, bell, h * 0.72, part.bodyColor, [x, y + h * 0.36, 0], 10);
          cyl(group, bell * 1.02, bell * 1.02, 0.07, part.accentColor, [x, y + 0.04, 0], 10);
        }
      } else if (part.category === 'decoupler') {
        cyl(group, r, r, h, part.bodyColor, [0, y + h / 2, 0], 12);
        cyl(group, r + 0.05, r + 0.05, h * 0.4, part.accentColor, [0, y + h / 2, 0], 12);
      } else if (part.payloadKind === 'satellite') {
        for (const side of [0, 1]) {
          fairings.push(
            mesh(
              group,
              new THREE.CylinderGeometry(0.05, r, h, 10, 1, false, side * Math.PI, Math.PI),
              part.bodyColor,
              [0, y + h / 2, 0]
            )
          );
        }
        cyl(group, r + 0.04, r + 0.04, 0.14, part.accentColor, [0, y + 0.08, 0], 12);
      } else if (part.payloadKind === 'crew' || part.payloadKind === 'lander') {
        cyl(group, r * 0.42, r, h, part.bodyColor, [0, y + h / 2, 0], 12);
        cyl(group, r + 0.03, r + 0.03, 0.14, part.accentColor, [0, y + 0.08, 0], 12);
        ball(group, 0.15, '#1E3A8A', [0, y + h * 0.5, r * 0.72]);
        cyl(group, r * 0.3, r * 0.4, 0.25, '#334155', [0, y + h + 0.12, 0], 8);
      } else {
        mesh(group, new THREE.ConeGeometry(r, h, 12), part.bodyColor, [0, y + h / 2, 0]);
        ball(group, 0.1, part.accentColor, [0, y + h, 0]);
      }
    };

    const buildRocket = (stack: string[], radial: RadialBooster): RocketRig => {
      const root = new THREE.Group();
      const stages: StageMesh[] = [];
      const fairings: THREE.Mesh[] = [];
      let y = 0;
      let below = 0;
      let noseGroup: THREE.Group | null = null;

      for (const ids of splitStages(stack)) {
        const group = new THREE.Group();
        root.add(group);
        const baseY = y;
        const radius = getPartById(ids[0]).diameter / 2;
        for (const id of ids) {
          const part = getPartById(id);
          const r = part.diameter / 2;
          // Ring adaptor bila diameter berbeda
          if (below && Math.abs(below - r) > 0.04) {
            cyl(group, r, below, 0.22, '#94A3B8', [0, y + 0.11, 0], 12);
            y += 0.22;
          }
          if (part.category === 'nose') {
            noseGroup = new THREE.Group();
            group.add(noseGroup);
            addPart(noseGroup, part, y, fairings);
          } else {
            addPart(group, part, y, fairings);
          }
          y += part.height;
          below = r;
        }
        stages.push({ group, baseY, topY: y, radius, legs: [] });
      }

      if (stages.length) {
        const first = stages[0];
        first.legs = makeLegs(first.group, first.radius, first.baseY);
        const final = stages[stages.length - 1];
        if (final !== first) final.legs = makeLegs(final.group, final.radius, final.baseY);
      }

      const boosters: THREE.Group[] = [];
      const bp = radial.count ? findPart(radial.partId) : undefined;
      if (bp && stages.length) {
        const br = bp.diameter / 2;
        const coreR = Math.max(...splitStages(stack)[0].map((id) => getPartById(id).diameter / 2));
        for (let i = 0; i < radial.count; i += 1) {
          const angle = radial.count === 2 ? i * Math.PI : (i * Math.PI) / 2;
          const b = new THREE.Group();
          b.userData = { angle, dist: coreR + br + 0.06 };
          b.position.set(Math.cos(angle) * b.userData.dist, 0, Math.sin(angle) * b.userData.dist);
          cyl(b, br * 0.5, br * 0.85, 0.45, '#475569', [0, 0.22, 0]);
          cyl(b, br, br, bp.height, bp.bodyColor, [0, 0.45 + bp.height / 2, 0]);
          mesh(b, new THREE.ConeGeometry(br, 0.8, 9), bp.accentColor, [0, 0.85 + bp.height, 0]);
          root.add(b);
          boosters.push(b);
        }
      }

      return { root, stages, boosters, fairings, nose: noseGroup, height: y };
    };

    // Satelit, api, asap
    const satellite = new THREE.Group();
    box(satellite, [0.7, 0.8, 0.7], '#FACC15', [0, 0, 0]);
    box(satellite, [1.6, 0.06, 0.7], '#1D4ED8', [-1.2, 0, 0]);
    box(satellite, [1.6, 0.06, 0.7], '#1D4ED8', [1.2, 0, 0]);
    ball(satellite, 0.22, '#F4F1E8', [0, 0.55, 0]);
    satellite.visible = false;
    scene.add(satellite);

    const flameGeo = new THREE.ConeGeometry(0.42, 2.4, 9);
    flameGeo.rotateX(Math.PI);
    flameGeo.translate(0, -1.2, 0);
    const flameOuter = new THREE.MeshBasicMaterial({ color: '#FF7A1A', transparent: true, opacity: 0.85 });
    const flameInner = new THREE.MeshBasicMaterial({ color: '#FFF1A8' });
    extraMaterials.push(flameOuter, flameInner);
    // 0 = mesin utama, 1-4 = booster samping, 5 = booster yang pulang
    const flames = Array.from({ length: 6 }, () => {
      const f = new THREE.Group();
      const inner = new THREE.Mesh(flameGeo, flameInner);
      inner.scale.set(0.5, 0.65, 0.5);
      f.add(new THREE.Mesh(flameGeo, flameOuter), inner);
      f.visible = false;
      scene.add(f);
      return f;
    });

    const puffGeo = new THREE.IcosahedronGeometry(0.5, 0);
    const puffs: Puff[] = Array.from({ length: 110 }, () => {
      const m = new THREE.MeshLambertMaterial({ color: '#F1F5F9', transparent: true, opacity: 0, flatShading: true });
      extraMaterials.push(m);
      const p = new THREE.Mesh(puffGeo, m);
      p.visible = false;
      scene.add(p);
      return { mesh: p, vel: new THREE.Vector3(), life: 0 };
    });
    let puffIndex = 0;
    let puffClock = 0;
    const emit = (pos: THREE.Vector3, spread: number, fall: number) => {
      const puff = puffs[puffIndex];
      puffIndex = (puffIndex + 1) % puffs.length;
      puff.mesh.position.copy(pos);
      const a = Math.random() * Math.PI * 2;
      puff.vel.set(Math.cos(a) * spread, fall, Math.sin(a) * spread);
      puff.life = 1;
      puff.mesh.visible = true;
    };

    // ---------- Antariksa: bintang, Bumi berotasi, lintasan orbit ----------
    const starPos = new Float32Array(700 * 3);
    for (let i = 0; i < 700; i += 1) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(320 + Math.random() * 80);
      starPos.set([v.x, v.y, v.z], i * 3);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: '#FFFFFF', size: 1.6, transparent: true, opacity: 0 });
    extraMaterials.push(starMat);
    const stars = new THREE.Points(starGeo, starMat);
    stars.frustumCulled = false;
    scene.add(stars);

    const orbital = new THREE.Group();
    orbital.position.copy(ORBIT_CENTER);
    const earth = new THREE.Group();
    ball(earth, EARTH_R, '#3B8FCB', [0, 0, 0], 5).castShadow = false;
    for (let i = 0; i < 60; i += 1) {
      // Benua nyaris rata dengan permukaan agar lengkungan Bumi tetap mulus
      const size = 4 + rand() * 5;
      const v = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize().multiplyScalar(EARTH_R - size + 0.5);
      const land = ball(earth, size, i % 9 === 0 ? '#F1F5F9' : '#6FAE74', [v.x, v.y, v.z], 2);
      land.castShadow = false;
    }
    orbital.add(earth);
    const orbitPoints = Array.from({ length: 120 }, (_, i) => {
      const a = -1.7 + (i / 119) * 3.4;
      return new THREE.Vector3(Math.sin(a) * ORBIT_R, Math.cos(a) * ORBIT_R, 0);
    });
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPoints);
    const orbitMat = new THREE.LineBasicMaterial({ color: '#7DD3FC', transparent: true, opacity: 0.8 });
    extraMaterials.push(orbitMat);
    orbital.add(new THREE.Line(orbitGeo, orbitMat));
    orbital.visible = false;
    scene.add(orbital);

    // ---------- Input: orbit, cubit, klik gedung ----------
    const pointers = new Map<number, { x: number; y: number }>();
    let pinchDist = 0;
    let downAt = { x: 0, y: 0, t: 0, multi: false };
    const raycaster = new THREE.Raycaster();
    const clampRadius = (r: number) => Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, r));

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) downAt = { x: e.clientX, y: e.clientY, t: performance.now(), multi: false };
      else downAt.multi = true;
      pinchDist = 0;
    };

    const onMove = (e: PointerEvent) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      pointers.set(e.pointerId, cur);
      const cam = cameraRef.current;
      if (pointers.size === 1) {
        cam.theta -= (cur.x - prev.x) * 0.006;
        cam.phi = Math.min(1.4, Math.max(0.35, cam.phi - (cur.y - prev.y) * 0.004));
      } else {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0 && dist > 0) cam.radius = clampRadius(cam.radius * (pinchDist / dist));
        pinchDist = dist;
      }
    };

    const onUp = (e: PointerEvent) => {
      if (!pointers.delete(e.pointerId)) return;
      pinchDist = 0;
      const tap =
        e.type === 'pointerup' &&
        !downAt.multi &&
        Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) < 8 &&
        performance.now() - downAt.t < 500;
      if (!tap || propsRef.current.telemetry.phase !== 'idle') return;
      const rect = canvas.getBoundingClientRect();
      raycaster.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        ),
        camera
      );
      let hit: THREE.Object3D | null = raycaster.intersectObjects(facilities.children, true)[0]?.object ?? null;
      while (hit && !hit.userData.facilityId) hit = hit.parent;
      if (hit) propsRef.current.onSelectFacility(hit.userData.facilityId as FacilityId);
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraRef.current.radius = clampRadius(cameraRef.current.radius * (e.deltaY > 0 ? 1.08 : 0.92));
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    let width = 1;
    let height = 1;
    let portraitFactor = 1;
    const resize = () => {
      width = Math.max(1, host.clientWidth);
      height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height, false);
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      camera.aspect = width / height;
      portraitFactor = camera.aspect < 1 ? Math.min(2, Math.pow(1 / camera.aspect, 0.85)) : 1;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    // ---------- Loop animasi ----------
    const target = new THREE.Vector3(...HOME_TARGET);
    const desiredTarget = new THREE.Vector3();
    const projected = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const main = new THREE.Vector3();
    const sepOrigin = new THREE.Vector3();
    let darkness = 0;
    let flightZoom = 0;
    let simTime = 0;
    let lastStage = 0;
    let dropClock = 0;
    let wasOrbit = false;
    let last = performance.now();
    let raf = 0;

    const smooth = (v: number) => {
      const t = Math.min(1, Math.max(0, v));
      return t * t * (3 - 2 * t);
    };
    const visualHeight = (altKm: number, ceiling: number) => {
      if (altKm <= 1.2) return (altKm / 1.2) * 14;
      return 14 + Math.sqrt(Math.min(1, (altKm - 1.2) / Math.max(1, ceiling - 1.2))) * 100;
    };
    const placeFlame = (index: number, parent: THREE.Object3D, localY: number, scale: number) => {
      const flame = flames[index];
      flame.visible = true;
      parent.updateWorldMatrix(true, false);
      flame.position.set(0, localY, 0).applyMatrix4(parent.matrixWorld);
      parent.getWorldQuaternion(flame.quaternion);
      flame.scale.set(scale, scale * (0.85 + Math.random() * 0.4), scale);
    };

    const frame = (now: number) => {
      const realDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      const { telemetry: tm, facilityLevels, rocketStack, radialBooster, simSpeed } = p;
      // dt mengikuti kecepatan simulasi: 0 membekukan seluruh dunia
      const dt = Math.min(0.1, realDt * simSpeed);
      simTime += dt;

      const building = p.constructions.map((c) => c.facilityId).sort().join(',');
      const nextLevelsKey = JSON.stringify(facilityLevels) + building;
      if (nextLevelsKey !== levelsKey) {
        levelsKey = nextLevelsKey;
        rebuildFacilities(facilityLevels, p.constructions.map((c) => c.facilityId));
      }

      const phase = tm.phase;
      const nextStackKey = `${rocketStack.join('|')}#${radialBooster.partId}${radialBooster.count}`;
      if (nextStackKey !== stackKey) {
        stackKey = nextStackKey;
        if (rig) {
          disposeGeometries(rig.root);
          rocketHolder.remove(rig.root);
        }
        rig = buildRocket(rocketStack, radialBooster);
        rocketHolder.add(rig.root);
        lastStage = 0;
      }
      const rocket = rig as RocketRig;

      // Laut berombak
      const seaPos = seaGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < seaPos.count; i += 1) {
        const sx = seaBase[i * 3];
        const sz = seaBase[i * 3 + 2];
        seaPos.setY(i, Math.sin(sx * 0.28 + simTime * 1.3) * 0.18 + Math.cos(sz * 0.22 + simTime) * 0.16);
      }
      seaPos.needsUpdate = true;
      if (radar) radar.rotation.y = simTime * 1.4;
      if (droneShip) droneShip.position.y = SITE.drone_ship[1] + Math.sin(simTime * 1.3) * 0.08;
      const deckY = (droneShip?.position.y ?? SITE.drone_ship[1]) + DECK_TOP;

      const stageCount = rocket.stages.length;
      const stageIndex = Math.min(tm.stageIndex, Math.max(0, stageCount - 1));
      const multi = stageCount > 1;
      const descending = phase === 'reentry' || phase === 'landing_burn' || phase === 'landed';
      const ceiling = Math.max(2, Math.min(tm.maxPossibleKm || 2, tm.targetAltitudeKm || 2));
      const rise = visualHeight(tm.altitudeKm, ceiling);
      const frac = Math.min(1, tm.altitudeKm / ceiling);
      const inOrbit = (phase === 'orbiting' || phase === 'deploying') && ceiling >= 80;
      const final = rocket.stages[stageIndex] ?? rocket.stages[0];
      const baseY = final?.baseY ?? 0;
      const vehicleHeight = rocket.height - baseY;

      // Posisi wahana utama
      const pad = SITE.pad_alpha;
      const home = multi ? SITE.landing_zone : SITE.drone_ship;
      const homeY = multi ? PAD_TOP : deckY;
      let tilt = 0;
      main.set(pad[0] + frac * frac * 8, PAD_TOP + rise, pad[2]);
      if (descending) {
        const s = smooth(1 - (rise - 14) / 100);
        main.set(
          THREE.MathUtils.lerp(pad[0] + 8, home[0], s),
          homeY + rise,
          THREE.MathUtils.lerp(pad[2], home[2], s)
        );
      } else if (inOrbit) {
        const a = -0.55 + tm.orbitProgress * 1.1;
        main.set(Math.sin(a) * ORBIT_R, Math.cos(a) * ORBIT_R, 0).add(ORBIT_CENTER);
        tilt = -(Math.PI / 2 + a);
      } else if (phase === 'ascent' || phase === 'stage_sep') {
        tilt = -THREE.MathUtils.degToRad(tm.pitchDeg) * 0.45;
      }
      rocketHolder.position.copy(main);
      rocketHolder.rotation.z = tilt;
      if (phase === 'countdown' && tm.countdownSec < 0.85) rocketHolder.position.x += Math.sin(simTime * 70) * 0.03;
      rocket.root.position.y = -baseY;
      if (umbilical) umbilical.rotation.y = phase === 'idle' ? 0 : 1.4;

      // Stage bawah lepas
      if (stageIndex > lastStage) {
        dropClock = 0;
        sepOrigin.copy(main);
        for (let i = 0; i < 14; i += 1) {
          tmp.copy(main);
          emit(tmp, 3.5, -1);
        }
      }
      lastStage = stageIndex;
      if (tm.stageSeparated) dropClock += dt;

      rocket.stages.forEach((stage, i) => {
        stage.group.visible = i >= stageIndex;
        stage.group.position.y = 0;
        // Stage tengah (roket 3 tingkat) jatuh menjauh
        if (i > 0 && i === stageIndex - 1 && dropClock < 1.6) {
          stage.group.visible = true;
          stage.group.position.y = -dropClock * dropClock * 7;
        }
      });

      // Booster samping
      const sep = tm.stageSepAnimProgress;
      for (const b of rocket.boosters) {
        const { angle, dist } = b.userData as { angle: number; dist: number };
        const d = dist + sep * 5;
        b.visible = !tm.boostersSeparated || (sep < 1 && !descending);
        b.position.set(Math.cos(angle) * d, baseY - sep * sep * 12, Math.sin(angle) * d);
        b.rotation.set(Math.sin(angle) * sep * 1.1, 0, -Math.cos(angle) * sep * 1.1);
      }

      // Stage-1 pulang ke Drone Ship
      const recovering = multi && tm.stageSeparated && tm.boosterReturnProgress > 0;
      if (recovering) {
        if (boosterHolder.children.length === 0) {
          const clone = rocket.stages[0].group.clone(true);
          clone.visible = true;
          clone.position.y = 0;
          boosterHolder.add(clone);
        }
        const q = tm.boosterReturnProgress;
        const s = smooth(q / 0.75);
        const ship = SITE.drone_ship;
        let by: number;
        if (q < 0.75) {
          const u = q / 0.75;
          by = THREE.MathUtils.lerp(sepOrigin.y - 2, deckY + 14, u * u) + Math.sin(u * Math.PI) * 7;
        } else {
          const u = (q - 0.75) / 0.25;
          by = deckY + 14 * (1 - u) * (1 - u);
        }
        boosterHolder.position.set(
          THREE.MathUtils.lerp(sepOrigin.x, ship[0], s),
          by,
          THREE.MathUtils.lerp(sepOrigin.z, ship[2], s)
        );
        boosterHolder.rotation.z = Math.sin(Math.min(1, q / 0.6) * Math.PI) * -1.3;
        const legs = smooth((q - 0.75) / 0.18);
        boosterHolder.traverse((o) => {
          if (o.name === 'leg') {
            o.visible = legs > 0.01;
            o.rotation.z = THREE.MathUtils.lerp(Math.PI - 0.05, 0.6, legs);
          }
        });
      } else if (boosterHolder.children.length > 0) {
        boosterHolder.clear(); // geometry dipakai bersama dengan roket utama
      }

      // Kaki pendarat wahana utama
      for (const stage of rocket.stages) {
        const active = stage === final && descending;
        const out = active ? tm.landingLegsProgress : 0;
        for (const leg of stage.legs) {
          leg.visible = out > 0.01;
          leg.rotation.z = THREE.MathUtils.lerp(Math.PI - 0.05, 0.6, out);
        }
      }

      // Fairing & satelit
      const open = descending ? 0 : tm.deployAnimProgress;
      rocket.fairings.forEach((half, i) => {
        const dir = i === 0 ? 1 : -1;
        half.position.x = dir * open * 1.8;
        half.rotation.z = -dir * open * 0.9;
      });
      if (rocket.nose) rocket.nose.visible = !(descending && tm.satelliteDeployed);
      if (phase === 'deploying') {
        satellite.visible = true;
        tmp.set(tm.deployAnimProgress * 3, vehicleHeight + tm.deployAnimProgress * 4, 0);
        satellite.position.copy(rocketHolder.localToWorld(tmp));
        satellite.rotation.y = simTime;
      } else if (!inOrbit && descending) {
        satellite.visible = false;
      }

      // Api
      flames.forEach((f) => (f.visible = false));
      const ascentBurn = (phase === 'countdown' && tm.countdownSec < 0.85) || phase === 'ascent';
      const landingBurn = tm.landingBurnActive && phase !== 'landed';
      if (ascentBurn || landingBurn) placeFlame(0, rocketHolder, 0.1, landingBurn ? 1.15 : 1);
      if (ascentBurn && !tm.boostersSeparated) rocket.boosters.forEach((b, i) => placeFlame(i + 1, b, 0, 0.75));
      const boosterBurn = recovering && tm.boosterReturnProgress > 0.75 && tm.boosterReturnProgress < 1;
      if (boosterBurn) placeFlame(5, boosterHolder, 0.1, 0.9);

      // Asap
      puffClock += dt;
      if (puffClock > 0.035) {
        puffClock = 0;
        if ((ascentBurn || landingBurn) && !inOrbit && darkness < 0.6) {
          const ground = tm.altitudeKm < 0.4;
          tmp.copy(main).y -= 0.3;
          emit(tmp, ground ? 4 + Math.random() * 3 : 0.8, ground ? 0.6 : -2.5);
        }
        if (boosterBurn) emit(boosterHolder.position, 1.5, -1);
      }
      for (const puff of puffs) {
        if (puff.life <= 0) continue;
        puff.life -= dt * 0.55;
        puff.mesh.position.addScaledVector(puff.vel, dt);
        puff.vel.multiplyScalar(1 - dt * 1.2);
        puff.mesh.scale.setScalar(0.7 + (1 - puff.life) * 3.2);
        puff.mesh.material.opacity = Math.max(0, puff.life) * 0.85;
        puff.mesh.visible = puff.life > 0;
      }

      // Yang diikuti kamera: wahana utama atau booster pulang
      const followBooster = p.followBooster && recovering;
      const focus = followBooster ? boosterHolder.position : main;
      const orbitView = inOrbit && !followBooster;
      const focusFrac = followBooster ? Math.min(1, boosterHolder.position.y / 114) : frac;

      const depth = Math.min(1, Math.max(0.2, Math.log10(ceiling + 1) / 2));
      const wanted = orbitView
        ? 1
        : phase === 'idle' || phase === 'landed'
          ? 0
          : followBooster
            ? THREE.MathUtils.smoothstep(focusFrac, 0.2, 0.95) * depth
            : // Langit wahana utama mengikuti ketinggian sebenarnya: gelap penuh di 100 km
              THREE.MathUtils.smoothstep(tm.altitudeKm, 8, 100);
      darkness = orbitView || wasOrbit ? wanted : darkness + (wanted - darkness) * Math.min(1, dt * 4);
      sky.copy(DAY_SKY).lerp(SPACE_SKY, darkness);
      starMat.opacity = Math.max(0, (darkness - 0.35) / 0.65);
      orbital.visible = orbitView;
      world.visible = !orbitView;
      boosterHolder.visible = !orbitView;
      earth.rotation.z += dt * 0.09;
      earth.rotation.y += dt * 0.02;
      if (!orbitView && inOrbit) satellite.visible = false;

      // Kamera
      const cam = cameraRef.current;
      const following = phase !== 'idle';
      if (orbitView) desiredTarget.set(focus.x, focus.y - 20, focus.z);
      else if (following) desiredTarget.set(focus.x, focus.y + 2, focus.z);
      else desiredTarget.set(...HOME_TARGET);
      // Pindah antara dunia dan orbit dilakukan sebagai potongan kamera
      if (orbitView !== wasOrbit || followBooster) target.copy(desiredTarget);
      else target.lerp(desiredTarget, Math.min(1, realDt * (following ? 7 : 3)));
      wasOrbit = orbitView;
      stars.position.copy(target);

      flightZoom += ((following ? 1 : 0) - flightZoom) * Math.min(1, realDt * 2);
      const theta = orbitView ? cam.theta - CAMERA_DEFAULT.theta : cam.theta;
      const phi = orbitView ? cam.phi + 0.25 : cam.phi;
      const radius =
        cam.radius * portraitFactor * (orbitView ? 1 : THREE.MathUtils.lerp(1, (0.6 * 52) / 62, flightZoom));
      camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta)
      );
      camera.lookAt(target);
      camera.updateMatrixWorld();

      // Label 3D -> 2D
      for (const label of labels) {
        const el = labelRefs.current[label.id];
        if (!el) continue;
        projected.copy(label.anchor).project(camera);
        const show = phase === 'idle' && projected.z < 1 && Math.abs(projected.x) < 1.1 && Math.abs(projected.y) < 1.1;
        el.style.visibility = show ? 'visible' : 'hidden';
        if (show) {
          const px = (projected.x * 0.5 + 0.5) * width;
          const py = (-projected.y * 0.5 + 0.5) * height;
          el.style.transform = `translate3d(${px}px, ${py}px, 0) translate(-50%, -100%)`;
        }
      }

      renderer.render(scene, camera);
      raf = window.requestAnimationFrame(frame);
    };
    raf = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
      canvas.removeEventListener('wheel', onWheel);
      disposeGeometries(scene);
      orbitGeo.dispose();
      puffGeo.dispose();
      flameGeo.dispose();
      materials.forEach((m) => m.dispose());
      extraMaterials.forEach((m) => m.dispose());
      sun.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }, []);

  const controls: Array<{ label: string; text: string; run: () => void }> = [
    { label: 'Perbesar', text: '+', run: () => { cameraRef.current.radius = Math.max(MIN_RADIUS, cameraRef.current.radius * 0.85); } },
    { label: 'Perkecil', text: '−', run: () => { cameraRef.current.radius = Math.min(MAX_RADIUS, cameraRef.current.radius * 1.18); } },
    { label: 'Putar 45 derajat', text: '45°', run: () => { cameraRef.current.theta += Math.PI / 4; } },
    { label: 'Reset kamera', text: '⟲', run: () => { cameraRef.current = { ...CAMERA_DEFAULT }; } },
  ];

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#CBEFE5]">
      <div ref={hostRef} className="absolute inset-0" />

      {failed && (
        <p className="absolute inset-x-6 top-1/2 rounded-2xl border-2 border-slate-900 bg-white p-4 text-center text-sm font-bold text-slate-900">
          Perangkat atau browser ini tidak bisa menjalankan WebGL. Aktifkan akselerasi grafis, lalu muat ulang.
        </p>
      )}

      {!failed && (Object.keys(SITE) as FacilityId[]).map((id) => (
        <button
          key={id}
          type="button"
          ref={(el) => {
            labelRefs.current[id] = el;
          }}
          onClick={() => props.onSelectFacility(id)}
          style={{ visibility: 'hidden' }}
          className="absolute left-0 top-0 z-10 whitespace-nowrap rounded-lg border-2 border-slate-900 bg-white px-2 py-0.5 text-[10px] font-black text-slate-900 shadow-[0_2px_0_#0f172a] will-change-transform"
        >
          {labelText(id, props.facilityLevels)}
          {props.constructions
            .filter((c) => c.facilityId === id)
            .map((c) => (
              <span key={c.facilityId} className="ml-1 rounded bg-yellow-300 px-1">
                🏗 {formatDuration(c.remainingSec)}
              </span>
            ))}
        </button>
      ))}

      <div className="absolute left-2.5 top-[42%] z-10 flex -translate-y-1/2 flex-col gap-2">
        {controls.map((c) => (
          <button
            key={c.label}
            type="button"
            aria-label={c.label}
            onClick={c.run}
            className="h-10 w-10 rounded-xl border-2 border-slate-900 bg-white text-sm font-black text-slate-900 shadow-[0_3px_0_#0f172a] active:translate-y-[2px] active:shadow-none"
          >
            {c.text}
          </button>
        ))}
      </div>
    </div>
  );
}

