import { execSync } from 'node:child_process';
import fs from 'node:fs';

const msg = process.argv[2] || 'chore: update NalarPlay V2';

// 1. Hook-Order Guard: pastikan tidak ada useState/useEffect di bawah early return
const pageSrc = fs.readFileSync('src/app/page.tsx', 'utf8');
const loadingIdx = pageSrc.indexOf('if (loading)');
if (loadingIdx !== -1) {
  const afterLoading = pageSrc.slice(loadingIdx);
  if (/\b(useEffect|useState|useMemo|useCallback|useRef)\s*\(/.test(afterLoading)) {
    console.error('❌ GAGAL: Ditemukan React Hook setelah if (loading) di src/app/page.tsx!');
    process.exit(1);
  }
}
console.log('✅ 1/4 Hook-Order Guard lolos.');

// 2. Simpan ETag produksi sebelum push untuk mendeteksi kapan Vercel selesai deploy
let oldEtag = '';
try {
  const headBefore = execSync('curl -I -s --max-time 8 https://nalarplay.vercel.app', { encoding: 'utf8' });
  const m = headBefore.match(/etag:\s*([^\r\n]+)/i);
  if (m) oldEtag = m[1].trim();
} catch {}

// 3. Build dengan batas memori 2048 MB agar RAM & Chrome Android tidak crash
console.log('⚙️  2/4 Menjalankan webpack build (hemat RAM 2GB)...');
execSync('NODE_OPTIONS="--max-old-space-size=2048" npx next build --webpack', { stdio: 'inherit' });

// 4. Git commit & push
console.log('🚀 3/4 Mengunggah ke GitHub...');
execSync('git add .', { stdio: 'inherit' });
try {
  execSync(`git commit -m "${msg.replace(/"/g, '\\"')}"`, { stdio: 'inherit' });
} catch {
  console.log('ℹ️  Tidak ada perubahan baru untuk di-commit.');
}
execSync('git push origin main', { stdio: 'inherit' });

// 5. Tunggu hingga Vercel selesai membangun versi baru
console.log('⏳ 4/4 Menunggu Vercel selesai deploy versi terbaru (~35-45 detik)...');
const start = Date.now();
while (Date.now() - start < 90000) {
  await new Promise((r) => setTimeout(r, 5000));
  try {
    const out = execSync('curl -I -s --max-time 8 https://nalarplay.vercel.app', { encoding: 'utf8' });
    const is200 = /HTTP\/2 200|HTTP\/1\.1 200/i.test(out);
    const m = out.match(/etag:\s*([^\r\n]+)/i);
    const newEtag = m ? m[1].trim() : '';
    if (is200 && newEtag && newEtag !== oldEtag) {
      console.log('✅ SELESAI! Versi baru sudah aktif & siap dibuka di Chrome: https://nalarplay.vercel.app');
      process.exit(0);
    }
  } catch {}
}
console.log('✅ Deploy terkirim. Silakan muat ulang https://nalarplay.vercel.app');
