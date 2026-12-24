'use client';

import { useEffect, useState } from 'react';
import {
  Award,
  Coins,
  Cpu,
  Diamond,
  Globe,
  Handshake,
  Radio,
  RefreshCw,
  Server,
  ShieldAlert,
  Sparkles,
  Trophy,
  Wifi,
  X,
} from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import {
  AVAILABLE_B2B_CONTRACTS,
  GGC_CACHE_COST,
  HDPE_DUCT_COST,
  LICENSE_SPECS,
  NALARPLAY_ISP_PERKS,
  STEAM_CACHE_COST,
} from './constants';
import type {
  B2BContract,
  ExpansionState,
  FleetLiveryId,
  IspLicenseTier,
  PeeringPartner,
  WirelessPtpLink,
} from './types';

export interface IspExpansionModalProps {
  initialTab?: 'wallet' | 'noc' | 'b2b' | 'wireless';
  cash: number;
  reputation: number;
  coinsBalance: number;
  diamondsBalance: number;
  expansion: ExpansionState;
  activeOnlineCount: number;
  avgAttenuationDbm: number;
  onWalletUpdated: (coins: number, diamonds: number) => void;
  onApplyPerk: (itemId: string) => void;
  onUpgradeLicense: (nextTier: IspLicenseTier) => void;
  onBuyCacheServer: (type: 'ggc' | 'steam') => void;
  onMitigateDdos: (method: 'firewall' | 'blackhole') => void;
  onSignB2BContract: (contract: B2BContract) => void;
  onTogglePeering: (partnerId: string) => void;
  onDeployWirelessLink: (link: WirelessPtpLink) => void;
  onTuneWirelessChannel: (linkId: string) => void;
  onSelectLivery: (livery: FleetLiveryId) => void;
  onUnlockHdpeCash: () => void;
  onClaimWeeklyChallenge: () => void;
  onClose: () => void;
}

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

