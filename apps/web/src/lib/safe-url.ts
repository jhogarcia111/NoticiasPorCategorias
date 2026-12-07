import { lookup } from "dns/promises"
import { isIP } from "net"
import { HttpError } from "@/lib/http-error"

function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 6) {
    const v = ip.toLowerCase()
    if (v === "::1" || v === "::") return true
    if (v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80")) return true
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    return mapped ? isPrivateAddress(mapped[1]) : false
  }
  const [a, b] = ip.split(".").map(Number)
  return (
    a === 10 || a === 127 || a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}

/**
 * Valida una URL que el servidor va a descargar por pedido de un usuario (RSS, importar artículo).
 * Evita que se use el servidor para leer direcciones internas (SSRF).
 */
export async function assertPublicHttpUrl(raw: string): Promise<URL> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new HttpError(400, "URL inválida")
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new HttpError(400, "Solo se aceptan URLs http(s)")
  const host = url.hostname.replace(/^\[|\]$/g, "")
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new HttpError(400, "URL no permitida")
  }
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => [])
  if (addresses.length === 0) throw new HttpError(400, "No se pudo resolver el dominio")
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new HttpError(400, "URL no permitida")
  return url
}

/** fetch que valida cada salto de redirección con assertPublicHttpUrl. */
export async function safeFetch(raw: string, init: RequestInit = {}, maxRedirects = 4): Promise<{ res: Response; finalUrl: string }> {
  let current = raw
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicHttpUrl(current)
    const res = await fetch(current, { ...init, redirect: "manual" })
    const location = res.headers.get("location")
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current).toString()
      continue
    }
    return { res, finalUrl: current }
  }
  throw new HttpError(400, "Demasiadas redirecciones")
}
