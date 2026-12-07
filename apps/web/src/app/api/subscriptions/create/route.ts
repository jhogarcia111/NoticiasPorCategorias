import { NextResponse } from "next/server"
import { getDb, subscriptionPlans, subscriptions } from "@noticias/database"
import { eq, and } from "drizzle-orm"
import { createPaymentSource, createTransaction, missingWompiConfig } from "@/lib/wompi"
import { requireUser, apiError, HttpError } from "@/lib/api-auth"
import { buildReference, findBlockingSubscription } from "@/lib/subscription"

/**
 * Suscripción con tarjeta tokenizada: guarda la fuente de pago para las renovaciones
 * automáticas y hace el primer cobro. La activación la hace el webhook.
 */
export async function POST(request: Request) {
  try {
    const user = await requireUser()

    const { planSlug, cardToken, acceptanceToken } = await request.json()
    if (!planSlug || !cardToken || !acceptanceToken) throw new HttpError(400, "Faltan datos requeridos")
    if (!user.email) throw new HttpError(400, "Tu cuenta necesita un correo para pagar")

    if (missingWompiConfig().length > 0) {
      throw new HttpError(503, "Los pagos no están disponibles en este momento. Intenta más tarde.")
    }

    const db = getDb()
    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(and(eq(subscriptionPlans.slug, planSlug), eq(subscriptionPlans.isActive, true)))
      .limit(1)
    if (!plan) throw new HttpError(404, "Plan no encontrado")

    if (await findBlockingSubscription(user.id)) {
      throw new HttpError(409, "Ya tienes una suscripción activa o un pago en proceso")
    }

    let paymentSourceId: string
    try {
      const paymentSource = await createPaymentSource({
        token: cardToken,
        customerEmail: user.email,
        acceptanceToken,
      })
      paymentSourceId = String(paymentSource.data.id)
    } catch (e: any) {
      console.error("[subscriptions/create] payment source:", e)
      throw new HttpError(402, "No pudimos validar la tarjeta. Revisa los datos e intenta de nuevo.")
    }

    const [sub] = await db
      .insert(subscriptions)
      .values({
        userId: user.id,
        planId: plan.id,
        status: "pending",
        wompiPaymentSourceId: paymentSourceId,
        currentPeriodStart: new Date(),
      })
      .returning({ id: subscriptions.id })

    const reference = buildReference("sub", sub.id)
    try {
      const transaction = await createTransaction({
        amountInCents: plan.priceInCents,
        currency: plan.currency,
        reference,
        paymentSourceId,
        customerEmail: user.email,
      })
      return NextResponse.json({
        data: { transactionId: transaction.data.id, reference, status: transaction.data.status },
      })
    } catch (e: any) {
      console.error("[subscriptions/create] transaction:", e)
      await db.update(subscriptions).set({ status: "incomplete", updatedAt: new Date() }).where(eq(subscriptions.id, sub.id))
      throw new HttpError(402, "El pago no pudo procesarse. Intenta con otra tarjeta.")
    }
  } catch (error) {
    return apiError(error)
  }
}
