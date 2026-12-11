# Visión de producto: analista de performance de marketing (bi-agent + Treg)

Última revisión: 28 nov 2026. Estado: borrador para alinear equipo e ICP.

## Una frase

**Analista de performance de marketing para equipos en Latinoamérica que invierten fuerte en Meta (y WhatsApp): mismas cifras en dashboard, exportación y chat, con fuente y frescura visibles; acciones en campaña solo con aprobación explícita y cuando el motor analítico es confiable.**

## Problema

Los equipos de marketing gastan horas reconciliando CPL entre el Ads Manager, hojas de cálculo, Power BI y respuestas de un chat con IA. Las herramientas «todo en uno» prometen ejecutar campañas, creatividad y reporting, pero **sin datos confiables el agente se convierte en un riesgo** (recomendaciones creíbles y falsas).

## Para quién (hipótesis ICP, pendiente de validar)

| Segmento | Dolor principal | Señal de compra |
| --- | --- | --- |
| Agencia performance LATAM (educación, salud, inmobiliaria) | Reportes manuales por cliente, varias cuentas `act_*` | Pagan por ahorrar 5–10 h/semana de reporting |
| In-house growth con Meta + WhatsApp | No saben qué anuncio alimenta matrículas o ventas reales | Preguntan por CPL *y* por conversión downstream |
| Equipo pequeño sin analista dedicado | Usan Gemini/ChatGPT con datos pegados mal | Quieren SQL trazable y aprobación antes de actuar |

**North star (métrica de producto):** el usuario confía en una cifra clave (p. ej. CPL de la semana) **sin abrir otra pantalla** para contrastar.

## Qué no somos

- No somos una **agencia de IA** que reemplaza media buyer, copy y diseño el día uno.
- No competimos con **Databricks Genie** como BI genérico sobre un warehouse arbitrario.
- No somos un **marketplace de APIs** (eso es Treg); el valor está en **modelo de negocio, catálogo y confianza**.

## Arquitectura conceptual

```text
┌─────────────────────────────────────────────────────────────┐
│  bi-agent (tu producto)                                     │
│  UI · plan/aprobación · métricas humanas · feeds Power BI   │
│  Agente libfx → solo SQL contra warehouse local             │
└───────────────────────────┬─────────────────────────────────┘
                            │ lectura
┌───────────────────────────▼─────────────────────────────────┐
│  Warehouse (SQLite → Postgres por cliente)                  │
│  meta_ad_insights · breakdowns · __bi_* (catálogo)          │
└───────────────────────────▲─────────────────────────────────┘
                            │ escritura (ETL)
┌───────────────────────────┴─────────────────────────────────┐
│  Workers de sincronización (sin LLM)                        │
│  Presupuesto de llamadas · paginación · idempotencia        │
└───────────────────────────┬─────────────────────────────────┘
                            │ HTTPS + token
┌───────────────────────────▼─────────────────────────────────┐
│  Treg (proxy de herramientas y credenciales)                │
│  OAuth Meta · relay Graph / Marketing API · auditoría calls │
└─────────────────────────────────────────────────────────────┘
```

**Regla:** el LLM **no** llama a Treg en el camino feliz de una pregunta de BI. Treg alimenta el warehouse; el agente solo consulta tablas documentadas.

## Rol de cada pieza

| Pieza | Responsabilidad | Dueño del código |
| --- | --- | --- |
| Treg | OAuth, secretos en servidor, `GET /call/...`, saldo/BYOK, health de credenciales | Superdesign / self-host |
| ETL Meta | Normalizar Insights → esquema existente (`meta_ad_insights`, breakdowns) | `examples/bi-agent` |
| Catálogo `__bi_*` | Definiciones de métricas y SQL **escritos por personas** | Producto / datos del cliente |
| Agente libfx | `search_bi_catalog` + `run_bi_query`, plan → aprobar → ejecutar | `src/lib/tools.mjs` |
| UI | Dashboards, export, feeds, banner de frescura | React en Astro |

## Fases de producto

| Fase | Promesa al usuario | Criterio de salida |
| --- | --- | --- |
| **0 · Confianza** | «El número del chat coincide con el dashboard» | Misma CPL en Inicio, Meta y agente; agente operativo; export sin inflar desgloses |
| **1 · Datos reales** | «Conecté mi cuenta Meta y veo mis datos» | OAuth vía Treg + sync + banner `synced_at` |
| **2 · Analista diario** | «Cada mañana recibo el informe con causas» | Briefing generado desde SQL, no texto fijo |
| **3 · Copiloto con guardarraíles** | «Puedo pausar o mover presupuesto con un clic y registro» | Write vía Treg + aprobación + topes + reversión |
| **4 · Atribución extendida** | «Sé qué anuncio trae matrícula/venta» | CRM o hoja de matrículas cruzada (fuera de Meta API) |

Las fases 3–4 **no abren** hasta ≥90 % de acierto en un banco de 30–50 preguntas de referencia con SQL verificado (patrón documentado por Anthropic para analítica self-service).

## Principios de diseño

1. **Una sola verdad:** una función (o vista materializada) por KPI visible en más de una pantalla.
2. **Procedencia obligatoria:** cada respuesta del agente cita periodo, cuenta `act_*`, hora de sync y tablas.
3. **Separación analista / operador:** el chat analiza; jobs sin LLM sincronizan; otro flujo (fase 3) muta campañas.
4. **Skills de negocio, no skills de vendor:** documentación en markdown mantenida por el cliente (metas CPL, definición de lead).
5. **Honestidad en demo:** si los datos son mock o la conexión falló, la UI lo dice sin ambigüedad.

## Fuera de alcance (v1–v2)

- SEO/Semrush, UGC, doomscroll, recruiting (existen en Treg pero son otros JTBD).
- Comparativa multi-red con periodos distintos sin normalización explícita.
- Login multiusuario completo (puede llegar después; Treg ya modela orgs).
- Ejecución autónoma de campañas sin humano en el loop.

## Riesgos y mitigaciones

| Riesgo | Mitigación |
| --- | --- |
| Coste impredecible de Treg si el chat llama APIs | Sync batch; presupuesto por conexión |
| Respuestas LLM convincentes pero incorrectas | Banco de preguntas, SQL visible, aprobación de plan |
| Lock-in en Treg | BYOK + export del warehouse del cliente |
| Competencia en «marketing con IA» (YC, Lapis, etc.) | Posicionarse en **confianza LATAM performance**, no en «hacemos todo» |

## Decisiones abiertas

1. **Primer cliente piloto** (nombre, vertical, cuentas Meta).
2. **Hosted `treg.to` vs self-host** (compliance y quién paga el saldo).
3. **Warehouse:** SQLite por instalación al inicio; Postgres cuando haya sync concurrente o multi-cuenta.
4. **Modelo de negocio:** SaaS por cuenta, por asiento, o margen sobre consumo Treg.

## Documentos relacionados

- [Integración Treg (spike fase 1)](./treg-integration.md)
- [Contratos API Meta](./api-contracts/meta.md)
- Auditoría de solución: `informe-auditoria-bi-agent.md` (raíz del ejemplo)