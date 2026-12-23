
'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { getPartById } from './constants';
import type { FacilityId, FlightTelemetry, RocketLoadout } from './types';

interface Spaceport3DCanvasProps {
  loadout: RocketLoadout;
  telemetry: FlightTelemetry;
  facilityLevels: Record<FacilityId, number>;
  satellitesInOrbit: number;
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
const DAY_SKY = new THREE.Color('#CBEFE5');
const SPACE_SKY = new THREE.Color('#070B1E');

interface RocketRig {
  root: THREE.Group;
  nose: THREE.Group;
  upper: THREE.Group;
  lower: THREE.Group;
  boosters: THREE.Group[];
  fairings: THREE.Mesh[];
  legs: THREE.Group[];
  noseY: number;
  noseLowY: number;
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

    const rebuildFacilities = (levels: Record<FacilityId, number>) => {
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
    };

    // ---------- Roket ----------
    const rocketHolder = new THREE.Group();
    scene.add(rocketHolder);
    let rig: RocketRig | null = null;
    let loadoutKey = '';

    const buildRocket = (loadout: RocketLoadout): RocketRig => {
      const nosePart = getPartById(loadout.nose);
      const upperPart = getPartById(loadout.upper);
      const corePart = getPartById(loadout.core);
      const enginePart = getPartById(loadout.engine);
      const boosterPart = getPartById(loadout.booster);

      const root = new THREE.Group();
      const lower = new THREE.Group();
      const upper = new THREE.Group();
      const nose = new THREE.Group();
      root.add(lower, upper, nose);

      const coreH = 2.2 + Math.min(3, corePart.fuelCapacity / 55);
      const r = 0.55 + Math.min(0.3, corePart.massTon / 55);
      const engineH = 0.6;

      const nozzles = loadout.engine === 'engine-raptor' ? [-0.34, 0, 0.34] : [0];
      for (const x of nozzles) {
        cyl(lower, 0.18, nozzles.length > 1 ? 0.28 : 0.45, engineH, enginePart.bodyColor, [x, engineH / 2, 0]);
      }
      cyl(lower, r, r, coreH, corePart.bodyColor, [0, engineH + coreH / 2, 0]);
      cyl(lower, r + 0.03, r + 0.03, 0.3, corePart.accentColor, [0, engineH + coreH * 0.78, 0]);

      let top = engineH + coreH;
      if (upperPart.hasStage2) {
        const h = 1.6;
        cyl(upper, r * 0.9, r, 0.25, '#334155', [0, top + 0.12, 0]);
        cyl(upper, r * 0.9, r * 0.9, h, upperPart.bodyColor, [0, top + 0.25 + h / 2, 0]);
        cyl(upper, r * 0.93, r * 0.93, 0.2, upperPart.accentColor, [0, top + h * 0.8, 0]);
        top += 0.25 + h;
      }

      const noseY = top;
      const fairings: THREE.Mesh[] = [];
      if (nosePart.payloadKind === 'satellite') {
        for (const side of [0, 1]) {
          const half = mesh(
            nose,
            new THREE.CylinderGeometry(0.04, r * 1.05, 2, 8, 1, false, side * Math.PI, Math.PI),
            nosePart.bodyColor,
            [0, 1, 0]
          );
          fairings.push(half);
        }
        cyl(nose, r * 1.08, r * 1.08, 0.18, nosePart.accentColor, [0, 0.1, 0]);
      } else if (nosePart.payloadKind === 'crew' || nosePart.payloadKind === 'lander') {
        cyl(nose, r * 0.45, r, 1.2, nosePart.bodyColor, [0, 0.6, 0]);
        cyl(nose, r * 1.02, r * 1.02, 0.18, nosePart.accentColor, [0, 0.1, 0]);
        ball(nose, 0.17, '#1E3A8A', [0, 0.65, r * 0.7]);
        cyl(nose, 0.05, 0.12, 0.9, '#E4572E', [0, 1.65, 0], 6);
      } else {
        mesh(nose, new THREE.ConeGeometry(r, 1.5, 10), nosePart.bodyColor, [0, 0.75, 0]);
        ball(nose, 0.13, nosePart.accentColor, [0, 1.5, 0]);
      }
      nose.position.y = noseY;

      const boosters: THREE.Group[] = [];
      if (loadout.booster !== 'booster-chute') {
        const heavy = loadout.booster === 'booster-heavy-reusable';
        const br = heavy ? r * 0.75 : r * 0.55;
        const bh = heavy ? coreH * 0.95 : coreH * 0.75;
        for (const dir of [-1, 1]) {
          const b = new THREE.Group();
          b.position.x = dir * (r + br + 0.05);
          cyl(b, br * 0.5, br * 0.8, 0.45, '#475569', [0, 0.3, 0]);
          cyl(b, br, br, bh, boosterPart.bodyColor, [0, 0.5 + bh / 2, 0]);
          mesh(b, new THREE.ConeGeometry(br, 0.8, 8), boosterPart.accentColor, [0, 0.9 + bh, 0]);
          b.userData.dir = dir;
          root.add(b);
          boosters.push(b);
        }
      } else {
        for (let i = 0; i < 4; i += 1) {
          const pivot = new THREE.Group();
          pivot.rotation.y = (i * Math.PI) / 2;
          box(pivot, [0.55, 0.9, 0.1], boosterPart.accentColor, [r + 0.2, engineH + 0.45, 0]);
          lower.add(pivot);
        }
      }

      const legs: THREE.Group[] = [];
      for (let i = 0; i < 4; i += 1) {
        const pivot = new THREE.Group();
        pivot.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
        const hinge = new THREE.Group();
        hinge.position.set(r, 1.1, 0);
        box(hinge, [0.14, 1.5, 0.14], '#1E293B', [0, -0.72, 0]);
        box(hinge, [0.4, 0.1, 0.4], '#1E293B', [0, -1.45, 0]);
        pivot.add(hinge);
        lower.add(pivot);
        legs.push(hinge);
      }

      return {
        root, nose, upper, lower, boosters, fairings, legs,
        noseY, noseLowY: engineH + coreH, height: noseY + 2,
      };
    };

