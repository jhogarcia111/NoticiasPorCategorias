import { createHash, timingSafeEqual } from "crypto"

/**
 * Configuración de Wompi. Los nombres oficiales son los de la izquierda; los de la
 * derecha se aceptan por compatibilidad con configuraciones anteriores.
 *   NEXT_PUBLIC_WOMPI_PUBLIC_KEY  (antes NEXT_PUBLIC_WOMPI_PUB_KEY / WOMPI_PUB_KEY)
 *   WOMPI_PRIVATE_KEY             (antes WOMPI_PRIV_KEY)
 *   WOMPI_INTEGRITY_KEY, WOMPI_EVENT_SECRET, WOMPI_API_URL
 */
const env = process.env
const WOMPI_PUBLIC_KEY =
  env.NEXT_PUBLIC_WOMPI_PUBLIC_KEY || env.NEXT_PUBLIC_WOMPI_PUB_KEY || env.WOMPI_PUB_KEY || ""
const WOMPI_PRIVATE_KEY = env.WOMPI_PRIVATE_KEY || env.WOMPI_PRIV_KEY || ""
const WOMPI_EVENT_SECRET = env.WOMPI_EVENT_SECRET || ""
const WOMPI_INTEGRITY_KEY = env.WOMPI_INTEGRITY_KEY || ""
// Las llaves de producción empiezan con pub_prod_/prv_prod_; con ellas se usa la API de producción.
const WOMPI_API_URL =
  env.WOMPI_API_URL ||
  (WOMPI_PUBLIC_KEY.startsWith("pub_prod_") ? "https://production.wompi.co/v1" : "https://sandbox.wompi.co/v1")

export const wompiConfig = {
  publicKey: WOMPI_PUBLIC_KEY,
  apiUrl: WOMPI_API_URL,
  isProductionKey: WOMPI_PUBLIC_KEY.startsWith("pub_prod_"),
}

/** Lista de variables que faltan para cobrar. Vacía = Wompi listo. */
export function missingWompiConfig(): string[] {
  const missing: string[] = []
  if (!WOMPI_PUBLIC_KEY) missing.push("NEXT_PUBLIC_WOMPI_PUBLIC_KEY")
  if (!WOMPI_PRIVATE_KEY) missing.push("WOMPI_PRIVATE_KEY")
  if (!WOMPI_INTEGRITY_KEY) missing.push("WOMPI_INTEGRITY_KEY")
  if (!WOMPI_EVENT_SECRET) missing.push("WOMPI_EVENT_SECRET")
  return missing
}

interface WompiError {
  status: number
  message: string
  data?: any
}

function sha256(message: string): string {
  return createHash("sha256").update(message).digest("hex")
}

function wompiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${WOMPI_API_URL}${path}`
  return fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${WOMPI_PRIVATE_KEY}`,
      ...options.headers,
    },
  }).then(async (res) => {
    const json = await res.json()
    if (!res.ok) {
      throw { status: res.status, message: json.message || json.error || "Wompi API error", data: json } as WompiError
    }
    return json as T
  })
}

export interface WompiMerchant {
  data: {
    id: string
    name: string
    accepted_currencies: string[]
    presigned_acceptance: {
      acceptance_token: string
      permalink: string
      type: string
    }
  }
}

export interface WompiPaymentSource {
  data: {
    id: string
    public_data: { type: string; number: string; last_four: string }
    status: string
    customer_email: string
    token: string
    acceptance_token: string
    created_at: string
  }
}

export interface WompiTransaction {
  data: {
    id: string
    amount_in_cents: number
    reference: string
    customer_email: string
    currency: string
    status: string
    status_message: string
    payment_method_type: string
    payment_source_id: string
    created_at: string
    finalized_at: string | null
  }
}

