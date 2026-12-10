'use client';

import { useState } from 'react';
import { ArrowLeft, Car, Rocket } from 'lucide-react';
import { sfx } from '@/lib/soundEffects';
import type { CityId } from '@/types/ojol-game';
import { CITY_OPTIONS } from './constants';

export function BootLoadingScreen({ progress }: { progress: number }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#061417] p-6 text-center">
      <div className="relative flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-[#64F7B8] to-[#1E8E7E] text-[#07191C] shadow-2xl shadow-[#64F7B8]/25">
        <Car className="h-10 w-10 animate-bounce" />
        <span className="absolute -top-1 -right-1 flex h-4 w-4">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#64F7B8] opacity-75" />
          <span className="relative inline-flex h-4 w-4 rounded-full bg-[#64F7B8]" />
        </span>
      </div>

      <h1 className="mt-5 text-xl font-black tracking-tight text-white">Juragan Ojol & Rental</h1>
      <p className="mt-1 text-xs font-medium text-[#64F7B8]">
        {progress < 40
          ? 'Menyiapkan peta satelit kota...'
          : progress < 80
          ? 'Menghubungkan server dispatch...'
          : 'Memuat data perusahaan...'}
      </p>

      <div className="mt-5 h-2 w-56 overflow-hidden rounded-full bg-[#0D2E35] ring-1 ring-[#164A52]">
        <div
          className="h-full rounded-full bg-[#64F7B8] transition-all duration-150"
          style={{ width: `${progress}%` }}
        />
      </div>
      <span className="mt-2 text-[11px] font-bold text-zinc-400">{progress}%</span>
    </div>
  );
}

interface CompanySetupProps {
  onExit: () => void;
  onComplete: (ptName: string, companyName: string, cityId: CityId) => Promise<void>;
}

export function CompanySetupScreen({ onExit, onComplete }: CompanySetupProps) {
  const [ptInput, setPtInput] = useState('PT Nalar Trans Nusantara');
  const [appInput, setAppInput] = useState('NalarRide');
  const [cityInput, setCityInput] = useState<CityId>('bali');

  return (
    <div className="flex min-h-dvh flex-col justify-between bg-[#061417] p-5 text-zinc-100">
      <div>
        <button
          onClick={() => {
            sfx.playTap();
            onExit();
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B2327] px-3 py-2 text-xs font-bold text-zinc-300 ring-1 ring-[#164A52]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Portal</span>
        </button>

        <div className="mt-5">
          <span className="rounded-full bg-[#64F7B8]/15 px-3 py-1 text-[11px] font-extrabold text-[#64F7B8]">
            Akta Pendirian Startup
          </span>
          <h1 className="mt-2.5 text-2xl font-black leading-tight text-white">
            Dirikan Perusahaan Transportasimu
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            Mulai dari <strong className="text-amber-300">Rating 0,0 ★</strong>, modal awal{' '}
            <strong className="text-[#64F7B8]">Rp5.000.000</strong>, dan kapasitas posko{' '}
            <strong className="text-white">15 mitra pengemudi</strong>. Bangun kepuasan pelanggan & mitra agar aplikasimu melesat!
          </p>
        </div>

        <div className="mt-5 space-y-4 rounded-3xl border border-[#164A52] bg-[#0B2327] p-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300">Nama Badan Usaha (PT / CV)</label>
            <input
              type="text"
              value={ptInput}
              onChange={(e) => setPtInput(e.target.value)}
              placeholder="Contoh: PT Nalar Trans Nusantara"
              className="mt-1.5 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#64F7B8] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300">Nama Aplikasi Layanan</label>
            <input
              type="text"
              value={appInput}
              onChange={(e) => setAppInput(e.target.value)}
              placeholder="Contoh: NalarRide"
              className="mt-1.5 w-full rounded-xl border border-[#164A52] bg-[#07191C] px-3.5 py-2.5 text-sm font-semibold text-white focus:border-[#64F7B8] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300">Kota Kantor Pusat (Peta GPS Nyata)</label>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {CITY_OPTIONS.map((c) => {
                const selected = cityInput === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      sfx.playTap();
                      setCityInput(c.id);
                    }}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      selected
                        ? 'border-[#64F7B8] bg-[#64F7B8]/15 text-white'
                        : 'border-[#164A52] bg-[#07191C] text-zinc-400'
                    }`}
                  >
                    <p className="text-xs font-extrabold">{c.region}</p>
                    <p className="mt-0.5 truncate text-[10px] opacity-80">{c.label}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <button
        onClick={() =>
          onComplete(
            ptInput.trim() || 'PT Nalar Trans Nusantara',
            appInput.trim() || 'NalarRide',
            cityInput
          )
        }
        className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#64F7B8] py-3.5 text-sm font-black text-[#07191C] shadow-lg shadow-[#64F7B8]/20 transition active:scale-[0.98]"
      >
        <Rocket className="h-4 w-4" />
        <span>Resmikan PT & Mulai Operasi</span>
      </button>
    </div>
  );
}
