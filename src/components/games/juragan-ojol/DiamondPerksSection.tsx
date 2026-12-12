'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Diamond,
  Flame,
  Lock,
  PlusCircle,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import { getSupabaseBrowser } from '@/lib/supabaseBrowser';
import type { OjolGameState } from '@/types/ojol-game';

interface DiamondPerkItem {
  id: 'ojol_tariff_sultan' | 'ojol_priority_order' | 'ojol_fleet_slot_10' | 'ojol_fuel_workshop_subsidy';
  title: string;
  desc: string;
  cost: number;
  badge: string;
  isRepeatable?: boolean;
  maxCount?: number;
}

interface DiamondPerksSectionProps {
  state: OjolGameState;
  setState: React.Dispatch<React.SetStateAction<OjolGameState>>;
  diamonds: number;
  onDiamondsUpdated: (nextDiamonds: number) => void;
  triggerCloudSave: (target: OjolGameState, silent?: boolean) => Promise<void>;
  showToast: (msg: string) => void;
}

const DIAMOND_PERK_ITEMS: DiamondPerkItem[] = [
  {
    id: 'ojol_tariff_sultan',
    title: 'Tarif Sultan +30%',
    desc: 'Permanen: menaikkan tarif seluruh order & sewa armada sebesar +30%.',
    cost: 35,
    badge: 'Permanen',
  },
  {
    id: 'ojol_priority_order',
    title: 'Algoritma Prioritas Order +35%',
    desc: 'Permanen: meningkatkan frekuensi permintaan order harian sebesar +35%.',
    cost: 35,
    badge: 'Permanen',
  },
  {
    id: 'ojol_fleet_slot_10',
    title: 'Ekspansi Kuota Armada +10 Slot',
    desc: 'Menambah +10 kapasitas maksimal mitra & armada (maksimal 3x / +30 slot).',
    cost: 30,
    badge: 'Ekspansi',
    isRepeatable: true,
    maxCount: 3,
  },
  {
    id: 'ojol_fuel_workshop_subsidy',
    title: 'Subsidi BBM & Bengkel VIP',
    desc: 'Permanen: memangkas biaya operasional harian & servis armada sebesar 75%.',
    cost: 45,
    badge: 'Permanen',
  },
];

