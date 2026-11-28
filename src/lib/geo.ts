export type Pt = { lat: number; lng: number; t: number; alt?: number | null };

export type ActivityType = "walk" | "run" | "bike" | "trip";

export const TYPES: Record<
  ActivityType,
  { label: string; emoji: string; color: string }
> = {
  walk: { label: "Caminhada", emoji: "🚶", color: "#10b981" },
  run: { label: "Corrida", emoji: "🏃", color: "#f97316" },
  bike: { label: "Bicicleta", emoji: "🚴", color: "#3b82f6" },
  trip: { label: "Viagem", emoji: "🚗", color: "#a855f7" },
};

export function haversine(a: Pt, b: Pt) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function formatDistance(m: number) {
  if (m < 1000) return `${Math.round(m)} m`;
  return `${(m / 1000).toFixed(2)} km`;
}

export function formatKm(m: number) {
  return (m / 1000).toFixed(2);
}

export function formatDuration(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const rr = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${rr}` : `${mm}:${rr}`;
}

/** ritmo em min/km */
export function formatPace(distanceM: number, sec: number) {
  if (distanceM < 10 || sec <= 0) return "--:--";
  const p = sec / (distanceM / 1000);
  if (p > 99 * 60) return "--:--";
  const m = Math.floor(p / 60);
  const s = Math.round(p % 60);
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, "0")}`;
}

export function formatSpeed(distanceM: number, sec: number) {
  if (sec <= 0) return "0.0";
  return ((distanceM / sec) * 3.6).toFixed(1);
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function defaultName(type: ActivityType, date = new Date()) {
  const h = date.getHours();
  const part =
    h < 5 ? "de madrugada" : h < 12 ? "de manhã" : h < 18 ? "à tarde" : "à noite";
  const base = TYPES[type].label;
  return `${base} ${part}`;
}

/** Calorias estimadas (MET simplificado, 70 kg) */
export function estimateCalories(type: ActivityType, distanceM: number, sec: number) {
  const kmh = sec > 0 ? (distanceM / sec) * 3.6 : 0;
  let met = 3.5;
  if (type === "walk") met = kmh > 5.5 ? 4.3 : 3.5;
  if (type === "run") met = Math.max(7, Math.min(14, kmh * 0.95));
  if (type === "bike") met = kmh > 25 ? 10 : kmh > 18 ? 8 : 6;
  if (type === "trip") met = 1.5;
  return Math.round(met * 70 * (sec / 3600));
}
