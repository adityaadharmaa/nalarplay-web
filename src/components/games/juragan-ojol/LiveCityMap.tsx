'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CityId } from '@/types/ojol-game';

interface LiveCityMapProps {
  cityId: CityId;
  officeLevel: number;
  zoneName: string;
  motorDrivers: number;
  carDrivers: number;
  completedOrders: number;
  minuteOfDay: number;
  hasActiveOrder: boolean;
}

const CITY_DATA: Record<
  CityId,
  {
    center: [number, number];
    routes: [number, number][][];
  }
> = {
  bali: {
    center: [-8.7907, 115.1628],
    routes: [
      [
        [-8.7907, 115.1628],
        [-8.7852, 115.1665],
        [-8.7795, 115.1704],
        [-8.7738, 115.1742],
      ],
      [
        [-8.7955, 115.1588],
        [-8.7998, 115.1632],
        [-8.8045, 115.1680],
        [-8.8092, 115.1725],
      ],
      [
        [-8.7820, 115.1610],
        [-8.7745, 115.1655],
        [-8.7662, 115.1715],
        [-8.7580, 115.1768],
      ],
      [
        [-8.7912, 115.1695],
        [-8.7860, 115.1755],
        [-8.7815, 115.1820],
        [-8.7765, 115.1885],
      ],
    ],
  },
  jakarta: {
    center: [-6.2297, 106.8295],
    routes: [
      [
        [-6.2297, 106.8295],
        [-6.2240, 106.8235],
        [-6.2185, 106.8185],
        [-6.2125, 106.8130],
      ],
      [
        [-6.2350, 106.8325],
        [-6.2410, 106.8260],
        [-6.2465, 106.8190],
        [-6.2520, 106.8120],
      ],
      [
        [-6.2220, 106.8360],
        [-6.2160, 106.8410],
        [-6.2100, 106.8460],
        [-6.2045, 106.8510],
      ],
      [
        [-6.2385, 106.8240],
        [-6.2440, 106.8295],
        [-6.2505, 106.8350],
        [-6.2565, 106.8405],
      ],
    ],
  },
  bandung: {
    center: [-6.9175, 107.6191],
    routes: [
      [
        [-6.9175, 107.6191],
        [-6.9102, 107.6188],
        [-6.9024, 107.6185],
        [-6.8935, 107.6180],
      ],
      [
        [-6.9210, 107.6120],
        [-6.9255, 107.6065],
        [-6.9300, 107.6015],
        [-6.9350, 107.5965],
      ],
      [
        [-6.9145, 107.6245],
        [-6.9110, 107.6305],
        [-6.9075, 107.6365],
        [-6.9040, 107.6425],
      ],
      [
        [-6.9225, 107.6210],
        [-6.9280, 107.6245],
        [-6.9335, 107.6280],
        [-6.9390, 107.6315],
      ],
    ],
  },
  surabaya: {
    center: [-7.2575, 112.7521],
    routes: [
      [
        [-7.2575, 112.7521],
        [-7.2640, 112.7495],
        [-7.2710, 112.7465],
        [-7.2785, 112.7435],
      ],
      [
        [-7.2520, 112.7555],
        [-7.2465, 112.7590],
        [-7.2410, 112.7625],
        [-7.2355, 112.7660],
      ],
      [
        [-7.2610, 112.7450],
        [-7.2655, 112.7390],
        [-7.2700, 112.7330],
        [-7.2745, 112.7270],
      ],
      [
        [-7.2595, 112.7595],
        [-7.2650, 112.7650],
        [-7.2705, 112.7705],
        [-7.2760, 112.7760],
      ],
    ],
  },
};