export interface WompiWebhookEvent {
  event: string
  data: {
    transaction: {
      id: string
      amount_in_cents: number
      reference: string
      status: "APPROVED" | "DECLINED" | "PENDING" | "VOIDED" | "ERROR"
      status_message: string
      payment_method_type: string
      payment_source_id: string
      customer_email: string
      currency: string
      finalized_at: string | null
      created_at: string
    }
  }
  environment: string
  timestamp: number
  signature: { checksum: string; properties: string[] }
}

export async function getMerchantInfo(): Promise<WompiMerchant> {
  return wompiFetch(`/merchants/${WOMPI_PUBLIC_KEY}`)
}

export async function getAcceptanceToken(): Promise<string> {
  const merchant = await getMerchantInfo()
  return merchant.data.presigned_acceptance.acceptance_token
}

export async function createPaymentSource(params: {
  token: string
  customerEmail: string
  acceptanceToken: string
  type?: string
}): Promise<WompiPaymentSource> {
  return wompiFetch("/payment_sources", {
    method: "POST",
    body: JSON.stringify({
      type: params.type || "CARD",
      token: params.token,
      customer_email: params.customerEmail,
      acceptance_token: params.acceptanceToken,
    }),
  })
}

export async function createTransaction(params: {
  amountInCents: number
  currency: string
  reference: string
  paymentSourceId: string | number
  customerEmail: string
  /** true para cobros periódicos del mismo valor (renovaciones con tarjeta guardada). */
  recurrent?: boolean
}): Promise<WompiTransaction> {
  const integrity = generateIntegritySignature(params.reference, params.amountInCents, params.currency)

  return wompiFetch("/transactions", {
    method: "POST",
    body: JSON.stringify({
      amount_in_cents: params.amountInCents,
      currency: params.currency,
      reference: params.reference,
      payment_source_id: Number(params.paymentSourceId),
      customer_email: params.customerEmail,
      payment_method: { installments: 1 },
      recurrent: params.recurrent ?? true,
      signature: integrity,
    }),
  })
}

export async function getTransaction(transactionId: string): Promise<WompiTransaction> {
  return wompiFetch(`/transactions/${transactionId}`)
}

export function generateIntegritySignature(reference: string, amountInCents: number, currency: string): string {
  return sha256(`${reference}${amountInCents}${currency}${WOMPI_INTEGRITY_KEY}`)
}

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase())
  const y = Buffer.from(b.toLowerCase())
  return x.length === y.length && timingSafeEqual(x, y)
}

function readPath(obj: any, path: string): unknown {
  return path.split(".").reduce((acc, key) => (acc == null ? undefined : acc[key]), obj)
}

/**
 * Verifica un evento de Wompi según su documentación:
 * SHA256(valores de signature.properties tomados de `data`, en orden + timestamp + secreto de eventos).
 * https://docs.wompi.co/docs/colombia/eventos/
 */
export function verifyWebhookSignature(event: any, checksumHeader?: string | null): boolean {
  if (!WOMPI_EVENT_SECRET) return false
  const properties: unknown = event?.signature?.properties
  const timestamp = event?.timestamp
  const received = checksumHeader || event?.signature?.checksum
  if (!Array.isArray(properties) || properties.length === 0 || timestamp == null || !received) return false

  const values = properties.map((prop) => {
    const value = readPath(event.data, String(prop))
    return value == null ? "" : String(value)
  })
  const expected = sha256(`${values.join("")}${timestamp}${WOMPI_EVENT_SECRET}`)
  return safeEqualHex(expected, String(received))
}

export function verifyDeployTrackerSignature(
  signature: string | null,
  timestamp: string | null,
  secretToken: string
): boolean {
  if (!signature || !timestamp) return false
  // Rechaza firmas de más de 5 minutos: esta firma no cubre el cuerpo, así que no debe poder reusarse.
  const ts = Number(timestamp)
  const tsMs = ts > 1e12 ? ts : ts * 1000
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) return false
  const expected = createHash("sha256")
    .update(`${secretToken}:${timestamp}`)
    .digest("hex")
  return safeEqualHex(expected, signature)
}

export type { WompiError }
