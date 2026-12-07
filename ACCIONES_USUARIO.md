# Acciones por tomar por el usuario

> Lista de cosas que dependen de ti y que Claude no puede hacer por ti
> (API keys, configuraciones, decisiones, accesos, datos del cliente).
> Claude la actualiza en cada sesión. Revísala al retomar el proyecto.
> Formato de cada ítem: `- [ ] AAAA-MM-DD — **Qué hacer.** Por qué: … Dónde/con quién: … Bloquea: …`

## Pendiente del usuario

- [ ] 2026-12-06 — **Confirmar cómo se despliega Fin Hormiga (¿Vercel + Neon + Wompi + DeployTracker?) y, si se puede, agregar ese repositorio al proyecto.** Por qué: replicar el mismo patrón de despliegue. Dónde/con quién: ajustes del proyecto en Claude, sección repositorios. Bloquea: README de despliegue y configuración final.
- [ ] 2026-12-06 — **Definir el precio del plan Pionero Cofundador (hoy 10.000 COP, dice "50% de descuento" sobre Pro de 110.000 COP) y el número de cupos.** Por qué: el precio actual no cuadra con el descuento anunciado. Dónde/con quién: decisión tuya. Bloquea: corregir precios y comerciales.
- [ ] 2026-12-06 — **Elegir el dominio definitivo de la app.** Por qué: hoy se mezclan excelparaejecutivos.net y vercel.app; OAuth de Google y LinkedIn necesitan la URL final. Dónde/con quién: tu registrador de dominios y Vercel → Domains. Bloquea: SEO, OAuth en producción, comerciales.
- [ ] 2026-12-06 — **Cargar en Vercel las variables de Wompi de producción y el secreto de cron: `NEXT_PUBLIC_WOMPI_PUB_KEY`, `WOMPI_PRIV_KEY`, `WOMPI_INTEGRITY_KEY`, `WOMPI_EVENT_SECRET`, `WOMPI_API_URL`, `CRON_SECRET`.** Por qué: sin ellas los pagos usan sandbox o no funcionan. Dónde/con quién: Vercel → Settings → Environment Variables; llaves en el panel de comercios de Wompi. Bloquea: cobrar a clientes.
- [ ] 2026-12-06 — **Decidir plan de Vercel: Pro (cron cada pocos minutos y uso comercial) o cron externo.** Por qué: en Hobby los posts programados solo salen a las 7 a.m. y Hobby no permite uso comercial. Dónde/con quién: Vercel → Billing. Bloquea: publicación a la hora exacta.
- [ ] 2026-12-06 — **Confirmar el estado de la aprobación de LinkedIn para publicar en páginas de empresa (Community Management API).** Por qué: los scopes de organización se revirtieron por no estar autorizados. Dónde/con quién: LinkedIn Developer Portal → tu app → Products. Bloquea: vender la función de páginas de empresa.
- [ ] 2026-12-06 — **Entregar datos para páginas legales: nombre o razón social, NIT o cédula, correo de contacto y ciudad.** Por qué: Términos, Privacidad (Ley 1581) y Reembolsos los exigen LinkedIn, Google y la ley. Dónde/con quién: responder en el hilo. Bloquea: páginas legales y aprobación OAuth.
- [ ] 2026-12-06 — **Elegir proveedor de facturación electrónica DIAN.** Por qué: cada cobro en Colombia requiere factura electrónica. Dónde/con quién: tu contador o proveedor (Siigo, Alegra, etc.). Bloquea: cobro formal.
- [ ] 2026-12-07 — **Revisar y fusionar el PR de la fase 1 (seguridad y pagos).** Por qué: los arreglos no llegan a producción hasta que se fusionen. Dónde/con quién: GitHub, PR desde la rama `claude/project-thread-077fp1`. Bloquea: lanzar y cobrar.
- [ ] 2026-12-07 — **Crear en Vercel `TOKEN_ENCRYPTION_KEY` (texto largo aleatorio, no cambiarlo después) y confirmar `CRON_SECRET`.** Por qué: cifra los tokens de LinkedIn; sin `CRON_SECRET` los 3 cron jobs (publicar, analíticas, renovaciones) quedan bloqueados. Dónde/con quién: Vercel → Settings → Environment Variables. Bloquea: publicación automática y renovaciones. Nota: los nombres nuevos de Wompi son `NEXT_PUBLIC_WOMPI_PUBLIC_KEY` y `WOMPI_PRIVATE_KEY`; los viejos (`NEXT_PUBLIC_WOMPI_PUB_KEY`, `WOMPI_PRIV_KEY`) siguen funcionando.
- [ ] 2026-12-07 — **Ejecutar una vez `SQL/2026-12-07-rate-limits.sql` en Neon.** Por qué: crea la tabla del límite de peticiones; sin ella la app funciona pero sin ese límite. Dónde/con quién: Neon → SQL Editor. Bloquea: protección contra abuso de login e IA.
- [ ] 2026-12-07 — **Configurar en Wompi la URL de eventos `https://<dominio>/api/subscriptions/webhook` (o confirmar que DeployTracker la reenvía) y hacer un pago de prueba en sandbox.** Por qué: la activación de suscripciones depende de ese evento. Dónde/con quién: panel de comercios de Wompi → Desarrolladores → URL de eventos. Bloquea: activar planes pagados.

## Pendiente de la IA

- [ ] 2026-12-06 — **Fase 1: corregir los 7 bloqueantes de seguridad y pagos (autorización en APIs, unión de cuentas, firma webhook Wompi, test-activate, activación por referencia, vencimiento/renovación, nombres de variables).** Bloqueado por: revisar y fusionar el PR de la fase 1. Siguiente paso: PR abierto el 2026-12-07; atender comentarios y mover a Hecho al fusionarse.
- [ ] 2026-12-06 — **Fase 2: páginas legales, SEO, analítica, Sentry, /contact, limpieza del repositorio y README de despliegue.** Bloqueado por: datos para páginas legales; dominio definitivo. Siguiente paso: empezar al terminar la fase 1.
- [ ] 2026-12-06 — **Fase 3: funciones de conversión (primer post en 60 s, prueba de 7 días, reporte semanal, pago anual) y producción de comerciales.** Bloqueado por: precio del plan Pionero. Siguiente paso: priorizar con Jho.

## Hecho

- [x] 2026-12-06 — **Aprobar el plan de la auditoría para venta (fases 1 a 3).** Resuelto el 2026-12-07: Jho aprobó el plan.
