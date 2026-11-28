"use client";

import L from "leaflet";
import { useEffect, useRef } from "react";
import { TILE_URL } from "@/lib/tiles";
import type { Pt } from "@/lib/geo";

type Props = {
  points?: Pt[];
  color?: string;
  current?: Pt | null;
  follow?: boolean;
  active?: boolean;
  fit?: boolean;
  showEnds?: boolean;
  onMap?: (m: L.Map) => void;
  onUserDrag?: () => void;
};

export default function MapView({
  points = [],
  color = "#f97316",
  current = null,
  follow = false,
  active = true,
  fit = false,
  showEnds = false,
  onMap,
  onUserDrag,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const line = useRef<L.Polyline | null>(null);
  const casing = useRef<L.Polyline | null>(null);
  const dot = useRef<L.Marker | null>(null);
  const ends = useRef<L.LayerGroup | null>(null);
  const centered = useRef(false);
  const dragCb = useRef(onUserDrag);
  const fitRef = useRef(fit);
  useEffect(() => {
    dragCb.current = onUserDrag;
    fitRef.current = fit;
  });

  // criação do mapa
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      zoomControl: false,
      attributionControl: true,
      center: [-15.78, -47.93],
      zoom: 4,
      maxZoom: 19,
    });
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      crossOrigin: true,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    casing.current = L.polyline([], {
      color: "#fff",
      weight: 9,
      opacity: 0.9,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(m);
    line.current = L.polyline([], {
      color,
      weight: 5,
      lineCap: "round",
      lineJoin: "round",
    }).addTo(m);
    ends.current = L.layerGroup().addTo(m);
    m.on("dragstart", () => dragCb.current?.());
    map.current = m;
    onMap?.(m);
    const ro = new ResizeObserver(() => {
      m.invalidateSize();
      const ll = line.current?.getLatLngs() as L.LatLng[] | undefined;
      if (fitRef.current && ll && ll.length > 1 && m.getSize().x > 0) {
        m.fitBounds(L.latLngBounds(ll), { padding: [36, 36], maxZoom: 18 });
      }
    });
    ro.observe(el.current);
    return () => {
      ro.disconnect();
      m.remove();
      map.current = null;
      dot.current = null;
      centered.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // rota
  useEffect(() => {
    const m = map.current;
    if (!m || !line.current || !casing.current) return;
    const ll = points.map((p) => [p.lat, p.lng] as [number, number]);
    line.current.setLatLngs(ll);
    line.current.setStyle({ color });
    casing.current.setLatLngs(ll);

    ends.current?.clearLayers();
    if (showEnds && ll.length > 0) {
      const mk = (c: string) =>
        L.divIcon({
          className: "",
          html: `<div class="end-pin" style="background:${c}"></div>`,
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        });
      L.marker(ll[0], { icon: mk("#10b981") }).addTo(ends.current!);
      if (ll.length > 1)
        L.marker(ll[ll.length - 1], { icon: mk("#ef4444") }).addTo(ends.current!);
    }

    if (fit && ll.length > 1) {
      m.invalidateSize();
      m.fitBounds(L.latLngBounds(ll), { padding: [36, 36], maxZoom: 18 });
      centered.current = true;
    } else if (fit && ll.length === 1) {
      m.setView(ll[0], 16);
      centered.current = true;
    }
  }, [points, color, fit, showEnds]);

  // posição atual
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!current) {
      dot.current?.remove();
      dot.current = null;
      return;
    }
    const ll: [number, number] = [current.lat, current.lng];
    if (!dot.current) {
      dot.current = L.marker(ll, {
        icon: L.divIcon({
          className: "",
          html: '<div class="pos-dot"></div>',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
        interactive: false,
        zIndexOffset: 1000,
      }).addTo(m);
    } else {
      dot.current.setLatLng(ll);
    }
    if (!centered.current && !fit) {
      m.setView(ll, 16);
      centered.current = true;
    } else if (follow) {
      m.panTo(ll, { animate: true, duration: 0.6 });
    }
  }, [current, follow, fit]);

  // mapa estava escondido (outra aba)
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => map.current?.invalidateSize(), 60);
    return () => clearTimeout(t);
  }, [active]);

  return <div ref={el} className="isolate h-full w-full" />;
}
