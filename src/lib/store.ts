"use client";

import type { Pt } from "./geo";

export type Activity = {
  id: string;
  type: string;
  name: string;
  startedAt: string;
  durationSec: number;
  distanceM: number;
  elevationGainM: number;
  maxSpeedMs: number;
  notes: string;
  points: Pt[];
  synced?: boolean;
};

const KEY = "wt.activities.v1";
const DEL = "wt.deleted.v1";
const DRAFT = "wt.draft.v1";

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento cheio */
  }
}

export function loadLocal(): Activity[] {
  return read<Activity[]>(KEY, []).sort(
    (a, b) => +new Date(b.startedAt) - +new Date(a.startedAt),
  );
}

export function saveLocal(list: Activity[]) {
  write(KEY, list);
}

export function addActivity(a: Activity) {
  const list = loadLocal().filter((x) => x.id !== a.id);
  list.push({ ...a, synced: false });
  saveLocal(list);
}

export function removeActivity(id: string) {
  saveLocal(loadLocal().filter((x) => x.id !== id));
  const del = read<string[]>(DEL, []);
  if (!del.includes(id)) del.push(id);
  write(DEL, del);
}

export type Draft = {
  type: string;
  startedAt: number;
  elapsedMs: number;
  points: Pt[];
  distanceM: number;
  elevationGainM: number;
  maxSpeedMs: number;
};

export function saveDraft(d: Draft | null) {
  if (!d) localStorage.removeItem(DRAFT);
  else write(DRAFT, d);
}

export function loadDraft(): Draft | null {
  return read<Draft | null>(DRAFT, null);
}

/** Envia pendências ao servidor e mescla com o que existe lá. Falha silenciosa offline. */
export async function syncAll(): Promise<Activity[]> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return loadLocal();
  try {
    // exclusões pendentes
    let del = read<string[]>(DEL, []);
    for (const id of [...del]) {
      const r = await fetch(`/api/activities/${id}`, { method: "DELETE" });
      if (r.ok) del = del.filter((x) => x !== id);
    }
    write(DEL, del);

    // envios pendentes
    let local = loadLocal();
    for (const a of local.filter((x) => !x.synced)) {
      const { synced: _s, ...body } = a;
      void _s;
      const r = await fetch("/api/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (r.ok) {
        local = local.map((x) => (x.id === a.id ? { ...x, synced: true } : x));
      }
    }
    saveLocal(local);

    // traz do servidor (outros aparelhos)
    const res = await fetch("/api/activities", { cache: "no-store" });
    if (res.ok) {
      const remote = (await res.json()) as Activity[];
      const ids = new Set(local.map((x) => x.id));
      const pendingDel = new Set(del);
      const merged = [
        ...local,
        ...remote
          .filter((r) => !ids.has(r.id) && !pendingDel.has(r.id))
          .map((r) => ({ ...r, synced: true })),
      ];
      saveLocal(merged);
    }
  } catch {
    /* sem conexão */
  }
  return loadLocal();
}
