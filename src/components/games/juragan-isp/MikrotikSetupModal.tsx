import { playMikrotikApply } from '@/lib/juraganSfx';
'use client';

import { useEffect, useRef, useState } from 'react';
import { Copy, Router, Terminal, Wifi, X } from 'lucide-react';
import type { MikrotikConfigTask } from './types';
import { SUBSCRIPTION_PLANS } from './constants';

export interface MikrotikSetupModalProps {
  task: MikrotikConfigTask;
  companyDomain: string;
  onComplete: (completedTask: MikrotikConfigTask) => void;
  onClose: () => void;
}

type Mode = MikrotikConfigTask['routerMode'];
type Channel = MikrotikConfigTask['wifiChannel'];

const CHANNELS: Channel[] = [1, 6, 11];
const INPUT =
  'mt-1 w-full rounded-lg border border-[#64F7B8]/30 bg-black/40 px-3 py-2 text-base text-white outline-none focus:border-[#64F7B8]';
const CARD = 'space-y-2 rounded-xl border border-[#64F7B8]/20 bg-[#0a1f22] p-3';

function planName(planId: string) {
  const plans = SUBSCRIPTION_PLANS as unknown as Record<string, { id?: string; name?: string }>;
  const found = Object.entries(plans).find(([key, p]) => key === planId || p.id === planId);
  return found?.[1].name ?? planId;
}

