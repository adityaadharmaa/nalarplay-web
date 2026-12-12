import { createClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { orderId, adminEmail = 'admin' } = (await req.json()) as {
      orderId?: string;
      adminEmail?: string;
    };

    if (!orderId) {
      return NextResponse.json({ ok: false, error: 'Order ID wajib diisi.' }, { status: 400 });
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return NextResponse.json({ error: 'Unauthorized: Token admin wajib disertakan' }, { status: 401 });
  }
  const authCheckRes = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
    headers: {
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
      Authorization: `Bearer ${token}`,
    },
  });
  const authUser = authCheckRes.ok ? await authCheckRes.json() : null;
  if (authUser?.email !== 'nalarplays@gmail.com') {
    return NextResponse.json({ error: 'Forbidden: Khusus akun admin' }, { status: 403 });
  }

    const supabase = serviceKey
      ? createClient(url, serviceKey, { auth: { persistSession: false } })
      : createClient(url, anonKey, {
          auth: { persistSession: false },
          global: { headers: authHeader ? { Authorization: authHeader } : {} },
        });

    const { data: tx, error: txErr } = await supabase
      .from('topup_transactions')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle();

    if (txErr || !tx) {
      return NextResponse.json(
        { ok: false, error: txErr?.message || 'Transaksi tidak ditemukan di database.' },
        { status: 404 }
      );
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
        return NextResponse.json(
          { ok: false, error: 'MIDTRANS_SERVER_KEY belum diisi di Vercel. Gunakan tombol Kreditkan Manual untuk pencairan.' },
          { status: 400 }
        );
      }
      const isProd = Boolean(gwCfg?.midtrans_is_production);
      const baseUrl = isProd ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com';
      const auth = Buffer.from(`${serverKey}:`).toString('base64');

      const res = await fetch(`${baseUrl}/v2/${encodeURIComponent(orderId)}/status`, {
        headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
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
        return NextResponse.json({
          ok: true,
          credited: true,
          message: `Lunas di Midtrans (${st})! Koin berhasil dikirim.`,
        });
      }

      return NextResponse.json({
        ok: true,
        credited: false,
        message: `Status Midtrans saat ini: ${st || data.status_message || 'belum dibayar / pending'}.`,
      });
    }

    if (tx.provider === 'xendit') {
      const secretKey = process.env.XENDIT_SECRET_KEY || '';
      if (!secretKey) {
        return NextResponse.json(
          { ok: false, error: 'XENDIT_SECRET_KEY belum diisi di Vercel. Gunakan tombol Kreditkan Manual.' },
          { status: 400 }
        );
      }
      const auth = Buffer.from(`${secretKey}:`).toString('base64');
      const res = await fetch(
        `https://api.xendit.co/v2/invoices?external_id=${encodeURIComponent(orderId)}`,
        { headers: { Authorization: `Basic ${auth}` } }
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
        return NextResponse.json({
          ok: true,
          credited: true,
          message: `Lunas di Xendit (${st})! Koin berhasil dikirim.`,
        });
      }

      return NextResponse.json({
        ok: true,
        credited: false,
        message: `Status Xendit saat ini: ${st || 'PENDING'}.`,
      });
    }

    return NextResponse.json({ ok: false, error: 'Provider tidak mendukung cek live otomatis.' }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal menghubungi server gateway.' },
      { status: 500 }
    );
  }
}
