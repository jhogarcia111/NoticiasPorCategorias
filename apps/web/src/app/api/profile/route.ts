import { NextResponse } from "next/server"
import { getDb, profiles } from "@noticias/database"
import { eq } from "drizzle-orm"
import { requireUser, apiError, HttpError } from "@/lib/api-auth"

export async function GET() {
  try {
    const user = await requireUser()
    const db = getDb()
    const [profile] = await db.select().from(profiles).where(eq(profiles.id, user.id)).limit(1)
    if (!profile) throw new HttpError(404, "Profile not found")
    return NextResponse.json({ data: profile })
  } catch (error) {
    return apiError(error)
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser()
    const { username, avatarUrl, onboardingDone, welcomeSeenAt } = await request.json()
    const db = getDb()
    const updates: Record<string, any> = { updatedAt: new Date() }
    if (typeof username === "string") updates.username = username.trim().slice(0, 100)
    if (avatarUrl === null || typeof avatarUrl === "string") updates.avatarUrl = avatarUrl
    if (typeof onboardingDone === "boolean") updates.onboardingDone = onboardingDone
    if (welcomeSeenAt !== undefined) updates.welcomeSeenAt = welcomeSeenAt ? new Date(welcomeSeenAt) : null
    const [profile] = await db.update(profiles).set(updates).where(eq(profiles.id, user.id)).returning()
    return NextResponse.json({ data: profile })
  } catch (error) {
    return apiError(error)
  }
}
