"use client";

import { useMemo } from "react";
import {
  TYPES,
  formatDate,
  formatDuration,
  formatKm,
  formatPace,
  formatSpeed,
  formatTime,
  type ActivityType,
  type Pt,
} from "@/lib/geo";
import type { Activity } from "@/lib/store";

export function typeOf(t: string) {
  return TYPES[(t as ActivityType) in TYPES ? (t as ActivityType) : "walk"];
}

export function RouteThumb({
  points,
  color,
  size = 64,
}: {
  points: Pt[];
  color: string;
  size?: number;
}) {
  const d = useMemo(() => {
    if (points.length < 2) return "";
    const step = Math.max(1, Math.floor(points.length / 80));
    const pts = points.filter((_, i) => i % step === 0 || i === points.length - 1);
    const lat0 = pts[0].lat;
    const k = Math.cos((lat0 * Math.PI) / 180);
    const xs = pts.map((p) => p.lng * k);
    const ys = pts.map((p) => -p.lat);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const w = Math.max(...xs) - minX || 1e-6;
    const h = Math.max(...ys) - minY || 1e-6;
    const s = (size - 12) / Math.max(w, h);
    const ox = (size - w * s) / 2;
    const oy = (size - h * s) / 2;
    return pts
      .map(
        (_, i) =>
          `${i ? "L" : "M"}${(ox + (xs[i] - minX) * s).toFixed(1)},${(oy + (ys[i] - minY) * s).toFixed(1)}`,
      )
      .join(" ");
  }, [points, size]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rounded-xl bg-slate-800">
      {d && (
        <path d={d} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      )}
    </svg>
  );
}

export default function History({
  list,
  syncing,
  onOpen,
}: {
  list: Activity[];
  syncing: boolean;
  onOpen: (a: Activity) => void;
}) {
  const week = useMemo(() => {
    const days: { label: string; km: number }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      days.push({
        label: d.toLocaleDateString("pt-BR", { weekday: "narrow" }).toUpperCase(),
        km: 0,
      });
    }
    let dist = 0;
    let time = 0;
    let count = 0;
    let elev = 0;
    for (const a of list) {
      const ad = new Date(a.startedAt);
      ad.setHours(0, 0, 0, 0);
      const diff = Math.round((+today - +ad) / 86400000);
      if (diff >= 0 && diff <= 6) {
        days[6 - diff].km += a.distanceM / 1000;
        dist += a.distanceM;
        time += a.durationSec;
        elev += a.elevationGainM;
        count++;
      }
    }
    return { days, dist, time, count, elev };
  }, [list]);

  const max = Math.max(1, ...week.days.map((d) => d.km));

  return (
    <div className="h-full overflow-y-auto px-4 pb-6">
      <div className="safe-top pt-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold">Atividades</h1>
          {syncing && <span className="text-xs text-slate-400">Sincronizando…</span>}
        </div>
      </div>

      <div className="mt-4 rounded-3xl bg-gradient-to-br from-orange-500 to-rose-600 p-4 shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
          Últimos 7 dias
        </div>
        <div className="mt-1 flex items-end gap-1">
          <span className="text-4xl font-extrabold tabular-nums">{formatKm(week.dist)}</span>
          <span className="pb-1 text-sm font-semibold text-white/80">km</span>
        </div>
        <div className="mt-1 flex gap-4 text-xs font-medium text-white/90">
          <span>{week.count} atividades</span>
          <span>{formatDuration(week.time)}</span>
          <span>↑ {Math.round(week.elev)} m</span>
        </div>
        <div className="mt-3 flex h-20 items-end gap-2">
          {week.days.map((d, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <div className="flex h-14 w-full items-end">
                <div
                  className="w-full rounded-md bg-white/90"
                  style={{ height: `${Math.max(d.km > 0 ? 8 : 3, (d.km / max) * 100)}%`, opacity: d.km > 0 ? 1 : 0.35 }}
                />
              </div>
              <span className="text-[10px] font-bold text-white/80">{d.label}</span>
            </div>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="mt-10 text-center text-slate-400">
          <div className="text-5xl">🗺️</div>
          <p className="mt-3 font-semibold text-slate-200">Nenhuma atividade ainda</p>
          <p className="text-sm">Vá para a aba Gravar e comece sua primeira trilha.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-3">
          {list.map((a) => {
            const T = typeOf(a.type);
            const pace = a.type === "walk" || a.type === "run";
            return (
              <li key={a.id}>
                <button
                  onClick={() => onOpen(a)}
                  className="flex w-full items-center gap-3 rounded-2xl bg-slate-900 p-3 text-left active:bg-slate-800"
                >
                  <RouteThumb points={a.points} color={T.color} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span>{T.emoji}</span>
                      <span className="truncate font-bold">{a.name}</span>
                      {!a.synced && (
                        <span title="Aguardando sincronização" className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      {formatDate(a.startedAt)} · {formatTime(a.startedAt)}
                    </div>
                    <div className="mt-1 flex gap-3 text-sm font-semibold tabular-nums">
                      <span>{formatKm(a.distanceM)} km</span>
                      <span>{formatDuration(a.durationSec)}</span>
                      <span className="text-slate-400">
                        {pace
                          ? `${formatPace(a.distanceM, a.durationSec)} /km`
                          : `${formatSpeed(a.distanceM, a.durationSec)} km/h`}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