export function MikrotikSetupModal({ task, companyDomain, onComplete, onClose }: MikrotikSetupModalProps) {
  const modes: Mode[] = task.isSecondRouter ? ['ap_bridge', 'mesh_repeater'] : ['pppoe_router'];
  const [user, setUser] = useState(task.pppoeUser);
  const [pass, setPass] = useState(task.pppoePass);
  const [limit, setLimit] = useState(task.queueLimitMbps ? String(task.queueLimitMbps) : '');
  const [mode, setMode] = useState<Mode>(task.routerMode);
  const [channel, setChannel] = useState<Channel>(task.wifiChannel);
  const [ssid, setSsid] = useState(task.ssidName);
  const [errors, setErrors] = useState<string[]>([]);
  const [pings, setPings] = useState<number[]>([]);
  const [shown, setShown] = useState(0);
  const completeRef = useRef(onComplete);
  const resultRef = useRef<MikrotikConfigTask | null>(null);
  const running = pings.length > 0;

  useEffect(() => {
    completeRef.current = onComplete;
  });

  useEffect(() => {
    if (pings.length === 0) return;
    const finished = shown >= pings.length;
    const id = setTimeout(
      () => {
        if (!finished) setShown(shown + 1);
        else if (resultRef.current) {
          const result = resultRef.current;
          resultRef.current = null;
          completeRef.current(result);
        }
      },
      finished ? 900 : 500,
    );
    return () => clearTimeout(id);
  }, [pings, shown]);

  const copyTicket = () => {
    setUser(task.expectedPppoeUser);
    setPass(task.expectedPppoePass);
  };

  const apply = () => {
    const log: string[] = [];
    if (!user || !pass) {
      log.push('pppoe,error pppoe-out1: user atau password belum diisi');
    } else if (user !== task.expectedPppoeUser || pass !== task.expectedPppoePass) {
      log.push('pppoe,info pppoe-out1: terminating... - authentication failed');
    }
    if (Number(limit) !== task.expectedLimitMbps) {
      log.push(`queue,error max-limit=${limit || 0}M tidak sesuai paket (${task.expectedLimitMbps}M)`);
    }
    if (!modes.includes(mode)) {
      log.push(
        task.isSecondRouter
          ? 'dhcp,warning double NAT: router kedua harus ap_bridge atau mesh_repeater'
          : 'route,error no route to internet: router utama harus pppoe_router',
      );
    }
    if (task.isSecondRouter && channel === task.existingMainChannel) {
      log.push(`wireless,warning co-channel interference di channel ${channel}`);
    }
    if (!ssid.trim()) log.push('wireless,error SSID tidak boleh kosong');

    setErrors(log);
    if (log.length > 0) return;

    resultRef.current = {
      ...task,
      pppoeUser: user,
      pppoePass: pass,
      queueLimitMbps: Number(limit),
      routerMode: mode,
      wifiChannel: channel,
      ssidName: ssid.trim(),
    };
    setShown(0);
    setPings(Array.from({ length: 4 }, () => 9 + Math.floor(Math.random() * 6)));
  };

  const choice = (active: boolean) =>
    `flex-1 rounded-lg border px-2 py-2 text-sm font-semibold ${active ? 'border-[#64F7B8] bg-[#64F7B8] text-[#051214]' : 'border-[#64F7B8]/30'}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Setup MikroTik"
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-[#64F7B8]/30 bg-[#051214] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-slate-100 sm:rounded-3xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-bold text-[#64F7B8]">
            <Router size={20} /> Mini Winbox · {companyDomain}
          </h2>
          <button type="button" onClick={onClose} aria-label="Tutup" className="p-2">
            <X size={20} />
          </button>
        </div>

        <div className="mb-3 rounded-xl border border-dashed border-[#64F7B8]/60 p-3 text-sm">
          <p className="font-bold">Tiket: {task.customerName}</p>
          <p>User: <span className="font-mono">{task.expectedPppoeUser}</span></p>
          <p>Password: <span className="font-mono">{task.expectedPppoePass}</span></p>
          <p>Paket: {planName(task.planId)} ({task.expectedLimitMbps} Mbps)</p>
          {task.isSecondRouter && (
            <p className="text-amber-300">Router kedua. Channel router utama: {task.existingMainChannel}</p>
          )}
        </div>

        <fieldset disabled={running} className="space-y-3">
          <div className={CARD}>
            <p className="text-sm font-bold text-[#64F7B8]">PPPoE Client</p>
            <label className="block text-xs">
              Username
              <input className={INPUT} value={user} onChange={(e) => setUser(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            </label>
            <label className="block text-xs">
              Password
              <input className={INPUT} value={pass} onChange={(e) => setPass(e.target.value)} autoCapitalize="none" autoCorrect="off" />
            </label>
            <button type="button" onClick={copyTicket} className="flex items-center gap-2 text-sm text-[#64F7B8]">
              <Copy size={16} /> Salin dari Tiket
            </button>
          </div>

          <div className={CARD}>
            <label className="block text-sm font-bold text-[#64F7B8]">
              Simple Queue Max-Limit (Mbps)
              <input className={INPUT} type="number" inputMode="numeric" min={1} value={limit} onChange={(e) => setLimit(e.target.value)} />
            </label>
          </div>

          <div className={CARD}>
            <p className="text-sm font-bold text-[#64F7B8]">Router Mode</p>
            <div className="flex gap-2">
              {(['pppoe_router', 'ap_bridge', 'mesh_repeater'] as Mode[]).map((m) => (
                <button type="button" key={m} onClick={() => setMode(m)} aria-pressed={mode === m} className={choice(mode === m)}>
                  {m.replace('_', ' ')}
                </button>
              ))}
            </div>
            <p className="flex items-center gap-2 text-sm font-bold text-[#64F7B8]">
              <Wifi size={16} /> Channel Wi-Fi
            </p>
            <div className="flex gap-2">
              {CHANNELS.map((c) => (
                <button type="button" key={c} onClick={() => setChannel(c)} aria-pressed={channel === c} className={choice(channel === c)}>
                  {c}
                </button>
              ))}
            </div>
            <label className="block text-xs">
              SSID
              <input className={INPUT} value={ssid} onChange={(e) => setSsid(e.target.value)} />
            </label>
          </div>

          <button
            type="button"
            onClick={apply}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#64F7B8] py-3 font-bold text-[#051214] active:scale-95 disabled:opacity-40"
          >
            <Terminal size={18} /> Apply & Ping Test
          </button>
        </fieldset>

        {(errors.length > 0 || running) && (
          <div role="log" className="mt-3 rounded-lg bg-black p-3 font-mono text-xs">
            {errors.map((line) => (
              <p key={line} className="text-red-400">{line}</p>
            ))}
            {running && (
              <>
                <p className="text-slate-400">[admin@{companyDomain}] &gt; ping 8.8.8.8</p>
                {pings.slice(0, shown).map((ms, i) => (
                  <p key={i} className="text-[#64F7B8]">seq={i} host=8.8.8.8 ttl=117 time={ms}ms</p>
                ))}
                {shown >= pings.length && <p>sent=4 received=4 packet-loss=0%</p>}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
