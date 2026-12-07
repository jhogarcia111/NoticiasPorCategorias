import NextAuth from "next-auth"
import type { NextAuthConfig } from "next-auth"
import LinkedIn from "next-auth/providers/linkedin"
import Google from "next-auth/providers/google"
import { getDb, profiles, linkedinProfiles } from "@noticias/database"
import { eq, and, sql } from "drizzle-orm"
import { encryptToken } from "./token-crypto"

export const authConfig: NextAuthConfig = {
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
    }),
    LinkedIn({
      clientId: process.env.VITE_LINKEDIN_CLIENT_ID || process.env.NEXT_PUBLIC_LINKEDIN_CLIENT_ID || "",
      clientSecret: process.env.VITE_LINKEDIN_CLIENT_SECRET || process.env.LINKEDIN_CLIENT_SECRET || "",
      authorization: {
        params: {
          scope: "openid profile email w_member_social",
        },
      },
    }),
    {
      id: "credentials",
      name: "Credentials",
      type: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null

        // Límite de intentos por correo y por IP (frena ataques de fuerza bruta).
        const { rateLimit, clientIp, LIMITS } = await import("./rate-limit")
        try {
          const email = String(credentials.email).toLowerCase().trim()
          await rateLimit(`auth:login:${email}`, LIMITS.auth.limit, LIMITS.auth.window)
          if (request) await rateLimit(`auth:login-ip:${clientIp(request)}`, LIMITS.auth.limit * 3, LIMITS.auth.window)
        } catch {
          return null
        }

        const { signInWithPassword } = await import("./supabase-auth")
        const { data, error } = await signInWithPassword(
          credentials.email as string,
          credentials.password as string,
        )

        if (error || !data?.user) return null

        return {
          id: data.user.id,
          email: data.user.email,
          name: data.user.email?.split("@")[0],
        }
      },
    },
  ],
  callbacks: {
    async signIn({ user, account, profile: providerProfile }) {
      if (!user.email || !user.id) return true

      // Con Google/LinkedIn solo se aceptan correos verificados por el proveedor:
      // la cuenta se une por correo, así que un correo sin verificar permitiría suplantar a otro usuario.
      if (account?.type === "oauth" || account?.type === "oidc") {
        if ((providerProfile as any)?.email_verified === false) return "/login?error=EmailNoVerificado"
      }

      const db = getDb()
      const email = user.email.toLowerCase().trim()

      // Une cuentas SOLO por correo exacto (o por el mismo id del proveedor).
      // Nunca por nombre visible ni por prefijo del correo: eso dejaba entrar a la cuenta de otra persona.
      let [profile] = await db
        .select()
        .from(profiles)
        .where(sql`lower(coalesce(${profiles.email}, '')) = ${email}`)
        .limit(1)

      if (!profile) {
        ;[profile] = await db.select().from(profiles).where(eq(profiles.id, user.id)).limit(1)
      }

      let profileId = profile?.id

      if (!profileId) {
        // No hay perfil para este usuario — crear uno nuevo
        const [created] = await db
          .insert(profiles)
          .values({
            id: user.id,
            username: user.name || email.split("@")[0],
            email,
            role: "user",
          })
          .returning()
        profileId = created.id
      } else {
        // Asegurar que el perfil canónico tenga el email para futuras coincidencias
        if (!profile.email) {
          await db.update(profiles).set({ email }).where(eq(profiles.id, profileId))
        }
      }

      // Si el perfil existente tiene id distinto al user.id del provider,
      // mapear todas las relaciones al id canónico
      if (profileId !== user.id) {
        // El JWT usará el id canónico del perfil existente
        user.id = profileId
      }

      if (account?.provider === "linkedin" && account.access_token) {
        const linkedinId = account.providerAccountId || profileId
        const [existingLinkedIn] = await db
          .select()
          .from(linkedinProfiles)
          .where(and(
            eq(linkedinProfiles.userId, profileId),
            eq(linkedinProfiles.linkedinId, linkedinId),
          ))
          .limit(1)

        if (existingLinkedIn) {
          await db
            .update(linkedinProfiles)
            .set({
              accessToken: encryptToken(account.access_token),
              refreshToken: encryptToken(account.refresh_token),
              tokenExpiresAt: account.expires_at ? new Date(account.expires_at * 1000) : null,
              linkedinId,
              isActive: true,
              updatedAt: new Date(),
            })
            .where(eq(linkedinProfiles.id, existingLinkedIn.id))
        } else {
          await db.insert(linkedinProfiles).values({
            userId: profileId,
            linkedinId,
            firstName: user.name,
            accessToken: encryptToken(account.access_token),
            refreshToken: encryptToken(account.refresh_token),
            tokenExpiresAt: account.expires_at ? new Date(account.expires_at * 1000) : null,
            isActive: true,
            isPrimary: true,
          })
        }
      }
      return true
    },
    async session({ session, token }) {
      if (token.sub && session.user) {
        session.user.id = token.sub

        const db = getDb()

        const [profile] = await db
          .select()
          .from(profiles)
          .where(eq(profiles.id, token.sub))
          .limit(1)

        if (profile) {
          session.user.role = profile.role ?? "user"
        }

        const { getEntitledSubscription } = await import("./subscription")
        const sub = await getEntitledSubscription(token.sub)
        session.user.subscriptionStatus = sub?.status ?? null
      }
      return session
    },
    async jwt({ token, user }) {
      if (user) {
        // user.id puede haber sido reasignado en signIn al id canónico
        token.sub = user.id
        // Guardar email en token para búsqueda futura
        token.email = user.email
      }
      return token
    },
  },
  pages: {
    signIn: "/login",
    newUser: "/register",
  },
  session: {
    strategy: "jwt",
  },
  trustHost: true,
}

export const { handlers, auth, signIn, signOut } = NextAuth(authConfig)
