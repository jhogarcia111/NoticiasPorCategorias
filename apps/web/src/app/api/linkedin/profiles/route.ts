import { NextResponse } from "next/server"
import { getLinkedInProfiles, disconnectLinkedInProfile } from "@/services/linkedin-service"
import { requireUser, requireOwnedLinkedInProfile, apiError } from "@/lib/api-auth"

/** Campos del perfil que puede ver el navegador (nunca los tokens). */
function toPublicProfile(p: any) {
  const { accessToken, refreshToken, ...rest } = p
  return rest
}

export async function GET() {
  try {
    const user = await requireUser()
    const data = await getLinkedInProfiles(user.id)
    return NextResponse.json({ data: data.map(toPublicProfile) })
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const profileId = parseInt(searchParams.get("profileId") || "")
    await requireOwnedLinkedInProfile(user.id, profileId)
    await disconnectLinkedInProfile(profileId, user.id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const { code } = await request.json()
    const { exchangeCodeForTokens, getLinkedInProfile, saveLinkedInProfile } = await import("@/services/linkedin-service")
    const tokens = await exchangeCodeForTokens(code)
    const profileData = await getLinkedInProfile(tokens.access_token)
    const saved = await saveLinkedInProfile(profileData, tokens, user.id)

    // Baseline de analíticas: captura el snapshot inicial del perfil
    const { captureProfileBaseline } = await import("@/services/analytics-service")
    let baseline = null
    try {
      baseline = await captureProfileBaseline(saved.id)
    } catch (e) {
      console.error("Baseline capture failed:", e)
    }

    return NextResponse.json({ data: toPublicProfile(saved), baseline })
  } catch (error) {
    return apiError(error)
  }
}