    // Satelit, parasut, api
    const satellite = new THREE.Group();
    box(satellite, [0.7, 0.8, 0.7], '#FACC15', [0, 0, 0]);
    box(satellite, [1.6, 0.06, 0.7], '#1D4ED8', [-1.2, 0, 0]);
    box(satellite, [1.6, 0.06, 0.7], '#1D4ED8', [1.2, 0, 0]);
    ball(satellite, 0.22, '#F4F1E8', [0, 0.55, 0]);
    satellite.visible = false;
    scene.add(satellite);

    const chute = new THREE.Group();
    mesh(chute, new THREE.SphereGeometry(2.2, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#F97316', [0, 3, 0]);
    for (const x of [-1.6, 1.6]) {
      const line = cyl(chute, 0.02, 0.02, 3.4, '#1E293B', [x / 2, 1.5, 0], 4);
      line.rotation.z = -Math.atan2(x, 3);
    }
    chute.visible = false;
    rocketHolder.add(chute);

    const flameGeo = new THREE.ConeGeometry(0.42, 2.4, 9);
    flameGeo.rotateX(Math.PI);
    flameGeo.translate(0, -1.2, 0);
    const flameOuter = new THREE.MeshBasicMaterial({ color: '#FF7A1A', transparent: true, opacity: 0.85 });
    const flameInner = new THREE.MeshBasicMaterial({ color: '#FFF1A8' });
    extraMaterials.push(flameOuter, flameInner);
    const flames = [-1, 0, 1].map((i) => {
      const f = new THREE.Group();
      const inner = new THREE.Mesh(flameGeo, flameInner);
      inner.scale.set(0.5, 0.65, 0.5);
      f.add(new THREE.Mesh(flameGeo, flameOuter), inner);
      f.userData.slot = i;
      f.visible = false;
      rocketHolder.add(f);
      return f;
    });

    const puffGeo = new THREE.IcosahedronGeometry(0.5, 0);
    const puffs: Puff[] = Array.from({ length: 90 }, () => {
      const m = new THREE.MeshLambertMaterial({ color: '#F1F5F9', transparent: true, opacity: 0, flatShading: true });
      extraMaterials.push(m);
      const p = new THREE.Mesh(puffGeo, m);
      p.visible = false;
      scene.add(p);
      return { mesh: p, vel: new THREE.Vector3(), life: 0 };
    });
    let puffIndex = 0;
    let puffClock = 0;

    // Bintang & Bumi dilihat dari antariksa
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
    scene.add(stars);

    const earth = new THREE.Group();
    ball(earth, 70, '#3B8FCB', [0, 0, 0], 4).castShadow = false;
    for (let i = 0; i < 16; i += 1) {
      const v = new THREE.Vector3(rand() - 0.5, rand() * 0.6 + 0.2, rand() - 0.5).normalize().multiplyScalar(64);
      ball(earth, 8 + rand() * 6, '#6FAE74', [v.x, v.y, v.z], 1).castShadow = false;
    }
    earth.visible = false;
    scene.add(earth);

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
    const nozzle = new THREE.Vector3();
    let darkness = 0;
    let flightZoom = 0;
    let last = performance.now();
    let raf = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const { telemetry: tm, facilityLevels, loadout, satellitesInOrbit } = propsRef.current;

      const nextLevelsKey = JSON.stringify(facilityLevels);
      if (nextLevelsKey !== levelsKey) {
        levelsKey = nextLevelsKey;
        rebuildFacilities(facilityLevels);
      }
      const nextLoadoutKey = Object.values(loadout).join('|');
      if (nextLoadoutKey !== loadoutKey) {
        loadoutKey = nextLoadoutKey;
        if (rig) {
          disposeGeometries(rig.root);
          rocketHolder.remove(rig.root);
        }
        rig = buildRocket(loadout);
        rocketHolder.add(rig.root);
      }
      const rocket = rig as RocketRig;

      // Laut berombak
      const seaPos = seaGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < seaPos.count; i += 1) {
        const x = seaBase[i * 3];
        const z = seaBase[i * 3 + 2];
        seaPos.setY(i, Math.sin(x * 0.28 + time * 1.3) * 0.18 + Math.cos(z * 0.22 + time) * 0.16);
      }
      seaPos.needsUpdate = true;
      if (radar) radar.rotation.y = time * 1.4;
      if (droneShip) droneShip.position.y = SITE.drone_ship[1] + Math.sin(time * 1.3) * 0.08;

      // Posisi roket dari telemetry
      const phase = tm.phase;
      const ceiling = Math.max(1, Math.min(tm.maxPossibleKm || 1, tm.targetAltitudeKm || 1));
      const frac = Math.min(1, Math.max(0, tm.altitudeKm / ceiling));
      const rise = Math.pow(frac, 0.8) * 120;
      const descending = phase === 'reentry' || phase === 'landing_burn' || phase === 'landed';
      const flying = phase !== 'idle' && phase !== 'landed';
      const pad = SITE.pad_alpha;
      const ship = SITE.drone_ship;
      const shipDeck = (droneShip?.position.y ?? ship[1]) + DECK_TOP;

      let x = pad[0];
      let z = pad[2];
      let y = PAD_TOP + rise;
      let tilt = 0;
      if (descending) {
        const t = 1 - frac;
        const s = t * t * (3 - 2 * t);
        x = THREE.MathUtils.lerp(pad[0], ship[0], s);
        z = THREE.MathUtils.lerp(pad[2], ship[2], s);
        y = shipDeck + rise;
      } else if (phase === 'orbiting' || phase === 'deploying') {
        const a = tm.orbitProgress * Math.PI * 2;
        x += Math.sin(a) * 9;
        z += (1 - Math.cos(a)) * 4;
        tilt = -1.15;
      } else if (phase === 'ascent' || phase === 'stage_sep') {
        tilt = -THREE.MathUtils.degToRad(tm.pitchDeg) * 0.6;
      }
      rocketHolder.position.set(x, y, z);
      rocket.root.rotation.z = tilt;
      if (phase === 'countdown' && tm.countdownSec < 0.85) {
        rocketHolder.position.x += Math.sin(time * 70) * 0.03;
      }
      if (umbilical) umbilical.rotation.y = flying || phase === 'landed' ? 1.4 : 0;

      // Staging: booster samping lepas
      const sep = tm.stageSepAnimProgress;
      for (const b of rocket.boosters) {
        const dir = b.userData.dir as number;
        const base = Math.abs(b.userData.baseX ?? (b.userData.baseX = b.position.x));
        b.visible = !tm.stageSeparated || (sep < 1 && !descending);
        b.position.x = dir * (base + sep * 5);
        b.position.y = -sep * sep * 9;
        b.rotation.z = -dir * sep * 1.1;
      }

      // Tahap atas & muatan saat turun
      const crewed = getPartById(loadout.nose).payloadKind === 'crew' || getPartById(loadout.nose).payloadKind === 'lander';
      rocket.upper.visible = !(descending && tm.stageSeparated);
      rocket.nose.visible = !(descending && ((tm.stageSeparated && !crewed) || tm.satelliteDeployed));
      rocket.nose.position.y = rocket.upper.visible ? rocket.noseY : rocket.noseLowY;

      // Fairing terbuka & satelit lepas
      const open = descending ? 0 : tm.deployAnimProgress;
      rocket.fairings.forEach((half, i) => {
        const dir = i === 0 ? 1 : -1;
        half.position.x = dir * open * 1.8;
        half.rotation.z = -dir * open * 0.9;
      });
      satellite.visible = phase === 'deploying' || (tm.satelliteDeployed && flying && frac > 0.6);
      if (phase === 'deploying') {
        satellite.position.set(x + tm.deployAnimProgress * 5, y + rocket.height + tm.deployAnimProgress * 2, z);
        satellite.rotation.y = time;
      } else if (satellite.visible) {
        satellite.position.x += dt * 0.8;
        satellite.rotation.y = time * 0.6;
      }

      // Kaki pendarat & parasut
      const legsOut = tm.usesParachuteOnly ? 0 : tm.landingLegsProgress;
      for (const leg of rocket.legs) {
        leg.rotation.z = THREE.MathUtils.lerp(Math.PI - 0.05, 0.6, legsOut);
        leg.visible = legsOut > 0.01;
      }
      chute.visible = tm.parachuteDeployed && phase !== 'landed';
      chute.position.y = rocket.upper.visible ? rocket.height : rocket.noseLowY + 1;

      // Api & asap
      const burning =
        (phase === 'countdown' && tm.countdownSec < 0.85) ||
        phase === 'ascent' ||
        phase === 'stage_sep' ||
        phase === 'landing_burn';
      const attached = !tm.stageSeparated && rocket.boosters.length > 0;
      flames.forEach((flame) => {
        const slot = flame.userData.slot as number;
        flame.visible = burning && (slot === 0 || attached);
        const offset = slot && rocket.boosters[0] ? Math.abs(rocket.boosters[0].userData.baseX ?? 0) * slot : 0;
        flame.position.set(offset * Math.cos(tilt), offset * Math.sin(tilt), 0);
        flame.rotation.z = tilt;
        flame.scale.set(1, 0.85 + Math.random() * 0.4, 1);
      });

      puffClock += dt;
      if (burning && darkness < 0.5 && puffClock > 0.035) {
        puffClock = 0;
        const puff = puffs[puffIndex];
        puffIndex = (puffIndex + 1) % puffs.length;
        nozzle.set(x, y - 0.4, z);
        puff.mesh.position.copy(nozzle);
        const onGround = rise < 4;
        const a = Math.random() * Math.PI * 2;
        const spread = onGround ? 4 + Math.random() * 3 : 0.8;
        puff.vel.set(Math.cos(a) * spread, onGround ? 0.6 : -2.5, Math.sin(a) * spread);
        puff.life = 1;
        puff.mesh.visible = true;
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

      // Langit: cerah -> antariksa, sesuai ketinggian misi
      const depth = Math.min(1, Math.max(0.2, Math.log10(ceiling + 1) / 2));
      const wanted = phase === 'idle' || phase === 'landed' ? 0 : THREE.MathUtils.smoothstep(frac, 0.15, 0.85) * depth;
      darkness += (wanted - darkness) * Math.min(1, dt * 4);
      sky.copy(DAY_SKY).lerp(SPACE_SKY, darkness);
      starMat.opacity = Math.max(0, (darkness - 0.35) / 0.65);
      const inSpace = darkness > 0.7;
      world.visible = !inSpace;
      earth.visible = inSpace;
      earth.position.set(x, y - 105, z);
      stars.position.set(x, y, z);

      // Satelit kecil di orbit saat melihat dari antariksa
      if (inSpace && satellitesInOrbit > 0 && !satellite.visible && phase === 'orbiting') {
        satellite.visible = true;
        satellite.position.set(x - 14 + Math.sin(time * 0.5) * 3, y + 6, z - 8);
      }

      // Kamera mengikuti roket
      const cam = cameraRef.current;
      const following = phase !== 'idle';
      desiredTarget.set(...HOME_TARGET);
      if (following) desiredTarget.set(x, y + 2, z);
      target.lerp(desiredTarget, Math.min(1, dt * (following ? 6 : 3)));
      flightZoom += ((following ? 1 : 0) - flightZoom) * Math.min(1, dt * 2);
      const radius =
        cam.radius * portraitFactor * THREE.MathUtils.lerp(1, (0.6 * 52) / 62, flightZoom);
      camera.position.set(
        target.x + radius * Math.sin(cam.phi) * Math.sin(cam.theta),
        target.y + radius * Math.cos(cam.phi),
        target.z + radius * Math.sin(cam.phi) * Math.cos(cam.theta)
      );
      camera.lookAt(target);
      camera.updateMatrixWorld();

      // Label 3D -> 2D, ditulis langsung ke DOM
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
