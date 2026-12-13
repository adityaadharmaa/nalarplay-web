import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

const ADMIN_EMAIL = 'nalarplays@gmail.com';
const CONFIG_PATH = 'config/server-crowdfunding.json';

const DEFAULT_SERVER_CF = {
  total_idr: 856000,
  supporter_count: 55,
  target_idr: 6000000,
  milestone_1_idr: 500000,
  milestone_1_label: 'Server 1 Bulan',
  milestone_2_idr: 1500000,
  milestone_2_label: 'Server 3 Bulan',
  milestone_3_idr: 6000000,
  milestone_3_label: 'Server 1 Tahun',
};

function normalizeConfig(raw: Record<string, unknown> | null | undefined) {
  const src = raw || {};
  return {
    total_idr: Math.max(0, Math.round(Number(src.total_idr ?? DEFAULT_SERVER_CF.total_idr) || 0)),
    supporter_count: Math.max(
      0,
      Math.round(Number(src.supporter_count ?? DEFAULT_SERVER_CF.supporter_count) || 0)
    ),
    target_idr: Math.max(
      10000,
      Math.round(Number(src.target_idr ?? DEFAULT_SERVER_CF.target_idr) || DEFAULT_SERVER_CF.target_idr)
    ),
    milestone_1_idr: Math.max(
      10000,
      Math.round(Number(src.milestone_1_idr ?? DEFAULT_SERVER_CF.milestone_1_idr) || 500000)
    ),
    milestone_1_label:
      String(src.milestone_1_label ?? DEFAULT_SERVER_CF.milestone_1_label).trim() || 'Server 1 Bulan',
    milestone_2_idr: Math.max(
      10000,
      Math.round(Number(src.milestone_2_idr ?? DEFAULT_SERVER_CF.milestone_2_idr) || 1500000)
    ),
    milestone_2_label:
      String(src.milestone_2_label ?? DEFAULT_SERVER_CF.milestone_2_label).trim() || 'Server 3 Bulan',
    milestone_3_idr: Math.max(
      10000,
      Math.round(Number(src.milestone_3_idr ?? DEFAULT_SERVER_CF.milestone_3_idr) || 6000000)
    ),
    milestone_3_label:
      String(src.milestone_3_label ?? DEFAULT_SERVER_CF.milestone_3_label).trim() || 'Server 1 Tahun',
  };
}

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('server_crowdfunding')
      .select('*')
      .eq('id', 'main')
      .maybeSingle();

    if (!error && data) {
      return NextResponse.json({ ok: true, config: normalizeConfig(data as Record<string, unknown>) });
    }

    const { data: fileBlob } = await supabase.storage.from('game-assets').download(CONFIG_PATH);
    if (fileBlob) {
      const parsed = JSON.parse(await fileBlob.text()) as Record<string, unknown>;
      return NextResponse.json({ ok: true, config: normalizeConfig(parsed) });
    }

    return NextResponse.json({ ok: true, config: DEFAULT_SERVER_CF });
  } catch {
    return NextResponse.json({ ok: true, config: DEFAULT_SERVER_CF });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ ok: false, error: 'Token admin wajib disertakan.' }, { status: 401 });
    }

    const authCheckRes = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
        Authorization: `Bearer ${token}`,
      },
    });
    const authUser = authCheckRes.ok ? await authCheckRes.json() : null;
    if (authUser?.email !== ADMIN_EMAIL) {
      return NextResponse.json({ ok: false, error: 'Akses ditolak: Khusus admin NalarPlay.' }, { status: 403 });
    }

    const body = (await req.json()) as Record<string, unknown>;
    const normalized = normalizeConfig(body);
    const supabase = getSupabaseAdmin();

    await supabase.from('server_crowdfunding').upsert({
      id: 'main',
      ...normalized,
      updated_at: new Date().toISOString(),
    });

    await supabase.storage
      .from('game-assets')
      .upload(CONFIG_PATH, JSON.stringify(normalized, null, 2), {
        upsert: true,
        contentType: 'application/json',
      });

    return NextResponse.json({ ok: true, config: normalized });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi server.' },
      { status: 500 }
    );
  }
}
