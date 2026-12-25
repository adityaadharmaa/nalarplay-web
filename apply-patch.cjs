const fs = require('fs');
const path = require('path');

function findFile(dir, targetName) {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findFile(fullPath, targetName);
      if (found) return found;
    } else if (entry.name === targetName) {
      return fullPath;
    }
  }
  return null;
}

const gameFile = findFile('.', 'JuraganIspGame.tsx');
const canvasFile = findFile('.', 'IspWorld3DCanvas.tsx');

if (!gameFile || !canvasFile) {
  console.error('❌ File tidak ditemukan. Pastikan Anda berada di root folder nalarplay-web.');
  process.exit(1);
}

console.log('📂 Target ditemukan:');
console.log('   -', gameFile);
console.log('   -', canvasFile);

// 1. Backup file asli
fs.copyFileSync(gameFile, `${gameFile}.bak`);
fs.copyFileSync(canvasFile, `${canvasFile}.bak`);
console.log('💾 Backup dibuat (*.tsx.bak)');

// 2. Patch JuraganIspGame.tsx
let gameCode = fs.readFileSync(gameFile, 'utf8');
let patchedCount = 0;

// 2a. Pastikan import engine ekspansi lengkap
const engineImportRegex = /import\s*\{([\s\S]*?)\}\s*from\s*['"](.*isp-expansion-engine)['"];/;
if (engineImportRegex.test(gameCode)) {
  gameCode = gameCode.replace(engineImportRegex, (match, imports, relPath) => {
    const needed = [
      'calculateCacheSavingsRatio',
      'evaluateOpticalPowerBudget',
      'evaluateRouteHazardChance',
      'processB2BWeeklyPayouts',
    ];
    const existing = imports.split(',').map((s) => s.trim()).filter(Boolean);
    const merged = Array.from(new Set([...existing, ...needed]));
    patchedCount++;
    return `import {\n  ${merged.join(',\n  ')},\n} from '${relPath}';`;
  });
} else {
  console.warn('⚠️ Import isp-expansion-engine tidak ditemukan otomatis, tambahkan manual di baris atas.');
}

// 2b. Perbaiki bug sewa tiang ducting_hdpe
const oldPoleRent = `const rentedPolesCount = game.poles.filter((p) => p.unlocked && p.poleType !== 'mandiri').length;`;
const newPoleRent = `const rentedPolesCount = game.poles.filter((p) => p.unlocked && p.poleType === 'sewa').length;`;
if (gameCode.includes(oldPoleRent)) {
  gameCode = gameCode.replace(oldPoleRent, newPoleRent);
  patchedCount++;
} else {
  console.warn('⚠️ Baris rentedPolesCount sudah berbeda atau tidak ditemukan.');
}

// 2c. Naikkan oltLevel ke 4 pada perk olt_100g_upgrade
const oltPerkRegex = /(if\s*\(\s*perkId\s*===\s*['"]olt_100g_upgrade['"]\s*\)\s*\{)/;
if (oltPerkRegex.test(gameCode) && !gameCode.includes('next.oltLevel = Math.max')) {
  gameCode = gameCode.replace(
    oltPerkRegex,
    `$1\n      next.oltLevel = Math.max(next.oltLevel ?? 1, 4);`
  );
  patchedCount++;
}

fs.writeFileSync(gameFile, gameCode, 'utf8');
console.log(`✅ JuraganIspGame.tsx diperbarui (${patchedCount} bagian otomatis).`);

// 3. Patch IspWorld3DCanvas.tsx (sisipkan sinkronisasi visual ekspansi sebelum return JSX)
let canvasCode = fs.readFileSync(canvasFile, 'utf8');
const expansionEffectMarker = 'expansion-visuals-group';

if (!canvasCode.includes(expansionEffectMarker)) {
  const expansionEffectBlock = `
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    const existingGroup = scene.getObjectByName('expansion-visuals-group');
    if (existingGroup) scene.remove(existingGroup);

    const expansionGroup = new THREE.Group();
    expansionGroup.name = 'expansion-visuals-group';

    (poles ?? []).forEach((pole: any) => {
      const aerialWire = scene.getObjectByName(\`aerial-wire-\${pole.id}\`);
      if (aerialWire) aerialWire.visible = pole.poleType !== 'ducting_hdpe';

      if (pole.poleType === 'ducting_hdpe' && typeof pole.x === 'number' && typeof pole.z === 'number') {
        const manhole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 0.06, 16),
          new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x7c2d12, roughness: 0.4 })
        );
        manhole.position.set(pole.x, 0.03, pole.z);
        expansionGroup.add(manhole);
      }
    });

    (wirelessLinks ?? []).forEach((link: any) => {
      if (!link.active) return;
      const beamGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(link.fromX, 5.2, link.fromZ),
        new THREE.Vector3(link.toX, 5.2, link.toZ),
      ]);
      const beamMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
      expansionGroup.add(new THREE.Line(beamGeo, beamMat));
    });

    if (olt100gUnlocked) {
      const oltBeacon = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.35, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.9 })
      );
      oltBeacon.position.set(0, 3.6, 0);
      expansionGroup.add(oltBeacon);
    }

    const liveryColorMap: Record<string, number> = {
      default: 0xe2e8f0,
      cyber_cyan: 0x06b6d4,
      gold_enterprise: 0xf59e0b,
      stealth_carbon: 0x1e293b,
    };
    const targetColor = liveryColorMap[fleetLivery ?? 'default'] ?? 0xe2e8f0;
    scene.traverse((obj: any) => {
      if (obj.name?.startsWith('tech-van-body') && obj.isMesh && obj.material?.color) {
        obj.material.color.setHex(targetColor);
      }
    });

    scene.add(expansionGroup);
  }, [poles, wirelessLinks, olt100gUnlocked, fleetLivery]);
`;

  const lastReturnIdx = canvasCode.lastIndexOf('return (');
  if (lastReturnIdx !== -1) {
    canvasCode =
      canvasCode.slice(0, lastReturnIdx) +
      expansionEffectBlock +
      '\n  ' +
      canvasCode.slice(lastReturnIdx);
    fs.writeFileSync(canvasFile, canvasCode, 'utf8');
    console.log('✅ IspWorld3DCanvas.tsx diperbarui dengan visual 3D ekspansi.');
  } else {
    console.warn('⚠️ Anchor "return (" tidak ditemukan di IspWorld3DCanvas.tsx.');
  }
} else {
  console.log('ℹ️ Visual ekspansi sudah ada di IspWorld3DCanvas.tsx.');
}