export function DiamondPerksSection({
  state,
  setState,
  diamonds,
  onDiamondsUpdated,
  triggerCloudSave,
  showToast,
}: DiamondPerksSectionProps) {
  const [buyingId, setBuyingId] = useState<string | null>(null);

  const dPerks = state.diamondPerks || {
    tariffSultan: false,
    priorityOrder: false,
    fleetSlotExpansions: 0,
    fuelWorkshopSubsidy: false,
  };

  // Pulihkan perk permanen dari cloud diamond_purchases (aman walau PT di-reset)
  useEffect(() => {
    let active = true;
    const restoreCloudDiamondPerks = async () => {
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

        let hasTariff = false;
        let hasPriority = false;
        let hasSubsidy = false;
        let slotPurchases = 0;

        for (const row of rows) {
          const id = String(row.item_id || '');
          if (id === 'ojol_tariff_sultan') hasTariff = true;
          else if (id === 'ojol_priority_order') hasPriority = true;
          else if (id === 'ojol_fuel_workshop_subsidy') hasSubsidy = true;
          else if (id === 'ojol_fleet_slot_10') slotPurchases += 1;
        }

        const clampedSlots = Math.min(3, slotPurchases);

        setState((prev) => {
          const cur = prev.diamondPerks || {
            tariffSultan: false,
            priorityOrder: false,
            fleetSlotExpansions: 0,
            fuelWorkshopSubsidy: false,
          };

          const nextTariff = cur.tariffSultan || hasTariff;
          const nextPriority = cur.priorityOrder || hasPriority;
          const nextSubsidy = cur.fuelWorkshopSubsidy || hasSubsidy;
          const nextExpansions = Math.max(cur.fleetSlotExpansions || 0, clampedSlots);
          const addedExpansions = nextExpansions - (cur.fleetSlotExpansions || 0);

          if (
            nextTariff === cur.tariffSultan &&
            nextPriority === cur.priorityOrder &&
            nextSubsidy === cur.fuelWorkshopSubsidy &&
            addedExpansions === 0
          ) {
            return prev;
          }

          return {
            ...prev,
            bonusDriverSlots: (prev.bonusDriverSlots || 0) + addedExpansions * 10,
            diamondPerks: {
              tariffSultan: nextTariff,
              priorityOrder: nextPriority,
              fleetSlotExpansions: nextExpansions,
              fuelWorkshopSubsidy: nextSubsidy,
            },
          };
        });
      } catch {
        // Abaikan jika offline sementara
      }
    };

    void restoreCloudDiamondPerks();
    return () => {
      active = false;
    };
  }, [setState]);

  const handleBuyDiamondPerk = useCallback(
    async (item: DiamondPerkItem) => {
      if (buyingId) return;

      const currentExpansions = dPerks.fleetSlotExpansions || 0;
      const isMaxed =
        (item.id === 'ojol_tariff_sultan' && dPerks.tariffSultan) ||
        (item.id === 'ojol_priority_order' && dPerks.priorityOrder) ||
        (item.id === 'ojol_fuel_workshop_subsidy' && dPerks.fuelWorkshopSubsidy) ||
        (item.id === 'ojol_fleet_slot_10' && currentExpansions >= (item.maxCount || 3));

      if (isMaxed) {
        showToast(`${item.title} sudah aktif maksimal!`);
        return;
      }

      if (diamonds < item.cost) {
        showToast(
          `Saldo Berlian kurang (${diamonds}/${item.cost} Berlian). Top-Up di tab Dompet!`
        );
        return;
      }

      sfx.playTap();
      setBuyingId(item.id);
      try {
        const sb = getSupabaseBrowser();
        const { data, error } = await sb.rpc('spend_user_diamonds', {
          p_item_id: item.id,
          p_item_name: item.title,
          p_cost: item.cost,
          p_game_slug: 'juragan-ojol',
          p_metadata: {
            slot_step: item.id === 'ojol_fleet_slot_10' ? currentExpansions + 1 : 1,
          },
        });

        if (error) {
          throw new Error(error.message);
        }

        const res = (data || {}) as {
          ok?: boolean;
          error?: string;
          new_diamonds?: number;
        };

        if (!res.ok || typeof res.new_diamonds !== 'number') {
          throw new Error(res.error || 'Transaksi Berlian gagal diproses.');
        }

        onDiamondsUpdated(res.new_diamonds);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('nalarplay_diamonds', String(res.new_diamonds));
          window.dispatchEvent(
            new CustomEvent('nalarplay:wallet-updated', {
              detail: { diamonds: res.new_diamonds },
            })
          );
        }

        let updatedState: OjolGameState | null = null;
        setState((prev) => {
          const cur = prev.diamondPerks || {
            tariffSultan: false,
            priorityOrder: false,
            fleetSlotExpansions: 0,
            fuelWorkshopSubsidy: false,
          };

          const nextDiamondPerks = {
            tariffSultan: cur.tariffSultan || item.id === 'ojol_tariff_sultan',
            priorityOrder: cur.priorityOrder || item.id === 'ojol_priority_order',
            fleetSlotExpansions:
              item.id === 'ojol_fleet_slot_10'
                ? Math.min(3, (cur.fleetSlotExpansions || 0) + 1)
                : cur.fleetSlotExpansions || 0,
            fuelWorkshopSubsidy:
              cur.fuelWorkshopSubsidy || item.id === 'ojol_fuel_workshop_subsidy',
          };

          updatedState = {
            ...prev,
            bonusDriverSlots:
              (prev.bonusDriverSlots || 0) + (item.id === 'ojol_fleet_slot_10' ? 10 : 0),
            diamondPerks: nextDiamondPerks,
          };
          return updatedState;
        });

        sfx.playOrderPing();
        showToast(`${item.title} berhasil diaktifkan!`);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nalarplay:push-notification', {
              detail: {
                title: 'Fitur Berlian Diaktifkan',
                body: `${item.title} (-${item.cost} Berlian) aktif di Juragan Ojol & Rental.`,
                category: 'game',
              },
            })
          );
        }
        if (updatedState) {
          void triggerCloudSave(updatedState, true);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal membeli perk Berlian.');
      } finally {
        setBuyingId(null);
      }
    },
    [buyingId, dPerks, diamonds, onDiamondsUpdated, setState, showToast, triggerCloudSave]
  );

  const slotCount = dPerks.fleetSlotExpansions || 0;

  return (
    <section id="diamond-perks-section" className="space-y-2.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
            Fitur Eksklusif (Berlian)
          </h2>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/30 bg-cyan-950/70 px-2.5 py-0.5 text-xs font-extrabold text-cyan-300">
          <Diamond className="h-3 w-3" />
          {diamonds.toLocaleString('id-ID')} Berlian
        </span>
      </div>

      {DIAMOND_PERK_ITEMS.map((item) => {
        const isOwned =
          (item.id === 'ojol_tariff_sultan' && dPerks.tariffSultan) ||
          (item.id === 'ojol_priority_order' && dPerks.priorityOrder) ||
          (item.id === 'ojol_fuel_workshop_subsidy' && dPerks.fuelWorkshopSubsidy) ||
          (item.id === 'ojol_fleet_slot_10' && slotCount >= 3);

        const isBuying = buyingId === item.id;
        const canAfford = diamonds >= item.cost;

        return (
          <div
            key={item.id}
            className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
              isOwned
                ? 'border-[#64F7B8]/40 bg-[#0A292E]'
                : 'border-cyan-500/30 bg-[#082126]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-400/15 text-cyan-300">
                {item.id === 'ojol_tariff_sultan' && <TrendingUp className="h-4 w-4" />}
                {item.id === 'ojol_priority_order' && <Zap className="h-4 w-4" />}
                {item.id === 'ojol_fleet_slot_10' && <PlusCircle className="h-4 w-4" />}
                {item.id === 'ojol_fuel_workshop_subsidy' && <Flame className="h-4 w-4" />}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="text-xs font-extrabold text-white">{item.title}</h3>
                  <span className="rounded-full bg-cyan-400/15 px-2 py-0.5 text-[9px] font-bold text-cyan-300">
                    {item.id === 'ojol_fleet_slot_10' ? `${slotCount}/3 Aktif` : item.badge}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">{item.desc}</p>
              </div>
            </div>

            {isOwned ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#64F7B8]/20 px-3 py-1.5 text-xs font-extrabold text-[#64F7B8]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Aktif
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleBuyDiamondPerk(item)}
                disabled={isBuying}
                className={`flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-extrabold transition active:scale-95 ${
                  canAfford
                    ? 'bg-cyan-300 text-[#041417] hover:brightness-105'
                    : 'border border-cyan-500/30 bg-[#0D2E34] text-zinc-300'
                } disabled:opacity-60`}
              >
                {canAfford ? (
                  <Diamond className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-amber-300" />
                )}
                <span>{isBuying ? '...' : item.cost}</span>
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
