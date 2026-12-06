# Acciones por tomar por el usuario

> Lista de cosas que dependen de ti y que Claude no puede hacer por ti
> (API keys, configuraciones, decisiones, accesos, datos del cliente).
> Claude la actualiza en cada sesión. Revísala al retomar el proyecto.
> Formato de cada ítem: `- [ ] AAAA-MM-DD — **Qué hacer.** Por qué: … Dónde/con quién: … Bloquea: …`

## Pendiente del usuario

- [ ] 2026-12-06 — **Aprobar el plan de la auditoría para venta (fases 1 a 3).** Por qué: Claude no cambia código hasta tu aprobación. Dónde/con quién: hilo "Preparar Noticias por categorías para venta" y el informe de auditoría. Bloquea: todos los arreglos de seguridad y pagos.
- [ ] 2026-12-06 — **Confirmar cómo se despliega Fin Hormiga (¿Vercel + Neon + Wompi + DeployTracker?) y, si se puede, agregar ese repositorio al proyecto.** Por qué: replicar el mismo patrón de despliegue. Dónde/con quién: ajustes del proyecto en Claude, sección repositorios. Bloquea: README de despliegue y configuración final.
- [ ] 2026-12-06 — **Definir el precio del plan Pionero Cofundador (hoy 10.000 COP, dice "50% de descuento" sobre Pro de 110.000 COP) y el número de cupos.** Por qué: el precio actual no cuadra con el descuento anunciado. Dónde/con quién: decisión tuya. Bloquea: corregir precios y comerciales.
- [ ] 2026-12-06 — **Elegir el dominio definitivo de la app.** Por qué: hoy se mezclan excelparaejecutivos.net y vercel.app; OAuth de Google y LinkedIn necesitan la URL final. Dónde/con quién: tu registrador de dominios y Vercel → Domains. Bloquea: SEO, OAuth en producción, comerciales.
- [ ] 2026-12-06 — **Cargar en Vercel las variables de Wompi de producción y el secreto de cron: `NEXT_PUBLIC_WOMPI_PUB_KEY`, `WOMPI_PRIV_KEY`, `WOMPI_INTEGRITY_KEY`, `WOMPI_EVENT_SECRET`, `WOMPI_API_URL`, `CRON_SECRET`.** Por qué: sin ellas los pagos usan sandbox o no funcionan. Dónde/con quién: Vercel → Settings → Environment Variables; llaves en el panel de comercios de Wompi. Bloquea: cobrar a clientes.
- [ ] 2026-12-06 — **Decidir plan de Vercel: Pro (cron cada pocos minutos y uso comercial) o cron externo.** Por qué: en Hobby los posts programados solo salen a las 7 a.m. y Hobby no permite uso comercial. Dónde/con quién: Vercel → Billing. Bloquea: publicación a la hora exacta.
- [ ] 2026-12-06 — **Confirmar el estado de la aprobación de LinkedIn para publicar en páginas de empresa (Community Management API).** Por qué: los scopes de organización se revirtieron por no estar autorizados. Dónde/con quién: LinkedIn Developer Portal → tu app → Products. Bloquea: vender la función de páginas de empresa.
- [ ] 2026-12-06 — **Entregar datos para páginas legales: nombre o razón social, NIT o cédula, correo de contacto y ciudad.** Por qué: Términos, Privacidad (Ley 1581) y Reembolsos los exigen LinkedIn, Google y la ley. Dónde/con quién: responder en el hilo. Bloquea: páginas legales y aprobación OAuth.
- [ ] 2026-12-06 — **Elegir proveedor de facturación electrónica DIAN.** Por qué: cada cobro en Colombia requiere factura electrónica. Dónde/con quién: tu contador o proveedor (Siigo, Alegra, etc.). Bloquea: cobro formal.

## Pendiente de la IA

- [ ] 2026-12-06 — **Fase 1: corregir los 7 bloqueantes de seguridad y pagos (autorización en APIs, unión de cuentas, firma webhook Wompi, test-activate, activación por referencia, vencimiento/renovación, nombres de variables).** Bloqueado por: aprobar el plan de la auditoría. Siguiente paso: abrir PR en cuanto Jho apruebe.
- [ ] 2026-12-06 — **Fase 2: páginas legales, SEO, analítica, Sentry, /contact, limpieza del repositorio y README de despliegue.** Bloqueado por: aprobar el plan; datos para páginas legales; dominio definitivo. Siguiente paso: empezar al terminar la fase 1.
- [ ] 2026-12-06 — **Fase 3: funciones de conversión (primer post en 60 s, prueba de 7 días, reporte semanal, pago anual) y producción de comerciales.** Bloqueado por: aprobar el plan; precio del plan Pionero. Siguiente paso: priorizar con Jho.

## Hecho

_(Aquí se mueven los ítems resueltos.)_
