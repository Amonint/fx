# Alineación del demo Analista de pauta con expectativas de mercado

Fecha: 16 dic 2026. Objetivo: validar que el demo Grokbot-BI (Inicio, Tablero, Campañas, Informes, Datos, Configuración) encaja con lo que compran equipos de growth/agencias LATAM, sin posicionarlo como Databricks Genie.

## Fuentes de mercado (2025–2026)

- [Cometly Marketing Analytics](https://www.cometly.com/demo/marketing-analytics): un número reconciliado (pipeline/CAC/ROAS), chat sobre datos reales, digests a Slack/correo, demo con OAuth y cifras del cliente.
- [MVP.dev Multi-Brand ROAS Pulse](https://mvp.dev/demos/multi-brand-roas-pulse/): pacing vs presupuesto, anomalías con acciones sugeridas, briefing narrativo del lunes generado desde los números en pantalla.
- [Two Minute Reports](https://twominutereports.com/): plantillas + envíos programados + briefings de IA por correo.
- [Whatagraph](https://whatagraph.com/marketing-reporting-software): horarios de reporte, revisión humana antes de enviar al cliente.
- [Kreel Reports](https://kreel.ai/product/reports): brief semanal/diario calculado desde el mismo warehouse que el dashboard; plantillas; aprobación antes de publicar; demo con marca ficticia sin etiquetar «sintético» en la UI.

## Qué debe demostrar el demo (checklist)

| Expectativa del comprador | Cómo lo cubre este demo | Estado |
| --- | --- | --- |
| Misma cifra en inicio, tablero y chat | Hechos SQL (`facts` / `dailyReport`) + catálogo `__bi_*` + Asistente | Cubierto |
| Briefing proactivo del día cerrado | `/api/briefing` + resumen en Inicio (Gemini si hay clave; si no, composición desde SQL) | Cubierto |
| Ritmo vs meta/presupuesto sin coaching vacío | Headline Tablero: conversiones/meta · inversión (%) | Cubierto |
| Drill de campañas | `#/campanas` (pauta / embudo / CRM) | Cubierto (sin reescritura) |
| Plantillas + envíos programados | `#/informes/plantillas`, `#/informes/programados`, seed SQL | Cubierto |
| Configuración de perfil/notificaciones creíble | Andrea Andrade / Oderbiz, matriz app×correo, no molestar UTC-5 | Cubierto |
| Cruce pauta×CRM | Datos · Cruce | Cubierto (sin rediseño) |
| No decir «datos sintéticos» en producto | Copy corporativo; tests de copy prohibida | Cubierto |
| No vender Genie/warehouse genérico | Visión de producto: analista de pauta, no BI genérico | Cubierto |

## Gaps honestos (no bloquear el demo)

1. El correo de envíos programados se guarda; no hay worker SMTP real (botón «envío simulado»).
2. El briefing con LLM requiere `GEMINI_API_KEY`; sin clave sigue siendo texto de hechos SQL.
3. Escritura en campañas (pausar/presupuesto) sigue fuera de fase (guardarraíles).
4. Multi-marca / multi-cliente agency view no está en este paquete.

## Veredicto

El demo está alineado con el patrón de mercado 2025–2026: **una verdad numérica + briefing del día + pacing + plantillas/envíos + configuración de cuenta**, presentado como consola de growth, no como chat sobre warehouse. Listo para enseñar al cliente como propuesta Analista de pauta / Grokbot BI.
