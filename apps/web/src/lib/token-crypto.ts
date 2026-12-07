import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto"

/**
 * Cifrado de tokens de LinkedIn en la base de datos (AES-256-GCM).
 * La llave sale de TOKEN_ENCRYPTION_KEY (cualquier texto largo y aleatorio; se deriva con SHA-256).
 * Formato guardado: "enc:v1:<iv>:<tag>:<datos>" en base64url.
 * Los tokens viejos en texto plano se siguen leyendo y quedan cifrados la próxima vez que se guarden.
 * Sin TOKEN_ENCRYPTION_KEY los tokens se guardan sin cifrar (solo aceptable en desarrollo).
 */
const PREFIX = "enc:v1:"

function getKey(): Buffer | null {
  const secret = process.env.TOKEN_ENCRYPTION_KEY
  if (!secret) return null
  return createHash("sha256").update(secret).digest()
}

export function encryptToken(value: string): string
export function encryptToken(value: string | null | undefined): string | null
export function encryptToken(value: string | null | undefined): string | null {
  if (!value) return value ?? null
  if (value.startsWith(PREFIX)) return value
  const key = getKey()
  if (!key) return value
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${iv.toString("base64url")}:${tag.toString("base64url")}:${data.toString("base64url")}`
}

export function decryptToken(value: string): string
export function decryptToken(value: string | null | undefined): string | null
export function decryptToken(value: string | null | undefined): string | null {
  if (!value) return value ?? null
  if (!value.startsWith(PREFIX)) return value
  const key = getKey()
  if (!key) throw new Error("TOKEN_ENCRYPTION_KEY no configurada: no se pueden leer los tokens de LinkedIn")
  const [iv, tag, data] = value.slice(PREFIX.length).split(":")
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"))
  decipher.setAuthTag(Buffer.from(tag, "base64url"))
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8")
}
