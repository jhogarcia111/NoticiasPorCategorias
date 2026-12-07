import { NextResponse } from "next/server"
import { getDb, subscriptions, subscriptionPlans } from "@noticias/database"
import { eq } from "drizzle-orm"
import { verifyWebhookSignature, verifyDeployTrackerSignature, getTransaction } from "@/lib/wompi"
import { addInterval, parseReference } from "@/lib/subscription"

/**
 * Webhook de Wompi (directo o reenviado por DeployTracker).
 * 1. Se acepta si trae firma válida de Wompi o de DeployTracker.
 * 2. La transacción se vuelve a consultar en la API de Wompi: el estado, el valor y la
 *    referencia que se usan son los de Wompi, nunca los del cuerpo recibido.
 * 3. La suscripción se encuentra por la referencia (sub_<id>_… o ren_<id>_…).
 */
export async function POST(request: Request) {
  const rawBody = await request.text()

  let payload: any
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const deploySig = request.headers.get("x-deploytracker-signature")
  const deployTs = request.headers.get("x-deploytracker-timestamp")
  const deploySecret = process.env.DEPLOYTRACKER_WEBHOOK_SECRET

  const wompiValid = verifyWebhookSignature(payload, request.headers.get("x-event-checksum"))
  const deployValid = !!deploySecret && verifyDeployTrackerSignature(deploySig, deployTs, deploySecret)

  if (!wompiValid && !deployValid) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 })
  }

  if (payload.event !== "transaction.updated") {
    return NextResponse.json({ received: true })
  }

  const txId = payload.data?.transaction?.id
  if (!txId) return NextResponse.json({ error: "Missing transaction id" }, { status: 400 })

  try {
    const { data: tx } = await getTransaction(String(txId))
    const ref = parseReference(tx.reference)
    if (!ref) return NextResponse.json({ received: true })

    const db = getDb()
    const [row] = await db
      .select({ sub: subscriptions, plan: subscriptionPlans })
      .from(subscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .where(eq(subscriptions.id, ref.subscriptionId))
      .limit(1)

    if (!row) return NextResponse.json({ received: true })
    const { sub, plan } = row

    // El valor cobrado debe coincidir con el precio del plan.
    if (tx.status === "APPROVED" && (tx.amount_in_cents !== plan.priceInCents || tx.currency !== plan.currency)) {
      console.error(`[webhook] monto no coincide en suscripción ${sub.id}: ${tx.amount_in_cents} ${tx.currency}`)
      return NextResponse.json({ received: true, warning: "amount_mismatch" })
    }

    const now = new Date()
    const updates: Record<string, any> = { updatedAt: now }

    if (tx.status === "APPROVED") {
      if (ref.kind === "sub") {
        if (sub.status === "active" && sub.currentPeriodEnd && sub.currentPeriodEnd > now) {
          return NextResponse.json({ received: true }) // evento repetido
        }
        updates.status = "active"
        updates.currentPeriodStart = now
        updates.currentPeriodEnd = addInterval(now, plan.interval)
      } else {
        // Renovación: el nuevo periodo empieza donde terminó el anterior.
        const base = sub.currentPeriodEnd && sub.currentPeriodEnd > now ? sub.currentPeriodEnd : now
        if (sub.status === "active" && sub.currentPeriodEnd && sub.currentPeriodEnd.getTime() - now.getTime() > 7 * 86400000) {
          return NextResponse.json({ received: true }) // ya renovada
        }
        updates.status = "active"
        updates.currentPeriodStart = base
        updates.currentPeriodEnd = addInterval(base, plan.interval)
      }
      if (tx.payment_source_id) updates.wompiPaymentSourceId = String(tx.payment_source_id)
    } else if (tx.status === "PENDING") {
      return NextResponse.json({ received: true })
    } else {
      // DECLINED, VOIDED, ERROR
      updates.status = ref.kind === "sub" ? "incomplete" : "past_due"
    }

    await db.update(subscriptions).set(updates).where(eq(subscriptions.id, sub.id))
    return NextResponse.json({ received: true })
  } catch (error) {
    // 500 hace que Wompi reintente el evento.
    console.error("Webhook error:", error)
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 })
  }
}
