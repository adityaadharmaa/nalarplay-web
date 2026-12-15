'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Diamond,
  Heart,
  RefreshCw,
  Server,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import { isOrderSyncInFlight, runExclusiveOrderSync } from '@/lib/syncLock';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

interface DonationMilestone {
  amount: number;
  label: string;
  reached?: boolean;
}

interface DonationConfig {
  title: string;
  description: string;
  currentAmount: number;
  targetAmount: number;
  supporterCount: number;
  percentage: number;
  minAmount: number;
  bonusRatePer1000: number;
  presets: number[];
  milestones: DonationMilestone[];
}

interface RecentDonationItem {
  orderId: string;
  donorName: string;
  amountIdr: number;
  message?: string;
  paidAt?: string;
}

interface DonationConfigPayload {
  config: DonationConfig;
  recentDonations: RecentDonationItem[];
}

interface MidtransSnapInstance {
  pay?: (
    token: string,
    callbacks?: {
      onSuccess?: (result?: unknown) => void;
      onPending?: (result?: unknown) => void;
      onError?: (result?: unknown) => void;
      onClose?: () => void;
    }
  ) => void;
}

interface ServerDonationSectionProps {
  playerName?: string;
  showToast?: (msg: string) => void;
}

const PENDING_DONATION_KEY = 'nalarplay_pending_donation_order';
const CACHE_TTL_MS = 60_000;

const DEFAULT_CONFIG: DonationConfig = {
  title: 'Dukung Biaya Server & Infrastruktur NalarPlay',
  description:
    'Bantu operasional server cloud, database, dan bandwidth agar NalarPlay tetap gratis diakses.',
  currentAmount: 0,
  targetAmount: 1000000,
  supporterCount: 0,
  percentage: 0,
  minAmount: 2000,
  bonusRatePer1000: 1,
  presets: [5000, 10000, 25000, 50000],
  milestones: [
    { amount: 250000, label: 'Server Hosting & Domain', reached: false },
    { amount: 600000, label: 'Upgrade Database & CDN', reached: false },
    { amount: 1000000, label: 'Server Multiplayer Realtime', reached: false },
  ],
};

// Module-level cache agar pindah tab Beranda <-> Komunitas <-> Dompet tidak membanjiri GET /donation/config
if (typeof window !== 'undefined') {
  window.addEventListener('nalarplay:donation-paid', () => {
    donationMemoryCache = null;
  });
}

let donationMemoryCache: {
  payload: DonationConfigPayload;
  fetchedAt: number;
} | null = null;
let inFlightConfigRequest: Promise<DonationConfigPayload | null> | null = null;

function getSnapInstance(): MidtransSnapInstance | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { snap?: MidtransSnapInstance }).snap;
}

function ensureMidtransSnapLoaded(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (typeof getSnapInstance()?.pay === 'function') return Promise.resolve(true);

  const clientKey = (process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY || '').trim();
  if (!clientKey) return Promise.resolve(false);

  const isSandbox =
    clientKey.startsWith('SB-Mid-') ||
    process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION !== 'true';
  const scriptSrc = isSandbox
    ? 'https://app.sandbox.midtrans.com/snap/snap.js'
    : 'https://app.midtrans.com/snap/snap.js';

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-nalarplay-midtrans-snap="true"]'
    );
    if (existing) {
      if (typeof getSnapInstance()?.pay === 'function') {
        resolve(true);
        return;
      }
      existing.addEventListener(
        'load',
        () => resolve(typeof getSnapInstance()?.pay === 'function'),
        { once: true }
      );
      existing.addEventListener('error', () => resolve(false), { once: true });
      window.setTimeout(() => resolve(typeof getSnapInstance()?.pay === 'function'), 6000);
      return;
    }

    const script = document.createElement('script');
    script.src = scriptSrc;
    script.async = true;
    script.setAttribute('data-client-key', clientKey);
    script.setAttribute('data-nalarplay-midtrans-snap', 'true');
    script.onload = () => resolve(typeof getSnapInstance()?.pay === 'function');
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
    window.setTimeout(() => resolve(typeof getSnapInstance()?.pay === 'function'), 6000);
  });
}

