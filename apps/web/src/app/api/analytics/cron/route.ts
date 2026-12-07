import { NextResponse } from "next/server"
import { refreshAllDueMetrics } from "@/services/analytics-service"
import { isCronRequest, apiError } from "@/lib/api-auth"

export const maxDuration = 60

export async function GET(request: Request) {
  if (!isCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const results = await refreshAllDueMetrics()
    return NextResponse.json({ data: results })
  } catch (error) {
    return apiError(error)
  }
}
