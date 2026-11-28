"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Map as LMap } from "leaflet";
import AppMap from "./Map";
import type { Pt } from "@/lib/geo";
import {
  MAX_DOWNLOAD_TILES,
  cachedTileCount,
  clearTiles,
  downloadTiles,
  planDownload,
} from "@/lib/tiles";

export default function OfflineMap({
  active,
  online,
}: {
  active: boolean;
  online: boolean;
}) {
  const [map, setMap] = useState<LMap | null>(null);
  const [pos, setPos] = useState<Pt | null>(null);
  const [cached, setCached] = useState(0);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const refresh = useCallback(() => {
    cachedTileCount().then(setCached).catch(() => {});
  }, []);

  useEffect(() => {
    if (active) refresh();
  }, [active, refresh]);

  const locate = useCallback(() => {
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        const pt = { lat: p.coords.latitude, lng: p.coords.longitude, t: p.timestamp };
        setPos(pt);
        map?.setView([pt.lat, pt.lng], 16);
      },
      () => setMsg("Não foi possível obter sua localização."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }, [map]);

  useEffect(() => {
    if (!map) return;
    navigator.geolocation?.getCurrentPosition(
      (p) =>
        setPos({ lat: p.coords.latitude, lng: p.coords.longitude, t: p.timestamp }),
      () => {},
      { timeout: 10000 },
    );
  }, [map]);

  const download = async () => {
    if (!map) return;
    if (!online) {
      setMsg("Conecte-se à internet para baixar o mapa.");
      return;
    }
    const b = map.getBounds();
    const plan = planDownload(
      { south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() },
      map.getZoom(),
    );
    const urls = plan.urls.slice(0, MAX_DOWNLOAD_TILES + 200);
    const mb = ((urls.length * 18) / 1024).toFixed(1);
    if (
      !confirm(
        `Baixar ${urls.length} partes do mapa (≈ ${mb} MB) com zoom ${plan.zFrom} a ${plan.zTo}?\n\nDica: aproxime/afaste e mova o mapa para escolher a área.`,
      )
    )
      return;
    setMsg(null);
    abort.current = new AbortController();
    setProgress({ done: 0, total: urls.length });
    await downloadTiles(
      urls,
      (done, total) => setProgress({ done, total }),
      abort.current.signal,
    );
    const cancelled = abort.current.signal.aborted;
    setProgress(null);
    setMsg(cancelled ? "Download cancelado." : "Mapa salvo! Esta área funciona sem internet.");
    refresh();
  };

  const clear = async () => {
    if (!confirm("Apagar todos os mapas salvos no aparelho?")) return;
    await clearTiles();
    refresh();
    setMsg("Mapas offline removidos.");
  };

  return (
    <div className="flex h-full flex-col">
      <div className="relative min-h-0 flex-1">
        <AppMap current={pos} active={active} onMap={setMap} />
        <button
          onClick={locate}
          className="safe-top absolute right-3 top-3 z-[500] rounded-full bg-slate-900/90 px-4 py-2 text-sm font-semibold shadow-lg"
        >
          ◎ Minha posição
        </button>
        {!online && (
          <div className="safe-top absolute left-3 top-3 z-[500] rounded-full bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-lg">
            Offline
          </div>
        )}
      </div>

      <div className="rounded-t-3xl border-t border-slate-800 bg-slate-900 p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold">Mapas offline</h2>
            <p className="text-xs text-slate-400">
              {cached} partes salvas (≈ {((cached * 18) / 1024).toFixed(1)} MB)
            </p>
          </div>
          <button onClick={clear} className="text-xs font-semibold text-red-400">
            Limpar
          </button>
        </div>

        {progress ? (
          <div className="mt-3">
            <div className="h-3 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-3 rounded-full bg-orange-500 transition-all"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
              <span>
                Baixando {progress.done}/{progress.total}
              </span>
              <button
                onClick={() => abort.current?.abort()}
                className="font-semibold text-red-400"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={download}
            className="mt-3 w-full rounded-2xl bg-orange-500 py-3.5 font-bold active:scale-[0.98]"
          >
            ⬇ Baixar esta área para usar offline
          </button>
        )}
        {msg && <p className="mt-2 text-xs text-slate-300">{msg}</p>}
        <p className="mt-2 text-[11px] leading-snug text-slate-500">
          Ruas e nomes são salvos junto. Qualquer área que você já visualizou também fica
          guardada automaticamente.
        </p>
      </div>
    </div>
  );
}
