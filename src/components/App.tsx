"use client";

import { useCallback, useEffect, useState } from "react";
import Tracker from "./Tracker";
import History from "./History";
import ActivityDetail from "./ActivityDetail";
import OfflineMap from "./OfflineMap";
import Settings from "./Settings";
import { loadLocal, removeActivity, syncAll, type Activity } from "@/lib/store";

type Tab = "record" | "history" | "map" | "settings";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "record", label: "Gravar", icon: "⏺" },
  { id: "history", label: "Atividades", icon: "☰" },
  { id: "map", label: "Mapa", icon: "🗺" },
  { id: "settings", label: "Ajustes", icon: "⚙" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("record");
  const [list, setList] = useState<Activity[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [detail, setDetail] = useState<Activity | null>(null);

  const sync = useCallback(async () => {
    setSyncing(true);
    const l = await syncAll();
    setList(l);
    setSyncing(false);
  }, []);

  useEffect(() => {
    setList(loadLocal());
    setOnline(navigator.onLine);
    void sync();
    const on = () => {
      setOnline(true);
      void sync();
    };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, [sync]);

  const onSaved = (a: Activity) => {
    setList(loadLocal());
    setDetail(a);
    setTab("history");
  };

  const del = (id: string) => {
    removeActivity(id);
    setList(loadLocal());
    setDetail(null);
    void sync();
  };

  const go = (t: Tab) => {
    setDetail(null);
    setTab(t);
  };

  return (
    <div className="mx-auto flex h-dvh max-w-xl flex-col bg-slate-950">
      <main className="relative min-h-0 flex-1">
        <section className={`absolute inset-0 isolate ${tab === "record" ? "" : "hidden"}`}>
          <Tracker active={tab === "record"} online={online} onSaved={onSaved} />
        </section>

        {tab === "history" && (
          <section className="absolute inset-0 isolate">
            <History list={list} syncing={syncing} onOpen={setDetail} />
          </section>
        )}

        {tab === "map" && (
          <section className="absolute inset-0 isolate">
            <OfflineMap active online={online} />
          </section>
        )}

        {tab === "settings" && (
          <section className="absolute inset-0 isolate">
            <Settings list={list} online={online} syncing={syncing} onSync={sync} />
          </section>
        )}

        {detail && (
          <section className="absolute inset-0 isolate z-10 bg-slate-950">
            <ActivityDetail a={detail} onBack={() => setDetail(null)} onDelete={del} />
          </section>
        )}
      </main>

      <nav className="safe-bottom grid grid-cols-4 border-t border-slate-800 bg-slate-950">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => go(t.id)}
            className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
              tab === t.id ? "text-orange-400" : "text-slate-500"
            }`}
          >
            <span className="text-xl leading-none">{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
