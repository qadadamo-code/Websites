'use client';
import { useEffect, useRef, useState } from 'react';
import type * as Leaf from 'leaflet';
import { LocateFixed } from 'lucide-react';
import { useApp } from '@/lib/ctx';

const CAIRO: [number, number] = [30.0444, 31.2357];
const TILES = 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';
const ATTR = '&copy; OpenStreetMap &copy; CARTO';

async function loadL(): Promise<typeof Leaf> {
  const L = (await import('leaflet')).default;
  if (!document.getElementById('leaflet-css')) {
    const l = document.createElement('link'); l.id = 'leaflet-css'; l.rel = 'stylesheet';
    l.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(l);
  }
  return L;
}

export function getPos(): Promise<[number, number] | null> {
  return new Promise((r) => {
    if (!navigator.geolocation) return r(null);
    navigator.geolocation.getCurrentPosition((p) => r([p.coords.latitude, p.coords.longitude]), () => r(null), { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 });
  });
}

export const Pin = ({ color = 'var(--brand)' }: { color?: string }) => (
  <svg width="40" height="52" viewBox="0 0 40 52" aria-hidden>
    <path d="M20 51s17-17.6 17-30A17 17 0 0 0 3 21c0 12.4 17 30 17 30z" fill={color} />
    <circle cx="20" cy="21" r="7" fill="#fff" />
  </svg>
);

/** Drag the map under a fixed pin. Reports centre + a readable address. */
export function MapPick({ value, onChange, height = 260 }: { value?: { lat: number; lng: number } | null; onChange: (v: { lat: number; lng: number; address?: string }) => void; height?: number }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<Leaf.Map | null>(null); const { lang, L } = useApp();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let dead = false; let t: any;
    loadL().then((Lf) => {
      if (dead || !el.current || map.current) return;
      const m = Lf.map(el.current, { zoomControl: false, attributionControl: true }).setView(value ? [value.lat, value.lng] : CAIRO, value ? 16 : 12);
      Lf.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(m);
      map.current = m;
      m.on('moveend', () => {
        const c = m.getCenter(); onChange({ lat: c.lat, lng: c.lng });
        clearTimeout(t); t = setTimeout(async () => {
          try {
            const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=${lang}&lat=${c.lat}&lon=${c.lng}`);
            const j = await r.json(); const a = j.address || {};
            const s = [a.road, a.neighbourhood || a.suburb || a.quarter, a.city_district || a.city || a.town || a.state].filter(Boolean).join('، ');
            onChange({ lat: c.lat, lng: c.lng, address: s || j.display_name });
          } catch { /* address is optional */ }
        }, 700);
      });
      if (!value) locate(m);
    });
    return () => { dead = true; clearTimeout(t); map.current?.remove(); map.current = null; };
  }, []); // eslint-disable-line
  async function locate(m = map.current) {
    setBusy(true); const p = await getPos(); setBusy(false);
    if (p && m) m.setView(p, 17);
  }
  return (
    <div className="map" style={{ height }}>
      <div ref={el} style={{ position: 'absolute', inset: 0 }} />
      <div className="pin"><Pin /></div>
      <button type="button" className="iconbtn" onClick={() => locate()} aria-label={L('موقعي', 'My location')}
        style={{ position: 'absolute', zIndex: 600, bottom: 12, insetInlineEnd: 12, background: 'var(--card)', boxShadow: 'var(--shadow)' }}>
        <LocateFixed size={19} className={busy ? 'spin' : ''} />
      </button>
    </div>
  );
}

type Mk = { lat: number; lng: number; kind: 'job' | 'pro' | 'order'; label?: string };
/** Read-only map with job + craftsman markers; fits all points. */
export function MapView({ points, height = 220 }: { points: Mk[]; height?: number }) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<Leaf.Map | null>(null); const layer = useRef<Leaf.LayerGroup | null>(null); const Lr = useRef<typeof Leaf | null>(null);
  useEffect(() => {
    let dead = false;
    loadL().then((Lf) => {
      if (dead || !el.current || map.current) return; Lr.current = Lf;
      const m = Lf.map(el.current, { zoomControl: false, attributionControl: false, dragging: true, scrollWheelZoom: false }).setView(CAIRO, 12);
      Lf.tileLayer(TILES, { maxZoom: 19 }).addTo(m); map.current = m; layer.current = Lf.layerGroup().addTo(m); draw();
    });
    return () => { dead = true; map.current?.remove(); map.current = null; };
  }, []); // eslint-disable-line
  useEffect(() => { draw(); }, [JSON.stringify(points)]); // eslint-disable-line
  function draw() {
    const Lf = Lr.current, m = map.current, g = layer.current; if (!Lf || !m || !g) return;
    g.clearLayers(); const ok = points.filter((p) => p.lat != null && p.lng != null);
    ok.forEach((p) => {
      const color = p.kind === 'pro' ? '#2F6BFF' : p.kind === 'order' ? '#12A150' : '#FF5A1F';
      const html = p.kind === 'pro'
        ? `<div style="width:22px;height:22px;border-radius:50%;background:${color};border:4px solid #fff;box-shadow:0 0 0 6px ${color}33,0 4px 10px #0004"></div>`
        : `<svg width="30" height="40" viewBox="0 0 40 52"><path d="M20 51s17-17.6 17-30A17 17 0 0 0 3 21c0 12.4 17 30 17 30z" fill="${color}"/><circle cx="20" cy="21" r="7" fill="#fff"/></svg>`;
      Lf.marker([p.lat, p.lng], { icon: Lf.divIcon({ html, className: '', iconSize: p.kind === 'pro' ? [22, 22] : [30, 40], iconAnchor: p.kind === 'pro' ? [11, 11] : [15, 40] }) })
        .addTo(g).bindTooltip(p.label || '', { direction: 'top' });
    });
    if (ok.length === 1) m.setView([ok[0].lat, ok[0].lng], 15);
    else if (ok.length > 1) m.fitBounds(Lf.latLngBounds(ok.map((p) => [p.lat, p.lng] as [number, number])), { padding: [36, 36], maxZoom: 16 });
  }
  return <div className="map" style={{ height }}><div ref={el} style={{ position: 'absolute', inset: 0 }} /></div>;
}
