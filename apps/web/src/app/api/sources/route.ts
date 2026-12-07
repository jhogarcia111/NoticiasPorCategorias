import { NextResponse } from "next/server"
import { getDb, newsSources, news } from "@noticias/database"
import { and, eq, desc, sql } from "drizzle-orm"
import { requireUser, requireAdmin, apiError } from "@/lib/api-auth"
import { assertPublicHttpUrl } from "@/lib/safe-url"

/**
 * Las fuentes son compartidas por todos los usuarios y no tienen dueño en la base de datos:
 * cualquier usuario con sesión puede agregar una; editarlas o borrarlas es solo para administradores.
 */
const EDITABLE_FIELDS = ["name", "url", "type", "categoryId", "language", "isActive", "fetchIntervalMinutes"] as const

export async function GET() {
  try {
    await requireUser()
    const db = getDb()
    const data = await db.select().from(newsSources).orderBy(desc(newsSources.createdAt))
    return NextResponse.json({ data })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    await requireUser()
    const body = await request.json()
    const { name, url, type, categoryId, language, fetchIntervalMinutes } = body
    if (!name || !url) {
      return NextResponse.json({ error: "name and url required" }, { status: 400 })
    }
    await assertPublicHttpUrl(url)
    const db = getDb()
    const [source] = await db.insert(newsSources).values({
      name,
      url,
      type: type || "rss",
      categoryId: categoryId || null,
      language: language || "es",
      isActive: true,
      fetchIntervalMinutes: fetchIntervalMinutes || 60,
    }).returning()
    return NextResponse.json({ data: source })
  } catch (error) {
    return apiError(error)
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin()
    const body = await request.json()
    const { id } = body
    if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })
    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const key of EDITABLE_FIELDS) {
      if (body[key] !== undefined) updates[key] = body[key]
    }
    if (updates.url) await assertPublicHttpUrl(updates.url)
    const db = getDb()
    const [source] = await db.update(newsSources)
      .set(updates)
      .where(eq(newsSources.id, id))
      .returning()
    return NextResponse.json({ data: source })
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(request: Request) {
  let userId: string
  try {
    userId = (await requireAdmin()).id
  } catch (error) {
    return apiError(error)
  }

  const { searchParams } = new URL(request.url)
  const id = parseInt(searchParams.get("id") || "")
  const cleanup = searchParams.get("cleanup") === "true"
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 })
  try {
    const db = getDb()
    // Get the source first to know its categoryId
    const [source] = await db.select().from(newsSources).where(eq(newsSources.id, id)).limit(1)
    if (!source) return NextResponse.json({ error: "Source not found" }, { status: 404 })

    // Delete source
    await db.delete(newsSources).where(eq(newsSources.id, id))

    // Optionally delete news in the same category
    let newsDeleted = 0
    if (cleanup && source.categoryId) {
      await db.delete(news).where(and(eq(news.userId, userId), eq(news.categoryId, source.categoryId)))
      newsDeleted = -1 // indicate that cleanup happened
    } else if (cleanup && !source.categoryId) {
      try {
        const domain = new URL(source.url).hostname
        await db.delete(news).where(and(eq(news.userId, userId), sql`${news.sourceUrl} ILIKE ${'%' + domain + '%'}`))
        newsDeleted = -1
      } catch { /* ignore URL parse errors */ }
    }

    return NextResponse.json({ success: true, newsDeleted })
  } catch (error) {
    return apiError(error)
  }
}
