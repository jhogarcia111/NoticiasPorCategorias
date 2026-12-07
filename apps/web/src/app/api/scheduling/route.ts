import { NextResponse } from "next/server"
import {
  getSchedulingConfigs,
  saveSchedulingConfig,
  getScheduledPosts,
  schedulePost,
  cancelScheduledPost,
  deleteScheduledPost,
  updateScheduledPost,
} from "@/services/scheduling-service"
import { checkPostLimit } from "@/lib/check-limit"
import {
  requireUser,
  requireOwnedLinkedInProfile,
  requireOwnedScheduledPost,
  apiError,
  HttpError,
} from "@/lib/api-auth"

/** Campos de un post programado que el usuario puede fijar o editar. */
const EDITABLE_POST_FIELDS = [
  "title", "content", "postContent", "summary", "hashtags", "contentType", "imageUrl", "scheduledAt", "timezone",
] as const
const USER_POST_STATUSES = ["scheduled", "pending", "cancelled"]

function pickPostFields(input: any) {
  const out: Record<string, any> = {}
  if (!input || typeof input !== "object") return out
  for (const key of EDITABLE_POST_FIELDS) {
    if (input[key] !== undefined) out[key] = input[key]
  }
  if (out.scheduledAt) {
    const date = new Date(out.scheduledAt)
    if (Number.isNaN(date.getTime())) throw new HttpError(400, "Fecha inválida")
    out.scheduledAt = date
    out.scheduledTime = date
  }
  if (input.status !== undefined) {
    if (!USER_POST_STATUSES.includes(input.status)) throw new HttpError(400, "Estado inválido")
    out.status = input.status
  }
  return out
}

/** Configuración de horarios: nunca acepta userId, id ni perfil desde el cuerpo. */
function sanitizeConfig(config: any) {
  if (!config || typeof config !== "object") return {}
  const { id, userId, linkedinProfileId, createdAt, updatedAt, ...rest } = config
  return rest
}

export async function GET(request: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const type = searchParams.get("type") || "configs"

    if (type === "posts") {
      const filters = {
        status: searchParams.get("status"),
        linkedinProfileId: searchParams.get("linkedinProfileId")
          ? parseInt(searchParams.get("linkedinProfileId")!)
          : undefined,
        dateFrom: searchParams.get("dateFrom"),
        dateTo: searchParams.get("dateTo"),
      }
      const data = await getScheduledPosts(user.id, filters)
      return NextResponse.json({ data })
    }

    const data = await getSchedulingConfigs(user.id)
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const userId = user.id
    const body = await request.json()
    const { type } = body

    if (type === "config") {
      const linkedinProfileId = Number(body.linkedinProfileId)
      await requireOwnedLinkedInProfile(userId, linkedinProfileId)
      const data = await saveSchedulingConfig(userId, linkedinProfileId, sanitizeConfig(body.config))
      return NextResponse.json({ data })
    }

    if (type === "post") {
      const linkedinProfileId = Number(body.postData?.linkedinProfileId)
      await requireOwnedLinkedInProfile(userId, linkedinProfileId)
      const limit = await checkPostLimit(userId)
      if (!limit.allowed) {
        return NextResponse.json({ error: limit.message, limit }, { status: 403 })
      }
      const data = await schedulePost(userId, { ...pickPostFields(body.postData), linkedinProfileId })
      return NextResponse.json({ data })
    }

    if (type === "cancel") {
      const postId = parseInt(body.postId)
      await requireOwnedScheduledPost(userId, postId)
      const data = await cancelScheduledPost(postId)
      return NextResponse.json({ data })
    }

    if (type === "update") {
      const postId = parseInt(body.postId)
      await requireOwnedScheduledPost(userId, postId)
      const updates = pickPostFields(body.updates)
      if (body.updates?.linkedinProfileId !== undefined) {
        const linkedinProfileId = Number(body.updates.linkedinProfileId)
        await requireOwnedLinkedInProfile(userId, linkedinProfileId)
        updates.linkedinProfileId = linkedinProfileId
        updates.profileId = linkedinProfileId
      }
      const data = await updateScheduledPost(postId, updates)
      return NextResponse.json({ data })
    }

    if (type === "schedule-multiple") {
      const { newsItems, config } = body
      const linkedinProfileId = Number(body.linkedinProfileId)
      await requireOwnedLinkedInProfile(userId, linkedinProfileId)
      const limit = await checkPostLimit(userId)
      if (!limit.allowed) {
        return NextResponse.json({ error: limit.message, limit }, { status: 403 })
      }
      if (newsItems?.length && limit.used + (newsItems.length) > limit.limit) {
        return NextResponse.json({
          error: `Solo te quedan ${limit.limit - limit.used} publicaciones de tu plan. Selecciona menos artículos o actualiza tu plan.`,
          limit,
        }, { status: 403 })
      }
      const { scheduleMultiplePosts } = await import("@/services/scheduling-service")
      const data = await scheduleMultiplePosts(userId, linkedinProfileId, newsItems, config)
      return NextResponse.json({ data })
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 })
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const postId = parseInt(searchParams.get("postId") || "")
    await requireOwnedScheduledPost(user.id, postId)
    await deleteScheduledPost(postId)
    return NextResponse.json({ success: true })
  } catch (error) {
    return apiError(error)
  }
}
