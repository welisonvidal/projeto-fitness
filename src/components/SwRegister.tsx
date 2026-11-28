"use client";

import { useEffect } from "react";

export default function SwRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const run = async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        const ready = await navigator.serviceWorker.ready;
        const sw = reg.active ?? ready.active;
        if (!sw) return;
        // guarda o app inteiro para abrir sem internet
        const urls = new Set<string>(["/"]);
        for (const e of performance.getEntriesByType("resource")) {
          try {
            const u = new URL(e.name);
            if (u.origin === location.origin && !u.pathname.startsWith("/api/")) {
              urls.add(u.pathname + u.search);
            }
          } catch {
            /* ignora */
          }
        }
        sw.postMessage({ type: "CACHE_URLS", urls: [...urls] });
      } catch {
        /* sem service worker */
      }
    };
    if (document.readyState === "complete") void run();
    else window.addEventListener("load", () => void run(), { once: true });
  }, []);
  return null;
}
