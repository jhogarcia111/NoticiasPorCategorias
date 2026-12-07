import { NextResponse } from "next/server"
import { getPublishedNewsIds } from "@/services/news-service"
import { requireUser, apiError } from "@/lib/api-auth"

export async function GET() {
  try {
    const user = await requireUser()
    const ids = await getPublishedNewsIds(user.id)
    return NextResponse.json({ data: ids })
  } catch (error) {
    return apiError(error)
  }
}
