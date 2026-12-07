import { NextResponse } from "next/server"
import { publishDueScheduledPosts, publishScheduledPostById } from "@/services/scheduling-service"
import { auth } from "@/lib/auth"
import { isCronRequest, requireOwnedLinkedInProfile, apiError } from "@/lib/api-auth"

export const maxDuration = 60

export async function GET(request: Request) {
  return handle(request)
}

export async function POST(request: Request) {
  return handle(request)
}

/**
 * - Cron de Vercel (Authorization: Bearer CRON_SECRET): publica los posts vencidos de todos.
 * - Usuario con sesión (botón "Publicar ahora" y revisión al abrir el calendario):
 *   solo publica sus propios posts.
 */
async function handle(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const postId = searchParams.get("postId") ? parseInt(searchParams.get("postId")!) : undefined
    const profileId = searchParams.get("profileId") ? parseInt(searchParams.get("profileId")!) : undefined

    let userId: string | undefined
    if (!isCronRequest(request)) {
      const session = await auth()
      userId = session?.user?.id
      if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      if (profileId) await requireOwnedLinkedInProfile(userId, profileId)
    }

    if (postId) {
      const result = await publishScheduledPostById(postId, userId)
      return NextResponse.json({ data: [result] })
    }

    const results = await publishDueScheduledPosts(profileId, 20, userId)
    return NextResponse.json({ data: results })
  } catch (error: any) {
    if (error?.message === "Post programado no encontrado") {
      return NextResponse.json({ error: error.message }, { status: 404 })
    }
    return apiError(error)
  }
}
