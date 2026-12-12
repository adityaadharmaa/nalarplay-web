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
    let txUserId = String(body.userId || '').trim();

    if (!targetOrderId && txUserId) {
      const { data: latestTx } = await supabase
        .from('topup_transactions')
        .select('order_id, user_id, status')
        .eq('user_id', txUserId)
        .eq('provider', 'midtrans')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestTx?.order_id) {
        targetOrderId = latestTx.order_id;
      }
    }

    if (!targetOrderId) {
      return NextResponse.json({ ok: false, error: 'Order ID tidak ditemukan.' }, { status: 400 });
    }

    const { data: txRow } = await supabase
      .from('topup_transactions')
      .select('*')
      .eq('order_id', targetOrderId)
      .maybeSingle();

    if (!txRow) {
      return NextResponse.json({ ok: false, error: 'Transaksi tidak ditemukan di database.' }, { status: 404 });
    }

    txUserId = txRow.user_id || txUserId;

    if (txRow.status === 'credited') {
      const { data: prof } = await supabase
        .from('profiles')
        .select('diamonds, coins')
        .eq('id', txUserId)
        .maybeSingle();

      return NextResponse.json({
        ok: true,
        credited: true,
        status: 'credited',
        orderId: targetOrderId,
        diamonds: typeof prof?.diamonds === 'number' ? prof.diamonds : undefined,
        coins: typeof prof?.coins === 'number' ? prof.coins : undefined,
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
      const { error: creditErr } = await supabase.rpc('credit_topup_by_order_id', {
        p_order_id: targetOrderId,
        p_gateway_ref: String(mtData?.transaction_id || txRow.gateway_ref_id || ''),
        p_raw_webhook: mtData,
        p_actor_email: 'midtrans_sync',
        p_admin_note: `Auto-sync Midtrans ${txStatus}`,
      });

      if (creditErr) {
        return NextResponse.json({ ok: false, error: creditErr.message }, { status: 500 });
      }

      const { data: prof } = await supabase
        .from('profiles')
        .select('diamonds, coins')
        .eq('id', txUserId)
        .maybeSingle();

      return NextResponse.json({
        ok: true,
        credited: true,
        status: 'credited',
        orderId: targetOrderId,
        diamonds: typeof prof?.diamonds === 'number' ? prof.diamonds : undefined,
        coins: typeof prof?.coins === 'number' ? prof.coins : undefined,
      });
    }

    return NextResponse.json({
      ok: true,
      credited: false,
      status: txStatus || txRow.status || 'pending',
      orderId: targetOrderId,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal sinkronisasi pembayaran.' },
      { status: 500 }
    );
  }
}
