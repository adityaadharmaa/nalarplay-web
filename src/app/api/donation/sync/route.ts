import { NextResponse, type NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabaseServer';
const DEFAULT_SERVER_CF = { total_idr: 856000, supporter_count: 55, target_idr: 6000000, milestone_1_idr: 500000, milestone_1_label: 'Server 1 Bulan', milestone_2_idr: 1500000, milestone_2_label: 'Server 3 Bulan', milestone_3_idr: 6000000, milestone_3_label: 'Server 1 Tahun' };

const CONFIG_PATH = 'config/server-crowdfunding.json';

async function incrementCrowdfundingTotals(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  addedIdr: number
) {
  const { data: cfRow } = await supabase
    .from('server_crowdfunding')
    .select('total_idr, supporter_count')
    .eq('id', 'main')
    .maybeSingle();

  if (cfRow) {
    const nextTotal = Number(cfRow.total_idr || 0) + addedIdr;
    const nextCount = Number(cfRow.supporter_count || 0) + 1;
    await supabase
      .from('server_crowdfunding')
      .update({
        total_idr: nextTotal,
        supporter_count: nextCount,
        updated_at: new Date().toISOString(),
      })
      .eq('id', 'main');
    return { total_idr: nextTotal, supporter_count: nextCount };
  }

  let current = { ...DEFAULT_SERVER_CF };
  const { data: fileBlob } = await supabase.storage.from('game-assets').download(CONFIG_PATH);
  if (fileBlob) {
    try {
      current = { ...current, ...(JSON.parse(await fileBlob.text()) as typeof DEFAULT_SERVER_CF) };
    } catch {
      // ignore parse error
    }
  }
  current.total_idr = Number(current.total_idr || 0) + addedIdr;
  current.supporter_count = Number(current.supporter_count || 0) + 1;

  await supabase.storage
    .from('game-assets')
    .upload(CONFIG_PATH, JSON.stringify(current, null, 2), {
      upsert: true,
      contentType: 'application/json',
    });

  return { total_idr: current.total_idr, supporter_count: current.supporter_count };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      orderId?: string;
      userId?: string;
    };

    const supabase = getSupabaseAdmin();
    const targetOrderId = String(body.orderId || '').trim();

    if (!targetOrderId) {
      return NextResponse.json({ ok: false, error: 'Order donasi tidak ditemukan.' }, { status: 400 });
    }

    const { data: donRow } = await supabase
      .from('server_donations')
      .select('*')
      .eq('order_id', targetOrderId)
      .maybeSingle();

    const { data: fallbackTx } = !donRow
      ? await supabase
          .from('topup_transactions')
          .select('*')
          .eq('order_id', targetOrderId)
          .maybeSingle()
      : { data: null };

    if (!donRow && !fallbackTx) {
      return NextResponse.json({ ok: false, error: 'Data donasi tidak ditemukan.' }, { status: 404 });
    }

    const isAlreadyPaid = donRow ? donRow.status === 'paid' : fallbackTx?.status === 'credited';
    const rowUserId = String(donRow?.user_id || fallbackTx?.user_id || '');
    const bonusDiamonds = Number(donRow?.bonus_diamonds ?? fallbackTx?.coins_amount ?? 0);
    const amountIdr = Number(donRow?.idr_value ?? fallbackTx?.amount_idr ?? 0);

    if (isAlreadyPaid) {
      const { data: cf } = await supabase
        .from('server_crowdfunding')
        .select('total_idr, supporter_count')
        .eq('id', 'main')
        .maybeSingle();

      let diamonds: number | undefined;
      if (rowUserId) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('diamonds')
          .eq('id', rowUserId)
          .maybeSingle();
        if (typeof prof?.diamonds === 'number') diamonds = prof.diamonds;
      }

      return NextResponse.json({
        ok: true,
        paid: true,
        orderId: targetOrderId,
        total_idr: Number(cf?.total_idr || 0),
        supporter_count: Number(cf?.supporter_count || 0),
        bonusDiamonds,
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
      if (donRow) {
        const { data: rpcRes, error: rpcErr } = await supabase.rpc('credit_server_donation_by_order_id', {
          p_order_id: targetOrderId,
          p_gateway_ref: String(mtData?.transaction_id || donRow.gateway_ref_id || ''),
          p_raw_webhook: mtData,
        });

        if (!rpcErr && rpcRes) {
          const parsed = rpcRes as {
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
            bonusDiamonds: Number(parsed.bonus_diamonds || bonusDiamonds),
            diamonds: typeof parsed.diamonds === 'number' ? parsed.diamonds : undefined,
          });
        }

        await supabase
          .from('server_donations')
          .update({
            status: 'paid',
            gateway_ref_id: String(mtData?.transaction_id || donRow.gateway_ref_id || ''),
            raw_webhook: mtData,
            paid_at: new Date().toISOString(),
          })
          .eq('order_id', targetOrderId);
      } else if (fallbackTx) {
        await supabase
          .from('topup_transactions')
          .update({
            status: 'credited',
            gateway_ref_id: String(mtData?.transaction_id || fallbackTx.gateway_ref_id || ''),
            raw_webhook: mtData,
          })
          .eq('order_id', targetOrderId);
      }

      const totals = await incrementCrowdfundingTotals(supabase, amountIdr);
      let nextDiamonds: number | undefined;
      if (rowUserId && bonusDiamonds > 0) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('diamonds')
          .eq('id', rowUserId)
          .maybeSingle();
        if (typeof prof?.diamonds === 'number') {
          nextDiamonds = prof.diamonds + bonusDiamonds;
          await supabase.from('profiles').update({ diamonds: nextDiamonds }).eq('id', rowUserId);
        }
      }

      return NextResponse.json({
        ok: true,
        paid: true,
        orderId: targetOrderId,
        total_idr: totals.total_idr,
        supporter_count: totals.supporter_count,
        bonusDiamonds,
        diamonds: nextDiamonds,
      });
    }

    return NextResponse.json({
      ok: true,
      paid: false,
      status: txStatus || 'pending',
      orderId: targetOrderId,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memeriksa status donasi.' },
      { status: 500 }
    );
  }
}
