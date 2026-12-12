'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Coins,
  CreditCard,
  Gamepad2,
  Image as ImageIcon,
  LogIn,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sliders,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import { resolveGameAssetUrl } from '@/components/portal/GameDetailModal';
import AdminModerationPanel from '@/components/admin/AdminModerationPanel';

type AdminTab = 'gateway' | 'games' | 'users' | 'topup';

interface GatewayConfig {
  id: number;
  active_mode: 'hybrid' | 'midtrans' | 'xendit';
  midtrans_enabled: boolean;
  xendit_enabled: boolean;
  midtrans_is_production: boolean;
  xendit_is_production: boolean;
}

interface PortalGame {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  how_to_play: string[];
  thumbnail_url: string;
  banner_url: string;
  screenshots: string[];
  status: 'active' | 'maintenance' | 'coming_soon';
  sort_order: number;
}

interface AdminUserRow {
  id: string;
  email: string;
  provider: string;
  created_at: string;
  last_sign_in_at: string | null;
  coins: number;
  is_banned: boolean;
  ban_reason: string;
}

interface TopupTxRow {
  id: string;
  order_id: string;
  user_id: string;
  user_email: string;
  provider: 'midtrans' | 'xendit' | 'manual';
  payment_channel: string;
  package_name: string;
  amount_idr: number;
  coins_amount: number;
  bonus_coins: number;
  status: 'pending' | 'paid' | 'credited' | 'failed' | 'expired' | 'refunded';
  gateway_ref_id: string;
  admin_note: string;
  credited_by: string;
  created_at: string;
}

type AdminActionModal =
  | { kind: 'credit_topup'; tx: TopupTxRow; note: string }
  | { kind: 'ban_user'; user: AdminUserRow; reason: string }
  | { kind: 'adjust_coins'; user: AdminUserRow; delta: string; note: string };