export function IspExpansionModal(props: IspExpansionModalProps) {
  const {
    initialTab = 'wallet',
    cash,
    reputation,
    coinsBalance,
    diamondsBalance,
    expansion,
    activeOnlineCount,
    avgAttenuationDbm,
    onWalletUpdated,
    onApplyPerk,
    onUpgradeLicense,
    onBuyCacheServer,
    onMitigateDdos,
    onSignB2BContract,
    onTogglePeering,
    onDeployWirelessLink,
    onTuneWirelessChannel,
    onSelectLivery,
    onUnlockHdpeCash,
    onClaimWeeklyChallenge,
    onClose,
  } = props;

  const [tab, setTab] = useState<'wallet' | 'noc' | 'b2b' | 'wireless'>(initialTab);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [feedback, setFeedback] = useState<string>('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await apiFetch('/api/wallet');
        const json = res instanceof Response ? await res.json() : res;
        const w = (json as { wallet?: { coins?: number; diamonds?: number } })?.wallet;
        if (alive && w) {
          onWalletUpdated(Number(w.coins ?? coinsBalance), Number(w.diamonds ?? diamondsBalance));
        }
      } catch {
        /* abaikan saat offline */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const handlePurchasePerk = async (itemId: string) => {
    setBusyId(itemId);
    setFeedback('');
    try {
      const raw = await apiFetch('/api/games/juragan-isp/purchase-perk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId }),
      });
      const data = (raw instanceof Response ? await raw.json() : raw) as {
        ok?: boolean;
        error?: string;
        wallet?: { coins?: number; diamonds?: number };
      };
      if (!data?.ok) {
        setFeedback(data?.error || 'Transaksi gagal diproses.');
        setBusyId(null);
        return;
      }
      if (data.wallet) {
        const nextCoins = Number(data.wallet.coins ?? coinsBalance);
        const nextDiamonds = Number(data.wallet.diamonds ?? diamondsBalance);
        onWalletUpdated(nextCoins, nextDiamonds);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nalarplay:wallet-updated', {
              detail: { coins: nextCoins, diamonds: nextDiamonds },
            }),
          );
        }
      }
      onApplyPerk(itemId);
      setFeedback('Berhasil! Benefit langsung diterapkan ke perusahaan ISP.');
    } catch {
      setFeedback('Login akun NalarPlay untuk memakai Koin & Berlian.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConvertDiamonds = async (amountDiamonds = 10) => {
    if (diamondsBalance < amountDiamonds) {
      setFeedback(`Butuh minimal ${amountDiamonds} Berlian untuk dikonversi.`);
      return;
    }
    setConverting(true);
    setFeedback('');
    try {
      const raw = await apiFetch('/api/wallet/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ diamonds: amountDiamonds }),
      });
      const data = (raw instanceof Response ? await raw.json() : raw) as {
        ok?: boolean;
        error?: string;
        wallet?: { coins?: number; diamonds?: number };
      };
      if (!data?.ok) {
        setFeedback(data?.error || 'Konversi Berlian gagal.');
      } else if (data.wallet) {
        const c = Number(data.wallet.coins ?? coinsBalance);
        const d = Number(data.wallet.diamonds ?? diamondsBalance);
        onWalletUpdated(c, d);
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('nalarplay:wallet-updated', { detail: { coins: c, diamonds: d } }),
          );
        }
        setFeedback(`Konversi ${amountDiamonds} Berlian ke Koin berhasil!`);
      }
    } catch {
      setFeedback('Gagal menghubungi server konversi dompet.');
    } finally {
      setConverting(false);
    }
  };

  const curLicense = LICENSE_SPECS[expansion.licenseTier];
  const maxB2B = curLicense.maxB2BSlots + (expansion.vipNocPassDaysLeft > 0 ? 2 : 0);

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end bg-[#0B1E22]/60 backdrop-blur-[2px]">
      <div className="flex-1" onClick={onClose} aria-hidden="true" />
      <div className="mx-auto flex max-h-[82dvh] w-full max-w-[520px] flex-col rounded-t-3xl border-t-2 border-x-2 border-[#0B1E22] bg-white text-[#0B1E22] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b-2 border-[#0B1E22]/10 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-teal-600" />
            <div>
              <h2 className="text-sm font-black uppercase tracking-wide">
                Pusat Ekspansi & Dompet NalarPlay
              </h2>
              <div className="flex items-center gap-2 text-[11px] font-extrabold text-slate-600">
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <Coins size={12} /> {coinsBalance.toLocaleString('id-ID')} Koin
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-cyan-700">
                  <Diamond size={12} /> {diamondsBalance.toLocaleString('id-ID')} Berlian
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#0B1E22] bg-slate-100"
          >
            <X size={16} strokeWidth={2.75} />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-1 border-b border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-black">
          {(
            [
              ['wallet', 'Koin & Berlian'],
              ['noc', 'NOC & Izin'],
              ['b2b', 'B2B & Peering'],
              ['wireless', 'PtP & Misi'],
            ] as const
          ).map(([k, label]) => (
            <button
              type="button"
              key={k}
              onClick={() => setTab(k)}
              className={`rounded-xl py-2 transition-colors ${
                tab === k ? 'bg-[#0B1E22] text-white' : 'text-[#0B1E22]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {feedback && (
            <div className="rounded-xl border-2 border-[#0B1E22] bg-amber-100 px-3 py-2 text-xs font-black text-[#0B1E22]">
              {feedback}
            </div>
          )}

          {tab === 'wallet' && (
            <>
              {/* Bar Konversi Berlian -> Koin */}
              <div className="flex items-center justify-between gap-2 rounded-2xl border-2 border-[#0B1E22] bg-gradient-to-r from-cyan-50 to-amber-50 p-3">
                <div className="text-xs">
                  <div className="font-black text-[#0B1E22]">Konversi Cepat Berlian ➔ Koin</div>
                  <div className="font-semibold text-slate-600">
                    Tukar 10 Berlian menjadi 1.000 Koin NalarPlay.
                  </div>
                </div>
                <button
                  type="button"
                  disabled={converting || diamondsBalance < 10}
                  onClick={() => handleConvertDiamonds(10)}
                  className="flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#0B1E22] bg-cyan-300 px-3 py-2 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22] disabled:opacity-40"
                >
                  <RefreshCw size={13} className={converting ? 'animate-spin' : ''} />
                  10 💎 ➔ Koin
                </button>
              </div>

              {/* Pemilih Livery Armada 3D */}
              {expansion.unlockedLiveries.length > 1 && (
                <div className="rounded-2xl border-2 border-[#0B1E22] bg-slate-50 p-3">
                  <div className="text-xs font-black">Pilih Livery Kendaraan Teknisi 3D:</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(
                      [
                        ['default', 'Standar'],
                        ['cyber_mint', 'Cyber Mint'],
                        ['royal_gold', 'Royal Gold'],
                        ['crimson_turbo', 'Crimson Turbo'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        type="button"
                        key={id}
                        onClick={() => onSelectLivery(id)}
                        className={`rounded-lg border border-[#0B1E22] px-2.5 py-1 text-[11px] font-black ${
                          expansion.fleetLivery === id
                            ? 'bg-[#64F7B8] text-[#0B1E22]'
                            : 'bg-white text-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Daftar Item Koin & Berlian */}
              {NALARPLAY_ISP_PERKS.map((item) => {
                const isCoin = item.currency === 'coin';
                const canAfford = isCoin ? coinsBalance >= item.cost : diamondsBalance >= item.cost;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3 shadow-[0_2px_0_#0B1E22]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-black">{item.name}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black ${
                            isCoin ? 'bg-amber-100 text-amber-900' : 'bg-cyan-100 text-cyan-900'
                          }`}
                        >
                          {item.badge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-slate-600">
                        {item.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.id || !canAfford}
                      onClick={() => handlePurchasePerk(item.id)}
                      className={`flex shrink-0 items-center gap-1 rounded-xl border-2 border-[#0B1E22] px-3 py-2 text-xs font-black shadow-[0_2px_0_#0B1E22] disabled:opacity-40 ${
                        isCoin ? 'bg-amber-300 text-[#0B1E22]' : 'bg-cyan-300 text-[#0B1E22]'
                      }`}
                    >
                      {isCoin ? <Coins size={13} /> : <Diamond size={13} />}
                      {item.cost}
                    </button>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'noc' && (
            <>
              {/* Serangan DDoS Aktif */}
              {expansion.ddosAttack?.active && (
                <div className="space-y-2 rounded-2xl border-2 border-[#0B1E22] bg-rose-50 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-black text-rose-800">
                    <ShieldAlert size={16} />
                    <span>
                      SERANGAN DDoS ({expansion.ddosAttack.trafficGbps} Gbps ➔{' '}
                      {expansion.ddosAttack.targetIp})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onMitigateDdos('firewall')}
                      className="rounded-xl border-2 border-[#0B1E22] bg-white py-2 text-xs font-black"
                    >
                      Filter Firewall MikroTik
                    </button>
                    <button
                      type="button"
                      onClick={() => onMitigateDdos('blackhole')}
                      className="rounded-xl border-2 border-[#0B1E22] bg-rose-600 py-2 text-xs font-black text-white"
                    >
                      Aktifkan BGP Blackhole
                    </button>
                  </div>
                </div>
              )}

              {/* Progresi Legalitas Perusahaan */}
              <div className="space-y-2 rounded-2xl border-2 border-[#0B1E22] bg-slate-50 p-3">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="flex items-center gap-1.5">
                    <Award size={15} className="text-teal-700" /> Legalitas: {curLicense.label}
                  </span>
                  <span className="text-teal-700">Max {curLicense.maxUpstreamMbps}M</span>
                </div>
                <p className="text-xs font-semibold text-slate-600">{curLicense.description}</p>
                {expansion.licenseTier !== 'jartaplok_nasional' && (() => {
                  const nextTier: IspLicenseTier =
                    expansion.licenseTier === 'reseller_kemitraan'
                      ? 'isp_lokal'
                      : 'jartaplok_nasional';
                  const nextSpec = LICENSE_SPECS[nextTier];
                  const eligible =
                    cash >= nextSpec.upgradeCost && reputation >= nextSpec.minReputation;
                  return (
                    <button
                      type="button"
                      disabled={!eligible}
                      onClick={() => onUpgradeLicense(nextTier)}
                      className="w-full rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] py-2.5 text-xs font-black text-[#0B1E22] shadow-[0_2px_0_#0B1E22] disabled:opacity-40"
                    >
                      Naik Kelas ke {nextSpec.label} ({rupiah(nextSpec.upgradeCost)} • Min Rep{' '}
                      {nextSpec.minReputation}%)
                    </button>
                  );
                })()}
              </div>

              {/* Jalur Bawah Tanah HDPE Ducting */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-black">
                    Izin Galian Ducting HDPE {expansion.hdpePermitUnlocked ? '✓' : ''}
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    Jalur kabel bawah tanah kebal cuaca badai & benang layangan.
                  </div>
                </div>
                {!expansion.hdpePermitUnlocked && (
                  <button
                    type="button"
                    disabled={cash < HDPE_DUCT_COST}
                    onClick={onUnlockHdpeCash}
                    className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-amber-300 px-3 py-2 text-xs font-black disabled:opacity-40"
                  >
                    {rupiah(HDPE_DUCT_COST)}
                  </button>
                )}
              </div>

              {/* Local Caching Server (GGC & Steam Cache) */}
              <div className="space-y-2 rounded-2xl border-2 border-[#0B1E22] bg-white p-3">
                <div className="flex items-center gap-1.5 text-xs font-black">
                  <Server size={15} className="text-sky-700" />
                  <span>Local Caching Server NOC (Hemat Bandwidth Jam Sibuk)</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={expansion.hasGoogleGlobalCache || cash < GGC_CACHE_COST}
                    onClick={() => onBuyCacheServer('ggc')}
                    className="rounded-xl border-2 border-[#0B1E22] bg-sky-100 p-2.5 text-left text-xs font-black disabled:opacity-50"
                  >
                    <div>Google Global Cache</div>
                    <div className="mt-0.5 text-[10px] font-bold text-slate-600">
                      {expansion.hasGoogleGlobalCache ? 'Terpasang (-25% Beban)' : rupiah(GGC_CACHE_COST)}
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={expansion.hasSteamCache || cash < STEAM_CACHE_COST}
                    onClick={() => onBuyCacheServer('steam')}
                    className="rounded-xl border-2 border-[#0B1E22] bg-emerald-100 p-2.5 text-left text-xs font-black disabled:opacity-50"
                  >
                    <div>Steam & Game Cache</div>
                    <div className="mt-0.5 text-[10px] font-bold text-slate-600">
                      {expansion.hasSteamCache ? 'Terpasang (-12% Beban)' : rupiah(STEAM_CACHE_COST)}
                    </div>
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'b2b' && (
            <>
              <div className="rounded-2xl border-2 border-[#0B1E22] bg-purple-50 p-3 text-xs">
                <div className="flex items-center justify-between font-black">
                  <span>
                    Kontrak SLA B2B Aktif ({expansion.b2bContracts.length}/{maxB2B} Slot)
                  </span>
                  <span className="text-purple-800">Uptime 30H: {expansion.uptime30Days}%</span>
                </div>
                <p className="mt-1 font-semibold text-slate-600">
                  Jaga jaringan tetap sehat agar terhindar dari penalti SLA 35% saat tagihan mingguan.
                </p>
              </div>

              {AVAILABLE_B2B_CONTRACTS.map((contract) => {
                const signed = expansion.b2bContracts.some((c) => c.id === contract.id);
                return (
                  <div
                    key={contract.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-black">{contract.clientName}</div>
                      <div className="text-xs font-bold text-slate-600">
                        {contract.bandwidthMbps} Mbps • SLA {contract.requiredUptimePct}% •{' '}
                        <span className="text-emerald-700">+{rupiah(contract.weeklyPayout)}/mgg</span>
                      </div>
                    </div>
                    {signed ? (
                      <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-black text-emerald-800">
                        Kontrak Aktif
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={expansion.b2bContracts.length >= maxB2B}
                        onClick={() => onSignB2BContract(contract)}
                        className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] px-3 py-2 text-xs font-black disabled:opacity-40"
                      >
                        Teken SLA
                      </button>
                    )}
                  </div>
                );
              })}

              {/* Bursa Peering & Backup Transit */}
              <div className="pt-1 text-xs font-black uppercase text-slate-600">
                Bursa Peering & Jalur Backup Antar-ISP
              </div>
              {expansion.peeringPartners.map((peer: PeeringPartner) => (
                <div
                  key={peer.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-black">
                      <Handshake size={15} className="text-teal-700" />
                      <span>{peer.partnerIspName}</span>
                    </div>
                    <div className="text-xs font-semibold text-slate-600">
                      Backup otomatis {peer.backupCapacityMbps} Mbps saat Backbone Cut ({rupiah(peer.weeklyFee)}/mgg)
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTogglePeering(peer.id)}
                    className={`shrink-0 rounded-xl border-2 border-[#0B1E22] px-3 py-2 text-xs font-black ${
                      peer.active ? 'bg-emerald-200 text-emerald-950' : 'bg-slate-100 text-[#0B1E22]'
                    }`}
                  >
                    {peer.active ? 'Terhubung ✓' : 'Sewa Peering'}
                  </button>
                </div>
              ))}
            </>
          )}

          {tab === 'wireless' && (
            <>
              {/* Weekly Scenario Challenge */}
              <div className="space-y-2 rounded-2xl border-2 border-[#0B1E22] bg-amber-50 p-3">
                <div className="flex items-center justify-between text-xs font-black">
                  <span className="flex items-center gap-1.5">
                    <Trophy size={15} className="text-amber-600" /> {expansion.weeklyChallenge.title}
                  </span>
                  <span className="rounded bg-amber-300 px-2 py-0.5 text-[10px]">
                    +{expansion.weeklyChallenge.rewardCoins} Koin
                  </span>
                </div>
                <p className="text-xs font-semibold text-slate-700">
                  {expansion.weeklyChallenge.description} (Progres: {activeOnlineCount}/
                  {expansion.weeklyChallenge.targetOnlineCount} Online • Rata-rata Redaman:{' '}
                  {avgAttenuationDbm.toFixed(1)} dBm)
                </p>
                {expansion.weeklyChallenge.completed ? (
                  <div className="text-xs font-black text-emerald-700">
                    Hadiah Tantangan Mingguan Sudah Diklaim ✓
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={activeOnlineCount < expansion.weeklyChallenge.targetOnlineCount}
                    onClick={onClaimWeeklyChallenge}
                    className="w-full rounded-xl border-2 border-[#0B1E22] bg-[#FF9F1C] py-2 text-xs font-black text-[#0B1E22] disabled:opacity-40"
                  >
                    Klaim Hadiah {expansion.weeklyChallenge.rewardCoins} Koin NalarPlay
                  </button>
                )}
              </div>

              {/* Jembatan Wireless PtP / PtMP */}
              <div className="flex items-center justify-between pt-1 text-xs font-black uppercase text-slate-600">
                <span className="flex items-center gap-1">
                  <Radio size={14} /> Jembatan Radio Wireless PtP
                </span>
                <span className="inline-flex items-center gap-1 text-teal-700">
                  <Globe size={13} /> Harga Material {Math.round(expansion.marketPriceMultiplier * 100)}%
                </span>
              </div>

              {[
                {
                  id: 'ptp-bukit-1',
                  name: 'Link Radio Bukit Pecatu (5 GHz)',
                  frequency: '5GHz' as const,
                  channel: 149,
                  hasLineOfSight: true,
                  interferencePct: 18,
                  capacityMbps: 120,
                  weeklyRevenue: 650000,
                  x: -24,
                  z: 18,
                },
                {
                  id: 'ptp-tanjung-2',
                  name: 'Link Radio Tanjung Benoa (60 GHz)',
                  frequency: '60GHz' as const,
                  channel: 2,
                  hasLineOfSight: true,
                  interferencePct: 12,
                  capacityMbps: 450,
                  weeklyRevenue: 1350000,
                  x: 24,
                  z: 18,
                },
              ].map((template) => {
                const activeLink = expansion.wirelessLinks.find((w) => w.id === template.id);
                const buildCost = template.frequency === '60GHz' ? 1250000 : 750000;
                return (
                  <div
                    key={template.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#0B1E22] bg-white p-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-black">
                        <Wifi size={14} className="text-sky-600" />
                        <span>{template.name}</span>
                      </div>
                      <div className="text-xs font-semibold text-slate-600">
                        {activeLink
                          ? `Aktif Ch.${activeLink.channel} • Interferensi ${activeLink.interferencePct}% • +${rupiah(activeLink.weeklyRevenue)}/mgg`
                          : `Kapasitas ${template.capacityMbps} Mbps • +${rupiah(template.weeklyRevenue)}/mgg`}
                      </div>
                    </div>
                    {activeLink ? (
                      <button
                        type="button"
                        onClick={() => onTuneWirelessChannel(activeLink.id)}
                        className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-sky-200 px-3 py-2 text-xs font-black"
                      >
                        Geser Channel
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={cash < buildCost}
                        onClick={() => onDeployWirelessLink(template)}
                        className="shrink-0 rounded-xl border-2 border-[#0B1E22] bg-[#64F7B8] px-3 py-2 text-xs font-black disabled:opacity-40"
                      >
                        {rupiah(buildCost)}
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
