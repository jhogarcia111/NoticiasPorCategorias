import { NextResponse } from "next/server"
import { getPostMetrics, refreshPostMetrics } from "@/services/analytics-service"
import { requireUser, requireOwnedScheduledPost, apiError } from "@/lib/api-auth"

export async function GET(request: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const postId = parseInt(searchParams.get("postId") || "")
    await requireOwnedScheduledPost(user.id, postId)
    const data = await getPostMetrics(postId)
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const body = await request.json()
    const postId = parseInt(body.postId)
    await requireOwnedScheduledPost(user.id, postId)
    const data = await refreshPostMetrics(postId)
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}
