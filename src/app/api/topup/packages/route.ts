import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

const ADMIN_EMAIL = 'nalarplays@gmail.com';
const CONFIG_PATH = 'config/topup-packages.json';

const DEFAULT_PACKAGES = [
  { id: 'pkg-50', coins: 50, bonus: 0, price: 'Rp10.000', tag: '50 Berlian' },
  { id: 'pkg-150', coins: 140, bonus: 15, price: 'Rp25.000', tag: '140 Berlian' },
  { id: 'pkg-400', coins: 300, bonus: 60, price: 'Rp50.000', tag: '300 Berlian' },
];

function formatRupiah(num: number): string {
  return 'Rp' + Math.max(1000, Math.round(num)).toLocaleString('id-ID');
}

export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.storage.from('game-assets').download(CONFIG_PATH);
    if (error || !data) {
      return NextResponse.json({ ok: true, packages: DEFAULT_PACKAGES });
    }
    const rawText = await data.text();
    const parsed = JSON.parse(rawText);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return NextResponse.json({ ok: true, packages: DEFAULT_PACKAGES });
    }
    return NextResponse.json({ ok: true, packages: parsed });
  } catch {
    return NextResponse.json({ ok: true, packages: DEFAULT_PACKAGES });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return NextResponse.json({ ok: false, error: 'Unauthorized: Token admin wajib disertakan.' }, { status: 401 });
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

    const body = (await req.json()) as {
      packages?: Array<{
        id?: string;
        coins?: number;
        bonus?: number;
        price?: string | number;
        tag?: string;
      }>;
    };

    if (!Array.isArray(body.packages) || body.packages.length === 0) {
      return NextResponse.json({ ok: false, error: 'Daftar paket tidak boleh kosong.' }, { status: 400 });
    }

    const normalized = body.packages.map((item, idx) => {
      const coins = Math.max(1, Math.round(Number(item.coins) || 50));
      const bonus = Math.max(0, Math.round(Number(item.bonus) || 0));
      const rawPriceNum = Number(String(item.price ?? 10000).replace(/[^0-9]/g, '')) || 10000;
      const price = formatRupiah(rawPriceNum);
      const tag = String(item.tag || `${coins} Berlian`).trim() || `${coins} Berlian`;
      return {
        id: String(item.id || `pkg-${idx + 1}`),
        coins,
        bonus,
        price,
        tag,
      };
    });

    const supabase = getSupabaseAdmin();
    const { error: uploadErr } = await supabase.storage
      .from('game-assets')
      .upload(CONFIG_PATH, JSON.stringify(normalized, null, 2), {
        upsert: true,
        contentType: 'application/json',
      });

    if (uploadErr) {
      return NextResponse.json({ ok: false, error: uploadErr.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true, packages: normalized });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan paket.' },
      { status: 500 }
    );
  }
}
