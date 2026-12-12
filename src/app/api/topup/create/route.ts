import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (body && typeof body === 'object') {
      body.userId = body.userId || body.user_id;
      body.packageName = body.packageName || body.package_name || body.label || 'Paket Berlian NalarPlay';
      body.amountIdr = Number(body.amountIdr ?? body.amount ?? body.price ?? 0);
      body.coinsAmount = Number(body.coinsAmount ?? body.diamonds ?? body.coins ?? 0);
      body.bonusCoins = Number(body.bonusCoins ?? body.bonus ?? 0);
    }
    const {
      userId,
      userEmail = '',
      provider = 'midtrans',
      packageName = 'Paket Koin NalarPlay',
      amountIdr,
      coinsAmount,
      bonusCoins = 0,
    } = body as {
      userId?: string;
      userEmail?: string;
      provider?: 'midtrans' | 'xendit';
      packageName?: string;
      amountIdr?: number;
      coinsAmount?: number;
      bonusCoins?: number;
    };

    if (!userId || !amountIdr || !coinsAmount || amountIdr < 1000) {
      return NextResponse.json(
        { ok: false, error: 'Parameter top-up tidak lengkap atau nominal tidak valid.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const prefix = provider === 'xendit' ? 'NP-XND' : 'NP-MID';
    const orderId = `${prefix}-${Date.now()}-${Math.floor(100 + Math.random() * 899)}`;
    const appOrigin = (req.headers.get('origin') || process.env.NEXT_PUBLIC_SITE_URL || 'https://nalarplay.vercel.app').replace(/\/$/, '');
    const finishReturnUrl = `${appOrigin}/?tab=dompet&topup=finish&order_id=${encodeURIComponent(orderId)}`;
    const resolvedMidtransServerKey = (process.env.MIDTRANS_SERVER_KEY || '').replace(/\s+/g, '');
    const isSandboxByKey = resolvedMidtransServerKey.startsWith('SB-Mid-');

    const { data: gwCfg } = await supabase
      .from('payment_gateway_configs')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    let paymentUrl = '';
    let gatewayRefId = '';

    if (provider === 'midtrans') {
      const serverKey = resolvedMidtransServerKey;
      if (!serverKey) {
        return NextResponse.json(
          { ok: false, error: 'MIDTRANS_SERVER_KEY belum diatur di Vercel Environment Variables.' },
          { status: 500 }
        );
      }
      const isProd = Boolean(gwCfg?.midtrans_is_production);
      const snapBase = isProd
        ? (!isSandboxByKey && process.env.MIDTRANS_IS_PRODUCTION === "true" ? "https://app.midtrans.com/snap/v1/transactions" : "https://app.sandbox.midtrans.com/snap/v1/transactions")
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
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
            gross_amount: Math.round(amountIdr),
          },
          item_details: [
            {
              id: packageName.toLowerCase().replace(/\s+/g, '-'),
              price: Math.round(amountIdr),
              quantity: 1,
              name: `${packageName} (${coinsAmount + bonusCoins} Berlian)`,
            },
          ],
          customer_details: {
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
          : (snapData?.status_message || snapData?.message || '');
        const keyHint = !resolvedMidtransServerKey
          ? 'MIDTRANS_SERVER_KEY kosong di Vercel'
          : `Key: ${resolvedMidtransServerKey.slice(0, 12)}...`;
        return NextResponse.json(
          {
            ok: false,
            error: `Midtrans (${snapRes.status}): ${mtDetail || 'Gagal membuat transaksi'} [${keyHint}]`,
          },
          { status: 502 }
        );
      }
      paymentUrl = snapData.redirect_url;
      gatewayRefId = snapData.token || orderId;
    } else {
      const secretKey = process.env.XENDIT_SECRET_KEY || '';
      if (!secretKey) {
        return NextResponse.json(
          { ok: false, error: 'XENDIT_SECRET_KEY belum diatur di Vercel Environment Variables.' },
          { status: 500 }
        );
      }
      const authHeader = Buffer.from(`${secretKey}:`).toString('base64');

      const xndRes = await fetch('https://api.xendit.co/v2/invoices', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Basic ${authHeader}`,
        },
        body: JSON.stringify({
          external_id: orderId,
          amount: Math.round(amountIdr),
          payer_email: userEmail || undefined,
          description: `${packageName} - ${coinsAmount + bonusCoins} Koin NalarPlay`,
          currency: 'IDR',
          success_redirect_url: finishReturnUrl,
          failure_redirect_url: `${appOrigin}/?tab=dompet&topup=failed`,
        }),
      });

      const xndData = await xndRes.json();
      if (!xndRes.ok || !xndData.invoice_url) {
        return NextResponse.json(
          { ok: false, error: xndData.message || 'Gagal membuat invoice Xendit.' },
          { status: 502 }
        );
      }
      paymentUrl = xndData.invoice_url;
      gatewayRefId = xndData.id || orderId;
    }

    const { error: insertErr } = await supabase.from('topup_transactions').insert({
      order_id: orderId,
      user_id: userId,
      user_email: userEmail,
      provider,
      payment_channel: provider === 'midtrans' ? 'snap_hybrid' : 'xendit_invoice',
      package_name: packageName,
      amount_idr: Math.round(amountIdr),
      coins_amount: Math.round(coinsAmount),
      bonus_coins: Math.round(bonusCoins),
      status: 'pending',
      gateway_ref_id: gatewayRefId,
      payment_url: paymentUrl,
    });

    if (insertErr) {
      return NextResponse.json({ ok: false, error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      orderId,
      provider,
      paymentUrl,
      payment_url: paymentUrl,
      redirect_url: paymentUrl,
      gatewayRefId,
      snapToken: gatewayRefId,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Internal server error' },
      { status: 500 }
    );
  }
}
