import { NextResponse } from "next/server"
import { and, eq, inArray, lt, sql } from "drizzle-orm"
import { getDb, profiles, subscriptions, subscriptionPlans } from "@noticias/database"
import { createTransaction, missingWompiConfig } from "@/lib/wompi"
import { isCronRequest, apiError } from "@/lib/api-auth"
import { PAST_DUE_GRACE_DAYS, PENDING_TTL_MINUTES, buildReference, periodEnded } from "@/lib/subscription"

export const maxDuration = 60

/**
 * Cron diario de suscripciones (vercel.json).
 *  1. Activas cuyo periodo terminó y tienen tarjeta guardada → cobro de renovación (queda past_due
 *     hasta que el webhook confirme el pago; mantiene acceso durante el periodo de gracia).
 *  2. Activas cuyo periodo terminó sin tarjeta guardada (pagaron por checkout web) → expired.
 *  3. Canceladas cuyo periodo terminó → expired.
 *  4. past_due con la gracia vencida → expired.
 *  5. pending abandonadas → incomplete.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const db = getDb()
    const now = new Date()
    const summary = { charged: 0, chargeFailed: 0, expired: 0, incomplete: 0 }

    const due = await db
      .select({ sub: subscriptions, plan: subscriptionPlans, email: profiles.email })
      .from(subscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .leftJoin(profiles, eq(subscriptions.userId, profiles.id))
      .where(and(inArray(subscriptions.status, ["active", "trialing"]), periodEnded))
      .limit(200)

    const canCharge = missingWompiConfig().length === 0

    for (const { sub, plan, email } of due) {
      if (!sub.wompiPaymentSourceId || !email || !canCharge || plan.priceInCents <= 0) {
        await db.update(subscriptions).set({ status: "expired", updatedAt: now }).where(eq(subscriptions.id, sub.id))
        summary.expired++
        continue
      }
      // Se marca antes de cobrar para que un segundo cron no cobre dos veces.
      await db.update(subscriptions).set({ status: "past_due", updatedAt: now }).where(eq(subscriptions.id, sub.id))
      try {
        await createTransaction({
          amountInCents: plan.priceInCents,
          currency: plan.currency,
          reference: buildReference("ren", sub.id),
          paymentSourceId: sub.wompiPaymentSourceId,
          customerEmail: email,
          recurrent: true,
        })
        summary.charged++
      } catch (e) {
        console.error(`[renew] cobro fallido suscripción ${sub.id}:`, e)
        summary.chargeFailed++
      }
    }

    const expiredCanceled = await db
      .update(subscriptions)
      .set({ status: "expired", updatedAt: now })
      .where(and(eq(subscriptions.status, "canceled"), periodEnded))
      .returning({ id: subscriptions.id })

    const graceCutoff = new Date(now.getTime() - PAST_DUE_GRACE_DAYS * 86400000)
    const expiredPastDue = await db
      .update(subscriptions)
      .set({ status: "expired", updatedAt: now })
      .where(and(
        eq(subscriptions.status, "past_due"),
        sql`(${subscriptions.currentPeriodEnd} IS NULL OR ${subscriptions.currentPeriodEnd} < ${graceCutoff})`,
      ))
      .returning({ id: subscriptions.id })

    const pendingCutoff = new Date(now.getTime() - PENDING_TTL_MINUTES * 60000)
    const abandoned = await db
      .update(subscriptions)
      .set({ status: "incomplete", updatedAt: now })
      .where(and(eq(subscriptions.status, "pending"), lt(subscriptions.createdAt, pendingCutoff)))
      .returning({ id: subscriptions.id })

    summary.expired += expiredCanceled.length + expiredPastDue.length
    summary.incomplete = abandoned.length

    return NextResponse.json({ data: summary })
  } catch (error) {
    return apiError(error)
  }
}
