'use client';

import React, { useState } from 'react';
import JSZip from 'jszip';
import { Check, Code2, Copy, Download } from 'lucide-react';

const SDK_SNIPPET = `<!-- 1. Muat NalarPlay SDK di index.html game kamu -->
<script src="https://nalarplay.tech/sdk/nalarplay-sdk.js"></script>

<script>
  async function startGame() {
    // 2. Ambil profil pemain, saldo Koin, Berlian & Cloud Save
    const player = await window.NalarPlay.init();
    console.log('Halo Juragan:', player.username, 'Koin:', player.coins);

    // 3. Simpan progres game ke Cloud NalarPlay
    await window.NalarPlay.saveProgress({ level: 3, cash: 150000 }, 150000);

    // 4. Tambah / Gunakan Koin portal (divalidasi server-side)
    await window.NalarPlay.addCoins(20, 'Selesai Target Harian');
    await window.NalarPlay.spendCoins(50, 'Beli Upgrade Mesin');
  }
  startGame();
</script>`;

export default function DeveloperSdkDocs() {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SDK_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleDownloadStarterZip = async () => {
    setDownloading(true);
    try {
      const zip = new JSZip();
      const indexHtml = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no" />
  <title>NalarPlay 3D Starter Kit</title>
  <script src="https://nalarplay.tech/sdk/nalarplay-sdk.js"></script>
  <script src="https://unpkg.com/three@0.160.0/build/three.min.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
    body { background: #051214; color: #fff; overflow: hidden; }
    #hud {
      position: fixed; top: 12px; left: 12px; right: 12px; z-index: 10;
      background: rgba(7, 25, 28, 0.88); border: 1px solid #1b535d;
      border-radius: 16px; padding: 12px; backdrop-filter: blur(8px);
    }
    .row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    button {
      background: #64F7B8; color: #041417; border: none; border-radius: 10px;
      padding: 8px 12px; font-weight: 800; font-size: 12px; cursor: pointer;
    }
  </style>
</head>
<body>
  <div id="hud">
    <div class="row">
      <div>
        <div id="playerName" style="font-weight:800;font-size:13px;">Memuat SDK...</div>
        <div id="stats" style="font-size:11px;color:#64F7B8;margin-top:2px;">Skor: 0 • Koin: 0</div>
      </div>
      <button id="btnBonus">+10 Koin & Save</button>
    </div>
  </div>
  <script>
    let score = 0;
    let coins = 0;

    // Scene 3D Three.js Sederhana
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x051214);
    const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
    camera.position.z = 4;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.body.appendChild(renderer.domElement);

    const light = new THREE.DirectionalLight(0xffffff, 1.5);
    light.position.set(3, 5, 4);
    scene.add(light, new THREE.AmbientLight(0x406060));

    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 1.4, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x64f7b8, roughness: 0.3, metalness: 0.4 })
    );
    scene.add(cube);

    function animate() {
      requestAnimationFrame(animate);
      cube.rotation.x += 0.012;
      cube.rotation.y += 0.018;
      renderer.render(scene, camera);
    }
    animate();

    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    function renderHud(name) {
      document.getElementById('playerName').textContent = name;
      document.getElementById('stats').textContent = 'Skor: ' + score + ' • Koin Portal: ' + coins;
    }

    (async () => {
      const p = await window.NalarPlay.init();
      coins = p.coins || 0;
      score = (p.saveData && p.saveData.score) ? p.saveData.score : 0;
      renderHud(p.username || 'Juragan');

      document.getElementById('btnBonus').onclick = async () => {
        score += 100;
        const res = await window.NalarPlay.addCoins(10, 'Bonus Demo 3D');
        coins = res.coins;
        await window.NalarPlay.saveProgress({ score }, score);
        renderHud(p.username || 'Juragan');
      };
    })();
  </script>
</body>
</html>`;

      zip.file('index.html', indexHtml);
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nalarplay-3d-starter.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-3 rounded-2xl border border-[#174A52] bg-[#07191C] p-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-black text-white">
          <Code2 className="h-4 w-4 text-cyan-300" />
          <span>Integrasi NalarPlay Bridge SDK (2D & 3D)</span>
        </div>
        <button
          type="button"
          disabled={downloading}
          onClick={() => void handleDownloadStarterZip()}
          className="inline-flex items-center gap-1 rounded-xl bg-[#0E333A] px-2.5 py-1.5 text-[11px] font-extrabold text-[#64F7B8] hover:bg-[#13424B]"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{downloading ? 'Membuat...' : 'Starter 3D .zip'}</span>
        </button>
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-400">
        Gunakan <code className="text-[#64F7B8]">window.NalarPlay</code> di dalam Three.js, Unity WebGL, Godot 4, atau HTML5 untuk menyinkronkan saldo Koin & Cloud Save pemain. Otomatis aktif mode sandbox saat dites lokal di PC.
      </p>

      <div className="relative rounded-xl border border-[#143F46] bg-[#041012] p-3">
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-lg bg-[#0D2E34] px-2 py-1 text-[10px] font-bold text-[#64F7B8]"
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
          <span>{copied ? 'Tersalin' : 'Salin'}</span>
        </button>
        <pre className="overflow-x-auto pt-5 font-mono text-[10px] leading-relaxed text-zinc-300">
          {SDK_SNIPPET}
        </pre>
      </div>
    </div>
  );
}
