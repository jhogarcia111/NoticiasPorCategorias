import { NextResponse } from "next/server"
import { getDb, subscriptionPlans, subscriptions } from "@noticias/database"
import { eq, and } from "drizzle-orm"
import { generateIntegritySignature, missingWompiConfig, wompiConfig } from "@/lib/wompi"
import { requireUser, apiError, HttpError } from "@/lib/api-auth"
import { buildReference, findBlockingSubscription } from "@/lib/subscription"

/**
 * Crea una suscripción "pending" y devuelve la URL del checkout web de Wompi.
 * El precio sale de la tabla subscription_plans (fuente única, editable sin tocar código).
 * La activación la hace el webhook al recibir la transacción APPROVED.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser()

    const { planSlug } = await request.json()
    if (!planSlug) throw new HttpError(400, "planSlug requerido")

    const missing = missingWompiConfig()
    if (missing.length > 0) {
      console.error("[checkout] Wompi sin configurar:", missing.join(", "))
      throw new HttpError(503, "Los pagos no están disponibles en este momento. Intenta más tarde.")
    }

    const db = getDb()
    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.slug, planSlug), eq(subscriptionPlans.isActive, true)))
      .limit(1)
    if (!plan) throw new HttpError(404, "Plan no encontrado")
    if (!plan.priceInCents || plan.priceInCents <= 0) throw new HttpError(400, "Este plan no requiere pago")

    if (await findBlockingSubscription(user.id)) {
      throw new HttpError(409, "Ya tienes una suscripción activa o un pago en proceso")
    }

    const [sub] = await db
      .insert(subscriptions)
      .values({ userId: user.id, planId: plan.id, status: "pending", currentPeriodStart: new Date() })
      .returning({ id: subscriptions.id })

    const reference = buildReference("sub", sub.id)
    const integritySignature = generateIntegritySignature(reference, plan.priceInCents, plan.currency)

    const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.VITE_APP_URL || "http://localhost:4017"
    const params = new URLSearchParams({
      "public-key": wompiConfig.publicKey,
      currency: plan.currency,
      "amount-in-cents": String(plan.priceInCents),
      reference,
      "signature:integrity": integritySignature,
      "redirect-url": `${appBaseUrl}/dashboard?tab=subscription&success=true`,
    })
    if (user.email) params.set("customer-data:email", user.email)

    return NextResponse.json({
      checkoutUrl: `https://checkout.wompi.co/p/?${params.toString()}`,
      reference,
      amountInCents: plan.priceInCents,
      currency: plan.currency,
      plan: { name: plan.name, priceInCents: plan.priceInCents, currency: plan.currency },
    })
  } catch (error) {
    return apiError(error)
  }
}
