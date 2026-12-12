'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Car,
  CheckCircle2,
  Coins,
  Diamond,
  Lock,
  Sparkles,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { OjolGameState } from '@/types/ojol-game';
import { formatRp } from './constants';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';

export interface OjolPremiumPerks {
  autoDispatchAi?: boolean;
  vipCorporateContract?: boolean;
}

interface DiamondShopItem {
  id: string;
  title: string;
  subtitle: string;
  costDiamonds: number;
  category: 'cash_boost' | 'permanent_perk';
  badge: string;
  cashBonus?: number;
  perkKey?: keyof OjolPremiumPerks;
}

interface DiamondShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  diamonds: number;
  onDiamondsUpdated: (nextDiamonds: number) => void;
  state: OjolGameState;
  setState: React.Dispatch<React.SetStateAction<OjolGameState>>;
  triggerCloudSave: (target: OjolGameState, silent?: boolean) => Promise<void>;
  showToast: (msg: string) => void;
}

const DIAMOND_SHOP_ITEMS: DiamondShopItem[] = [
  {
    id: 'ojol_cash_2_5m',
    title: 'Suntikan Modal Kilat',
    subtitle: 'Tambah langsung +Rp 2.500.000 ke kas operasional perusahaan.',
    costDiamonds: 15,
    category: 'cash_boost',
    badge: 'Instan',
    cashBonus: 2_500_000,
  },
  {
    id: 'ojol_cash_10m',
    title: 'Ekspansi Modal Sultan',
    subtitle: 'Tambah langsung +Rp 10.000.000 ke kas untuk borong armada & kantor.',
    costDiamonds: 40,
    category: 'cash_boost',
    badge: 'Populer',
    cashBonus: 10_000_000,
  },
  {
    id: 'ojol_auto_dispatch_ai',
    title: 'Lisensi Auto-Dispatch AI',
    subtitle: 'Otomasi order tiap 8 detik berdasarkan jumlah armada aktif.',
    costDiamonds: 35,
    category: 'permanent_perk',
    badge: 'Permanen',
    perkKey: 'autoDispatchAi',
  },
  {
    id: 'ojol_vip_corporate',
    title: 'Kontrak Korporat VIP',
    subtitle: 'Retainer kontrak B2B otomatis tiap 15 detik untuk arus kas stabil.',
    costDiamonds: 50,
    category: 'permanent_perk',
    badge: 'Permanen',
    perkKey: 'vipCorporateContract',
  },
];

const PERKS_STORAGE_KEY = 'nalarplay_ojol_premium_perks';

function playSafeSfx(method: 'coin' | 'click') {
  try {
    const player = sfx as unknown as Record<string, (() => void) | undefined>;
    player[method]?.();
  } catch {
    // Abaikan jika audio context belum aktif
  }
}

function detectMoneyKey(raw: Record<string, unknown>): string {
  if (typeof raw.cash === 'number') return 'cash';
  if (typeof raw.balance === 'number') return 'balance';
  if (typeof raw.money === 'number') return 'money';
  return 'cash';
}

function countActiveFleet(raw: Record<string, unknown>): number {
  if (Array.isArray(raw.fleet)) return Math.max(1, raw.fleet.length);
  if (Array.isArray(raw.vehicles)) return Math.max(1, raw.vehicles.length);
  return 1;
}

