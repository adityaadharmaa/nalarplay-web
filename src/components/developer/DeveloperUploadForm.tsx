'use client';

import React, { useState } from 'react';
import JSZip from 'jszip';
import { Box, CheckCircle2, FileArchive, ImagePlus, UploadCloud } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

interface DeveloperUploadFormProps {
  accessToken: string;
  onUploaded: () => Promise<void>;
  showToast: (msg: string) => void;
}

const MAX_ZIP_BYTES = 150 * 1024 * 1024; // 150 MB via Signed Upload URL
const MAX_FILES_IN_ZIP = 400;

function detectMimeType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (lower.endsWith('.css')) return 'text/css; charset=utf-8';
  if (lower.endsWith('.json')) return 'application/json; charset=utf-8';
  if (lower.endsWith('.wasm')) return 'application/wasm';
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.ttf')) return 'font/ttf';
  return 'application/octet-stream';
}

function slugify(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 48);
}

async function uploadBlobWithSignedUrl(
  storagePath: string,
  contentType: string,
  payload: Uint8Array | File
): Promise<string> {
  const signed = await apiFetch<{
    ok: boolean;
    signedUrl: string;
    token: string;
    path: string;
    publicUrl: string;
  }>('/api/developer/upload-url', {
    method: 'POST',
    body: JSON.stringify({
      fileName: storagePath.split('/').pop() || 'asset.bin',
      contentType,
      folder: storagePath.includes('/')
        ? storagePath.slice(0, storagePath.lastIndexOf('/'))
        : 'builds',
    }),
  });

  if (!signed?.signedUrl) {
    throw new Error(`Gagal mendapatkan izin unggah untuk ${storagePath}.`);
  }

  const putRes = await fetch(signed.signedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body: payload as BodyInit,
  });

  if (!putRes.ok) {
    throw new Error(`Gagal mengunggah ${storagePath} ke Storage (${putRes.status}).`);
  }

  return signed.publicUrl;
}

