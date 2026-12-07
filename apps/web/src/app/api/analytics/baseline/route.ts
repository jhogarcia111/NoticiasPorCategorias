import { NextResponse } from "next/server"
import { getProfileBaseline, captureProfileBaseline } from "@/services/analytics-service"
import { requireUser, requireOwnedLinkedInProfile, apiError } from "@/lib/api-auth"

export async function GET(request: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const profileId = parseInt(searchParams.get("profileId") || "")
    await requireOwnedLinkedInProfile(user.id, profileId)
    const data = await getProfileBaseline(profileId)
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const body = await request.json()
    const profileId = parseInt(body.profileId)
    await requireOwnedLinkedInProfile(user.id, profileId)
    const data = await captureProfileBaseline(profileId, body.manual || undefined)
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}
