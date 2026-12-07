import { NextResponse } from "next/server"
import { getAnalyticsDashboard } from "@/services/analytics-service"
import { requireUser, apiError } from "@/lib/api-auth"

export async function GET() {
  try {
    const user = await requireUser()
    const data = await getAnalyticsDashboard(user.id)
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}
