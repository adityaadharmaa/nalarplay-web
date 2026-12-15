'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Coins, Diamond, Maximize2, Minimize2, RotateCw } from 'lucide-react';
import { apiFetch } from '@/lib/apiClient';
import type { GameItem, GameSave, Profile } from '@/types/portal';

interface ExternalGamePlayerProps {
  game: GameItem;
  profile: Profile | null;
  portalCoins: number;
  portalDiamonds: number;
  initialSaveData: Record<string, unknown> | null;
  onExit: () => void;
  onSaveProgress: (saveData: Record<string, unknown>, highScore?: number) => Promise<void>;
  onSpendPortalCoins: (amount: number, reason: string, gameSlug?: string) => Promise<number>;
  onCoinsChanged?: (nextCoins: number) => void;
  loadGameSave?: (slug: string) => Promise<GameSave | null>;
}

export default function ExternalGamePlayer({
  game,
  profile,
  portalCoins,
  portalDiamonds,
  initialSaveData,
  onExit,
  onSaveProgress,
  onSpendPortalCoins,
  onCoinsChanged,
  loadGameSave,
}: ExternalGamePlayerProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [liveCoins, setLiveCoins] = useState(portalCoins);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);

  useEffect(() => {
    setLiveCoins(portalCoins);
  }, [portalCoins]);

  useEffect(() => {
    const handleBridgeMessage = async (event: MessageEvent) => {
      const iframeWin = iframeRef.current?.contentWindow;
      if (!iframeWin || event.source !== iframeWin) return;

      const msg = event.data as {
        source?: string;
        requestId?: string;
        action?: string;
        payload?: Record<string, unknown>;
      };

      if (!msg || msg.source !== 'NALARPLAY_GAME_SDK' || !msg.requestId || !msg.action) return;

      const reply = (data: unknown, error?: string) => {
        iframeWin.postMessage(
          {
            source: 'NALARPLAY_PORTAL_HOST',
            requestId: msg.requestId,
            action: msg.action,
            data,
            error: error || null,
          },
          '*'
        );
      };

      try {
        if (msg.action === 'INIT') {
          let latestSave = initialSaveData;
          if (loadGameSave) {
            const fresh = await loadGameSave(game.slug);
            if (fresh?.save_data) latestSave = fresh.save_data;
          }
          reply({
            userId: profile?.id || 'guest',
            username: profile?.username || 'Juragan NalarPlay',
            isVip: Boolean(profile?.is_vip),
            coins: liveCoins,
            diamonds: portalDiamonds,
            saveData: latestSave,
          });
          return;
        }

        if (msg.action === 'SAVE_PROGRESS') {
          const saveData = (msg.payload?.saveData as Record<string, unknown>) || {};
          const highScore = Number(msg.payload?.highScore || 0);
          await onSaveProgress(saveData, highScore);
          reply({ success: true });
          return;
        }

        if (msg.action === 'SPEND_COINS') {
          const amount = Math.max(1, Math.floor(Number(msg.payload?.amount || 0)));
          const reason = String(msg.payload?.reason || `Item ${game.title}`);
          const nextBalance = await onSpendPortalCoins(amount, reason, game.slug);
          setLiveCoins(nextBalance);
          onCoinsChanged?.(nextBalance);
          reply({ success: true, coins: nextBalance });
          return;
        }

        if (msg.action === 'ADD_COINS') {
          const amount = Math.min(25000, Math.max(1, Math.floor(Number(msg.payload?.amount || 0))));
          const res = await apiFetch<{
            ok?: boolean;
            wallet?: { coins?: number };
          }>('/api/games/reward', {
            method: 'POST',
            body: JSON.stringify({
              gameSlug: game.slug,
              coins: amount,
              score: Number(msg.payload?.score || 0),
              durationSec: Number(msg.payload?.durationSec || 0),
            }),
          });
          const nextBalance =
            typeof res?.wallet?.coins === 'number' ? res.wallet.coins : liveCoins + amount;
          setLiveCoins(nextBalance);
          onCoinsChanged?.(nextBalance);
          if (typeof window !== 'undefined' && res?.wallet) {
            window.dispatchEvent(
              new CustomEvent('nalarplay:wallet-updated', { detail: res.wallet })
            );
          }
          reply({ success: true, coins: nextBalance });
          return;
        }

        if (msg.action === 'NOTIFY') {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('nalarplay:push-notification', {
                detail: {
                  title: String(msg.payload?.title || game.title),
                  body: String(msg.payload?.body || ''),
                  category: 'game',
                },
              })
            );
          }
          reply({ success: true });
          return;
        }

        if (msg.action === 'EXIT_GAME') {
          reply({ success: true });
          onExit();
          return;
        }

        reply(null, `Action tidak dikenal: ${msg.action}`);
      } catch (err) {
        reply(null, err instanceof Error ? err.message : 'Gagal memproses permintaan SDK.');
      }
    };

    window.addEventListener('message', handleBridgeMessage);
    return () => window.removeEventListener('message', handleBridgeMessage);
  }, [
    game.slug,
    game.title,
    initialSaveData,
    liveCoins,
    loadGameSave,
    onCoinsChanged,
    onExit,
    onSaveProgress,
    onSpendPortalCoins,
    portalDiamonds,
    profile,
  ]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Abaikan jika browser membatasi fullscreen API
    }
  };

  if (!game.build_url) return null;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#041012] text-white"
    >
      {/* Compact Top HUD */}
      <header className="flex items-center justify-between border-b border-[#16464F] bg-[#06181B]/95 px-3 py-2 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1 rounded-xl border border-[#1E5964] bg-[#0B2A30] px-2.5 py-1.5 text-xs font-extrabold text-[#64F7B8] transition hover:bg-[#113A42]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Portal</span>
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-black text-white">{game.title}</h1>
            <p className="truncate text-[10px] text-zinc-400">
              {game.engine_type || 'WebGL / HTML5'} • v{game.version || '1.0.0'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex items-center gap-1 rounded-xl border border-[#1B525C] bg-[#081F23] px-2.5 py-1 text-[11px] font-black text-amber-300">
            <Coins className="h-3.5 w-3.5" />
            <span>{liveCoins.toLocaleString('id-ID')}</span>
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-[#1B525C] bg-[#081F23] px-2 py-1 text-[11px] font-black text-cyan-300">
            <Diamond className="h-3 w-3" />
            <span>{portalDiamonds}</span>
          </div>
          <button
            type="button"
            onClick={() => setIframeKey((k) => k + 1)}
            className="rounded-xl border border-[#1B525C] bg-[#081F23] p-1.5 text-zinc-300 hover:text-white"
            title="Muat ulang game"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="rounded-xl border border-[#1B525C] bg-[#081F23] p-1.5 text-zinc-300 hover:text-white"
            title="Layar penuh"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Sandboxed WebGL / 3D / HTML5 Viewport */}
      <div className="relative flex-1 bg-black">
        <iframe
          key={iframeKey}
          ref={iframeRef}
          src={game.build_url}
          title={game.title}
          sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-popups"
          allow="autoplay; fullscreen; gamepad; accelerometer; gyroscope"
          className="h-full w-full border-0"
        />
      </div>
    </div>
  );
}
