import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

const FALLBACK_SUPABASE_URL = 'https://srsbjqlgnyzotmllxohp.supabase.co';

function toPublicAssetUrl(raw: unknown, baseUrl: string): string {
  const val = typeof raw === 'string' ? raw.trim() : '';
  if (!val) return '';
  if (val.startsWith('http://') || val.startsWith('https://')) return val;
  return `${baseUrl}/storage/v1/object/public/game-assets/${val.replace(/^\//, '')}`;
}

export async function GET() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || FALLBACK_SUPABASE_URL).replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!key) {
    return NextResponse.json({ games: [], error: 'Missing Supabase key' });
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.from('portal_games').select('*');

  if (error || !Array.isArray(data)) {
    return NextResponse.json({ games: [], error: error?.message || null });
  }

  const sorted = [...data].sort(
    (a, b) => Number(a?.sort_order ?? 0) - Number(b?.sort_order ?? 0)
  );

  const games = sorted.map((row) => ({
    slug: String(row.slug || '').trim().toLowerCase(),
    title: String(row.title || ''),
    tagline: String(row.tagline || ''),
    category: String(row.category || ''),
    description: String(row.description || ''),
    how_to_play: Array.isArray(row.how_to_play) ? row.how_to_play.map(String) : [],
    thumbnail_url: toPublicAssetUrl(row.thumbnail_url, url),
    banner_url: toPublicAssetUrl(row.banner_url, url),
    screenshots: Array.isArray(row.screenshots)
      ? row.screenshots.map((s: unknown) => toPublicAssetUrl(s, url)).filter(Boolean)
      : [],
    status: (row.status || 'active') as 'active' | 'maintenance' | 'coming_soon',
  }));

  return NextResponse.json({ games });
}
