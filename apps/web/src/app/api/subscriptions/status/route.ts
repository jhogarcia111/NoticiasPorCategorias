import { NextResponse } from "next/server"
import { getDb, subscriptions, subscriptionPlans } from "@noticias/database"
import { eq, and, desc } from "drizzle-orm"
import { auth } from "@/lib/auth"
import { getEntitledSubscription } from "@/lib/subscription"

export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 })
    }

    const db = getDb()

    // Suscripción vigente (respeta vencimientos); si no hay, el pago pendiente más reciente.
    const entitled = await getEntitledSubscription(session.user.id)
    let targetId = entitled?.id
    if (!targetId) {
      const [pending] = await db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, session.user.id), eq(subscriptions.status, "pending")))
        .orderBy(desc(subscriptions.createdAt))
        .limit(1)
      targetId = pending?.id
    }
    if (!targetId) return NextResponse.json({ data: null })

    const [subscription] = await db
      .select({
        id: subscriptions.id,
        status: subscriptions.status,
        currentPeriodStart: subscriptions.currentPeriodStart,
        currentPeriodEnd: subscriptions.currentPeriodEnd,
        trialEndsAt: subscriptions.trialEndsAt,
        canceledAt: subscriptions.canceledAt,
        createdAt: subscriptions.createdAt,
        plan: {
          id: subscriptionPlans.id,
          name: subscriptionPlans.name,
          slug: subscriptionPlans.slug,
          priceInCents: subscriptionPlans.priceInCents,
          currency: subscriptionPlans.currency,
          interval: subscriptionPlans.interval,
          features: subscriptionPlans.features,
        },
      })
      .from(subscriptions)
      .leftJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .where(eq(subscriptions.id, targetId))
      .limit(1)

    return NextResponse.json({ data: subscription || null })
  } catch (error) {
    console.error("[subscriptions/status]", error)
    return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
  }
}