export default function DeveloperUploadForm({
  onUploaded,
  showToast,
}: DeveloperUploadFormProps) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState('Simulasi Bisnis');
  const [engineType, setEngineType] = useState('Three.js / WebGL 3D');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [version, setVersion] = useState('1.0.0');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [thumbnail, setThumbnail] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');
  const [lastResult, setLastResult] = useState<{
    slug: string;
    filesExtracted: number;
    reviewStatus: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !zipFile) {
      showToast('Lengkapi judul game dan pilih file build .zip terlebih dahulu.');
      return;
    }

    if (zipFile.size > MAX_ZIP_BYTES) {
      showToast('Ukuran maksimal file build .zip adalah 150 MB.');
      return;
    }

    setUploading(true);
    setUploadProgress('Memvalidasi izin developer & membaca paket .zip...');
    setLastResult(null);

    try {
      const sb = getSupabaseBrowser();
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user?.id) {
        throw new Error('Sesi login tidak ditemukan.');
      }

      const resolvedSlug = slugify(slug.trim() || title.trim()) || `game-${Date.now().toString(36)}`;

      // Cek kepemilikan slug di tabel games
      const { data: existingGame } = await sb
        .from('games')
        .select('id, developer_id, thumbnail_url')
        .eq('slug', resolvedSlug)
        .maybeSingle();

      if (
        existingGame &&
        existingGame.developer_id &&
        existingGame.developer_id !== user.id
      ) {
        throw new Error(
          `Slug "${resolvedSlug}" sudah dipakai oleh developer lain. Gunakan nama/slug berbeda.`
        );
      }

      // Ekstrak arsip .zip di browser (mendukung build WebGL besar hingga 150 MB)
      const arrayBuffer = await zipFile.arrayBuffer();
      const zip = await JSZip.loadAsync(arrayBuffer);

      const validEntries: Array<{ path: string; entry: JSZip.JSZipObject }> = [];
      zip.forEach((relativePath, entry) => {
        if (entry.dir) return;
        if (
          relativePath.startsWith('__MACOSX/') ||
          relativePath.includes('/.DS_Store') ||
          relativePath === '.DS_Store' ||
          relativePath.includes('..')
        ) {
          return;
        }
        validEntries.push({ path: relativePath, entry });
      });

      if (validEntries.length === 0) {
        throw new Error('File .zip kosong.');
      }
      if (validEntries.length > MAX_FILES_IN_ZIP) {
        throw new Error(`Terlalu banyak file dalam .zip (maksimal ${MAX_FILES_IN_ZIP} file).`);
      }

      const firstSegments = new Set(
        validEntries.map((item) => (item.path.includes('/') ? item.path.split('/')[0] : ''))
      );
      const singleRootFolder =
        firstSegments.size === 1 && !firstSegments.has('') ? Array.from(firstSegments)[0] : '';

      const normalizedEntries = validEntries.map((item) => ({
        cleanPath: singleRootFolder
          ? item.path.slice(singleRootFolder.length + 1)
          : item.path,
        entry: item.entry,
      }));

      const hasIndexHtml = normalizedEntries.some(
        (item) => item.cleanPath.toLowerCase() === 'index.html'
      );
      if (!hasIndexHtml) {
        throw new Error(
          'File index.html tidak ditemukan di root paket .zip. Pastikan index.html berada di folder utama build.'
        );
      }

      const buildVersionFolder = `builds/${resolvedSlug}/v-${Date.now()}`;
      let buildUrl = '';

      // Unggah satu per satu via Signed Upload URL (tervalidasi role developer/admin di api.nalarplay.tech)
      for (let i = 0; i < normalizedEntries.length; i += 1) {
        const item = normalizedEntries[i];
        setUploadProgress(
          `Mengunggah aset (${i + 1}/${normalizedEntries.length}): ${item.cleanPath}`
        );
        const fileBuffer = await item.entry.async('uint8array');
        const contentType = detectMimeType(item.cleanPath);
        const targetPath = `${buildVersionFolder}/${item.cleanPath}`;
        const uploadedPublicUrl = await uploadBlobWithSignedUrl(
          targetPath,
          contentType,
          fileBuffer
        );

        if (item.cleanPath.toLowerCase() === 'index.html') {
          buildUrl = uploadedPublicUrl;
        }
      }

      let thumbnailUrl = existingGame?.thumbnail_url || null;
      if (thumbnail && thumbnail.size > 0) {
        setUploadProgress('Mengunggah cover ikon game...');
        const ext = thumbnail.name.split('.').pop() || 'png';
        const thumbPath = `covers/${resolvedSlug}-${Date.now()}.${ext}`;
        thumbnailUrl = await uploadBlobWithSignedUrl(
          thumbPath,
          thumbnail.type || 'image/png',
          thumbnail
        );
      }

      setUploadProgress('Menyimpan metadata katalog game...');
      const { data: prof } = await sb
        .from('profiles')
        .select('username')
        .eq('id', user.id)
        .maybeSingle();

      const devName =
        String(prof?.username || '').trim() ||
        (user.email ? user.email.split('@')[0] : 'Developer NalarPlay');

      const nextReviewStatus = 'pending_review';
      const nextStatus = 'coming_soon';

      const payload = {
        slug: resolvedSlug,
        title: title.trim(),
        tagline: tagline.trim() || `Game ${engineType} oleh ${devName}`,
        category: category || 'Simulasi Bisnis',
        description:
          description.trim() || `Simulasi interaktif ${title.trim()} di portal NalarPlay.`,
        thumbnail_url: thumbnailUrl,
        build_url: buildUrl,
        orientation,
        engine_type: engineType,
        version: version.trim() || '1.0.0',
        developer_id: user.id,
        developer_name: devName,
        review_status: nextReviewStatus,
        status: nextStatus,
      };

      if (existingGame?.id) {
        const { error: updErr } = await sb
          .from('games')
          .update(payload)
          .eq('id', existingGame.id);
        if (updErr) throw new Error(updErr.message);
      } else {
        const { error: insErr } = await sb.from('games').insert(payload);
        if (insErr) throw new Error(insErr.message);
      }

      setLastResult({
        slug: resolvedSlug,
        filesExtracted: normalizedEntries.length,
        reviewStatus: nextReviewStatus,
      });
      showToast(
        `Build "${title.trim()}" berhasil diunggah (${normalizedEntries.length} file)!`
      );
      setZipFile(null);
      await onUploaded();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Terjadi kesalahan saat upload.');
    } finally {
      setUploading(false);
      setUploadProgress('');
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-3 rounded-2xl border border-[#174A52] bg-[#07191C] p-4 text-xs"
    >
      <div className="flex items-center gap-2 font-black text-white">
        <Box className="h-4 w-4 text-[#64F7B8]" />
        <span>Unggah Paket Build Game (2D / 3D WebGL `.zip`)</span>
      </div>

      <p className="text-[11px] leading-relaxed text-zinc-400">
        Export game dari <strong className="text-zinc-200">Three.js, Unity WebGL, Godot 4, atau HTML5</strong> ke folder berisi{' '}
        <code className="rounded bg-[#051214] px-1.5 py-0.5 text-[#64F7B8]">index.html</code>, lalu kompres menjadi file{' '}
        <code className="rounded bg-[#051214] px-1.5 py-0.5 text-[#64F7B8]">.zip</code> (maks. 150 MB via Signed Upload).
      </p>

      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-[11px] font-bold text-zinc-300">Judul Game *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Juragan Tambang 3D"
            className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-zinc-300">Slug URL (Opsional)</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="juragan-tambang-3d"
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-zinc-300">Versi Build</label>
            <input
              type="text"
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              placeholder="1.0.0"
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-zinc-300">Engine / Teknologi</label>
            <select
              value={engineType}
              onChange={(e) => setEngineType(e.target.value)}
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-2 text-white"
            >
              <option value="Three.js / WebGL 3D">Three.js / WebGL 3D</option>
              <option value="Unity WebGL 3D">Unity WebGL 3D</option>
              <option value="Godot 4 HTML5">Godot 4 HTML5</option>
              <option value="HTML5 Canvas 2D">HTML5 Canvas 2D</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-zinc-300">Orientasi Layar</label>
            <select
              value={orientation}
              onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-2 text-white"
            >
              <option value="portrait">Portrait (Mobile 9:16)</option>
              <option value="landscape">Landscape (16:9)</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-bold text-zinc-300">Kategori</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-2.5 py-2 text-white"
            >
              <option value="Simulasi Bisnis">Simulasi Bisnis</option>
              <option value="Tycoon">Tycoon</option>
              <option value="Manajemen">Manajemen</option>
              <option value="3D Arcade">3D Arcade</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-bold text-zinc-300">Tagline Singkat</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Bangun kerajaan bisnis 3D..."
              className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-bold text-zinc-300">Deskripsi Gameplay</label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan mekanik permainan, tujuan, dan fitur unggulan..."
            className="w-full rounded-xl border border-[#1B535D] bg-[#051214] px-3 py-2 text-white"
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-[#246A77] bg-[#051214] p-3 hover:border-[#64F7B8]">
            <FileArchive className="h-5 w-5 shrink-0 text-[#64F7B8]" />
            <div className="min-w-0">
              <div className="truncate font-bold text-white">
                {zipFile ? zipFile.name : 'Pilih File Build (.zip) *'}
              </div>
              <div className="text-[10px] text-zinc-400">
                {zipFile
                  ? `${(zipFile.size / (1024 * 1024)).toFixed(2)} MB`
                  : 'Wajib ada index.html'}
              </div>
            </div>
            <input
              type="file"
              accept=".zip,application/zip"
              onChange={(e) => setZipFile(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-dashed border-[#246A77] bg-[#051214] p-3 hover:border-cyan-300">
            <ImagePlus className="h-5 w-5 shrink-0 text-cyan-300" />
            <div className="min-w-0">
              <div className="truncate font-bold text-white">
                {thumbnail ? thumbnail.name : 'Cover / Ikon Game'}
              </div>
              <div className="text-[10px] text-zinc-400">PNG / JPG / WebP (1:1)</div>
            </div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setThumbnail(e.target.files?.[0] || null)}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {uploading && uploadProgress && (
        <div className="rounded-xl border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-[11px] font-medium text-cyan-200">
          {uploadProgress}
        </div>
      )}

      <button
        type="submit"
        disabled={uploading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] py-2.5 text-xs font-black text-[#041417] shadow-lg transition hover:brightness-105 disabled:opacity-50"
      >
        <UploadCloud className="h-4 w-4" />
        <span>
          {uploading ? 'Mengunggah Build...' : 'Unggah Build Game ke NalarPlay'}
        </span>
      </button>

      {lastResult && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#64F7B8]" />
          <div>
            <div className="font-bold text-white">
              Build berhasil diproses ({lastResult.filesExtracted} file)!
            </div>
            <div className="mt-0.5 text-zinc-300">
              Status:{' '}
              <span className="font-bold text-[#64F7B8]">
                Menunggu Review Admin (Bisa langsung Test Play di bawah)
              </span>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
