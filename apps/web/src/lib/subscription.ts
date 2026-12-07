import { and, desc, eq, inArray, lt, sql } from "drizzle-orm"
import { getDb, subscriptions, subscriptionPlans } from "@noticias/database"

/** Días que una suscripción con cobro fallido conserva el acceso antes de vencer. */
export const PAST_DUE_GRACE_DAYS = 3
/** Una suscripción "pending" sin pago confirmado deja de bloquear un nuevo intento pasado este tiempo. */
export const PENDING_TTL_MINUTES = 60

/**
 * Referencias de Wompi. Llevan el id de la suscripción para que el webhook la encuentre
 * sin depender del payment_source_id (que el checkout web no entrega).
 *   sub_<subscriptionId>_<timestamp>  primer pago
 *   ren_<subscriptionId>_<timestamp>  renovación automática
 */
export function buildReference(kind: "sub" | "ren", subscriptionId: number) {
  return `${kind}_${subscriptionId}_${Date.now()}`
}

export function parseReference(reference: string): { kind: "sub" | "ren"; subscriptionId: number } | null {
  const match = /^(sub|ren)_(\d+)_\d+$/.exec(reference || "")
  if (!match) return null
  return { kind: match[1] as "sub" | "ren", subscriptionId: Number(match[2]) }
}

export function addInterval(from: Date, interval: string | null | undefined) {
  const next = new Date(from)
  if (interval === "year") next.setFullYear(next.getFullYear() + 1)
  else next.setMonth(next.getMonth() + 1)
  return next
}

/**
 * Plan con el que el usuario tiene acceso hoy. Da acceso:
 *  - active / trialing: mientras no haya pasado currentPeriodEnd (sin fecha = sin vencimiento, p. ej. asignada por admin)
 *  - canceled: hasta el final del periodo ya pagado
 *  - past_due: durante PAST_DUE_GRACE_DAYS después del final del periodo
 */
export async function getEntitledSubscription(userId: string) {
  const db = getDb()
  const graceMs = PAST_DUE_GRACE_DAYS * 86400000
  const now = new Date()

  const rows = await db
    .select({
      id: subscriptions.id,
      status: subscriptions.status,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      slug: subscriptionPlans.slug,
      name: subscriptionPlans.name,
    })
    .from(subscriptions)
    .leftJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
    .where(and(
      eq(subscriptions.userId, userId),
      inArray(subscriptions.status, ["active", "trialing", "canceled", "past_due"]),
    ))
    .orderBy(desc(subscriptions.createdAt))
    .limit(10)

  return (
    rows.find((row) => {
      const end = row.currentPeriodEnd
      if (row.status === "active" || row.status === "trialing") return !end || end > now
      if (row.status === "canceled") return !!end && end > now
      if (row.status === "past_due") return !!end && end.getTime() + graceMs > now.getTime()
      return false
    }) ?? null
  )
}

/**
 * Suscripción que impide abrir otra: con acceso vigente, o un pago "pending" reciente.
 * Los "pending" abandonados (más de PENDING_TTL_MINUTES) se marcan como incompletos.
 */
export async function findBlockingSubscription(userId: string) {
  const entitled = await getEntitledSubscription(userId)
  if (entitled && entitled.status !== "canceled") return entitled

  const db = getDb()
  const cutoff = new Date(Date.now() - PENDING_TTL_MINUTES * 60000)
  await db
    .update(subscriptions)
    .set({ status: "incomplete", updatedAt: new Date() })
    .where(and(
      eq(subscriptions.userId, userId),
      eq(subscriptions.status, "pending"),
      lt(subscriptions.createdAt, cutoff),
    ))

  const [pending] = await db
    .select({ id: subscriptions.id, status: subscriptions.status })
    .from(subscriptions)
    .where(and(eq(subscriptions.userId, userId), eq(subscriptions.status, "pending")))
    .limit(1)
  return pending ?? null
}

/** Condición SQL reutilizable: suscripciones cuyo periodo ya terminó. */
export const periodEnded = sql`${subscriptions.currentPeriodEnd} IS NOT NULL AND ${subscriptions.currentPeriodEnd} <= now()`
