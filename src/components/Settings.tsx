"use client";

import { useEffect, useState } from "react";
import { formatDuration, formatKm } from "@/lib/geo";
import type { Activity } from "@/lib/store";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

export default function Settings({
  list,
  online,
  syncing,
  onSync,
}: {
  list: Activity[];
  online: boolean;
  syncing: boolean;
  onSync: () => void;
}) {
  const [installEvt, setInstallEvt] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", h);
    window.addEventListener("appinstalled", () => setInstalled(true));
    if (window.matchMedia("(display-mode: standalone)").matches) setInstalled(true);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const pending = list.filter((a) => !a.synced).length;
  const dist = list.reduce((s, a) => s + a.distanceM, 0);
  const time = list.reduce((s, a) => s + a.durationSec, 0);
  const elev = list.reduce((s, a) => s + a.elevationGainM, 0);

  return (
    <div className="h-full overflow-y-auto px-4 pb-8">
      <div className="safe-top pt-4">
        <h1 className="text-2xl font-extrabold">Ajustes</h1>
      </div>

      <section className="mt-4 rounded-3xl bg-slate-900 p-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
          Total geral
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Box label="Atividades" value={String(list.length)} />
          <Box label="Distância (km)" value={formatKm(dist)} />
          <Box label="Tempo" value={formatDuration(time)} />
        </div>
        <p className="mt-2 text-center text-xs text-slate-400">
          Subida acumulada: {Math.round(elev)} m
        </p>
      </section>

      <section className="mt-4 rounded-3xl bg-slate-900 p-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
          Sincronização
        </h2>
        <div className="mt-2 flex items-center gap-2 text-sm">
          <span className={`h-2.5 w-2.5 rounded-full ${online ? "bg-emerald-400" : "bg-amber-400"}`} />
          {online ? "Online" : "Offline — tudo continua funcionando"}
        </div>
        <p className="mt-1 text-sm text-slate-300">
          {pending === 0
            ? "Todas as atividades estão salvas na nuvem."
            : `${pending} atividade(s) aguardando envio.`}
        </p>
        <button
          onClick={onSync}
          disabled={!online || syncing}
          className="mt-3 w-full rounded-2xl bg-slate-800 py-3 font-bold disabled:opacity-40"
        >
          {syncing ? "Sincronizando…" : "Sincronizar agora"}
        </button>
      </section>

      <section className="mt-4 rounded-3xl bg-slate-900 p-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
          Instalar no Android
        </h2>
        {installed ? (
          <p className="mt-2 text-sm text-emerald-400">✓ App instalado neste aparelho.</p>
        ) : installEvt ? (
          <button
            onClick={async () => {
              await installEvt.prompt();
              await installEvt.userChoice;
              setInstallEvt(null);
            }}
            className="mt-3 w-full rounded-2xl bg-orange-500 py-3.5 font-bold"
          >
            Instalar aplicativo
          </button>
        ) : (
          <p className="mt-2 text-sm text-slate-300">
            No Chrome do Android abra o menu (⋮) e toque em{" "}
            <b>“Instalar app”</b> ou <b>“Adicionar à tela inicial”</b>.
          </p>
        )}
        <details className="mt-3 text-sm text-slate-300">
          <summary className="cursor-pointer font-semibold text-slate-200">
            Como gerar o arquivo APK
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-slate-400">
            <li>Publique este app em um endereço HTTPS.</li>
            <li>
              Acesse <b>pwabuilder.com</b>, cole o endereço e escolha{" "}
              <b>Android → Generate Package</b>.
            </li>
            <li>Baixe o <b>.apk</b> (ou .aab para a Play Store) e instale.</li>
          </ol>
        </details>
      </section>

      <p className="mt-6 text-center text-xs text-slate-500">
        Trilha · mapas © OpenStreetMap contributors
      </p>
    </div>
  );
}

function Box({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-800/70 px-2 py-3">
      <div className="text-xl font-bold tabular-nums">{value}</div>
      <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
        {label}
      </div>
    </div>
  );
}
