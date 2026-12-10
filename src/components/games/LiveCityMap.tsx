'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface LiveCityMapProps {
  officeLevel: number;
  zoneName: string;
  activeDrivers: number;
  completedOrders: number;
  minuteOfDay: number;
  hasActiveOrder: boolean;
}

const CITY_CENTERS: Record<number, { coords: [number, number]; zoom: number }> = {
  1: { coords: [-8.7907, 115.1628], zoom: 14 }, // Jimbaran - Kuta Selatan
  2: { coords: [-8.7245, 115.1765], zoom: 13 }, // Kuta - Bandara Ngurah Rai
  3: { coords: [-8.6705, 115.2126], zoom: 12 }, // Denpasar Raya
  4: { coords: [-8.6500, 115.2167], zoom: 11 }, // Bali Metropolitan
};

const ROAD_NODES: [number, number][] = [
  [-8.7907, 115.1628], // HQ Jimbaran
  [-8.7825, 115.1682],
  [-8.7741, 115.1735],
  [-8.7985, 115.1572],
  [-8.8042, 115.1665],
  [-8.7655, 115.1788],
  [-8.7512, 115.1745],
  [-8.7380, 115.1790],
  [-8.7860, 115.1520],
  [-8.7945, 115.1755],
];

export default function LiveCityMap({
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

  // Inisialisasi Peta Dunia Nyata (OpenStreetMap / Carto Voyager)
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const cfg = CITY_CENTERS[officeLevel] ?? CITY_CENTERS[1];
    const map = L.map(containerRef.current, {
      center: cfg.coords,
      zoom: cfg.zoom,
      zoomControl: false,
      attributionControl: false,
      dragging: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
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

  // Update viewport saat level kantor / wilayah ekspansi naik
  useEffect(() => {
    if (!mapRef.current) return;
    const cfg = CITY_CENTERS[officeLevel] ?? CITY_CENTERS[1];
    mapRef.current.setView(cfg.coords, cfg.zoom, { animate: true });
  }, [officeLevel]);

  // Render pin HQ, pergerakan driver di jalan nyata, & garis rute order
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    // Pin Kantor Pusat (HQ)
    const hqIcon = L.divIcon({
      className: '',
      html: `<div style="background:#0A353B;color:#64F7B8;border:2px solid #64F7B8;padding:2px 6px;border-radius:6px;font-size:10px;font-weight:800;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.35);">HQ</div>`,
      iconSize: [32, 20],
      iconAnchor: [16, 10],
    });
    L.marker(ROAD_NODES[0], { icon: hqIcon }).addTo(group);

    // Marker Mitra Bergerak di Koordinat Jalan Nyata
    const visibleUnits = Math.min(activeDrivers, 8);
    const step = Math.floor(minuteOfDay / 15);

    for (let i = 0; i < visibleUnits; i++) {
      const idxA = (i * 2 + step) % ROAD_NODES.length;
      const idxB = (idxA + 1) % ROAD_NODES.length;
      const frac = ((minuteOfDay % 15) / 15);
      const lat = ROAD_NODES[idxA][0] + (ROAD_NODES[idxB][0] - ROAD_NODES[idxA][0]) * frac;
      const lng = ROAD_NODES[idxA][1] + (ROAD_NODES[idxB][1] - ROAD_NODES[idxA][1]) * frac;

      const drvIcon = L.divIcon({
        className: '',
        html: `<div style="width:12px;height:12px;border-radius:9999px;background:#10B981;border:2px solid #ffffff;box-shadow:0 1px 4px rgba(0,0,0,0.45);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      L.marker([lat, lng], { icon: drvIcon }).addTo(group);

      // Rute Jemput -> Antar aktif
      if (i === 0 && hasActiveOrder) {
        const dest = ROAD_NODES[(idxB + 2) % ROAD_NODES.length];
        L.polyline([[lat, lng], dest], {
          color: '#0A353B',
          weight: 3,
          dashArray: '5, 5',
        }).addTo(group);
      }
    }
  }, [activeDrivers, minuteOfDay, hasActiveOrder]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#164A52] bg-[#0B2327] shadow-lg">
      <div ref={containerRef} className="z-0 h-44 w-full" />

      {/* Overlay Badge Atas */}
      <div className="pointer-events-none absolute top-2.5 right-2.5 left-2.5 z-10 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-[#64F7B8] ring-1 ring-[#64F7B8]/30 backdrop-blur">
          <span className="h-2 w-2 animate-ping rounded-full bg-[#64F7B8]" />
          SATELIT GPS LIVE
        </span>
        <span className="rounded-full bg-[#07191C]/90 px-2.5 py-1 text-[10px] font-bold text-white ring-1 ring-white/10 backdrop-blur">
          {activeDrivers} Mitra Online
        </span>
      </div>

      {/* Overlay Badge Bawah */}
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
