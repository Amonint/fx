# Plan: agente de BI completo

Cliente de referencia: marketing de la UTPL. Pauta en Meta, TikTok, LinkedIn y X; matrícula en un CRM (HubSpot).
Dolor: hoy descargan datos red por red y los cargan a mano en Power BI. El sistema debe **trabajar solo** y **no equivocarse**.

## Reglas para todos

- Trabaja solo dentro de `examples/bi-agent`. No uses skills de superpowers.
- UI en español, muy visual, con la estética actual (componentes de `src/components/ui`, tokens de `src/index.css`, tarjetas, ECharts). Sin emojis. Revisa en claro y oscuro si existe tema oscuro.
- Sin dependencias nuevas: Node (`node:sqlite`, `node:crypto`) y lo ya instalado bastan.
- Datos de demostración etiquetados como tales en la UI. Nada de cifras fijas escritas a mano.
- Cada lógica nueva con su test en `test/*.test.mjs`. `npm test` y `npm run build` en verde antes de reportar.
- Arranque local: `node --env-file=.env --env-file=.env.local node_modules/astro/bin/astro.mjs dev --port <libre, no 4321>`. Detén tu servidor al terminar (`astro dev stop`).
- No hagas push ni PR. No imprimas ni copies las claves de `.env`.
- Node local es 22.

## Fase 1: cimientos (un agente)

1. **Métricas con una sola definición.** Corrige `meta_ctr` (hoy `AVG(ctr)`; debe ser `SUM(clicks)/SUM(impressions)`) y cualquier otro promedio de ratios (CTR, CPC, CPM, también en `export-catalog.mjs`). Dashboard, chat y exportación usan la misma.
2. **Periodos resueltos por código.** «Últimos 7 días» son 7 días cerrados, hasta ayer. La herramienta del agente recibe un preset o rango y el código calcula las fechas.
3. **Tabla unificada de pauta** (todas las redes): fecha, red, cuenta, campaña, conjunto, anuncio, inversión, impresiones, clics, leads.
4. **CRM de demostración**: leads y matrículas con nombre de campaña (nomenclatura tipo `MKT MEL 2026-1 HOMOLOGACION`), zona (1 a 7), ciudad, centro, carrera, estado y fecha. Los nombres de campaña deben coincidir con los de la pauta, con algunos casos sin coincidencia a propósito para mostrarlos.
5. **Frescura**: fecha de última sincronización consultable por API.
6. **Esqueleto** para la fase 2, para que tres agentes trabajen en paralelo sin pisarse: rutas en `useHashRoute.ts`, entradas en `Sidebar.tsx`, vistas vacías (`SyncView`, `AlertsView`, `CrmView`, `UsersView`, `MemoryView`) enrutadas en `AppShell.tsx`, y tablas de `appStore.mjs` que cada una necesite.
7. **Preguntas de referencia**: al menos 15 preguntas con SQL verificado y resultado esperado, como test determinista.

## Fase 2: tres agentes en paralelo (mismo worktree, sin commits)

Cada uno toca solo sus archivos. Si necesita cambiar uno compartido (`database.mjs`, `appStore.mjs`, `Sidebar.tsx`, `useHashRoute.ts`, `AppShell.tsx`), que sea un cambio mínimo y releyendo el archivo justo antes.

- **A. Automatización**: sincronización programada (06:00, 12:00, 18:00, configurable, con botón «Sincronizar ahora» e historial); informe diario generado desde los datos (reemplaza `dailyBriefing.ts`); ritmo contra meta (inversión y leads necesarios, proyección simple sin machine learning); alertas (CPL sobre umbral, anuncio sin leads, sincronización fallida) con panel y contador.
- **B. Datos y control**: vista CRM visual (embudo, mapa o ranking por zona/ciudad/centro/carrera); cruce pauta contra CRM por nombre de campaña (costo por matrícula, campañas sin cruce visibles); login y usuarios con rol y permiso por red/cuenta, aplicado en el servidor a todas las APIs y al agente. Contraseñas con `scrypt`, cookie `HttpOnly` y `SameSite`. El feed de Power BI sigue con su token. Primer administrador por variable de entorno o pantalla de alta inicial.
- **C. Power BI y memoria**: en Integraciones, panel para configurar qué se exporta (redes, dataset, campos, estructura, formato) sin salir de la pestaña; **un feed unificado** con todas las redes y el cruce CRM, para no descargar red por red; guía de conexión y vista previa. Memoria: conversación con contexto (hoy cada petición crea un agente nuevo) y página «Memorias» para ver, editar y borrar lo que el agente recuerda, con una herramienta del agente para guardar hechos.

