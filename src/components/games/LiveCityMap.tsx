'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { CityId } from '@/types/ojol-game';

interface LiveCityMapProps {
  cityId: CityId;
  officeLevel: number;
  zoneName: string;
  activeDrivers: number;
  completedOrders: number;
  minuteOfDay: number;
  hasActiveOrder: boolean;
}

const CITY_DATA: Record<
  CityId,
  {
    center: [number, number];
    nodes: [number, number][];
  }
> = {
  bali: {
    center: [-8.7907, 115.1628],
    nodes: [
      [-8.7907, 115.1628], // HQ Jimbaran
      [-8.7825, 115.1682],
      [-8.7741, 115.1735],
      [-8.7985, 115.1572],
      [-8.8042, 115.1665],
      [-8.7655, 115.1788],
      [-8.7512, 115.1745],
      [-8.7380, 115.1790],
    ],
  },
  jakarta: {
    center: [-6.2297, 106.8295],
    nodes: [
      [-6.2297, 106.8295], // Kuningan / Sudirman
      [-6.2215, 106.8190],
      [-6.2380, 106.8350],
      [-6.2442, 106.8006],
      [-6.2150, 106.8320],
      [-6.2520, 106.8260],
      [-6.2088, 106.8456],
      [-6.2615, 106.8106],
    ],
  },
  bandung: {
    center: [-6.9175, 107.6191],
    nodes: [
      [-6.9175, 107.6191], // Pusat Kota Bandung
      [-6.9024, 107.6188],
      [-6.8915, 107.6107],
      [-6.9218, 107.6070],
      [-6.9147, 107.6310],
      [-6.8850, 107.6150],
      [-6.9320, 107.6220],
      [-6.9080, 107.5980],
    ],
  },
  surabaya: {
    center: [-7.2575, 112.7521],
    nodes: [
      [-7.2575, 112.7521], // Tunjungan / Pusat Surabaya
      [-7.2654, 112.7485],
      [-7.2750, 112.7420],
      [-7.2480, 112.7580],
      [-7.2890, 112.7340],
      [-7.2620, 112.7650],
      [-7.2980, 112.7380],
      [-7.2410, 112.7450],
    ],
  },
};

export default function LiveCityMap({
  cityId,
  officeLevel,
  zoneName,
  activeDrivers,
  completedOrders,
  minuteOfDay,
  hasActiveOrder,
}: LiveCityMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const cityCfg = CITY_DATA[cityId] ?? CITY_DATA.bali;
  const zoomLevel = officeLevel === 1 ? 14 : officeLevel === 2 ? 13 : officeLevel === 3 ? 12 : 11;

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

    // Tile resmi OpenStreetMap (100% gratis tanpa API Key & tanpa watermark)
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

    const nodes = cityCfg.nodes;

    const hqIcon = L.divIcon({
      className: '',
      html: `<div style="background:#0A353B;color:#64F7B8;border:2px solid #64F7B8;padding:2px 6px;border-radius:6px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.4);">HQ</div>`,
      iconSize: [32, 20],
      iconAnchor: [16, 10],
    });
    L.marker(nodes[0], { icon: hqIcon }).addTo(group);

    const visibleUnits = Math.min(activeDrivers, 8);
    const step = Math.floor(minuteOfDay / 10);

    for (let i = 0; i < visibleUnits; i++) {
      const idxA = (i * 2 + step) % nodes.length;
      const idxB = (idxA + 1) % nodes.length;
      const frac = (minuteOfDay % 10) / 10;
      const lat = nodes[idxA][0] + (nodes[idxB][0] - nodes[idxA][0]) * frac;
      const lng = nodes[idxA][1] + (nodes[idxB][1] - nodes[idxA][1]) * frac;

      const drvIcon = L.divIcon({
        className: '',
        html: `<div style="width:12px;height:12px;border-radius:9999px;background:#059669;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.5);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      L.marker([lat, lng], { icon: drvIcon }).addTo(group);

      if (i === 0 && hasActiveOrder) {
        const dest = nodes[(idxB + 2) % nodes.length];
        L.polyline([[lat, lng], dest], {
          color: '#0A353B',
          weight: 3,
          dashArray: '5, 5',
        }).addTo(group);
      }
    }
  }, [cityCfg.nodes, activeDrivers, minuteOfDay, hasActiveOrder]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#164A52] bg-[#0B2327] shadow-lg">
      <div ref={containerRef} className="z-0 h-44 w-full" />

      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-[#64F7B8] ring-1 ring-[#64F7B8]/30 backdrop-blur">
          <span className="h-2 w-2 animate-ping rounded-full bg-[#64F7B8]" />
          GPS ARMADA LIVE
        </span>
        <span className="rounded-full bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-white ring-1 ring-white/10 backdrop-blur">
          {activeDrivers} Mitra Online
        </span>
      </div>

      <div className="pointer-events-none absolute right-2.5 bottom-2.5 left-2.5 z-10 flex items-center justify-between">
        <span className="rounded-lg bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-semibold text-zinc-200 backdrop-blur">
          Zona: {zoneName}
        </span>
        <span className="rounded-lg bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-[#64F7B8] backdrop-blur">
          {completedOrders.toLocaleString('id-ID')} Trip Sukses
        </span>
      </div>
    </div>
  );
}
