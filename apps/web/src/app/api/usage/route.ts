import { NextResponse } from "next/server"
import { checkPostLimit, getActivePlan } from "@/lib/check-limit"
import { getPlanLimits } from "@/lib/plan-limits"
import { requireUser, apiError } from "@/lib/api-auth"

export async function GET() {
  try {
    const user = await requireUser()
    const plan = await getActivePlan(user.id)
    const limits = getPlanLimits(plan.slug)
    const limit = await checkPostLimit(user.id)

    return NextResponse.json({
      plan: plan.name,
      slug: plan.slug,
      ...limit,
      limitLabel: limits.postsPerMonth === Infinity ? "Ilimitadas" : String(limits.postsPerMonth),
    })
  } catch (error) {
    return apiError(error)
  }
}
