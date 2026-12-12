'use client';

import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

export interface UserProfileMedia {
  displayName: string;
  avatarUrl: string;
  bannerUrl: string;
}

const LOCAL_MEDIA_KEY = 'nalarplay_profile_media_cache';

export function getCachedProfileMedia(): UserProfileMedia {
  if (typeof window === 'undefined') {
    return { displayName: '', avatarUrl: '', bannerUrl: '' };
  }
  try {
    const raw = window.localStorage.getItem(LOCAL_MEDIA_KEY);
    if (!raw) return { displayName: '', avatarUrl: '', bannerUrl: '' };
    const parsed = JSON.parse(raw) as Partial<UserProfileMedia>;
    return {
      displayName: String(parsed.displayName || ''),
      avatarUrl: String(parsed.avatarUrl || ''),
      bannerUrl: String(parsed.bannerUrl || ''),
    };
  } catch {
    return { displayName: '', avatarUrl: '', bannerUrl: '' };
  }
}

export function setCachedProfileMedia(next: Partial<UserProfileMedia>) {
  if (typeof window === 'undefined') return;
  try {
    const merged = { ...getCachedProfileMedia(), ...next };
    window.localStorage.setItem(LOCAL_MEDIA_KEY, JSON.stringify(merged));
    window.dispatchEvent(
      new CustomEvent('nalarplay:profile-media-updated', { detail: merged })
    );
  } catch {
    // Abaikan quota error
  }
}

async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.84
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        let { width, height } = img;
        const ratio = Math.min(maxWidth / width, maxHeight / height, 1);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas tidak tersedia di browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Gagal mengompresi gambar.'));
              return;
            }
            resolve(blob);
          },
          'image/webp',
          quality
        );
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadProfileImage(
  file: File,
  kind: 'avatar' | 'banner'
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, atau WebP).');
  }

  const sb = getSupabaseBrowser();
  const {
    data: { user },
  } = await sb.auth.getUser();

  if (!user?.id) {
    throw new Error('Silakan login dengan akun Google terlebih dahulu untuk mengupload foto.');
  }

  const compressedBlob =
    kind === 'avatar'
      ? await compressImageFile(file, 360, 360, 0.85)
      : await compressImageFile(file, 1080, 420, 0.84);

  const filePath = `${user.id}/${kind}_${Date.now()}.webp`;

  const { error: uploadErr } = await sb.storage
    .from('user-media')
    .upload(filePath, compressedBlob, {
      contentType: 'image/webp',
      upsert: true,
    });

  if (uploadErr) {
    throw new Error(`Upload gagal: ${uploadErr.message}`);
  }

  const { data: pubData } = sb.storage.from('user-media').getPublicUrl(filePath);
  const publicUrl = pubData.publicUrl;

  const updatePayload =
    kind === 'avatar' ? { avatar_url: publicUrl } : { banner_url: publicUrl };

  const { error: dbErr } = await sb
    .from('profiles')
    .update(updatePayload)
    .eq('id', user.id);

  if (dbErr) {
    throw new Error(`Gagal menyimpan URL ke profil: ${dbErr.message}`);
  }

  setCachedProfileMedia(
    kind === 'avatar' ? { avatarUrl: publicUrl } : { bannerUrl: publicUrl }
  );

  return publicUrl;
}

export async function saveProfileDisplayName(displayName: string): Promise<void> {
  const clean = displayName.trim().slice(0, 32);
  if (!clean) throw new Error('Nama tampilan tidak boleh kosong.');

  const sb = getSupabaseBrowser();
  const {
    data: { user },
  } = await sb.auth.getUser();

  setCachedProfileMedia({ displayName: clean });

  if (!user?.id) return;

  const { error } = await sb
    .from('profiles')
    .update({ display_name: clean })
    .eq('id', user.id);

  if (error) {
    throw new Error(`Gagal menyimpan nama: ${error.message}`);
  }
}
