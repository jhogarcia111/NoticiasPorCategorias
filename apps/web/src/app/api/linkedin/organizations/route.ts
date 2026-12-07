import { NextResponse } from "next/server"
import { getLinkedInProfiles, getLinkedInOrganizations, saveLinkedInOrganization } from "@/services/linkedin-service"
import { getDb, linkedinProfiles } from "@noticias/database"
import { eq, and, ne, desc } from "drizzle-orm"
import { requireUser, apiError, HttpError } from "@/lib/api-auth"
import { decryptToken } from "@/lib/token-crypto"

async function getPersonProfile(userId: string) {
  const db = getDb()
  const [person] = await db
    .select()
    .from(linkedinProfiles)
    .where(and(eq(linkedinProfiles.userId, userId), ne(linkedinProfiles.profileType, "company")))
    .orderBy(desc(linkedinProfiles.updatedAt))
    .limit(1)
  return person || null
}

export async function GET() {
  try {
    const user = await requireUser()
    const person = await getPersonProfile(user.id)
    if (!person) {
      return NextResponse.json({ data: [], error: "Conecta primero tu perfil personal" })
    }
    try {
      const orgs = await getLinkedInOrganizations(decryptToken(person.accessToken))
      const existing = await getLinkedInProfiles(user.id)
      const connectedUrns = new Set(existing.map((p: any) => `urn:li:${p.profileType === "company" ? "organization" : "person"}:${p.linkedinId}`))
      const available = orgs.filter((o: any) => !connectedUrns.has(o.urn))
      return NextResponse.json({ data: available })
    } catch (error: any) {
      const status = error?.status
      if (status === 401 || status === 403) {
        return NextResponse.json({
          data: [],
          error: "Tu token de LinkedIn no tiene el permiso para ver páginas. Desconecta y vuelve a conectar tu perfil personal para renovarlo con los scopes de empresa.",
        }, { status })
      }
      throw error
    }
  } catch (error) {
    return apiError(error)
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser()
    const { urn, name, logoUrl } = await request.json()
    if (!urn || typeof urn !== "string") throw new HttpError(400, "urn requerido")

    const person = await getPersonProfile(user.id)
    if (!person) throw new HttpError(400, "Conecta primero tu perfil personal")

    // Solo se puede conectar una página que el perfil personal administra en LinkedIn.
    const orgs = await getLinkedInOrganizations(decryptToken(person.accessToken))
    const org = orgs.find((o: any) => o.urn === urn)
    if (!org) throw new HttpError(403, "No administras esa página de LinkedIn")

    const orgId = urn.split(":").pop()!
    const saved = await saveLinkedInOrganization(
      { urn, id: orgId, name: name || org.name || `Página ${orgId}`, logoUrl: logoUrl || org.logoUrl || null },
      { accessToken: decryptToken(person.accessToken), refreshToken: decryptToken(person.refreshToken), tokenExpiresAt: person.tokenExpiresAt },
      user.id,
    )

    const { captureProfileBaseline } = await import("@/services/analytics-service")
    let baseline = null
    try {
      baseline = await captureProfileBaseline(saved.id)
    } catch (e) {
      console.error("Org baseline capture failed:", e)
    }

    return NextResponse.json({ data: saved, baseline })
  } catch (error) {
    return apiError(error)
  }
}