## Fuera de alcance

Modelos de machine learning, pausar anuncios o mover presupuesto desde el agente, redes nuevas.

## Contratos de la fase 1 (usar en la fase 2)

### Datos de negocio (`.data/bi.sqlite`, solo lectura, demo)

- Vista `pauta_diaria(date, network, account_name, campaign_name, adset_name, ad_name, spend, impressions, clicks, leads)`. `network`: `meta|tiktok|linkedin|x`. `leads` es `NULL` en X (no los reporta). Solo cuentas en USD. Es la unión de `meta_ad_insights` (así una sincronización de Meta se refleja sola) y la tabla `pauta_redes`.
- Tabla `crm_leads(id, date, campaign_name, zona, ciudad, centro, carrera, estado, enrolled_date)`. `estado`: `nuevo|contactado|inscrito|matriculado|descartado`. Casos sin cruce a propósito: `MKT MAD 2026-1 MARCA`, las de X y varias de LinkedIn sin leads (solo pauta) y `CRM_ONLY_CAMPAIGNS` (solo CRM).
- Si cambias tablas, sube `SCHEMA_VERSION` en `database.mjs` (fuerza a resembrar).

### Funciones

- `src/lib/metrics.mjs`: `METRICS.{ctr,cpc,cpm,cpl,frequency}` (CTR en porcentaje), `PAUTA_CPL` (CPL entre redes, excluye gasto sin leads reportados), `metricSql(nombre, 'alias.')`. No escribas ratios a mano ni uses `AVG` sobre ellos.
- `src/lib/export-catalog.mjs`: `resolveDatePreset(preset, {since, until}, now?)` devuelve fechas inclusivas en UTC; `PERIOD_PRESETS`.
- `src/lib/crm.mjs`: `crossPautaCrm({since, until, networks?})` es el único cruce pauta contra CRM: `campaign_name, networks, spend, impressions, clicks, platform_leads, cpl, crm_leads, enrollments, cost_per_crm_lead, cost_per_enrollment, match ('ambos'|'solo_pauta'|'solo_crm')`. Con `networks` no devuelve filas `solo_crm`.
- `src/lib/database.mjs`: `queryDatabase(sql, params?)`, `scopePauta(db, redes)` (vista temporal que recorta `pauta_diaria`), `configureAgentLimits({domains, rows})`. Dominios: `meta_ads, instagram, tiktok, linkedin, x, crm`.
- `src/lib/syncState.mjs`: `recordSync({source, status:'ok'|'error', rows, error, startedAt})`, `getFreshness()`, `SOURCES` (`meta, tiktok, linkedin, x, crm`).
- Agente: `run_bi_query` acepta `period: {preset, since?, until?}` y el SQL usa `:since` y `:until`; el informe incluye `period`.

### Rutas y vistas

- API: `GET /api/sync/status` devuelve `{sources:[{source, syncedAt, demo, status, error}], lastSyncedAt}`.
- Hash: `#/sincronizacion` (`SyncView`), `#/alertas` (`AlertsView`), `#/crm` (`CrmView`), `#/usuarios` (`UsersView`), `#/memorias` (`MemoryView`). Falta el contador de alertas en `Sidebar.tsx` (agente A).

### Tablas de la app (`appStore.mjs`)

- A: `sync_runs`, `goals`, `alerts` (`dedupe_key` único). El horario va en `setSetting('sync_schedule', …)`.
- B: `users` (rol `admin|viewer`), `user_scopes(user_id, network, account_name='*')`, `sessions`.
- C: `memories`, `conversations`, `messages`. La configuración de exportación va en `setSetting('powerbi_export', …)`.

### Pendiente conocido

- B: `configureAgentLimits` es estado global del proceso; con usuarios debe pasar a ser por petición. `scopePauta` recorta por red, no por cuenta, y no recorta `crm_leads` ni las tablas propias de cada red.
- El dashboard de Meta lee `ads_insights` (mock de Graph) y el chat, la exportación y el cruce leen `meta_ad_insights`: son dos generadores distintos y sus totales difieren cerca de un 2 %.
- Los dashboards de TikTok, LinkedIn y X siguen con sus periodos fijos; `pauta_diaria` desplaza esas fechas para terminar hoy.
- «Hoy» es el día UTC: desde las 19:00 de Ecuador ya cuenta como el día siguiente.
