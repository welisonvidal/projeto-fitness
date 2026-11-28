// Mapa OpenStreetMap: mostra nomes de ruas, não exige chave/cartão e
// pode ser guardado no aparelho para uso offline.
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_CACHE = "tiles-v1";
export const MAX_DOWNLOAD_TILES = 900;

export type Bounds = { south: number; west: number; north: number; east: number };

function lon2x(lon: number, z: number) {
  return Math.floor(((lon + 180) / 360) * 2 ** z);
}
function lat2y(lat: number, z: number) {
  const r = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return Math.floor(
    ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z,
  );
}

function tilesAt(b: Bounds, z: number) {
  const x0 = lon2x(b.west, z);
  const x1 = lon2x(b.east, z);
  const y0 = lat2y(b.north, z);
  const y1 = lat2y(b.south, z);
  const out: string[] = [];
  for (let x = x0; x <= x1; x++)
    for (let y = y0; y <= y1; y++)
      out.push(
        TILE_URL.replace("{z}", String(z))
          .replace("{x}", String(x))
          .replace("{y}", String(y)),
      );
  return out;
}

/** Escolhe a maior profundidade de zoom que cabe no limite de tiles. */
export function planDownload(b: Bounds, currentZoom: number) {
  const zFrom = Math.max(8, Math.min(16, Math.floor(currentZoom) - 1));
  let urls: string[] = [];
  let zTo = zFrom;
  for (let z = zFrom; z <= 17; z++) {
    const next = [...urls, ...tilesAt(b, z)];
    if (next.length > MAX_DOWNLOAD_TILES && z > zFrom) break;
    urls = next;
    zTo = z;
    if (next.length > MAX_DOWNLOAD_TILES) break;
  }
  return { zFrom, zTo, urls };
}

export async function downloadTiles(
  urls: string[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
) {
  const cache = await caches.open(TILE_CACHE);
  let done = 0;
  let idx = 0;
  const worker = async () => {
    while (idx < urls.length && !signal?.aborted) {
      const url = urls[idx++];
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: "cors", signal });
          if (res.ok) await cache.put(url, res);
        }
      } catch {
        /* ignora tile com erro */
      }
      done++;
      onProgress(done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: 5 }, worker));
}

export async function cachedTileCount() {
  if (typeof caches === "undefined") return 0;
  const cache = await caches.open(TILE_CACHE);
  return (await cache.keys()).length;
}

export async function clearTiles() {
  if (typeof caches === "undefined") return;
  await caches.delete(TILE_CACHE);
}
