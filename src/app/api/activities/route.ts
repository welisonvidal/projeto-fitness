import { desc } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { activities } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db
    .select()
    .from(activities)
    .orderBy(desc(activities.startedAt))
    .limit(500);
  return NextResponse.json(
    rows.map((r) => ({ ...r, startedAt: r.startedAt.toISOString() })),
  );
}

export async function POST(req: Request) {
  try {
    const b = await req.json();
    if (!b?.id || !Array.isArray(b.points)) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    const values = {
      id: String(b.id),
      type: String(b.type ?? "walk"),
      name: String(b.name ?? "Atividade").slice(0, 120),
      startedAt: new Date(b.startedAt),
      durationSec: Math.round(Number(b.durationSec) || 0),
      distanceM: Number(b.distanceM) || 0,
      elevationGainM: Number(b.elevationGainM) || 0,
      maxSpeedMs: Number(b.maxSpeedMs) || 0,
      notes: String(b.notes ?? "").slice(0, 2000),
      points: b.points,
    };
    await db
      .insert(activities)
      .values(values)
      .onConflictDoUpdate({
        target: activities.id,
        set: {
          type: values.type,
          name: values.name,
          notes: values.notes,
        },
      });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
