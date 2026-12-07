-- Fase 1 (seguridad): tabla para el límite de peticiones.
-- Ejecutar una vez en Neon (SQL Editor) antes o justo después de desplegar.
-- Si la tabla no existe, la app sigue funcionando pero sin límite de peticiones.
CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now()
);
