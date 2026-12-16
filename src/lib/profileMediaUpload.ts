import { apiFetch } from '@/lib/apiClient';

export interface CachedProfileMedia {
  displayName?: string;
  avatarUrl?: string;
  bannerUrl?: string;
}

const STORAGE_KEY = 'nalarplay_profile_media_v1';

export function getCachedProfileMedia(): CachedProfileMedia {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as CachedProfileMedia;
  } catch {
    return {};
  }
}

export function setCachedProfileMedia(patch: CachedProfileMedia): void {
  if (typeof window === 'undefined') return;
  try {
    const next = { ...getCachedProfileMedia(), ...patch };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent('nalarplay:profile-updated', { detail: next }));
  } catch {
    // Abaikan error quota storage
  }
}

export async function uploadProfileImage(
  file: File,
  kind: 'avatar' | 'banner'
): Promise<string> {
  const allowed = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowed.includes(file.type)) {
    throw new Error('Format gambar harus PNG, JPG, atau WEBP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran gambar maksimal 5 MB.');
  }

  const signRes = await apiFetch<{
    ok?: boolean;
    signedUrl?: string;
    publicUrl?: string;
    error?: string;
  }>('/api/profile/media-url', {
    method: 'POST',
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      fileSize: file.size,
      mediaType: kind,
    }),
  });

  if (!signRes?.signedUrl || !signRes?.publicUrl) {
    throw new Error(signRes?.error || 'Gagal menyiapkan URL unggahan media.');
  }

  const uploadResp = await fetch(signRes.signedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': file.type,
    },
    body: file,
  });

  if (!uploadResp.ok) {
    throw new Error(`Upload gambar gagal (${uploadResp.status}).`);
  }

  const patchBody =
    kind === 'avatar'
      ? { avatarUrl: signRes.publicUrl }
      : { bannerUrl: signRes.publicUrl };

  await apiFetch('/api/profile/me', {
    method: 'PATCH',
    body: JSON.stringify(patchBody),
  });

  if (kind === 'avatar') {
    setCachedProfileMedia({ avatarUrl: signRes.publicUrl });
  } else {
    setCachedProfileMedia({ bannerUrl: signRes.publicUrl });
  }

  return signRes.publicUrl;
}

export async function saveProfileDisplayName(displayName: string): Promise<string> {
  const cleanName = displayName.trim().slice(0, 40);
  if (cleanName.length < 2) {
    throw new Error('Nama tampilan minimal 2 karakter.');
  }

  await apiFetch('/api/profile/me', {
    method: 'PATCH',
    body: JSON.stringify({
      fullName: cleanName,
      username: cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 24),
    }),
  });

  setCachedProfileMedia({ displayName: cleanName });
  return cleanName;
}
