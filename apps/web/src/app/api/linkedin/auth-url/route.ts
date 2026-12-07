import { NextResponse } from "next/server"
import { randomBytes } from "crypto"
import { getLinkedInAuthUrl } from "@/services/linkedin-service"
import { requireUser, apiError } from "@/lib/api-auth"

const LINKEDIN_STATE_COOKIE = "li_oauth_state"

export async function GET() {
  try {
    await requireUser()
    const state = randomBytes(16).toString("hex")
    const response = NextResponse.redirect(getLinkedInAuthUrl(state))
    response.cookies.set(LINKEDIN_STATE_COOKIE, state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    })
    return response
  } catch (error) {
    return apiError(error)
  }
}