export function DiamondShopModal({
  isOpen,
  onClose,
  diamonds,
  onDiamondsUpdated,
  state,
  setState,
  triggerCloudSave,
  showToast,
}: DiamondShopModalProps) {
  const [purchasingId, setPurchasingId] = useState<string | null>(null);
  const [perks, setPerks] = useState<OjolPremiumPerks>({});

  useEffect(() => {
    const raw = state as unknown as Record<string, unknown>;
    const statePerks = (raw.premiumPerks || {}) as OjolPremiumPerks;
    let localPerks: OjolPremiumPerks = {};
    if (typeof window !== 'undefined') {
      try {
        const saved = window.localStorage.getItem(PERKS_STORAGE_KEY);
        if (saved) localPerks = JSON.parse(saved) as OjolPremiumPerks;
      } catch {
        localPerks = {};
      }
    }
    const merged: OjolPremiumPerks = {
      autoDispatchAi: Boolean(statePerks.autoDispatchAi || localPerks.autoDispatchAi),
      vipCorporateContract: Boolean(
        statePerks.vipCorporateContract || localPerks.vipCorporateContract
      ),
    };
    setPerks(merged);

    let active = true;
    const syncCloudPerks = async () => {
      try {
        const sb = getSupabaseBrowser();
        const {
          data: { user },
        } = await sb.auth.getUser();
        if (!user?.id || !active) return;

        const { data: rows } = await sb
          .from('diamond_purchases')
          .select('item_id')
          .eq('user_id', user.id)
          .eq('game_slug', 'juragan-ojol');

        if (!active || !Array.isArray(rows) || rows.length === 0) return;
        const ownedIds = new Set(rows.map((r) => String(r.item_id)));
        const nextMerged: OjolPremiumPerks = {
          autoDispatchAi:
            merged.autoDispatchAi || ownedIds.has('ojol_auto_dispatch_ai'),
          vipCorporateContract:
            merged.vipCorporateContract || ownedIds.has('ojol_vip_corporate'),
        };
        setPerks(nextMerged);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(PERKS_STORAGE_KEY, JSON.stringify(nextMerged));
        }
      } catch {
        // Fallback ke localPerks jika query tertunda
      }
    };

    void syncCloudPerks();
    return () => {
      active = false;
    };
  }, [state]);

  useEffect(() => {
    if (!perks.autoDispatchAi) return;
    const timer = window.setInterval(() => {
      setState((prev) => {
        const raw = prev as unknown as Record<string, unknown>;
        const moneyKey = detectMoneyKey(raw);
        const currentCash = typeof raw[moneyKey] === 'number' ? (raw[moneyKey] as number) : 0;
        const fleetCount = countActiveFleet(raw);
        const autoIncome = 35_000 * fleetCount;
        return {
          ...prev,
          [moneyKey]: currentCash + autoIncome,
        } as OjolGameState;
      });
    }, 8000);
    return () => window.clearInterval(timer);
  }, [perks.autoDispatchAi, setState]);

  useEffect(() => {
    if (!perks.vipCorporateContract) return;
    const timer = window.setInterval(() => {
      setState((prev) => {
        const raw = prev as unknown as Record<string, unknown>;
        const moneyKey = detectMoneyKey(raw);
        const currentCash = typeof raw[moneyKey] === 'number' ? (raw[moneyKey] as number) : 0;
        const fleetCount = countActiveFleet(raw);
        const retainerIncome = 125_000 + fleetCount * 25_000;
        return {
          ...prev,
          [moneyKey]: currentCash + retainerIncome,
        } as OjolGameState;
      });
    }, 15000);
    return () => window.clearInterval(timer);
  }, [perks.vipCorporateContract, setState]);

  const handlePurchase = useCallback(
    async (item: DiamondShopItem) => {
      if (purchasingId) return;

      if (item.category === 'permanent_perk' && item.perkKey && perks[item.perkKey]) {
        showToast(`${item.title} sudah aktif permanen di perusahaanmu!`);
        return;
      }

      if (diamonds < item.costDiamonds) {
        showToast(
          `Saldo Berlian kurang (${diamonds}/${item.costDiamonds} Berlian). Top-Up di tab Dompet!`
        );
        return;
      }

      setPurchasingId(item.id);
      try {
        const sb = getSupabaseBrowser();
        const { data, error } = await sb.rpc('spend_user_diamonds', {
          p_item_id: item.id,
          p_item_name: item.title,
          p_cost: item.costDiamonds,
          p_game_slug: 'juragan-ojol',
          p_metadata: { category: item.category },
        });

        if (error) {
          if (error.message.includes('spend_user_diamonds')) {
            throw new Error(
              'Fungsi SQL spend_user_diamonds belum dijalankan di Supabase SQL Editor.'
            );
          }
          throw new Error(error.message);
        }

        const result = (data || {}) as {
          ok?: boolean;
          error?: string;
          new_diamonds?: number;
        };

        if (!result.ok || typeof result.new_diamonds !== 'number') {
          throw new Error(result.error || 'Transaksi Berlian gagal diproses.');
        }

        const nextDiamonds = result.new_diamonds;
        onDiamondsUpdated(nextDiamonds);

        if (typeof window !== 'undefined') {
          window.localStorage.setItem('nalarplay_diamonds', String(nextDiamonds));
          window.dispatchEvent(
            new CustomEvent('nalarplay:wallet-updated', {
              detail: { diamonds: nextDiamonds },
            })
          );
        }

        if (item.category === 'cash_boost' && item.cashBonus) {
          const bonusAmount = item.cashBonus;
          let nextCashState: OjolGameState | null = null;
          setState((prev) => {
            const raw = prev as unknown as Record<string, unknown>;
            const moneyKey = detectMoneyKey(raw);
            const currentCash =
              typeof raw[moneyKey] === 'number' ? (raw[moneyKey] as number) : 0;
            nextCashState = {
              ...prev,
              [moneyKey]: currentCash + bonusAmount,
            } as OjolGameState;
            return nextCashState;
          });
          if (nextCashState) void triggerCloudSave(nextCashState, true);
          playSafeSfx('coin');
          showToast(`${item.title} berhasil! +${formatRp(bonusAmount)} masuk ke kas.`);
        } else if (item.category === 'permanent_perk' && item.perkKey) {
          const nextPerks: OjolPremiumPerks = {
            ...perks,
            [item.perkKey]: true,
          };
          setPerks(nextPerks);
          if (typeof window !== 'undefined') {
            window.localStorage.setItem(PERKS_STORAGE_KEY, JSON.stringify(nextPerks));
          }
          let nextPerkState: OjolGameState | null = null;
          setState((prev) => {
            nextPerkState = {
              ...prev,
              premiumPerks: nextPerks,
            } as OjolGameState;
            return nextPerkState;
          });
          if (nextPerkState) void triggerCloudSave(nextPerkState, true);
          playSafeSfx('coin');
          showToast(`${item.title} aktif permanen!`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membeli item Berlian.');
      } finally {
        setPurchasingId(null);
      }
    },
    [diamonds, onDiamondsUpdated, perks, purchasingId, setState, showToast, triggerCloudSave]
  );

  const activePerkCount = useMemo(
    () => Number(Boolean(perks.autoDispatchAi)) + Number(Boolean(perks.vipCorporateContract)),
    [perks]
  );

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-[440px] rounded-3xl border border-[#1E5964] bg-[#07191C] p-4 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#144048] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-400/10 text-cyan-300">
              <Diamond className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-black text-white">Toko Berlian Juragan</h2>
                <span className="rounded-full bg-[#64F7B8]/15 px-2 py-0.5 text-[9px] font-black text-[#64F7B8]">
                  VIP BOOST
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Ekspansi modal cepat & aktifkan otomasi perusahaan permanen
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#10333A] p-2 text-zinc-300 transition hover:bg-[#174852]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-2xl border border-[#184B54] bg-[#0A252A] px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <Diamond className="h-4 w-4 text-cyan-300" />
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Saldo Berlian Kamu
              </p>
              <p className="text-sm font-black text-cyan-300">
                {diamonds.toLocaleString('id-ID')} Berlian
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold text-zinc-400">Otomasi Aktif</p>
            <p className="text-xs font-extrabold text-[#64F7B8]">{activePerkCount} / 2 Lisensi</p>
          </div>
        </div>

        <div className="mt-3 max-h-[58vh] space-y-2.5 overflow-y-auto pr-0.5">
          {DIAMOND_SHOP_ITEMS.map((item) => {
            const isOwned = Boolean(
              item.category === 'permanent_perk' && item.perkKey && perks[item.perkKey]
            );
            const isBuying = purchasingId === item.id;
            const canAfford = diamonds >= item.costDiamonds;

            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-3 transition ${
                  isOwned
                    ? 'border-[#64F7B8]/40 bg-[#0A292E]'
                    : 'border-[#16454E] bg-[#081E22]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        item.category === 'cash_boost'
                          ? 'bg-amber-400/15 text-amber-300'
                          : 'bg-cyan-400/15 text-cyan-300'
                      }`}
                    >
                      {item.id === 'ojol_cash_2_5m' && <Coins className="h-4 w-4" />}
                      {item.id === 'ojol_cash_10m' && <Building2 className="h-4 w-4" />}
                      {item.id === 'ojol_auto_dispatch_ai' && <Zap className="h-4 w-4" />}
                      {item.id === 'ojol_vip_corporate' && <Star className="h-4 w-4" />}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-xs font-black text-white">{item.title}</h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold ${
                            item.category === 'permanent_perk'
                              ? 'bg-cyan-400/15 text-cyan-300'
                              : 'bg-amber-400/15 text-amber-300'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
                        {item.subtitle}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isOwned || isBuying}
                    onClick={() => void handlePurchase(item)}
                    className={`flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-black transition active:scale-95 ${
                      isOwned
                        ? 'border border-[#64F7B8]/40 bg-[#64F7B8]/15 text-[#64F7B8]'
                        : canAfford
                          ? 'bg-[#64F7B8] text-[#041417] hover:brightness-105'
                          : 'border border-[#1E5964] bg-[#0D2E34] text-zinc-300'
                    } disabled:cursor-not-allowed disabled:opacity-75`}
                  >
                    {isOwned ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Aktif</span>
                      </>
                    ) : isBuying ? (
                      <span>Proses...</span>
                    ) : (
                      <>
                        {canAfford ? (
                          <Diamond className="h-3.5 w-3.5" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 text-amber-300" />
                        )}
                        <span>{item.costDiamonds}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-3 flex items-center justify-between border-t border-[#144048] pt-2.5 text-[10px] text-zinc-400">
          <span className="flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-[#64F7B8]" />
            Transaksi diverifikasi server & tersimpan di cloud
          </span>
          <span className="flex items-center gap-1 font-bold text-cyan-300">
            <Car className="h-3 w-3" />
            Juragan Ojol
          </span>
        </div>
      </div>
    </div>
  );
}
