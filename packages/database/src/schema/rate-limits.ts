import { pgTable, text, integer, timestamp } from "drizzle-orm/pg-core"

/** Contadores de límite de peticiones (ventana fija por clave). Ver apps/web/src/lib/rate-limit.ts */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).defaultNow().notNull(),
})
