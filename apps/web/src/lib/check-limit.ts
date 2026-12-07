import { getDb, scheduledPosts } from "@noticias/database"
import { eq, and, gte, sql } from "drizzle-orm"
import { getPlanLimits } from "./plan-limits"
import { getEntitledSubscription } from "./subscription"

/** Plan vigente del usuario (respeta vencimientos). Sin suscripción vigente = plan gratis. */
export async function getActivePlan(userId: string): Promise<{ slug: string; name: string }> {
  const sub = await getEntitledSubscription(userId)
  return { slug: sub?.slug || "free", name: sub?.name || "Gratis" }
}

export async function checkPostLimit(userId: string): Promise<{ allowed: boolean; used: number; limit: number; message?: string }> {
  const db = getDb()
  const { slug } = await getActivePlan(userId)
  const limits = getPlanLimits(slug)
  if (limits.postsPerMonth === Infinity) {
    return { allowed: true, used: 0, limit: Infinity }
  }

  const monthStart = new Date()
  monthStart.setDate(1)
  monthStart.setHours(0, 0, 0, 0)

  const [result] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(scheduledPosts)
    .where(and(
      eq(scheduledPosts.userId, userId),
      eq(scheduledPosts.status, "published"),
      gte(scheduledPosts.postedAt, monthStart),
    ))

  const used = result?.count || 0
  const allowed = used < limits.postsPerMonth

  return {
    allowed,
    used,
    limit: limits.postsPerMonth,
    message: allowed
      ? undefined
      : `Alcanzaste el límite de ${limits.postsPerMonth} publicaciones de tu plan. Actualiza a un plan superior para publicar más.`,
  }
}