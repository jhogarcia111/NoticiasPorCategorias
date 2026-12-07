import { NextResponse } from "next/server"
import { and, eq } from "drizzle-orm"
import { getDb, linkedinProfiles, scheduledPosts } from "@noticias/database"
import { auth } from "@/lib/auth"
import { HttpError } from "@/lib/http-error"

export interface ApiUser {
  id: string
  role: string
  email?: string | null
}

export { HttpError }

/** Usuario de la sesión actual. Nunca se confía en un userId enviado por el navegador. */
export async function requireUser(): Promise<ApiUser> {
  const session = await auth()
  const id = session?.user?.id
  if (!id) throw new HttpError(401, "No autenticado")
  return { id, role: session.user.role ?? "user", email: session.user.email }
}

export async function requireAdmin(): Promise<ApiUser> {
  const user = await requireUser()
  if (user.role !== "admin") throw new HttpError(403, "No autorizado")
  return user
}

/** Verifica que el perfil de LinkedIn (id interno) pertenece al usuario. */
export async function requireOwnedLinkedInProfile(userId: string, profileId: number) {
  if (!Number.isInteger(profileId) || profileId <= 0) throw new HttpError(400, "profileId inválido")
  const db = getDb()
  const [profile] = await db
    .select()
    .from(linkedinProfiles)
    .where(and(eq(linkedinProfiles.id, profileId), eq(linkedinProfiles.userId, userId)))
    .limit(1)
  if (!profile) throw new HttpError(404, "Perfil de LinkedIn no encontrado")
  return profile
}

/** Verifica que el post programado pertenece al usuario. */
export async function requireOwnedScheduledPost(userId: string, postId: number) {
  if (!Number.isInteger(postId) || postId <= 0) throw new HttpError(400, "postId inválido")
  const db = getDb()
  const [post] = await db
    .select()
    .from(scheduledPosts)
    .where(and(eq(scheduledPosts.id, postId), eq(scheduledPosts.userId, userId)))
    .limit(1)
  if (!post) throw new HttpError(404, "Publicación no encontrada")
  return post
}

/** true si la petición trae el secreto de los cron jobs de Vercel. */
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  return request.headers.get("authorization") === `Bearer ${secret}`
}

/**
 * Convierte cualquier error en respuesta JSON. Los errores inesperados se registran
 * en el servidor y el navegador recibe un mensaje genérico (sin detalles internos).
 */
export function apiError(error: unknown) {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }
  console.error("[api]", error)
  return NextResponse.json({ error: "Error interno del servidor" }, { status: 500 })
}
