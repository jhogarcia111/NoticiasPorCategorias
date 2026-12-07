import { sql } from "drizzle-orm"
import { getDb } from "@noticias/database"
import { HttpError } from "@/lib/http-error"

/**
 * Límite de peticiones con ventana fija, guardado en Postgres (tabla rate_limits) para que
 * funcione igual en todas las instancias serverless. Si la tabla no existe o la base falla,
 * deja pasar la petición y lo registra (no tumba la app).
 */
export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<void> {
  let count: number
  try {
    const db = getDb()
    const result: any = await db.execute(sql`
      INSERT INTO rate_limits (key, count, window_start)
      VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET
        count = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds})
                     THEN 1 ELSE rate_limits.count + 1 END,
        window_start = CASE WHEN rate_limits.window_start < now() - make_interval(secs => ${windowSeconds})
                     THEN now() ELSE rate_limits.window_start END
      RETURNING count
    `)
    const rows = Array.isArray(result) ? result : result?.rows
    count = Number(rows?.[0]?.count ?? 0)
  } catch (error) {
    console.error("[rate-limit] no disponible:", (error as Error)?.message)
    return
  }
  if (count > limit) {
    throw new HttpError(429, "Demasiadas solicitudes. Espera unos minutos e intenta de nuevo.")
  }
}

/** IP del cliente según los encabezados de Vercel. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown"
}

/** Límites usados en la app. */
export const LIMITS = {
  auth: { limit: 10, window: 15 * 60 },        // registro, login, recuperar contraseña: 10 cada 15 min por IP
  ai: { limit: 60, window: 60 * 60 },          // textos IA: 60 por hora por usuario
  images: { limit: 20, window: 60 * 60 },      // imágenes IA: 20 por hora por usuario
  fetchUrl: { limit: 30, window: 60 * 60 },    // probar fuentes / importar URLs: 30 por hora por usuario
} as const
