import {
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type TrackPoint = {
  lat: number;
  lng: number;
  t: number; // epoch ms
  alt?: number | null;
};

export const activities = pgTable("activities", {
  id: text("id").primaryKey(), // gerado no aparelho (funciona offline)
  type: text("type").notNull(),
  name: text("name").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  durationSec: integer("duration_sec").notNull(),
  distanceM: doublePrecision("distance_m").notNull(),
  elevationGainM: doublePrecision("elevation_gain_m").notNull().default(0),
  maxSpeedMs: doublePrecision("max_speed_ms").notNull().default(0),
  notes: text("notes").notNull().default(""),
  points: jsonb("points").$type<TrackPoint[]>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