function sanitizeConfig(raw?: Partial<DonationConfig> | null): DonationConfig {
  const targetAmount = Math.max(10000, Math.round(Number(raw?.targetAmount ?? DEFAULT_CONFIG.targetAmount)));
  const currentAmount = Math.max(0, Math.round(Number(raw?.currentAmount ?? 0)));
  const computedPct = Math.min(100, Math.round((currentAmount / targetAmount) * 100));
  const percentage =
    typeof raw?.percentage === 'number' && raw.percentage >= 0
      ? Math.min(100, Math.round(raw.percentage))
      : computedPct;
  const presets =
    Array.isArray(raw?.presets) && raw.presets.length > 0
      ? raw.presets.map((n) => Math.max(2000, Math.round(Number(n)))).filter((n) => !Number.isNaN(n))
      : DEFAULT_CONFIG.presets;
  const milestones =
    Array.isArray(raw?.milestones) && raw.milestones.length > 0
      ? raw.milestones.map((m) => ({
          amount: Math.max(1000, Math.round(Number(m.amount))),
          label: String(m.label || 'Milestone'),
          reached: typeof m.reached === 'boolean' ? m.reached : currentAmount >= Number(m.amount),
        }))
      : DEFAULT_CONFIG.milestones.map((m) => ({
          ...m,
          reached: currentAmount >= m.amount,
        }));

  return {
    title: String(raw?.title || DEFAULT_CONFIG.title),
    description: String(raw?.description || DEFAULT_CONFIG.description),
    currentAmount,
    targetAmount,
    supporterCount: Math.max(0, Math.round(Number(raw?.supporterCount ?? 0))),
    percentage,
    minAmount: Math.max(1000, Math.round(Number(raw?.minAmount ?? 2000))),
    bonusRatePer1000: Math.max(0, Number(raw?.bonusRatePer1000 ?? 1)),
    presets,
    milestones,
  };
}

