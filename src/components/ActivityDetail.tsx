"use client";

import { useMemo } from "react";
import AppMap from "./Map";
import { typeOf } from "./History";
import {
  estimateCalories,
  formatDate,
  formatDuration,
  formatKm,
  formatPace,
  formatSpeed,
  formatTime,
  haversine,
  type ActivityType,
} from "@/lib/geo";
import type { Activity } from "@/lib/store";

function computeSplits(a: Activity) {
  const out: { km: number; sec: number; dist: number }[] = [];
  let cum = 0;
  let nextMark = 1000;
  let lastMarkT = a.points[0]?.t ?? 0;
  for (let i = 1; i < a.points.length; i++) {
    const d = haversine(a.points[i - 1], a.points[i]);
    if (d > 200) continue;
    const prev = cum;
    cum += d;
    while (cum >= nextMark && d > 0) {
      const f = (nextMark - prev) / d;
      const t =
        a.points[i - 1].t + f * (a.points[i].t - a.points[i - 1].t);
      out.push({ km: out.length + 1, sec: (t - lastMarkT) / 1000, dist: 1000 });
      lastMarkT = t;
      nextMark += 1000;
    }
  }
  return out;
}

function toGpx(a: Activity) {
  const pts = a.points
    .map(
      (p) =>
        `<trkpt lat="${p.lat}" lon="${p.lng}">${p.alt != null ? `<ele>${p.alt.toFixed(1)}</ele>` : ""}<time>${new Date(p.t).toISOString()}</time></trkpt>`,
    )
    .join("");
  const esc = a.name.replace(/[<>&]/g, "");
  return `<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Trilha" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc}</name><trkseg>${pts}</trkseg></trk></gpx>`;
}

export default function ActivityDetail({
  a,
  onBack,
  onDelete,
}: {
  a: Activity;
  onBack: () => void;
  onDelete: (id: string) => void;
}) {
  const T = typeOf(a.type);
  const pace = a.type === "walk" || a.type === "run";
  const splits = useMemo(() => computeSplits(a), [a]);
  const fastest = splits.length ? Math.min(...splits.map((s) => s.sec)) : 0;
  const slowest = splits.length ? Math.max(...splits.map((s) => s.sec)) : 0;

  const exportGpx = () => {
    const blob = new Blob([toGpx(a)], { type: "application/gpx+xml" });
    const url = URL.createObjectURL(blob);
    const el = document.createElement("a");
    el.href = url;
    el.download = `${a.name.replace(/\s+/g, "_")}.gpx`;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="relative h-72 w-full">
        <AppMap points={a.points} color={T.color} fit showEnds />
        <button
          onClick={onBack}
          className="safe-top absolute left-3 top-3 z-[500] rounded-full bg-slate-900/90 px-4 py-2 text-sm font-semibold shadow-lg"
        >
          ← Voltar
        </button>
      </div>

      <div className="space-y-4 px-4 pb-8 pt-4">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <span>{T.emoji}</span>
            <span>
              {T.label} · {formatDate(a.startedAt)} às {formatTime(a.startedAt)}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold">{a.name}</h1>
          {a.notes && <p className="mt-1 text-sm text-slate-300">{a.notes}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Big label="Distância" value={formatKm(a.distanceM)} unit="km" />
          <Big label="Tempo" value={formatDuration(a.durationSec)} unit="" />
          <Big
            label={pace ? "Ritmo médio" : "Velocidade média"}
            value={pace ? formatPace(a.distanceM, a.durationSec) : formatSpeed(a.distanceM, a.durationSec)}
            unit={pace ? "min/km" : "km/h"}
          />
          <Big label="Subida" value={String(Math.round(a.elevationGainM))} unit="m" />
          <Big label="Vel. máxima" value={(a.maxSpeedMs * 3.6).toFixed(1)} unit="km/h" />
          <Big
            label="Calorias"
            value={String(estimateCalories(a.type as ActivityType, a.distanceM, a.durationSec))}
            unit="kcal"
          />
        </div>

        {splits.length > 0 && (
          <div className="rounded-2xl bg-slate-900 p-4">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-400">
              Parciais por km
            </h2>
            <div className="space-y-2">
              {splits.map((s) => {
                const w =
                  slowest === fastest ? 100 : 55 + (1 - (s.sec - fastest) / (slowest - fastest)) * 45;
                return (
                  <div key={s.km} className="flex items-center gap-3 text-sm tabular-nums">
                    <span className="w-6 text-slate-400">{s.km}</span>
                    <div className="h-5 flex-1 rounded bg-slate-800">
                      <div
                        className="h-5 rounded"
                        style={{ width: `${w}%`, background: T.color }}
                      />
                    </div>
                    <span className="w-14 text-right font-semibold">
                      {formatPace(s.dist, s.sec)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={exportGpx}
            className="flex-1 rounded-2xl bg-slate-800 py-3.5 font-bold active:bg-slate-700"
          >
            ⬇ Exportar GPX
          </button>
          <button
            onClick={() => {
              if (confirm("Excluir esta atividade?")) onDelete(a.id);
            }}
            className="rounded-2xl bg-slate-800 px-5 py-3.5 font-bold text-red-400 active:bg-slate-700"
          >
            Excluir
          </button>
        </div>
      </div>
    </div>
  );
}

function Big({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-2xl bg-slate-900 p-3">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </div>
      <div className="flex items-end gap-1">
        <span className="text-3xl font-extrabold tabular-nums">{value}</span>
        <span className="pb-1 text-xs font-semibold text-slate-400">{unit}</span>
      </div>
    </div>
  );
}
