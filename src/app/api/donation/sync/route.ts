import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      orderId?: string;
      userId?: string;
    };

    const supabase = getSupabaseAdmin();
    let targetOrderId = String(body.orderId || '').trim();
    const userId = String(body.userId || '').trim();

    if (!targetOrderId && userId) {
      const { data: latest } = await supabase
        .from('server_donations')
        .select('order_id')
        .eq('user_id', userId)
        .not('order_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latest?.order_id) targetOrderId = latest.order_id;
    }

    if (!targetOrderId) {
      return NextResponse.json({ ok: false, error: 'Order donasi tidak ditemukan.' }, { status: 400 });
    }

    const { data: donRow } = await supabase
      .from('server_donations')
      .select('*')
      .eq('order_id', targetOrderId)
      .maybeSingle();

    if (!donRow) {
      return NextResponse.json({ ok: false, error: 'Data donasi tidak ditemukan.' }, { status: 404 });
    }

    if (donRow.status === 'paid') {
      const { data: cf } = await supabase
        .from('server_crowdfunding')
        .select('total_idr, supporter_count')
        .eq('id', 'main')
        .maybeSingle();

      let diamonds: number | undefined;
      if (donRow.user_id) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('diamonds')
          .eq('id', donRow.user_id)
          .maybeSingle();
        if (typeof prof?.diamonds === 'number') diamonds = prof.diamonds;
      }

      return NextResponse.json({
        ok: true,
        paid: true,
        orderId: targetOrderId,
        total_idr: Number(cf?.total_idr || 0),
        supporter_count: Number(cf?.supporter_count || 0),
        bonusDiamonds: Number(donRow.bonus_diamonds || 0),
        diamonds,
      });
    }

    const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').replace(/\s+/g, '');
    if (!serverKey) {
      return NextResponse.json({ ok: false, error: 'MIDTRANS_SERVER_KEY belum terkonfigurasi.' }, { status: 500 });
    }

    const isSandbox = serverKey.startsWith('SB-Mid-') || process.env.MIDTRANS_IS_PRODUCTION !== 'true';
    const statusBase = isSandbox
      ? 'https://api.sandbox.midtrans.com/v2'
      : 'https://api.midtrans.com/v2';

    const authHeader = Buffer.from(`${serverKey}:`).toString('base64');
    const mtRes = await fetch(`${statusBase}/${encodeURIComponent(targetOrderId)}/status`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${authHeader}`,
      },
      cache: 'no-store',
    });

    const mtData = await mtRes.json();
    const txStatus = String(mtData?.transaction_status || '');
    const fraudStatus = String(mtData?.fraud_status || '');
    const isPaid =
      txStatus === 'settlement' ||
      (txStatus === 'capture' && (!fraudStatus || fraudStatus === 'accept'));

    if (isPaid) {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc('credit_server_donation_by_order_id', {
        p_order_id: targetOrderId,
        p_gateway_ref: String(mtData?.transaction_id || donRow.gateway_ref_id || ''),
        p_raw_webhook: mtData,
      });

      if (rpcErr) {
        return NextResponse.json({ ok: false, error: rpcErr.message }, { status: 500 });
      }

      const parsed = (rpcRes || {}) as {
        total_idr?: number;
        supporter_count?: number;
        bonus_diamonds?: number;
        diamonds?: number;
      };

      return NextResponse.json({
        ok: true,
        paid: true,
        orderId: targetOrderId,
        total_idr: Number(parsed.total_idr || 0),
        supporter_count: Number(parsed.supporter_count || 0),
        bonusDiamonds: Number(parsed.bonus_diamonds || donRow.bonus_diamonds || 0),
        diamonds: typeof parsed.diamonds === 'number' ? parsed.diamonds : undefined,
      });
    }

    return NextResponse.json({
      ok: true,
      paid: false,
      status: txStatus || donRow.status || 'pending',
      orderId: targetOrderId,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memeriksa status donasi.' },
      { status: 500 }
    );
  }
}
