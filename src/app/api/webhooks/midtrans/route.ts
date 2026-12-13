import crypto from 'crypto';
import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const {
      order_id,
      status_code,
      gross_amount,
      signature_key,
      transaction_status,
      fraud_status,
      transaction_id,
    } = payload as Record<string, string>;

    const serverKey = process.env.MIDTRANS_SERVER_KEY || '';
    if (serverKey && signature_key) {
      const expectedSig = crypto
        .createHash('sha512')
        .update(`${order_id}${status_code}${gross_amount}${serverKey}`)
        .digest('hex');

      if (expectedSig !== signature_key) {
        return NextResponse.json({ ok: false, error: 'Invalid Midtrans signature' }, { status: 401 });
      }
    }

    const supabase = getSupabaseAdmin();
    const isPaid =
      transaction_status === 'settlement' ||
      (transaction_status === 'capture' && (!fraud_status || fraud_status === 'accept'));

    if (String(order_id || '').startsWith('NP-DON-')) {
      if (isPaid) {
        const { data, error } = await supabase.rpc('credit_server_donation_by_order_id', {
          p_order_id: order_id,
          p_gateway_ref: transaction_id || '',
          p_raw_webhook: payload,
        });
        if (error) {
          return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
        }
        return NextResponse.json({ ok: true, result: data });
      }
      if (['deny', 'cancel', 'expire'].includes(transaction_status)) {
        await supabase
          .from('server_donations')
          .update({
            status: transaction_status === 'expire' ? 'expired' : 'failed',
            raw_webhook: payload,
          })
          .eq('order_id', order_id)
          .neq('status', 'paid');
      }
      return NextResponse.json({ ok: true, status: transaction_status });
    }

    if (isPaid) {
      const { data, error } = await supabase.rpc('credit_topup_by_order_id', {
        p_order_id: order_id,
        p_gateway_ref: transaction_id || '',
        p_raw_webhook: payload,
        p_actor_email: 'midtrans_webhook',
        p_admin_note: `Midtrans ${transaction_status}`,
      });
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, result: data });
    }

    if (['deny', 'cancel', 'expire'].includes(transaction_status)) {
      await supabase
        .from('topup_transactions')
        .update({
          status: transaction_status === 'expire' ? 'expired' : 'failed',
          raw_webhook: payload,
          updated_at: new Date().toISOString(),
        })
        .eq('order_id', order_id)
        .neq('status', 'credited');
    }

    return NextResponse.json({ ok: true, status: transaction_status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Webhook error' },
      { status: 500 }
    );
  }
}
