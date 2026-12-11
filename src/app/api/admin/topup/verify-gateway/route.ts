import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const { orderId, adminEmail = 'admin' } = (await req.json()) as {
      orderId?: string;
      adminEmail?: string;
    };

    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'orderId wajib diisi' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data: tx, error: txErr } = await supabase
      .from('topup_transactions')
      .select('*')
      .eq('order_id', orderId)
      .single();

    if (txErr || !tx) {
      return NextResponse.json({ ok: false, error: 'Transaksi tidak ditemukan' }, { status: 404 });
    }

    if (tx.status === 'credited') {
      return NextResponse.json({ ok: true, message: 'Koin transaksi ini sudah masuk sebelumnya.' });
    }

    const { data: gwCfg } = await supabase
      .from('payment_gateway_configs')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (tx.provider === 'midtrans') {
      const serverKey = process.env.MIDTRANS_SERVER_KEY || '';
      if (!serverKey) {
        return NextResponse.json({ ok: false, error: 'MIDTRANS_SERVER_KEY belum diatur.' }, { status: 500 });
      }
      const isProd = Boolean(gwCfg?.midtrans_is_production);
      const baseUrl = isProd ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
      const authHeader = Buffer.from(`${serverKey}:`).toString('base64');

      const res = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
        headers: { Authorization: `Basic ${authHeader}`, Accept: 'application/json' },
      });
      const data = await res.json();
      const st = String(data.transaction_status || '');

      if (st === 'settlement' || st === 'capture') {
        await supabase.rpc('credit_topup_by_order_id', {
          p_order_id: orderId,
          p_gateway_ref: String(data.transaction_id || ''),
          p_raw_webhook: data,
          p_actor_email: adminEmail,
          p_admin_note: `Rekonsiliasi Live Midtrans (${st})`,
        });
        return NextResponse.json({ ok: true, credited: true, message: `Lunas di Midtrans (${st})! Koin berhasil dikirim.` });
      }

      return NextResponse.json({
        ok: true,
        credited: false,
        message: `Status di Midtrans saat ini masih: ${st || data.status_message || 'pending'}.`,
      });
    }

    if (tx.provider === 'xendit') {
      const secretKey = process.env.XENDIT_SECRET_KEY || '';
      if (!secretKey) {
        return NextResponse.json({ ok: false, error: 'XENDIT_SECRET_KEY belum diatur.' }, { status: 500 });
      }
      const authHeader = Buffer.from(`${secretKey}:`).toString('base64');

      const res = await fetch(
        `https://api.xendit.co/v2/invoices?external_id=${encodeURIComponent(orderId)}`,
        { headers: { Authorization: `Basic ${authHeader}` } }
      );
      const list = await res.json();
      const inv = Array.isArray(list) ? list[0] : null;
      const st = String(inv?.status || '').toUpperCase();

      if (st === 'PAID' || st === 'SETTLED') {
        await supabase.rpc('credit_topup_by_order_id', {
          p_order_id: orderId,
          p_gateway_ref: String(inv?.id || ''),
          p_raw_webhook: inv,
          p_actor_email: adminEmail,
          p_admin_note: `Rekonsiliasi Live Xendit (${st})`,
        });
        return NextResponse.json({ ok: true, credited: true, message: `Lunas di Xendit (${st})! Koin berhasil dikirim.` });
      }

      return NextResponse.json({
        ok: true,
        credited: false,
        message: `Status di Xendit saat ini masih: ${st || 'PENDING'}.`,
      });
    }

    return NextResponse.json({ ok: false, error: 'Provider tidak mendukung cek live otomatis.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal cek gateway' },
      { status: 500 }
    );
  }
}