export default function NalarPlayAdminPage() {
  
  const [authLoading, setAuthLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminUserId, setAdminUserId] = useState('');
  const [accessToken, setAccessToken] = useState('');

  const [tab, setTab] = useState<AdminTab>('topup');
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionModal, setActionModal] = useState<AdminActionModal | null>(null);

  const [gwConfig, setGwConfig] = useState<GatewayConfig>({
    id: 1,
    active_mode: 'hybrid',
    midtrans_enabled: true,
    xendit_enabled: true,
    midtrans_is_production: false,
    xendit_is_production: false,
  });

  const [games, setGames] = useState<PortalGame[]>([]);
  const [editingGame, setEditingGame] = useState<Partial<PortalGame> | null>(null);
  const [newStepText, setNewStepText] = useState('');
  const [uploadingAsset, setUploadingAsset] = useState(false);

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'active24h' | 'banned'>('all');

  const [txList, setTxList] = useState<TopupTxRow[]>([]);
  const [txSearch, setTxSearch] = useState('');
  const [txStatusFilter, setTxStatusFilter] = useState<'all' | 'pending' | 'credited'>('all');
  const [txProviderFilter, setTxProviderFilter] = useState<'all' | 'midtrans' | 'xendit'>('all');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAllAdminData = useCallback(async () => {
    const supabase = getSupabaseBrowser();
    setBusy(true);
    try {
      const [gwRes, gamesRes, usersRes, txRes] = await Promise.all([
        supabase.from('payment_gateway_configs').select('*').eq('id', 1).maybeSingle(),
        supabase.from('portal_games').select('*').order('sort_order', { ascending: true }),
        supabase.rpc('admin_get_users'),
        supabase
          .from('topup_transactions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(150),
      ]);

      if (gwRes.data) setGwConfig(gwRes.data as GatewayConfig);
      if (gamesRes.data) {
        setGames(
          (gamesRes.data as PortalGame[]).map((g) => ({
            ...g,
            how_to_play: Array.isArray(g.how_to_play) ? g.how_to_play : [],
            screenshots: Array.isArray(g.screenshots) ? g.screenshots : [],
          }))
        );
      }
      if (usersRes.data) setUsers(usersRes.data as AdminUserRow[]);
      if (txRes.data) setTxList(txRes.data as TopupTxRow[]);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabaseBrowser();
    void supabase.auth.getSession().then(async ({ data }) => {
      const session = data.session;
      if (!session?.user) {
        setAuthLoading(false);
        return;
      }
      setAdminEmail(session.user.email || '');
      setAdminUserId(session.user.id);
      setAccessToken(session.access_token || '');
      const { data: adminCheck } = await supabase.rpc('is_nalarplay_admin');
      if (adminCheck) {
        setIsAdmin(true);
        await loadAllAdminData();
      }
      setAuthLoading(false);
    });
  }, [loadAllAdminData]);

  const handleGoogleLogin = async () => {
    const supabase = getSupabaseBrowser();
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/admin` },
    });
  };

  const handleSaveGateway = async (next: GatewayConfig) => {
    const supabase = getSupabaseBrowser();
    setGwConfig(next);
    const { error } = await supabase
      .from('payment_gateway_configs')
      .upsert({ ...next, updated_at: new Date().toISOString() });
    if (error) {
      notify(`Gagal simpan konfigurasi: ${error.message}`);
    } else {
      notify('Konfigurasi Hybrid Payment Gateway tersimpan!');
    }
  };

  const handleCreateTestTopup = async (provider: 'midtrans' | 'xendit') => {
    const supabase = getSupabaseBrowser();
    if (!adminUserId) return;
    setBusy(true);
    const orderId = `${provider === 'xendit' ? 'NP-XND' : 'NP-MID'}-TEST-${Date.now()}`;
    const { error } = await supabase.from('topup_transactions').insert({
      order_id: orderId,
      user_id: adminUserId,
      user_email: adminEmail,
      provider,
      payment_channel: 'test_simulation',
      package_name: 'Paket Uji Coba Admin',
      amount_idr: 25000,
      coins_amount: 250,
      bonus_coins: 25,
      status: 'pending',
      admin_note: 'Simulasi transaksi tertunda dari Admin Panel',
    });
    setBusy(false);
    if (error) {
      notify(`Gagal membuat simulasi: ${error.message}`);
    } else {
      notify(`Simulasi order ${orderId} dibuat!`);
      await loadAllAdminData();
    }
  };

  const handleUploadImage = async (
    file: File,
    target: 'thumbnail' | 'banner' | 'screenshot'
  ) => {
    const supabase = getSupabaseBrowser();
    if (!editingGame) return;
    setUploadingAsset(true);
    try {
      const ext = file.name.split('.').pop() || 'png';
      const slugPart = (editingGame.slug || 'game').replace(/[^a-z0-9-]/gi, '-');
      const path = `${slugPart}/${target}-${Date.now()}.${ext}`;

      const { error: upErr } = await supabase.storage
        .from('game-assets')
        .upload(path, file, { upsert: true });

      if (upErr) {
        notify(`Upload gagal: ${upErr.message}`);
        return;
      }

      const { data: pub } = supabase.storage.from('game-assets').getPublicUrl(path);
      const publicUrl = pub.publicUrl;

      if (target === 'thumbnail') {
        setEditingGame((prev) => ({ ...prev, thumbnail_url: publicUrl }));
      } else if (target === 'banner') {
        setEditingGame((prev) => ({ ...prev, banner_url: publicUrl }));
      } else {
        setEditingGame((prev) => ({
          ...prev,
          screenshots: [...(prev?.screenshots || []), publicUrl],
        }));
      }

      if (editingGame.id) {
        const patch =
          target === 'thumbnail'
            ? { thumbnail_url: publicUrl }
            : target === 'banner'
            ? { banner_url: publicUrl }
            : { screenshots: [...(editingGame.screenshots || []), publicUrl] };
        await supabase.from('portal_games').update(patch).eq('id', editingGame.id);
        await loadAllAdminData();
      }
      notify('Gambar berhasil diunggah & tersimpan!');
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSaveGame = async () => {
    const supabase = getSupabaseBrowser();
    if (!editingGame?.slug || !editingGame?.title) {
      notify('Slug dan Judul Game wajib diisi.');
      return;
    }
    setBusy(true);
    const payload = {
      slug: editingGame.slug.trim().toLowerCase(),
      title: editingGame.title.trim(),
      tagline: editingGame.tagline || '',
      description: editingGame.description || '',
      how_to_play: editingGame.how_to_play || [],
      thumbnail_url: editingGame.thumbnail_url || '',
      banner_url: editingGame.banner_url || '',
      screenshots: editingGame.screenshots || [],
      status: editingGame.status || 'active',
      sort_order: Number(editingGame.sort_order || 1),
      updated_at: new Date().toISOString(),
    };

    const { error } = editingGame.id
      ? await supabase.from('portal_games').update(payload).eq('id', editingGame.id)
      : await supabase.from('portal_games').insert(payload);

    setBusy(false);
    if (error) {
      notify(`Gagal menyimpan game: ${error.message}`);
    } else {
      notify('Data game & media tersimpan!');
      setEditingGame(null);
      await loadAllAdminData();
    }
  };

  const handleCheckGatewayLive = async (tx: TopupTxRow) => {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/topup/verify-gateway', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ orderId: tx.order_id, adminEmail }),
      });
      const json = await res.json();
      notify(json.message || json.error || 'Selesai mengecek status gateway.');
      await loadAllAdminData();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal terhubung ke API verifikasi.');
    } finally {
      setBusy(false);
    }
  };

  const executeConfirmModal = async () => {
    const supabase = getSupabaseBrowser();
    if (!actionModal) return;
    setBusy(true);
    try {
      if (actionModal.kind === 'credit_topup') {
        const { tx, note } = actionModal;
        const { data, error } = await supabase.rpc('credit_topup_by_order_id', {
          p_order_id: tx.order_id,
          p_gateway_ref: tx.gateway_ref_id || 'MANUAL-ADMIN',
          p_raw_webhook: {},
          p_actor_email: adminEmail || 'admin',
          p_admin_note: note.trim() || 'Dana terkonfirmasi masuk oleh Admin',
        });
        if (error) {
          notify(`Gagal mengkreditkan koin: ${error.message}`);
        } else {
          const res = data as { already_credited?: boolean; credited_coins?: number };
          notify(
            res?.already_credited
              ? 'Koin order ini sudah dikreditkan sebelumnya.'
              : `Sukses! ${res?.credited_coins} koin dikirim ke ${tx.user_email}.`
          );
          setActionModal(null);
          await loadAllAdminData();
        }
      } else if (actionModal.kind === 'ban_user') {
        const { user, reason } = actionModal;
        const nextBan = !user.is_banned;
        const { error } = await supabase.rpc('admin_set_user_ban', {
          p_user_id: user.id,
          p_is_banned: nextBan,
          p_reason: nextBan ? reason.trim() || 'Pelanggaran ketentuan layanan' : '',
        });
        if (error) {
          notify(`Gagal mengubah status ban: ${error.message}`);
        } else {
          notify(nextBan ? `Akun ${user.email} diblokir.` : `Ban untuk ${user.email} dicabut.`);
          setActionModal(null);
          await loadAllAdminData();
        }
      } else if (actionModal.kind === 'adjust_coins') {
        const { user, delta, note } = actionModal;
        const num = parseInt(delta, 10);
        if (Number.isNaN(num) || num === 0) {
          notify('Masukkan angka koin yang valid (contoh: 100 atau -50).');
          return;
        }
        const { error } = await supabase.rpc('admin_adjust_coins', {
          p_user_id: user.id,
          p_delta_coins: num,
          p_note: note.trim() || 'Penyesuaian manual oleh Admin',
        });
        if (error) {
          notify(`Gagal menyesuaikan koin: ${error.message}`);
        } else {
          notify(`Berhasil mengubah ${num > 0 ? `+${num}` : num} koin untuk ${user.email}.`);
          setActionModal(null);
          await loadAllAdminData();
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#07191C] text-sm font-bold text-[#64F7B8]">
        Memuat Panel Admin NalarPlay...
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#07191C] p-6 text-center text-white">
        <Shield className="h-12 w-12 text-[#64F7B8]" />
        <h1 className="mt-3 text-lg font-black">NalarPlay Admin Console · <a href="/admin/moderasi" className="underline text-[#64F7B8]">Moderasi Kreator & Forum</a></h1>
        <p className="mt-1 max-w-xs text-xs text-zinc-400">
          {adminEmail
            ? `Akun ${adminEmail} tidak terdaftar sebagai administrator.`
            : 'Silakan login menggunakan akun Google Administrator untuk mengakses panel kontrol.'}
        </p>
        <button
          onClick={handleGoogleLogin}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#64F7B8] px-5 py-2.5 text-xs font-black text-[#07191C]"
        >
          <LogIn className="h-4 w-4" />
          <span>Login Google Admin</span>
        </button>
        <Link href="/" className="mt-4 text-xs font-semibold text-zinc-400 underline">
          Kembali ke Portal NalarPlay
        </Link>
      </div>
    );
  }

  const nowMs = Date.now();
  const active24hCount = users.filter(
    (u) => u.last_sign_in_at && nowMs - new Date(u.last_sign_in_at).getTime() <= 86_400_000
  ).length;
  const pendingTopupCount = txList.filter((t) => t.status === 'pending' || t.status === 'paid').length;
  const totalRevenueIdr = txList
    .filter((t) => t.status === 'credited')
    .reduce((sum, t) => sum + t.amount_idr, 0);

  const filteredUsers = users.filter((u) => {
    const matchText =
      u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
      u.id.toLowerCase().includes(userSearch.toLowerCase());
    if (!matchText) return false;
    if (userFilter === 'banned') return u.is_banned;
    if (userFilter === 'active24h') {
      return Boolean(u.last_sign_in_at && nowMs - new Date(u.last_sign_in_at).getTime() <= 86_400_000);
    }
    return true;
  });

  const filteredTx = txList.filter((t) => {
    const q = txSearch.toLowerCase();
    const matchText =
      t.order_id.toLowerCase().includes(q) ||
      t.user_email.toLowerCase().includes(q) ||
      t.gateway_ref_id.toLowerCase().includes(q);
    if (!matchText) return false;
    if (txStatusFilter === 'pending') return t.status === 'pending' || t.status === 'paid';
    if (txStatusFilter === 'credited') return t.status === 'credited';
    if (txProviderFilter !== 'all' && t.provider !== txProviderFilter) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-[#07191C] pb-20 text-white">
      <header className="sticky top-0 z-30 border-b border-[#164A52] bg-[#0B2327]/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Link href="/" className="rounded-xl bg-[#11373F] p-2 text-zinc-200">
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-1.5">
                <Shield className="h-4 w-4 text-[#64F7B8]" />
                <h1 className="text-sm font-black">NalarPlay Admin Console</h1>
              </div>
              <p className="text-[10px] text-zinc-400">{adminEmail}</p>
            </div>
          </div>

          <button
            onClick={() => void loadAllAdminData()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#11373F] px-3 py-2 text-xs font-extrabold text-[#64F7B8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed bottom-5 left-1/2 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-xl border border-[#64F7B8]/50 bg-[#0B2327] px-4 py-3 text-center text-xs font-extrabold text-[#64F7B8] shadow-2xl">
          {toast}
        </div>
      )}

      <div className="mx-auto max-w-4xl space-y-4 p-4">
        <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
            <p className="text-[10px] text-zinc-400">Total User</p>
            <p className="mt-1 text-lg font-black text-white">{users.length}</p>
            <p className="text-[10px] text-[#64F7B8]">{active24hCount} aktif 24 jam</p>
          </div>
          <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
            <p className="text-[10px] text-zinc-400">Top-Up Tertunda</p>
            <p className="mt-1 text-lg font-black text-amber-300">{pendingTopupCount}</p>
            <p className="text-[10px] text-zinc-400">Perlu cek / komplain</p>
          </div>
          <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
            <p className="text-[10px] text-zinc-400">Omzet Top-Up Masuk</p>
            <p className="mt-1 text-lg font-black text-[#64F7B8]">
              Rp{(totalRevenueIdr / 1000).toLocaleString('id-ID')} rb
            </p>
            <p className="text-[10px] text-zinc-400">Midtrans + Xendit</p>
          </div>
          <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3">
            <p className="text-[10px] text-zinc-400">Katalog Game</p>
            <p className="mt-1 text-lg font-black text-white">{games.length}</p>
            <p className="text-[10px] text-sky-300">Mode: {gwConfig.active_mode.toUpperCase()}</p>
          </div>
        </section>

        <nav className="grid grid-cols-4 gap-1.5 rounded-2xl border border-[#164A52] bg-[#0B2327] p-1.5">
          {[
            { id: 'topup' as AdminTab, label: 'Top-Up', icon: CreditCard },
            { id: 'games' as AdminTab, label: 'Game & Media', icon: Gamepad2 },
            { id: 'users' as AdminTab, label: 'User & Ban', icon: Users },
            { id: 'gateway' as AdminTab, label: 'Hybrid PG', icon: Sliders },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl py-2 text-[11px] font-extrabold transition sm:flex-row sm:gap-1.5 ${
                  active ? 'bg-[#64F7B8] text-[#07191C]' : 'text-zinc-300 hover:bg-[#11373F]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: TOP-UP */}
        {tab === 'topup' && (
          <section className="space-y-3">
            <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
              <h2 className="text-sm font-black">Pusat Resolusi Top-Up (Midtrans & Xendit)</h2>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                Gunakan <strong>Cek Live Gateway</strong> atau <strong>Kreditkan Manual</strong> saat dana pemain sudah masuk tetapi koin belum bertambah.
              </p>

              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                  <input
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Cari Order ID (NP-MID / NP-XND) atau email..."
                    className="w-full rounded-xl border border-[#164A52] bg-[#07191C] py-2 pl-9 pr-3 text-xs text-white"
                  />
                </div>
                <select
                  value={txStatusFilter}
                  onChange={(e) => setTxStatusFilter(e.target.value as 'all' | 'pending' | 'credited')}
                  className="rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs font-bold text-white"
                >
                  <option value="all">Semua Status</option>
                  <option value="pending">Pending / Bermasalah</option>
                  <option value="credited">Koin Sudah Masuk</option>
                </select>
                <select
                  value={txProviderFilter}
                  onChange={(e) => setTxProviderFilter(e.target.value as 'all' | 'midtrans' | 'xendit')}
                  className="rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs font-bold text-white"
                >
                  <option value="all">Semua Gateway</option>
                  <option value="midtrans">Midtrans</option>
                  <option value="xendit">Xendit</option>
                </select>
              </div>
            </div>

            {filteredTx.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#164A52] p-8 text-center text-xs text-zinc-400">
                Belum ada transaksi top-up sesuai filter.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredTx.map((tx) => {
                  const totalCoins = tx.coins_amount + tx.bonus_coins;
                  return (
                    <div
                      key={tx.id}
                      className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-[#11373F] px-2 py-0.5 text-[10px] font-black text-white">
                              {tx.order_id}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                                tx.provider === 'xendit'
                                  ? 'bg-emerald-500/20 text-[#64F7B8]'
                                  : 'bg-sky-500/20 text-sky-300'
                              }`}
                            >
                              {tx.provider}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-extrabold ${
                                tx.status === 'credited'
                                  ? 'bg-[#64F7B8]/20 text-[#64F7B8]'
                                  : 'bg-amber-400/20 text-amber-300'
                              }`}
                            >
                              {tx.status.toUpperCase()}
                            </span>
                          </div>
                          <p className="mt-1.5 text-xs font-bold text-white">
                            {tx.user_email || tx.user_id}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {tx.package_name} • Rp{tx.amount_idr.toLocaleString('id-ID')} →{' '}
                            <strong className="text-[#64F7B8]">{totalCoins} Koin</strong>
                          </p>
                          {tx.admin_note && (
                            <p className="mt-1 text-[10px] text-amber-300">Catatan: {tx.admin_note}</p>
                          )}
                        </div>

                        <span className="text-[10px] text-zinc-400">
                          {new Date(tx.created_at).toLocaleString('id-ID')}
                        </span>
                      </div>

                      {tx.status !== 'credited' && (
                        <div className="mt-3 flex flex-wrap gap-2 border-t border-[#164A52] pt-2.5">
                          <button
                            type="button"
                            onClick={() => void handleCheckGatewayLive(tx)}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-sky-400/20 px-3 py-2 text-[11px] font-extrabold text-sky-300 active:scale-95"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Cek Live {tx.provider === 'xendit' ? 'Xendit' : 'Midtrans'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                kind: 'credit_topup',
                                tx,
                                note: 'Dana terkonfirmasi masuk di mutasi rekening/gateway',
                              })
                            }
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#64F7B8] px-3 py-2 text-[11px] font-black text-[#07191C] active:scale-95"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Kreditkan {totalCoins} Koin Manual</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: GAME & MEDIA */}
        {tab === 'games' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
              <div>
                <h2 className="text-sm font-black">Katalog Game & Media Visual</h2>
                <p className="text-[11px] text-zinc-400">
                  Atur foto thumbnail, galeri screenshot, status rilis, dan panduan cara bermain.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setEditingGame({
                    slug: '',
                    title: '',
                    tagline: '',
                    description: '',
                    how_to_play: [''],
                    thumbnail_url: '',
                    banner_url: '',
                    screenshots: [],
                    status: 'active',
                    sort_order: games.length + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#64F7B8] px-3.5 py-2 text-xs font-black text-[#07191C]"
              >
                <Plus className="h-4 w-4" />
                <span>Tambah Game</span>
              </button>
            </div>

            {editingGame && (
              <div className="space-y-3 rounded-2xl border border-[#64F7B8]/40 bg-[#0B2327] p-4">
                <h3 className="text-sm font-black text-[#64F7B8]">
                  {editingGame.id ? `Edit Game: ${editingGame.title}` : 'Tambah Game Baru'}
                </h3>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400">Slug Game (unik)</label>
                    <input
                      value={editingGame.slug || ''}
                      onChange={(e) => setEditingGame({ ...editingGame, slug: e.target.value })}
                      placeholder="contoh: juragan-ojol"
                      className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400">Judul Game</label>
                    <input
                      value={editingGame.title || ''}
                      onChange={(e) => setEditingGame({ ...editingGame, title: e.target.value })}
                      placeholder="Juragan Ojol & Rental"
                      className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400">Status Publikasi</label>
                    <select
                      value={editingGame.status || 'active'}
                      onChange={(e) =>
                        setEditingGame({
                          ...editingGame,
                          status: e.target.value as 'active' | 'maintenance' | 'coming_soon',
                        })
                      }
                      className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                    >
                      <option value="active">Aktif (Bisa Dimainkan)</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="coming_soon">Segera Hadir</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400">Urutan Tampil</label>
                    <input
                      type="number"
                      value={editingGame.sort_order ?? 1}
                      onChange={(e) =>
                        setEditingGame({ ...editingGame, sort_order: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-zinc-400">Tagline Singkat</label>
                  <input
                    value={editingGame.tagline || ''}
                    onChange={(e) => setEditingGame({ ...editingGame, tagline: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-zinc-400">Deskripsi Game</label>
                  <textarea
                    rows={3}
                    value={editingGame.description || ''}
                    onChange={(e) => setEditingGame({ ...editingGame, description: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                    <p className="text-[11px] font-extrabold text-white">Foto Thumbnail Card</p>
                    {editingGame.thumbnail_url && (
                      <img
                        src={resolveGameAssetUrl(editingGame.thumbnail_url)}
                        alt="Thumbnail"
                        className="mt-2 h-28 w-full rounded-lg object-cover"
                      />
                    )}
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#11373F] px-3 py-1.5 text-[11px] font-bold text-[#64F7B8]">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{uploadingAsset ? 'Mengunggah...' : 'Upload Thumbnail'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadImage(f, 'thumbnail');
                        }}
                      />
                    </label>
                  </div>

                  <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                    <p className="text-[11px] font-extrabold text-white">Banner Halaman Game</p>
                    {editingGame.banner_url && (
                      <img
                        src={resolveGameAssetUrl(editingGame.banner_url)}
                        alt="Banner"
                        className="mt-2 h-28 w-full rounded-lg object-cover"
                      />
                    )}
                    <label className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#11373F] px-3 py-1.5 text-[11px] font-bold text-sky-300">
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>{uploadingAsset ? 'Mengunggah...' : 'Upload Banner'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadImage(f, 'banner');
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                  <div className="flex items-center justify-between">
                    <p className="text-[11px] font-extrabold text-white">
                      Screenshot Gameplay ({(editingGame.screenshots || []).length})
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#11373F] px-2.5 py-1 text-[11px] font-bold text-[#64F7B8]">
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah Screenshot</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadImage(f, 'screenshot');
                        }}
                      />
                    </label>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(editingGame.screenshots || []).map((url, i) => (
                      <div key={url + i} className="relative">
                        <img src={resolveGameAssetUrl(url)} alt={`SS ${i + 1}`} className="h-24 w-full rounded-lg object-cover" />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingGame({
                              ...editingGame,
                              screenshots: (editingGame.screenshots || []).filter((_, idx) => idx !== i),
                            })
                          }
                          className="absolute right-1 top-1 rounded bg-rose-600 p-1 text-white"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                  <p className="text-[11px] font-extrabold text-white">Keterangan Cara Bermain</p>
                  <div className="mt-2 space-y-1.5">
                    {(editingGame.how_to_play || []).map((step, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-[11px] font-black text-[#64F7B8]">{idx + 1}.</span>
                        <input
                          value={step}
                          onChange={(e) => {
                            const copy = [...(editingGame.how_to_play || [])];
                            copy[idx] = e.target.value;
                            setEditingGame({ ...editingGame, how_to_play: copy });
                          }}
                          className="flex-1 rounded-lg border border-[#164A52] bg-[#0B2327] px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingGame({
                              ...editingGame,
                              how_to_play: (editingGame.how_to_play || []).filter((_, i) => i !== idx),
                            })
                          }
                          className="rounded-lg bg-rose-500/20 p-1.5 text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex gap-2">
                    <input
                      value={newStepText}
                      onChange={(e) => setNewStepText(e.target.value)}
                      placeholder="Tulis langkah cara bermain baru..."
                      className="flex-1 rounded-lg border border-[#164A52] bg-[#0B2327] px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newStepText.trim()) return;
                        setEditingGame({
                          ...editingGame,
                          how_to_play: [...(editingGame.how_to_play || []), newStepText.trim()],
                        });
                        setNewStepText('');
                      }}
                      className="rounded-lg bg-[#11373F] px-3 py-1.5 text-xs font-extrabold text-[#64F7B8]"
                    >
                      + Langkah
                    </button>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void handleSaveGame()}
                    disabled={busy}
                    className="flex-1 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#07191C]"
                  >
                    Simpan Perubahan Game
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingGame(null)}
                    className="rounded-xl bg-[#11373F] px-4 py-2.5 text-xs font-bold text-zinc-300"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {games.map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {g.thumbnail_url ? (
                      <img
                        src={resolveGameAssetUrl(g.thumbnail_url)}
                        alt={g.title}
                        className="h-14 w-14 shrink-0 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#11373F] text-[#64F7B8]">
                        <Gamepad2 className="h-6 w-6" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-black">{g.title}</p>
                        <span className="rounded bg-[#11373F] px-2 py-0.5 text-[10px] font-bold text-[#64F7B8]">
                          {g.status}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-zinc-400">
                        Slug: {g.slug} • {g.screenshots.length} screenshot • {g.how_to_play.length} langkah panduan
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingGame(g)}
                    className="shrink-0 rounded-xl bg-[#11373F] px-3 py-2 text-xs font-extrabold text-[#64F7B8]"
                  >
                    Kelola
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: USER AKTIF & BAN */}
        {tab === 'users' && (
          <section className="space-y-3">
            <div className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
              <h2 className="text-sm font-black">Manajemen Pemain & Moderasi Akun</h2>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-zinc-400" />
                  <input
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Cari email atau User ID..."
                    className="w-full rounded-xl border border-[#164A52] bg-[#07191C] py-2 pl-9 pr-3 text-xs"
                  />
                </div>
                <select
                  value={userFilter}
                  onChange={(e) => setUserFilter(e.target.value as 'all' | 'active24h' | 'banned')}
                  className="rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs font-bold"
                >
                  <option value="all">Semua User ({users.length})</option>
                  <option value="active24h">Aktif 24 Jam ({active24hCount})</option>
                  <option value="banned">Akun Dibanned</option>
                </select>
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredUsers.map((u) => (
                <div
                  key={u.id}
                  className="rounded-2xl border border-[#164A52] bg-[#0B2327] p-3.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="text-xs font-black text-white">{u.email}</p>
                        <span className="rounded bg-[#11373F] px-1.5 py-0.5 text-[9px] font-bold uppercase text-sky-300">
                          {u.provider}
                        </span>
                        {u.is_banned && (
                          <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[9px] font-extrabold text-rose-300">
                            BANNED
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[10px] text-zinc-400">
                        ID: {u.id} • Login terakhir:{' '}
                        {u.last_sign_in_at ? new Date(u.last_sign_in_at).toLocaleString('id-ID') : '-'}
                      </p>
                      {u.is_banned && u.ban_reason && (
                        <p className="mt-1 text-[10px] text-rose-300">Alasan Ban: {u.ban_reason}</p>
                      )}
                    </div>

                    <span className="rounded-xl bg-[#07191C] px-2.5 py-1 text-xs font-black text-[#64F7B8]">
                      {u.coins} Koin
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-2 border-t border-[#164A52] pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setActionModal({
                          kind: 'adjust_coins',
                          user: u,
                          delta: '100',
                          note: 'Kompensasi / penyesuaian admin',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl bg-[#11373F] px-3 py-1.5 text-[11px] font-extrabold text-[#64F7B8]"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      <span>Atur Koin (+/-)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setActionModal({
                          kind: 'ban_user',
                          user: u,
                          reason: u.ban_reason || 'Pelanggaran ketentuan layanan',
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-extrabold ${
                        u.is_banned
                          ? 'bg-emerald-500/20 text-[#64F7B8]'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      <Ban className="h-3.5 w-3.5" />
                      <span>{u.is_banned ? 'Cabut Ban' : 'Ban User'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 4: HYBRID PAYMENT GATEWAY */}
        {tab === 'gateway' && (
          <section className="space-y-3 rounded-2xl border border-[#164A52] bg-[#0B2327] p-4">
            <h2 className="text-sm font-black">Konfigurasi Hybrid Payment (Midtrans + Xendit)</h2>
            <p className="text-[11px] text-zinc-400">
              Aktifkan Midtrans, Xendit, atau keduanya sekaligus (Mode Hybrid) agar pemain dapat memilih saluran pembayaran yang tersedia.
            </p>

            <div className="grid grid-cols-3 gap-2">
              {(['hybrid', 'midtrans', 'xendit'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  onClick={() =>
                    void handleSaveGateway({
                      ...gwConfig,
                      active_mode: mode,
                      midtrans_enabled: mode === 'hybrid' || mode === 'midtrans',
                      xendit_enabled: mode === 'hybrid' || mode === 'xendit',
                    })
                  }
                  className={`rounded-xl py-2.5 text-xs font-black uppercase ${
                    gwConfig.active_mode === mode
                      ? 'bg-[#64F7B8] text-[#07191C]'
                      : 'bg-[#07191C] text-zinc-300 ring-1 ring-[#164A52]'
                  }`}
                >
                  {mode === 'hybrid' ? 'Hybrid (Keduanya)' : mode}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-black text-sky-300">Midtrans Snap / QRIS</p>
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveGateway({
                        ...gwConfig,
                        midtrans_is_production: !gwConfig.midtrans_is_production,
                      })
                    }
                    className="rounded bg-[#11373F] px-2 py-0.5 text-[10px] font-bold text-white"
                  >
                    {gwConfig.midtrans_is_production ? 'PRODUCTION' : 'SANDBOX'}
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-zinc-400">
                  Endpoint Webhook: <code className="text-zinc-200">/api/webhooks/midtrans</code>
                </p>
              </div>

              <div className="rounded-xl bg-[#07191C] p-3 ring-1 ring-[#164A52]">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-black text-[#64F7B8]">Xendit Invoice / E-Wallet</p>
                  <button
                    type="button"
                    onClick={() =>
                      void handleSaveGateway({
                        ...gwConfig,
                        xendit_is_production: !gwConfig.xendit_is_production,
                      })
                    }
                    className="rounded bg-[#11373F] px-2 py-0.5 text-[10px] font-bold text-white"
                  >
                    {gwConfig.xendit_is_production ? 'PRODUCTION' : 'SANDBOX'}
                  </button>
                </div>
                <p className="mt-1 text-[10px] text-zinc-400">
                  Endpoint Webhook: <code className="text-zinc-200">/api/webhooks/xendit</code>
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-amber-400/30 bg-[#07191C] p-3">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                <AlertTriangle className="h-4 w-4" />
                <span>Uji Coba Alur Resolusi Komplain Top-Up</span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-400">
                Buat transaksi uji coba berstatus <em>pending</em> untuk menguji tombol kredit manual di tab Top-Up.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCreateTestTopup('midtrans')}
                  className="rounded-xl bg-sky-400/20 px-3 py-2 text-[11px] font-extrabold text-sky-300"
                >
                  + Simulasi Order Midtrans
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateTestTopup('xendit')}
                  className="rounded-xl bg-emerald-500/20 px-3 py-2 text-[11px] font-extrabold text-[#64F7B8]"
                >
                  + Simulasi Order Xendit
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Modal Konfirmasi Aksi Admin (Pengganti window.prompt) */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center">
          <div className="w-full max-w-[420px] rounded-2xl border border-[#164A52] bg-[#0B2327] p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#64F7B8]">
                {actionModal.kind === 'credit_topup'
                  ? 'Konfirmasi Kredit Koin Manual'
                  : actionModal.kind === 'ban_user'
                  ? actionModal.user.is_banned
                    ? 'Cabut Blokir (Unban) Akun'
                    : 'Blokir (Ban) Akun Pemain'
                  : 'Penyesuaian Koin Pemain'}
              </h3>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {actionModal.kind === 'credit_topup' && (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs text-zinc-300">
                  Kirim{' '}
                  <strong className="text-[#64F7B8]">
                    {actionModal.tx.coins_amount + actionModal.tx.bonus_coins} Koin
                  </strong>{' '}
                  ke <strong>{actionModal.tx.user_email}</strong> ({actionModal.tx.order_id})?
                </p>
                <div>
                  <label className="text-[10px] font-bold text-zinc-400">Catatan Audit Mutasi</label>
                  <input
                    value={actionModal.note}
                    onChange={(e) => setActionModal({ ...actionModal, note: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            {actionModal.kind === 'ban_user' && (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs text-zinc-300">
                  Target Akun: <strong>{actionModal.user.email}</strong>
                </p>
                {!actionModal.user.is_banned && (
                  <div>
                    <label className="text-[10px] font-bold text-zinc-400">Alasan Pemblokiran</label>
                    <input
                      value={actionModal.reason}
                      onChange={(e) => setActionModal({ ...actionModal, reason: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {actionModal.kind === 'adjust_coins' && (
              <div className="mt-3 space-y-2.5">
                <p className="text-xs text-zinc-300">
                  Akun: <strong>{actionModal.user.email}</strong>
                </p>
                <div>
                  <label className="text-[10px] font-bold text-zinc-400">
                    Jumlah Koin (+ untuk tambah, - untuk kurangi)
                  </label>
                  <input
                    type="number"
                    value={actionModal.delta}
                    onChange={(e) => setActionModal({ ...actionModal, delta: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-zinc-400">Catatan Audit</label>
                  <input
                    value={actionModal.note}
                    onChange={(e) => setActionModal({ ...actionModal, note: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => void executeConfirmModal()}
                disabled={busy}
                className="flex-1 rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#07191C] disabled:opacity-50"
              >
                {busy ? 'Memproses...' : 'Konfirmasi'}
              </button>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-xl bg-[#11373F] px-4 py-2.5 text-xs font-bold text-zinc-300"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
          <AdminModerationPanel />
    </div>
  );
}
