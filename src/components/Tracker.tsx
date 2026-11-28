"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import AppMap from "./Map";
import {
  TYPES,
  defaultName,
  estimateCalories,
  formatDuration,
  formatKm,
  formatPace,
  formatSpeed,
  haversine,
  type ActivityType,
  type Pt,
} from "@/lib/geo";
import {
  addActivity,
  loadDraft,
  saveDraft,
  syncAll,
  type Activity,
} from "@/lib/store";

type Status = "idle" | "recording" | "paused" | "review";

const MAX_SPEED: Record<ActivityType, number> = {
  walk: 8,
  run: 12,
  bike: 25,
  trip: 70,
};

type Rec = {
  points: Pt[];
  dist: number;
  elev: number;
  maxSpeed: number;
  refAlt: number | null;
  last: Pt | null;
  accMs: number;
  runStart: number;
  startedAt: number;
};

const emptyRec = (): Rec => ({
  points: [],
  dist: 0,
  elev: 0,
  maxSpeed: 0,
  refAlt: null,
  last: null,
  accMs: 0,
  runStart: 0,
  startedAt: 0,
});

function uid() {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  );
}

export default function Tracker({
  active,
  online,
  onSaved,
}: {
  active: boolean;
  online: boolean;
  onSaved: (a: Activity) => void;
}) {
  const [status, setStatus] = useState<Status>("idle");
  const [type, setType] = useState<ActivityType>("run");
  const [points, setPoints] = useState<Pt[]>([]);
  const [stats, setStats] = useState({ dist: 0, elev: 0, maxSpeed: 0 });
  const [elapsed, setElapsed] = useState(0);
  const [current, setCurrent] = useState<Pt | null>(null);
  const [acc, setAcc] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [follow, setFollow] = useState(true);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");

  const rec = useRef<Rec>(emptyRec());
  const statusRef = useRef<Status>("idle");
  const typeRef = useRef<ActivityType>("run");
  const wake = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);
  useEffect(() => {
    typeRef.current = type;
  }, [type]);

  const lock = useCallback(async () => {
    try {
      wake.current = (await navigator.wakeLock?.request("screen")) ?? null;
    } catch {
      /* sem suporte */
    }
  }, []);
  const unlock = useCallback(() => {
    wake.current?.release().catch(() => {});
    wake.current = null;
  }, []);

  // recupera gravação interrompida
  useEffect(() => {
    const d = loadDraft();
    if (!d) return;
    rec.current = {
      points: d.points,
      dist: d.distanceM,
      elev: d.elevationGainM,
      maxSpeed: d.maxSpeedMs,
      refAlt: null,
      last: null,
      accMs: d.elapsedMs,
      runStart: 0,
      startedAt: d.startedAt,
    };
    setType((d.type as ActivityType) in TYPES ? (d.type as ActivityType) : "run");
    setPoints(d.points);
    setStats({ dist: d.distanceM, elev: d.elevationGainM, maxSpeed: d.maxSpeedMs });
    setElapsed(d.elapsedMs);
    setStatus("paused");
  }, []);

  // GPS
  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGpsError("Este aparelho não tem GPS disponível.");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError(null);
        const c = pos.coords;
        const p: Pt = {
          lat: c.latitude,
          lng: c.longitude,
          t: pos.timestamp,
          alt: c.altitude,
        };
        setCurrent(p);
        setAcc(c.accuracy);
        if (statusRef.current !== "recording") return;
        if (c.accuracy > 40) return;
        const r = rec.current;
        if (r.last) {
          const d = haversine(r.last, p);
          const dt = (p.t - r.last.t) / 1000;
          if (dt <= 0 || d < 3) return;
          const v = d / dt;
          if (v > MAX_SPEED[typeRef.current]) return;
          r.dist += d;
          const sp = c.speed != null && c.speed >= 0 ? c.speed : v;
          if (sp > r.maxSpeed && sp <= MAX_SPEED[typeRef.current]) r.maxSpeed = sp;
        }
        if (p.alt != null) {
          if (r.refAlt == null) r.refAlt = p.alt;
          else if (p.alt - r.refAlt >= 3) {
            r.elev += p.alt - r.refAlt;
            r.refAlt = p.alt;
          } else if (r.refAlt - p.alt >= 3) r.refAlt = p.alt;
        }
        r.last = p;
        r.points.push(p);
        setPoints(r.points.slice());
        setStats({ dist: r.dist, elev: r.elev, maxSpeed: r.maxSpeed });
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? "Permissão de localização negada. Ative o GPS nas configurações."
            : "Sinal de GPS indisponível. Vá para um local aberto.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // cronômetro + rascunho
  useEffect(() => {
    if (status !== "recording") return;
    const tick = setInterval(() => {
      const r = rec.current;
      setElapsed(r.accMs + (Date.now() - r.runStart));
    }, 500);
    const save = setInterval(() => {
      const r = rec.current;
      saveDraft({
        type: typeRef.current,
        startedAt: r.startedAt,
        elapsedMs: r.accMs + (Date.now() - r.runStart),
        points: r.points,
        distanceM: r.dist,
        elevationGainM: r.elev,
        maxSpeedMs: r.maxSpeed,
      });
    }, 5000);
    return () => {
      clearInterval(tick);
      clearInterval(save);
    };
  }, [status]);

  // mantém tela ligada
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && statusRef.current === "recording")
        void lock();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [lock]);

  const persistDraft = () => {
    const r = rec.current;
    saveDraft({
      type: typeRef.current,
      startedAt: r.startedAt,
      elapsedMs: r.accMs,
      points: r.points,
      distanceM: r.dist,
      elevationGainM: r.elev,
      maxSpeedMs: r.maxSpeed,
    });
  };

  const start = () => {
    rec.current = emptyRec();
    const now = Date.now();
    rec.current.startedAt = now;
    rec.current.runStart = now;
    if (current) {
      rec.current.points.push(current);
      rec.current.last = current;
      if (current.alt != null) rec.current.refAlt = current.alt;
    }
    setPoints(rec.current.points.slice());
    setStats({ dist: 0, elev: 0, maxSpeed: 0 });
    setElapsed(0);
    setFollow(true);
    setStatus("recording");
    statusRef.current = "recording";
    void lock();
  };

  const pause = () => {
    const r = rec.current;
    r.accMs += Date.now() - r.runStart;
    setElapsed(r.accMs);
    setStatus("paused");
    statusRef.current = "paused";
    persistDraft();
    unlock();
  };

  const resume = () => {
    const r = rec.current;
    r.runStart = Date.now();
    r.last = null;
    setStatus("recording");
    statusRef.current = "recording";
    void lock();
  };

  const finish = () => {
    const r = rec.current;
    if (statusRef.current === "recording") r.accMs += Date.now() - r.runStart;
    setElapsed(r.accMs);
    setName(defaultName(typeRef.current, new Date(r.startedAt || Date.now())));
    setNotes("");
    setStatus("review");
    statusRef.current = "review";
    persistDraft();
    unlock();
  };

  const reset = () => {
    rec.current = emptyRec();
    saveDraft(null);
    setPoints([]);
    setStats({ dist: 0, elev: 0, maxSpeed: 0 });
    setElapsed(0);
    setStatus("idle");
    statusRef.current = "idle";
    setFollow(true);
  };

  const save = () => {
    const r = rec.current;
    const a: Activity = {
      id: uid(),
      type: typeRef.current,
      name: name.trim() || defaultName(typeRef.current),
      startedAt: new Date(r.startedAt).toISOString(),
      durationSec: Math.round(r.accMs / 1000),
      distanceM: r.dist,
      elevationGainM: r.elev,
      maxSpeedMs: r.maxSpeed,
      notes: notes.trim(),
      points: r.points,
    };
    addActivity(a);
    reset();
    void syncAll();
    onSaved(a);
  };

  const discard = () => {
    if (confirm("Descartar esta atividade? Esta ação não pode ser desfeita.")) reset();
  };

  const T = TYPES[type];
  const sec = elapsed / 1000;
  const usePace = type === "walk" || type === "run";
  const gpsColor =
    acc == null ? "bg-slate-500" : acc <= 15 ? "bg-emerald-400" : acc <= 40 ? "bg-amber-400" : "bg-red-500";
  const gpsLabel =
    acc == null ? "Buscando GPS…" : acc <= 15 ? "GPS forte" : acc <= 40 ? "GPS médio" : "GPS fraco";

  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <AppMap
          points={points}
          color={T.color}
          current={status === "review" ? null : current}
          follow={follow && status === "recording"}
          fit={status === "review"}
          showEnds={status === "review"}
          active={active}
          onUserDrag={() => setFollow(false)}
        />

        <div className="safe-top pointer-events-none absolute inset-x-0 top-0 z-[500] flex items-start justify-between p-3">
          <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-slate-900/90 px-3 py-1.5 text-xs font-medium shadow-lg backdrop-blur">
            <span className={`h-2.5 w-2.5 rounded-full ${gpsColor}`} />
            {gpsLabel}
            {acc != null && <span className="text-slate-400">±{Math.round(acc)}m</span>}
          </div>
          {!online && (
            <div className="rounded-full bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-lg">
              Offline
            </div>
          )}
        </div>

        {gpsError && (
          <div className="absolute inset-x-3 top-14 z-[500] rounded-xl bg-red-600/95 p-3 text-sm shadow-lg">
            {gpsError}
          </div>
        )}

        {status === "recording" && !follow && (
          <button
            onClick={() => setFollow(true)}
            className="absolute right-3 top-14 z-[500] rounded-full bg-slate-900/90 px-3 py-2 text-xs font-semibold shadow-lg"
          >
            ◎ Centralizar
          </button>
        )}
      </div>

      <div className="rounded-t-3xl border-t border-slate-800 bg-slate-900 px-4 pb-4 pt-4 shadow-[0_-10px_30px_rgba(0,0,0,0.4)]">
        {status === "idle" && (
          <>
            <div className="no-scrollbar -mx-1 mb-4 flex gap-2 overflow-x-auto px-1">
              {(Object.keys(TYPES) as ActivityType[]).map((k) => (
                <button
                  key={k}
                  onClick={() => setType(k)}
                  className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    type === k
                      ? "bg-orange-500 text-white"
                      : "bg-slate-800 text-slate-300"
                  }`}
                >
                  <span>{TYPES[k].emoji}</span>
                  {TYPES[k].label}
                </button>
              ))}
            </div>
            <button
              onClick={start}
              className="w-full rounded-2xl bg-orange-500 py-4 text-lg font-bold text-white shadow-lg shadow-orange-500/30 active:scale-[0.98]"
            >
              ▶ Iniciar {T.label.toLowerCase()}
            </button>
          </>
        )}

        {(status === "recording" || status === "paused") && (
          <>
            <div className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
              <span>
                {T.emoji} {T.label}
              </span>
              <span className={status === "paused" ? "text-amber-400" : "text-emerald-400"}>
                {status === "paused" ? "● Pausado" : "● Gravando"}
              </span>
            </div>
            <div className="text-center text-6xl font-extrabold tabular-nums tracking-tight">
              {formatDuration(sec)}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <Stat label="Distância (km)" value={formatKm(stats.dist)} />
              <Stat
                label={usePace ? "Ritmo (min/km)" : "Vel. média (km/h)"}
                value={usePace ? formatPace(stats.dist, sec) : formatSpeed(stats.dist, sec)}
              />
              <Stat label="Subida (m)" value={String(Math.round(stats.elev))} />
            </div>
            <div className="mt-4 flex gap-3">
              {status === "recording" ? (
                <button
                  onClick={pause}
                  className="flex-1 rounded-2xl bg-slate-700 py-4 text-lg font-bold active:scale-[0.98]"
                >
                  ❚❚ Pausar
                </button>
              ) : (
                <button
                  onClick={resume}
                  className="flex-1 rounded-2xl bg-orange-500 py-4 text-lg font-bold active:scale-[0.98]"
                >
                  ▶ Retomar
                </button>
              )}
              <button
                onClick={finish}
                className="flex-1 rounded-2xl bg-red-600 py-4 text-lg font-bold active:scale-[0.98]"
              >
                ■ Finalizar
              </button>
            </div>
          </>
        )}

        {status === "review" && (
          <div className="max-h-[52vh] space-y-3 overflow-y-auto">
            <div className="text-sm font-semibold text-slate-400">Resumo da atividade</div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome da atividade"
              className="w-full rounded-xl bg-slate-800 px-4 py-3 text-base font-semibold outline-none ring-orange-500 focus:ring-2"
            />
            <div className="flex gap-2 overflow-x-auto no-scrollbar">
              {(Object.keys(TYPES) as ActivityType[]).map((k) => (
                <button
                  key={k}
                  onClick={() => setType(k)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold ${
                    type === k ? "bg-orange-500" : "bg-slate-800 text-slate-300"
                  }`}
                >
                  {TYPES[k].emoji} {TYPES[k].label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="Distância (km)" value={formatKm(stats.dist)} />
              <Stat label="Tempo" value={formatDuration(sec)} />
              <Stat
                label={usePace ? "Ritmo (min/km)" : "Vel. (km/h)"}
                value={usePace ? formatPace(stats.dist, sec) : formatSpeed(stats.dist, sec)}
              />
              <Stat label="Subida (m)" value={String(Math.round(stats.elev))} />
              <Stat label="Vel. máx (km/h)" value={(stats.maxSpeed * 3.6).toFixed(1)} />
              <Stat label="Calorias" value={String(estimateCalories(type, stats.dist, sec))} />
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notas (opcional)"
              rows={2}
              className="w-full resize-none rounded-xl bg-slate-800 px-4 py-2 text-sm outline-none ring-orange-500 focus:ring-2"
            />
            {!online && (
              <p className="text-xs text-amber-400">
                Sem internet: a atividade será salva no aparelho e sincronizada depois.
              </p>
            )}
            <div className="flex gap-3">
              <button
                onClick={discard}
                className="rounded-2xl bg-slate-800 px-5 py-3.5 font-bold text-red-400"
              >
                Descartar
              </button>
              <button
                onClick={save}
                className="flex-1 rounded-2xl bg-orange-500 py-3.5 text-lg font-bold"
              >
                Salvar atividade
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-800/70 px-2 py-2.5">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </div>
    </div>
  );
}
