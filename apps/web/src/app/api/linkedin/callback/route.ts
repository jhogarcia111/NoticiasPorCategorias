import { NextRequest, NextResponse } from "next/server"
import { exchangeCodeForTokens, getLinkedInProfile, saveLinkedInProfile } from "@/services/linkedin-service"
import { auth } from "@/lib/auth"

const STATE_COOKIE = "li_oauth_state"

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code")
  const state = request.nextUrl.searchParams.get("state")
  const expectedState = request.cookies.get(STATE_COOKIE)?.value

  const done = (result: "success" | "error") => {
    const response = NextResponse.redirect(new URL(`/dashboard?linkedin=${result}`, request.url))
    response.cookies.delete(STATE_COOKIE)
    return response
  }

  // El state evita que alguien conecte su LinkedIn a la cuenta de otra persona (CSRF).
  if (!code || !state || !expectedState || state !== expectedState) {
    return done("error")
  }

  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return NextResponse.redirect(new URL("/login", request.url))

    const tokens = await exchangeCodeForTokens(code)
    const profile = await getLinkedInProfile(tokens.access_token)
    if (!profile.sub) return done("error")

    await saveLinkedInProfile(profile, tokens, userId)
    return done("success")
  } catch (error) {
    console.error("LinkedIn callback error:", error)
    return done("error")
  }
}
