'use client';

import React, { useState } from 'react';
import { Box, CheckCircle2, FileArchive, ImagePlus, UploadCloud } from 'lucide-react';

interface DeveloperUploadFormProps {
  accessToken: string;
  onUploaded: () => Promise<void>;
  showToast: (msg: string) => void;
}

export default function DeveloperUploadForm({
  accessToken,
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

    setUploading(true);
    setLastResult(null);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('slug', slug.trim());
      fd.append('category', category);
      fd.append('engineType', engineType);
      fd.append('orientation', orientation);
      fd.append('version', version.trim() || '1.0.0');
      fd.append('tagline', tagline.trim());
      fd.append('description', description.trim());
      fd.append('zipFile', zipFile);
      if (thumbnail) fd.append('thumbnail', thumbnail);

      const res = await fetch('/api/developer/upload-build', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: fd,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal mengunggah build game.');
      }

      setLastResult({
        slug: data.slug,
        filesExtracted: data.filesExtracted,
        reviewStatus: data.reviewStatus,
      });
      showToast(`Build "${title}" berhasil diunggah (${data.filesExtracted} file diekstrak)!`);
      setZipFile(null);
      await onUploaded();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Terjadi kesalahan upload.');
    } finally {
      setUploading(false);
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
        <code className="rounded bg-[#051214] px-1.5 py-0.5 text-[#64F7B8]">.zip</code> (maks. 45 MB).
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

        {/* File Pickers */}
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

      <button
        type="submit"
        disabled={uploading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#64F7B8] to-[#34D399] py-2.5 text-xs font-black text-[#041417] shadow-lg transition hover:brightness-105 disabled:opacity-50"
      >
        <UploadCloud className="h-4 w-4" />
        <span>{uploading ? 'Mengekstrak & Mengunggah Build...' : 'Unggah Build Game ke NalarPlay'}</span>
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
                {lastResult.reviewStatus === 'approved'
                  ? 'Langsung Tayang di Katalog'
                  : 'Menunggu Review Admin (Bisa langsung Test Play di bawah)'}
              </span>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
