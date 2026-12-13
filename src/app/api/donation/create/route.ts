import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      userId?: string;
      userEmail?: string;
      donorName?: string;
      amountIdr?: number;
      message?: string;
    };

    const userId = String(body.userId || '').trim();
    const userEmail = String(body.userEmail || '').trim();
    const donorName = String(body.donorName || 'Juragan NalarPlay').trim() || 'Juragan NalarPlay';
    const amountIdr = Math.round(Number(body.amountIdr || 0));
    const message = String(body.message || '').trim().slice(0, 160);

    if (!amountIdr || amountIdr < 2000 || amountIdr > 50000000) {
      return NextResponse.json(
        { ok: false, error: 'Nominal donasi minimal Rp2.000 dan maksimal Rp50.000.000.' },
        { status: 400 }
      );
    }

    const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').replace(/\s+/g, '');
    if (!serverKey) {
      return NextResponse.json(
        { ok: false, error: 'MIDTRANS_SERVER_KEY belum diatur di Vercel Environment Variables.' },
        { status: 500 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: gwCfg } = await supabase
      .from('payment_gateway_configs')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    const isSandboxByKey = serverKey.startsWith('SB-Mid-');
    const isProd =
      Boolean(gwCfg?.midtrans_is_production) &&
      !isSandboxByKey &&
      process.env.MIDTRANS_IS_PRODUCTION === 'true';

    const snapBase = isProd
      ? 'https://app.midtrans.com/snap/v1/transactions'
      : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

    const orderId = `NP-DON-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
    const appOrigin = (
      req.headers.get('origin') ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      'https://nalarplay.tech'
    ).replace(/\/$/, '');

    const finishReturnUrl = `${appOrigin}/?tab=komunitas&donation=finish&order_id=${encodeURIComponent(orderId)}`;
    const bonusDiamonds = Math.max(1, Math.floor(amountIdr / 1000));
    const authHeader = Buffer.from(`${serverKey}:`).toString('base64');

    const snapRes = await fetch(snapBase, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        transaction_details: {
          order_id: orderId,
          gross_amount: amountIdr,
        },
        item_details: [
          {
            id: 'server-support-donation',
            price: amountIdr,
            quantity: 1,
            name: `Dukung Server NalarPlay (+${bonusDiamonds} Berlian)`,
          },
        ],
        customer_details: {
          first_name: donorName.slice(0, 40),
          email: userEmail || undefined,
        },
        callbacks: {
          finish: finishReturnUrl,
        },
      }),
    });

    const snapData = await snapRes.json();
    if (!snapRes.ok || !snapData.redirect_url) {
      const mtDetail = Array.isArray(snapData?.error_messages)
        ? snapData.error_messages.join(', ')
        : snapData?.status_message || snapData?.message || 'Gagal membuat transaksi QRIS.';
      return NextResponse.json({ ok: false, error: mtDetail }, { status: 502 });
    }

    const paymentUrl = String(snapData.redirect_url);
    const gatewayRefId = String(snapData.token || orderId);

    const { error: donInsertErr } = await supabase.from('server_donations').insert({
      order_id: orderId,
      user_id: userId || null,
      donor_name: donorName,
      coins_spent: 0,
      idr_value: amountIdr,
      bonus_diamonds: bonusDiamonds,
      status: 'pending',
      gateway_ref_id: gatewayRefId,
      payment_url: paymentUrl,
      message: message || null,
    });

    if (donInsertErr && userId) {
      await supabase.from('topup_transactions').insert({
        order_id: orderId,
        user_id: userId,
        user_email: userEmail,
        provider: 'midtrans',
        payment_channel: 'snap_hybrid',
        package_name: 'Donasi Server NalarPlay',
        amount_idr: amountIdr,
        coins_amount: bonusDiamonds,
        bonus_coins: 0,
        status: 'pending',
        gateway_ref_id: gatewayRefId,
        payment_url: paymentUrl,
      });
    }

    return NextResponse.json({
      ok: true,
      orderId,
      paymentUrl,
      bonusDiamonds,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal membuat checkout donasi.' },
      { status: 500 }
    );
  }
}