export default function ServerDonationSection({
  playerName,
  showToast,
}: ServerDonationSectionProps) {
  const [config, setConfig] = useState<DonationConfig>(() =>
    donationMemoryCache ? donationMemoryCache.payload.config : DEFAULT_CONFIG
  );
  const [recentDonations, setRecentDonations] = useState<RecentDonationItem[]>(() =>
    donationMemoryCache ? donationMemoryCache.payload.recentDonations : []
  );
  const [loadingConfig, setLoadingConfig] = useState(!donationMemoryCache);

  const [selectedAmount, setSelectedAmount] = useState<number>(10000);
  const [customAmountInput, setCustomAmountInput] = useState<string>('10000');
  const initialDonorName =
    playerName && !['player', 'tamu', 'guest'].includes(playerName.trim().toLowerCase())
      ? playerName.trim()
      : '';
  const [donorName, setDonorName] = useState<string>(initialDonorName);
  const [donorEmail, setDonorEmail] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);

  const [creatingOrder, setCreatingOrder] = useState(false);
  const [syncingOrder, setSyncingOrder] = useState(false);
  const [modalNotice, setModalNotice] = useState<string | null>(null);

  const [checkoutModal, setCheckoutModal] = useState<{
    orderId: string;
    amountIdr: number;
    bonusDiamonds: number;
    checkoutMode: string;
    snapToken?: string;
    payUrl?: string;
    qrUrl?: string;
  } | null>(null);

  const [successModal, setSuccessModal] = useState<{
    title: string;
    message: string;
    isError?: boolean;
  } | null>(null);

  const emitBannerToast = useCallback(
    (text: string, tone: 'success' | 'info' = 'success') => {
      if (showToast) {
        try {
          showToast(text);
        } catch {
          // Abaikan
        }
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('nalarplay:show-banner-toast', {
            detail: { message: text, tone },
          })
        );
      }
    },
    [showToast]
  );

  useEffect(() => {
    void ensureMidtransSnapLoaded();
  }, []);

  useEffect(() => {
    if (
      playerName &&
      !['player', 'tamu', 'guest'].includes(playerName.trim().toLowerCase())
    ) {
      setDonorName((prev) => prev || playerName.trim());
    }
  }, [playerName]);

  useEffect(() => {
    let alive = true;
    const sb = getSupabaseBrowser();
    sb.auth
      .getUser()
      .then(({ data: { user } }) => {
        if (!alive) return;
        const authenticated = Boolean(user?.id && !user.is_anonymous);
        setIsLoggedIn(Boolean(user?.id));
        if (authenticated || user?.id) {
          const metaName = String(
            user?.user_metadata?.full_name ||
              user?.user_metadata?.name ||
              user?.email?.split('@')[0] ||
              ''
          ).trim();
          if (metaName) {
            setDonorName((prev) => prev || metaName);
          }
          if (user?.email) {
            setDonorEmail(user.email);
          }
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const loadDonationConfig = useCallback(async (forceRefresh = false) => {
    const now = Date.now();
    if (
      !forceRefresh &&
      donationMemoryCache &&
      now - donationMemoryCache.fetchedAt < CACHE_TTL_MS
    ) {
      setConfig(donationMemoryCache.payload.config);
      setRecentDonations(donationMemoryCache.payload.recentDonations);
      setLoadingConfig(false);
      return;
    }

    setLoadingConfig(true);
    try {
      if (!inFlightConfigRequest) {
        inFlightConfigRequest = apiFetch<{
          ok: boolean;
          config?: Partial<DonationConfig>;
          recentDonations?: RecentDonationItem[];
        }>('/api/donation/config', { cache: 'no-store' })
          .then((res) => {
            const cleanConfig = sanitizeConfig(res?.config);
            const cleanRecent = Array.isArray(res?.recentDonations)
              ? res.recentDonations.slice(0, 5)
              : [];
            const payload = { config: cleanConfig, recentDonations: cleanRecent };
            donationMemoryCache = { payload, fetchedAt: Date.now() };
            return payload;
          })
          .catch(() => null)
          .finally(() => {
            inFlightConfigRequest = null;
          });
      }

      const result = await inFlightConfigRequest;
      if (result) {
        setConfig(result.config);
        setRecentDonations(result.recentDonations);
      }
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    void loadDonationConfig(false);
  }, [loadDonationConfig]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onDonationPaid = (ev: Event) => {
      const detail = (
        ev as CustomEvent<{
          orderId?: string;
          amountIdr?: number;
          bonusDiamonds?: number;
          config?: Partial<DonationConfig>;
          message?: string;
        }>
      ).detail;

      if (detail?.config) {
        setConfig((prev) => {
          const merged = sanitizeConfig({ ...prev, ...detail.config });
          if (donationMemoryCache) {
            donationMemoryCache = {
              payload: {
                config: merged,
                recentDonations: donationMemoryCache.payload.recentDonations,
              },
              fetchedAt: Date.now(),
            };
          }
          return merged;
        });
      }

      void loadDonationConfig(true);
      setCheckoutModal(null);
      setModalNotice(null);
      setSyncingOrder(false);
      setSuccessModal({
        title: 'Terima Kasih atas Dukunganmu!',
        message:
          detail?.message ||
          'Donasi biaya server telah terkonfirmasi. Terima kasih telah mendukung NalarPlay!',
      });
    };

    window.addEventListener('nalarplay:donation-paid', onDonationPaid);
    return () => window.removeEventListener('nalarplay:donation-paid', onDonationPaid);
  }, [loadDonationConfig]);

  const syncDonationStatus = useCallback(
    async (explicitOrderId?: string) => {
      if (syncingOrder) return;

      const targetOrderId =
        explicitOrderId ||
        checkoutModal?.orderId ||
        (typeof window !== 'undefined'
          ? window.localStorage.getItem(PENDING_DONATION_KEY) || ''
          : '');

      if (!targetOrderId) {
        setModalNotice('ID transaksi donasi tidak ditemukan.');
        return;
      }
      if (isOrderSyncInFlight(targetOrderId)) return;

      setSyncingOrder(true);
      setModalNotice(null);

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);

      try {
        const res = await runExclusiveOrderSync(
          targetOrderId,
          () =>
            apiFetch<{
              ok: boolean;
              orderId: string;
              status: string;
              amountIdr?: number;
              bonusDiamonds?: number;
              config?: Partial<DonationConfig>;
              wallet?: { diamonds?: number; coins?: number };
            }>('/api/donation/sync', {
              method: 'POST',
              body: JSON.stringify({ orderId: targetOrderId }),
              signal: controller.signal,
            }),
          0
        );

        if (!res) return;

        if (res?.status === 'paid') {
          if (typeof window !== 'undefined') {
            window.localStorage.removeItem(PENDING_DONATION_KEY);
          }

          if (res.config) {
            setConfig((prev) => sanitizeConfig({ ...prev, ...res.config }));
          }

          if (
            typeof window !== 'undefined' &&
            (typeof res.wallet?.diamonds === 'number' || typeof res.wallet?.coins === 'number')
          ) {
            if (typeof res.wallet?.diamonds === 'number') {
              window.localStorage.setItem('nalarplay_diamonds', String(res.wallet.diamonds));
            }
            window.dispatchEvent(
              new CustomEvent('nalarplay:wallet-updated', {
                detail: res.wallet,
              })
            );
          }

          const bonus =
            typeof res.bonusDiamonds === 'number' && res.bonusDiamonds > 0
              ? res.bonusDiamonds
              : 0;
          const statusMsg =
            bonus > 0
              ? `Donasi Rp${Number(res.amountIdr || checkoutModal?.amountIdr || 0).toLocaleString('id-ID')} berhasil! Bonus +${bonus.toLocaleString('id-ID')} Berlian telah masuk ke akunmu.`
              : 'Donasi biaya server telah terkonfirmasi. Terima kasih atas dukunganmu!';

          setCheckoutModal(null);
          setModalNotice(null);

          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nalarplay:donation-paid', {
                detail: {
                  orderId: targetOrderId,
                  amountIdr: res.amountIdr,
                  bonusDiamonds: bonus,
                  config: res.config,
                  wallet: res.wallet,
                  message: statusMsg,
                },
              })
            );
          }

          emitBannerToast(statusMsg, 'success');
          setSuccessModal({
            title: 'Terima Kasih atas Dukunganmu!',
            message: statusMsg,
          });
        } else {
          const pendingMsg = `Status saat ini: "${res?.status || 'pending'}". Selesaikan pembayaran di jendela Midtrans lalu ketuk Cek Status kembali.`;
          setModalNotice(pendingMsg);
          emitBannerToast(pendingMsg, 'info');
        }
      } catch (err) {
        const errMsg =
          err instanceof Error && err.name === 'AbortError'
            ? 'Koneksi lambat, silakan ketuk Cek Status & Klaim Bonus lagi.'
            : err instanceof Error
              ? err.message
              : 'Gagal memeriksa status donasi.';
        setModalNotice(errMsg);
        emitBannerToast(errMsg, 'info');
      } finally {
        window.clearTimeout(timeoutId);
        setSyncingOrder(false);
      }
    },
    [checkoutModal?.amountIdr, checkoutModal?.orderId, emitBannerToast, loadDonationConfig, syncingOrder]
  );

  const openSnapPopup = useCallback(
    async (snapToken?: string, payUrl?: string, orderId?: string) => {
      if (snapToken) {
        const ready = await ensureMidtransSnapLoaded();
        const snap = getSnapInstance();
        if (ready && typeof snap?.pay === 'function') {
          snap.pay(snapToken, {
            onSuccess: () => {
              if (orderId) void syncDonationStatus(orderId);
            },
            onPending: () => {
              setModalNotice('Pembayaran tertunda. Selesaikan transfer lalu ketuk Cek Status.');
            },
            onError: () => {
              setModalNotice('Pembayaran gagal atau dibatalkan.');
            },
            onClose: () => {
              if (orderId) void syncDonationStatus(orderId);
            },
          });
          return;
        }
      }

      if (payUrl && typeof window !== 'undefined') {
        window.location.assign(payUrl);
      }
    },
    [syncDonationStatus]
  );

  const activeAmountIdr = useMemo(() => {
    const parsed = Math.round(Number(customAmountInput.replace(/[^0-9]/g, '')));
    return parsed > 0 ? parsed : selectedAmount;
  }, [customAmountInput, selectedAmount]);

  const estimatedBonusDiamonds = useMemo(() => {
    if (activeAmountIdr < config.minAmount || config.bonusRatePer1000 <= 0) return 0;
    return Math.floor(activeAmountIdr / 1000) * config.bonusRatePer1000;
  }, [activeAmountIdr, config.bonusRatePer1000, config.minAmount]);

  const handleSelectPreset = (amount: number) => {
    setSelectedAmount(amount);
    setCustomAmountInput(String(amount));
  };

  const handleCreateDonation = async () => {
    if (creatingOrder) return;
    if (activeAmountIdr < config.minAmount) {
      emitBannerToast(
        `Nominal minimal donasi adalah Rp${config.minAmount.toLocaleString('id-ID')}.`,
        'info'
      );
      return;
    }

    setCreatingOrder(true);
    setModalNotice(null);

    try {
      const res = await apiFetch<{
        ok: boolean;
        order?: {
          orderId: string;
          amountIdr?: number;
          bonusDiamonds?: number;
          checkoutMode?: string;
          snapToken?: string | null;
          redirectUrl?: string | null;
          qrUrl?: string | null;
        };
        orderId?: string;
        amountIdr?: number;
        bonusDiamonds?: number;
        checkoutMode?: string;
        snapToken?: string | null;
        redirectUrl?: string | null;
        paymentUrl?: string | null;
        qrUrl?: string | null;
      }>('/api/donation/create', {
        method: 'POST',
        body: JSON.stringify({
          amountIdr: activeAmountIdr,
          amount_idr: activeAmountIdr,
          amount: activeAmountIdr,
          gross_amount: activeAmountIdr,
          donorName: donorName.trim() || undefined,
          donorEmail: donorEmail.trim() || undefined,
          message: message.trim() || undefined,
        }),
      });

      const order = res?.order;
      const resolvedOrderId = order?.orderId || res?.orderId || '';
      if (!resolvedOrderId) {
        throw new Error('Respons transaksi donasi dari server tidak valid.');
      }

      if (typeof window !== 'undefined') {
        window.localStorage.setItem(PENDING_DONATION_KEY, resolvedOrderId);
      }

      const resolvedAmount =
        typeof order?.amountIdr === 'number' && order.amountIdr > 0
          ? order.amountIdr
          : typeof res?.amountIdr === 'number' && res.amountIdr > 0
            ? res.amountIdr
            : activeAmountIdr;
      const resolvedBonus =
        typeof order?.bonusDiamonds === 'number'
          ? order.bonusDiamonds
          : typeof res?.bonusDiamonds === 'number'
            ? res.bonusDiamonds
            : estimatedBonusDiamonds;
      const resolvedMode = order?.checkoutMode || res?.checkoutMode || 'snap';
      const resolvedSnapToken = order?.snapToken || res?.snapToken || undefined;
      const resolvedPayUrl =
        order?.redirectUrl || res?.redirectUrl || res?.paymentUrl || undefined;
      const resolvedQrUrl = (order?.qrUrl || res?.qrUrl) ? String(order?.qrUrl || res?.qrUrl) : undefined;

      setCheckoutModal({
        orderId: resolvedOrderId,
        amountIdr: resolvedAmount,
        bonusDiamonds: resolvedBonus,
        checkoutMode: resolvedMode,
        snapToken: resolvedSnapToken,
        payUrl: resolvedPayUrl,
        qrUrl: resolvedQrUrl,
      });

      if (resolvedMode === 'snap') {
        await openSnapPopup(resolvedSnapToken, resolvedPayUrl, resolvedOrderId);
      }
    } catch (err) {
      setSuccessModal({
        title: 'Terjadi Kendala',
        message: err instanceof Error ? err.message : 'Gagal membuat transaksi donasi server.',
        isError: true,
      });
    } finally {
      setCreatingOrder(false);
    }
  };

  return (
    <>
      <div className="rounded-3xl border border-[#184B54] bg-[#081E22] p-4 shadow-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#64F7B8]/15 text-[#64F7B8]">
              <Server className="h-5 w-5" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#64F7B8]/15 px-2.5 py-0.5 text-[10px] font-extrabold text-[#64F7B8]">
                <Heart className="h-3 w-3" /> Crowdfunding Infrastruktur
              </span>
              <h3 className="mt-1 text-sm font-black text-white">{config.title}</h3>
              <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-400">
                {config.description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadDonationConfig(true)}
            title="Segarkan progres donasi"
            className="rounded-xl border border-[#184B54] bg-[#06171A] p-2 text-zinc-400 transition hover:border-[#64F7B8]/50 hover:text-[#64F7B8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingConfig ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="mt-3.5 rounded-2xl border border-[#154149] bg-[#06171A] p-3">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                Dana Terkumpul
              </p>
              <p className="text-base font-black text-[#64F7B8]">
                Rp{config.currentAmount.toLocaleString('id-ID')}
                <span className="ml-1.5 text-[11px] font-semibold text-zinc-400">
                  / Rp{config.targetAmount.toLocaleString('id-ID')}
                </span>
              </p>
            </div>
            <div className="text-right">
              <span className="rounded-lg bg-[#64F7B8]/15 px-2 py-0.5 text-xs font-black text-[#64F7B8]">
                {config.percentage}%
              </span>
              <p className="mt-1 flex items-center justify-end gap-1 text-[10px] font-bold text-zinc-400">
                <Users className="h-3 w-3 text-cyan-300" />
                {config.supporterCount.toLocaleString('id-ID')} Pendukung
              </p>
            </div>
          </div>

          <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-[#0D2E34]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#64F7B8] to-cyan-300 transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(2, config.percentage))}%` }}
            />
          </div>

          {/* Milestones */}
          {config.milestones.length > 0 && (
            <div className="mt-3 space-y-1.5 border-t border-[#12383F] pt-2.5">
              {config.milestones.map((m, idx) => {
                const isReached = Boolean(m.reached || config.currentAmount >= m.amount);
                return (
                  <div
                    key={`${m.amount}-${idx}`}
                    className="flex items-center justify-between text-[11px]"
                  >
                    <div className="flex items-center gap-1.5">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          isReached ? 'text-[#64F7B8]' : 'text-zinc-600'
                        }`}
                      />
                      <span className={isReached ? 'font-bold text-white' : 'text-zinc-400'}>
                        {m.label}
                      </span>
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold ${
                        isReached ? 'text-[#64F7B8]' : 'text-zinc-500'
                      }`}
                    >
                      Rp{m.amount.toLocaleString('id-ID')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Preset Nominal */}
        <div className="mt-3.5">
          <p className="text-[11px] font-extrabold text-zinc-300">Pilih Nominal Dukungan</p>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {config.presets.map((amt) => {
              const active = activeAmountIdr === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleSelectPreset(amt)}
                  className={`rounded-xl border py-2 text-[11px] font-black transition ${
                    active
                      ? 'border-[#64F7B8] bg-[#64F7B8] text-[#041417]'
                      : 'border-[#184B54] bg-[#06171A] text-zinc-200 hover:border-[#64F7B8]/50'
                  }`}
                >
                  Rp{(amt / 1000).toLocaleString('id-ID')}rb
                </button>
              );
            })}
          </div>

          {/* Nominal Bebas */}
          <div className="mt-2 flex items-center rounded-xl border border-[#184B54] bg-[#06171A] px-3 py-2 focus-within:border-[#64F7B8]">
            <span className="text-xs font-black text-zinc-400">Rp</span>
            <input
              type="number"
              min={config.minAmount}
              step={1000}
              value={customAmountInput}
              onChange={(e) => {
                setCustomAmountInput(e.target.value);
                const val = Number(e.target.value);
                if (val > 0) setSelectedAmount(val);
              }}
              placeholder={`Minimal Rp${config.minAmount.toLocaleString('id-ID')}`}
              className="ml-2 w-full bg-transparent text-xs font-extrabold text-white outline-none"
            />
          </div>

          {/* Info Bonus Berlian */}
          {estimatedBonusDiamonds > 0 && (
            <div className="mt-2 flex items-center justify-between rounded-xl border border-cyan-400/25 bg-cyan-500/10 px-3 py-1.5 text-[11px]">
              <span className="flex items-center gap-1.5 font-bold text-cyan-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                {isLoggedIn ? 'Apresiasi Otomatis:' : 'Login untuk klaim bonus:'}
              </span>
              <span className="flex items-center gap-1 font-black text-[#64F7B8]">
                <Diamond className="h-3 w-3 text-cyan-300" />+{estimatedBonusDiamonds} Berlian
              </span>
            </div>
          )}
        </div>

        {/* Nama & Pesan */}
        <div className="mt-2.5 grid grid-cols-1 gap-2">
          <input
            type="text"
            maxLength={50}
            value={donorName}
            onChange={(e) => setDonorName(e.target.value)}
            placeholder="Nama Pendukung (opsional, default: Hamba Tuhan)"
            className="w-full rounded-xl border border-[#184B54] bg-[#06171A] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#64F7B8]"
          />
          <input
            type="text"
            maxLength={140}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tulis pesan dukungan untuk developer (opsional)..."
            className="w-full rounded-xl border border-[#184B54] bg-[#06171A] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#64F7B8]"
          />
        </div>

        {/* Tombol Submit */}
        <button
          type="button"
          disabled={creatingOrder || activeAmountIdr < config.minAmount}
          onClick={() => void handleCreateDonation()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3 text-xs font-black text-[#041417] shadow-md transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
        >
          <Heart className="h-4 w-4" />
          <span>
            {creatingOrder
              ? 'Menyiapkan Pembayaran...'
              : `Dukung Server • Rp${activeAmountIdr.toLocaleString('id-ID')}`}
          </span>
        </button>

        {/* Daftar Donatur Terbaru */}
        {recentDonations.length > 0 && (
          <div className="mt-3.5 border-t border-[#143E46] pt-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
              Dukungan Terbaru
            </p>
            <div className="mt-2 space-y-2">
              {recentDonations.map((item) => (
                <div
                  key={item.orderId}
                  className="rounded-xl border border-[#133A42] bg-[#06171A] px-3 py-2"
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-extrabold text-white">
                      {item.donorName || 'Pendukung NalarPlay'}
                    </span>
                    <span className="font-black text-[#64F7B8]">
                      Rp{Number(item.amountIdr || 0).toLocaleString('id-ID')}
                    </span>
                  </div>
                  {item.message && (
                    <p className="mt-0.5 text-[11px] italic text-zinc-400">
                      &ldquo;{item.message}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal Checkout Donasi */}
      {checkoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[380px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#64F7B8]">Donasi Biaya Server</span>
              <button
                type="button"
                onClick={() => {
                  setCheckoutModal(null);
                  setModalNotice(null);
                }}
                className="rounded-lg bg-[#11373F] p-1.5 text-zinc-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xl font-black text-amber-300">
              Rp{checkoutModal.amountIdr.toLocaleString('id-ID')}
            </p>
            <p className="mt-0.5 font-mono text-[10px] text-zinc-400">{checkoutModal.orderId}</p>

            {checkoutModal.bonusDiamonds > 0 && (
              <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-3 py-0.5 text-[10px] font-bold text-cyan-300">
                <Diamond className="h-3 w-3" /> Bonus +{checkoutModal.bonusDiamonds} Berlian
              </div>
            )}

            {checkoutModal.qrUrl ? (
              <div className="mx-auto mt-3 flex h-52 w-52 items-center justify-center rounded-2xl bg-white p-2">
                <img
                  src={checkoutModal.qrUrl}
                  alt="Kode Pembayaran Donasi NalarPlay"
                  className="h-full w-full object-contain"
                />
              </div>
            ) : (
              <div className="mt-3 rounded-2xl border border-[#184B54] bg-[#06171A] p-4">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[#64F7B8]/15 text-[#64F7B8]">
                  <CreditCard className="h-5 w-5" />
                </div>
                <p className="mt-2.5 text-xs font-bold text-white">
                  Menunggu Penyelesaian Pembayaran
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                  Pilih metode Bank (Virtual Account), GoPay, ShopeePay, QRIS, atau Kartu Kredit pada jendela pembayaran. Progres donasi & bonus Berlian otomatis masuk setelah lunas.
                </p>
              </div>
            )}

            {modalNotice && (
              <div className="mt-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 text-[11px] font-medium text-amber-200">
                {modalNotice}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                void openSnapPopup(
                  checkoutModal.snapToken,
                  checkoutModal.payUrl,
                  checkoutModal.orderId
                )
              }
              className="mt-3.5 block w-full rounded-xl bg-[#64F7B8] py-2.5 text-xs font-black text-[#041417] transition hover:brightness-105"
            >
              Pilih Metode & Bayar Sekarang
            </button>

            <button
              type="button"
              disabled={syncingOrder}
              onClick={() => void syncDonationStatus(checkoutModal.orderId)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#64F7B8]/40 bg-[#0D2E34] py-2.5 text-xs font-extrabold text-[#64F7B8] transition hover:bg-[#13424B] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncingOrder ? 'animate-spin' : ''}`} />
              <span>
                {syncingOrder ? 'Memeriksa Pembayaran...' : 'Cek Status & Klaim Bonus'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Modal Sukses / Error Donasi */}
      {successModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-3xl border border-[#1E5964] bg-[#081E22] p-5 text-center text-white shadow-2xl">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSuccessModal(null)}
                className="rounded-full bg-[#11373F] p-1.5 text-zinc-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div
              className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border ${
                successModal.isError
                  ? 'border-rose-400/40 bg-rose-500/15 text-rose-300'
                  : 'border-[#64F7B8]/40 bg-[#64F7B8]/15 text-[#64F7B8]'
              }`}
            >
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <span
              className={`mt-3 inline-block rounded-full px-3 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                successModal.isError
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-[#64F7B8]/20 text-[#64F7B8]'
              }`}
            >
              {successModal.isError ? 'PERHATIAN' : 'TERIMA KASIH'}
            </span>
            <h3 className="mt-2 text-base font-black text-white">{successModal.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">{successModal.message}</p>
            <button
              type="button"
              onClick={() => setSuccessModal(null)}
              className={`mt-4 w-full rounded-xl py-2.5 text-xs font-black ${
                successModal.isError
                  ? 'bg-rose-500 text-white'
                  : 'bg-[#64F7B8] text-[#041417]'
              }`}
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
