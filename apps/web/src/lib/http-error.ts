/**
 * Error que las rutas convierten en respuesta HTTP (ver apiError en lib/api-auth.ts).
 * Así un helper puede cortar la ejecución con `throw` sin repetir ifs.
 */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
