import { NextResponse } from "next/server"
import { getDb, categories } from "@noticias/database"
import { eq, desc } from "drizzle-orm"
import { requireUser, apiError, HttpError, type ApiUser } from "@/lib/api-auth"

/**
 * Las categorías son compartidas por todos los usuarios. Cualquier usuario con sesión puede
 * crear una; solo quien la creó o un admin puede editarla o borrarla.
 */
const EDITABLE_FIELDS = ["name", "description", "newsapiCategory", "rssFeedUrl", "providerType", "isActive"] as const

function toPublic(c: any) {
  const { apiKeyEncrypted, ...rest } = c
  return rest
}

async function requireEditable(user: ApiUser, id: number) {
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, "id required")
  const db = getDb()
  const [category] = await db.select().from(categories).where(eq(categories.id, id)).limit(1)
  if (!category) throw new HttpError(404, "Categoría no encontrada")
  if (user.role !== "admin" && category.createdBy !== user.id) {
    throw new HttpError(403, "Solo quien creó la categoría o un administrador puede modificarla")
  }
  return category
}

export async function GET() {
  try {
    await requireUser()
    const db = getDb()
    const data = await db.select().from(categories).orderBy(desc(categories.isActive), categories.name)
    return NextResponse.json({ data: data.map(toPublic) })
  } catch (error) {
    return apiError(error)
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireUser()
    const body = await request.json()
    const id = Number(body.id)
    await requireEditable(user, id)

    const updates: Record<string, any> = { updatedAt: new Date() }
    for (const key of EDITABLE_FIELDS) {
      if (body[key] !== undefined) updates[key] = body[key]
    }

    const db = getDb()
    const [category] = await db.update(categories).set(updates).where(eq(categories.id, id)).returning()
    return NextResponse.json({ data: toPublic(category) })
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const { name, description, newsapiCategory, rssFeedUrl, providerType } = await request.json()
    if (!name || typeof name !== "string") throw new HttpError(400, "name required")

    const db = getDb()
    const [category] = await db
      .insert(categories)
      .values({
        name: name.trim().slice(0, 100),
        description: description || null,
        newsapiCategory: newsapiCategory || null,
        rssFeedUrl: rssFeedUrl || null,
        providerType: providerType || "newsapi",
        isActive: true,
        usageCount: 0,
        createdBy: user.id,
      })
      .returning()

    return NextResponse.json({ data: toPublic(category) })
  } catch (error) {
    return apiError(error)
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireUser()
    const { searchParams } = new URL(request.url)
    const id = parseInt(searchParams.get("id") || "")
    await requireEditable(user, id)
    const db = getDb()
    await db.delete(categories).where(eq(categories.id, id))
    return NextResponse.json({ success: true })
  } catch (error) {
    return apiError(error)
  }
}
