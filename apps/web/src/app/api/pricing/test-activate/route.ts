import { NextResponse } from "next/server"
import { getDb, subscriptionPlans, subscriptions } from "@noticias/database"
import { eq } from "drizzle-orm"
import { requireAdmin, apiError, HttpError } from "@/lib/api-auth"
import { findBlockingSubscription } from "@/lib/subscription"

/**
 * Activa el plan Pro por 30 días sin pago. Solo para administradores (pruebas internas).
 */
export async function POST() {
  try {
    const admin = await requireAdmin()
    const db = getDb()

    if (await findBlockingSubscription(admin.id)) {
      throw new HttpError(409, "Ya tienes una suscripción activa o pendiente")
    }

    const [plan] = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.slug, "pro")).limit(1)
    if (!plan) throw new HttpError(404, "No existe el plan 'pro'")

    const periodEnd = new Date()
    periodEnd.setDate(periodEnd.getDate() + 30)

    await db.insert(subscriptions).values({
      userId: admin.id,
      planId: plan.id,
      status: "active",
      currentPeriodStart: new Date(),
      currentPeriodEnd: periodEnd,
    })

    return NextResponse.json({
      data: { message: "Pro activado en modo prueba por 30 días", expiresAt: periodEnd.toISOString() },
    })
  } catch (error) {
    return apiError(error)
  }
}