function createVehicleMarker(type: 'motor' | 'car', isDelivering: boolean): L.DivIcon {
  const bg = type === 'car' ? '#2563EB' : '#059669';
  const ring = isDelivering ? '#93C5FD' : '#FFFFFF';
  const svg =
    type === 'car'
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>`;

  return L.divIcon({
    className: '',
    html: `<div style="width:24px;height:24px;border-radius:9999px;background:${bg};border:2.5px solid ${ring};display:flex;align-items:center;justify-content:center;box-shadow:0 3px 8px rgba(0,0,0,0.45);">${svg}</div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

export default function LiveCityMap({
  cityId,
  officeLevel,
  zoneName,
  motorDrivers,
  carDrivers,
  completedOrders,
  minuteOfDay,
  hasActiveOrder,
}: LiveCityMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const cityCfg = CITY_DATA[cityId] ?? CITY_DATA.bali;
  const zoomLevel = officeLevel === 1 ? 14 : officeLevel === 2 ? 13 : officeLevel === 3 ? 12 : 11;
  const totalDrivers = motorDrivers + carDrivers;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: cityCfg.center,
      zoom: zoomLevel,
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.setView(cityCfg.center, zoomLevel, { animate: true });
  }, [cityCfg.center, zoomLevel]);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Marker Kantor Pusat (HQ)
    const hqIcon = L.divIcon({
      className: '',
      html: `<div style="background:#07191C;color:#64F7B8;border:2px solid #64F7B8;padding:2px 6px;border-radius:6px;font-size:10px;font-weight:900;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.45);">HQ</div>`,
      iconSize: [32, 20],
      iconAnchor: [16, 10],
    });
    L.marker(cityCfg.center, { icon: hqIcon }).addTo(group);

    // Susun daftar unit tervisualisasi berdasarkan proporsi Motor vs Mobil
    const fleetIcons: ('motor' | 'car')[] = [];
    const maxVisible = Math.min(totalDrivers, 8);
    if (totalDrivers > 0) {
      const carShare = Math.min(carDrivers, Math.round((carDrivers / totalDrivers) * maxVisible));
      const motorShare = Math.max(0, maxVisible - carShare);
      for (let i = 0; i < carShare; i++) fleetIcons.push('car');
      for (let i = 0; i < motorShare; i++) fleetIcons.push('motor');
    }

    const activeDeliveryCount = hasActiveOrder ? Math.min(fleetIcons.length, 3) : 0;

    fleetIcons.forEach((vType, idx) => {
      const route = cityCfg.routes[idx % cityCfg.routes.length];
      const segCount = route.length - 1;
      const cycle = ((minuteOfDay / 10 + idx * 1.3) % (segCount * 2));
      const normalized = cycle <= segCount ? cycle : segCount * 2 - cycle;
      const segIdx = Math.min(segCount - 1, Math.floor(normalized));
      const frac = normalized - segIdx;

      const p1 = route[segIdx];
      const p2 = route[segIdx + 1];
      const lat = p1[0] + (p2[0] - p1[0]) * frac;
      const lng = p1[1] + (p2[1] - p1[1]) * frac;

      const isDelivering = idx < activeDeliveryCount;

      if (isDelivering) {
        const destination = route[route.length - 1];
        const remainingPath: [number, number][] = [[lat, lng], ...route.slice(segIdx + 1)];

        // Outer halo garis rute agar kontras di atas jalan peta
        L.polyline(remainingPath, {
          color: '#FFFFFF',
          weight: 6,
          opacity: 0.85,
        }).addTo(group);

        // Garis rute utama berwarna biru (#2563EB)
        L.polyline(remainingPath, {
          color: '#2563EB',
          weight: 4,
          opacity: 0.95,
        }).addTo(group);

        // Pin Tujuan Penumpang di ujung rute biru
        const destIcon = L.divIcon({
          className: '',
          html: `<div style="display:flex;flex-direction:column;align-items:center;"><div style="background:#1D4ED8;color:#fff;font-size:8px;font-weight:800;padding:1px 4px;border-radius:4px;border:1px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.4);">Tujuan</div><div style="width:8px;height:8px;border-radius:9999px;background:#2563EB;border:2px solid #fff;margin-top:1px;"></div></div>`,
          iconSize: [38, 24],
          iconAnchor: [19, 20],
        });
        L.marker(destination, { icon: destIcon }).addTo(group);
      }

      L.marker([lat, lng], {
        icon: createVehicleMarker(vType, isDelivering),
      }).addTo(group);
    });
  }, [cityCfg.center, cityCfg.routes, totalDrivers, carDrivers, minuteOfDay, hasActiveOrder]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#164A52] bg-[#0B2327] shadow-lg">
      <div ref={containerRef} className="z-0 h-48 w-full" />

      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-[#64F7B8] ring-1 ring-[#64F7B8]/30 backdrop-blur">
          <span className="h-2 w-2 animate-ping rounded-full bg-[#64F7B8]" />
          GPS ARMADA LIVE
        </span>
        <span className="rounded-full bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-white ring-1 ring-white/10 backdrop-blur">
          {motorDrivers} Motor • {carDrivers} Mobil
        </span>
      </div>

      <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-10 flex items-center justify-between gap-1.5">
        <span className="truncate rounded-lg bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 backdrop-blur">
          {hasActiveOrder && totalDrivers > 0 ? 'Rute Biru: Mengantar Penumpang' : `Zona: ${zoneName}`}
        </span>
        <span className="shrink-0 rounded-lg bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-[#64F7B8] backdrop-blur">
          {completedOrders.toLocaleString('id-ID')} Trip Sukses
        </span>
      </div>
    </div>
  );
}
