import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const callbackToken = process.env.XENDIT_CALLBACK_TOKEN || '';
    const incomingToken = req.headers.get('x-callback-token') || '';
    if (callbackToken && incomingToken !== callbackToken) {
      return NextResponse.json({ ok: false, error: 'Invalid Xendit callback token' }, { status: 401 });
    }

    const payload = await req.json();
    const externalId = String(payload.external_id || '');
    const status = String(payload.status || '').toUpperCase();
    const invoiceId = String(payload.id || '');

    const supabase = getSupabaseAdmin();

    if (status === 'PAID' || status === 'SETTLED') {
      const { data, error } = await supabase.rpc('credit_topup_by_order_id', {
        p_order_id: externalId,
        p_gateway_ref: invoiceId,
        p_raw_webhook: payload,
        p_actor_email: 'xendit_webhook',
        p_admin_note: `Xendit ${status}`,
      });
      if (error) {
        return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true, result: data });
    }

    if (status === 'EXPIRED' || status === 'FAILED') {
      await supabase
        .from('topup_transactions')
        .update({
          status: status === 'EXPIRED' ? 'expired' : 'failed',
          raw_webhook: payload,
          updated_at: new Date().toISOString(),
        })
        .eq('order_id', externalId)
        .neq('status', 'credited');
    }

    return NextResponse.json({ ok: true, status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Webhook error' },
      { status: 500 }
    );
  }
}
