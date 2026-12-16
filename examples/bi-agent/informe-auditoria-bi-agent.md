# Auditoría de UI: conectores y exportaciones — `fx-demo-bi-agent`

Proyecto: `~/Documents/fx/examples/bi-agent` (copia auditada en el box). Fecha: 16 nov 2026 (hora de Ecuador, UTC-5).
Alcance: solo interfaz de **conectores** y **exportaciones**. Se ignoran login, autenticación y registro.

## Resumen ejecutivo

La app tiene una buena base de dashboards (Meta Ads e Instagram), un agente de BI con plan/aprobación y un diálogo de exportación CSV/XLSX funcional, pero **toda la capa de conectores es simulada**: `ConnectionsView.tsx` solo cambia un estado local con `setTimeout` y números aleatorios, no hay credenciales, ni prueba de conexión, ni sincronización real, y las cuentas están fijas en código. En exportaciones, solo existe una descarga puntual de Meta Ads; faltan PDF, exportación de Instagram y de las respuestas del agente, historial, plantillas, compartir y envíos programados, y además **el export con desagregación (edad/género, país, plataforma) infla las cifras entre 8 y 12 veces**, lo que hay que corregir antes que cualquier otra cosa. Tests: 30/30 pasan y el build compila, pero `astro check` reporta 47 errores de tipos y ningún test cubre exportaciones ni conectores.

## Qué existe hoy

### Conectores
- **`src/components/ConnectionsView.tsx`**: pantalla “Conexiones & Fuentes” con tarjetas para Meta Ads e Instagram (disponibles), TikTok/LinkedIn/Google Ads (“Próximamente”) y una “Base de datos personalizada” (`WarehouseCard`). El texto lo admite: “Las conexiones de esta demo son simuladas” (L91).
  - `useMockConnection()` (L13-26): `setTimeout(900ms)` → `connected`, `lastSync = new Date()`, `records += random`. No llama a ningún endpoint.
  - `WarehouseCard` (L54-85): selector de frecuencia (`06:00,12:00,18:00` / diaria / semanal) guardado solo en `useState`; se pierde al recargar y no programa nada.
  - El estado de conexión no se comparte: `AppShell` siempre arranca en `connections` (L10) y el botón “Ver cuentas →” (L96) avanza aunque nada esté conectado.
- **`src/components/AccountsView.tsx`**: lista de cuentas **fija en código** (`accounts`, L9-12: “Meta Ads — Cuenta demo”, “Instagram — Cuenta demo”).
- **Backend de datos (`src/lib/database.mjs`)**: única fuente real = SQLite. `openDatabase()` (L655-659) abre `BI_SQLITE_PATH` en solo lectura o, si no existe, **regenera en memoria la base demo en cada llamada** (~200 ms medidos por llamada). Los datos de Meta/Instagram son un mock determinista (`buildMetaAdInsights`, L39; `buildInstagram*`, L242-306). El catálogo semántico vive en tablas `__bi_*` (L431-435).
- **Credenciales**: solo `GEMINI_API_KEY`/`GEMINI_MODEL` por variable de entorno (`src/lib/gemini.mjs`, L3-22). No existe ningún almacenamiento ni UI de credenciales de fuentes.
- **APIs de datos**: `src/pages/api/meta-dashboard.ts` (GET opciones de filtro, POST KPIs/breakdowns) y `src/pages/api/instagram-dashboard.ts` (GET). No existe ningún endpoint de conexiones.

### Exportaciones
- **`src/components/ExportDialog.tsx`**: diálogo “Exportar reporte de Meta Ads” con nivel (campaña/conjunto/anuncio), desagregación, rango de fechas (presets + personalizado), checklist de campos y formato **CSV o XLSX**; descarga vía blob (`handleDownload`, L31-62). Solo se monta en la pestaña “Resumen” de Meta (`AccountDashboardView.tsx`, L65).
- **`src/pages/api/export.ts`**: GET devuelve el catálogo; POST genera CSV (`toCsv`, L9-16) o XLSX con la librería `xlsx` (L57-66). El nombre de archivo es `meta-ads-export-<desde>_a_<hasta>.<ext>` (L49).
- **`src/lib/export-catalog.mjs`**: niveles, 17 campos, 4 desagregaciones y presets de fecha; `resolveDatePreset()` (L44-55).
- **`src/lib/database.mjs` → `getMetaExportRows()`** (L1108-1174): arma el SQL de exportación.
- **`docs/meta-ads-insights-catalog.md`**: catálogo de campos/breakdowns de la API real de Meta pensado para mapear a la UI.
- **Gráficos**: `src/lib/echarts-options.mjs` L15 activa `toolbox.saveAsImage` → cada gráfico ECharts permite descargar un PNG suelto. Es la única exportación visual que hay.
- El README todavía dice que el ejemplo “no incluye … exports” (README.md, última línea): está desactualizado.

## Carencias priorizadas

Formato: **Qué falta** · **Dónde** (archivo existente o nuevo) · **Evidencia actual**.

### P0 — Críticas para madurez

**Conectores**

1. **Conexión real a fuentes (sin simulación).** Hay que sustituir `useMockConnection` por llamadas a un backend de conexiones, con estado persistido.
   - Dónde: `src/components/ConnectionsView.tsx` (reescribir `ConnectorCard`/`WarehouseCard`); nuevo `src/lib/connections.mjs` (modelo + persistencia, p. ej. tabla SQLite `connections` en una base de la app separada de la de datos); nuevos endpoints `src/pages/api/connections/index.ts` (GET listar / POST crear), `src/pages/api/connections/[id].ts` (GET/PATCH/DELETE).
   - Evidencia: `ConnectionsView.tsx` L13-26 (`setTimeout` + `Math.random`), L91 “simuladas”. No existe ningún `api/connections*`.

2. **Formulario de alta/edición de conexión con gestión de credenciales.** Para Meta/Instagram: botón OAuth “Conectar con Facebook”, selector de Business/Ad Account/página de IG, estado del token y su caducidad (los tokens de Meta caducan), y reautorizar. Para base de datos: tipo de motor (SQLite hoy; Postgres/MySQL/BigQuery/Snowflake después), host/puerto/base/usuario/contraseña o archivo, SSL, campos enmascarados, “Guardar” y “Eliminar”. Los secretos se cifran en el servidor y nunca vuelven al navegador.
   - Dónde: nuevo `src/components/connections/ConnectionFormDialog.tsx` (variantes `MetaOAuthForm.tsx`, `DatabaseForm.tsx`); nuevo `src/lib/secrets.mjs`; endpoints `src/pages/api/connections/oauth/meta/start.ts` y `callback.ts`.
   - Evidencia: la única credencial es `GEMINI_API_KEY` por entorno (`gemini.mjs` L18-22); la base personalizada solo se configura con `BI_SQLITE_PATH` (`database.mjs` L656). `WarehouseCard` no tiene ni un campo de conexión (L54-85).

3. **Botón “Probar conexión” y errores visibles.** Validar credenciales/ruta antes de guardar y mostrar el error concreto (credencial inválida, permiso insuficiente, archivo inexistente, tablas faltantes).
   - Dónde: `ConnectionFormDialog.tsx` + nuevo `src/pages/api/connections/[id]/test.ts`.
   - Evidencia: `openDatabase()` (`database.mjs` L657-658) **vuelve en silencio a la demo** si `BI_SQLITE_PATH` no existe (verificado: ruta inexistente → 8 tablas demo). Con una SQLite real sin tablas `meta_*`/`__bi_*`, verificado en el box: `searchBiCatalog`/`queryDatabase` fallan con “no such table: __bi_tables” y `getMetaOverview` con “no such table: meta_ad_insights”. La UI no captura nada de esto: `AccountsView.loadSummary` (L20-27) lee `data.kpis` sin comprobar `response.ok`, y `AccountDashboardView` (L42-50, L115-117) hace `fetch` sin `.catch` (la pantalla queda en blanco o en “skeleton” para siempre).

4. **Lista de cuentas derivada de las conexiones.** Las cuentas deben salir de lo que el usuario conectó (varias cuentas publicitarias por conexión, varias bases), con estado por cuenta.
   - Dónde: `src/components/AccountsView.tsx` (sustituir el array `accounts` por `GET /api/connections/:id/accounts`); `AppShell.tsx` debe arrancar en “cuentas” si ya hay conexiones activas y bloquear “Ver cuentas →” si no hay ninguna.
   - Evidencia: `AccountsView.tsx` L9-12 (cuentas fijas); `AppShell.tsx` L10 (siempre empieza en `connections`); `ConnectionsView.tsx` L96 (continúa sin validar).

5. **Estado de salud y sincronización real.** Por conexión: último sync OK, último error, filas sincronizadas, siguiente ejecución, botón “Sincronizar ahora” que lance un job real y muestre su progreso.
   - Dónde: nuevo `src/components/connections/ConnectionStatusBadge.tsx` y `SyncStatusPanel.tsx`; nuevo `src/lib/sync/meta.mjs`, `src/lib/sync/instagram.mjs` (ETL Graph API → tablas `meta_*`/`instagram_*` que ya existen); endpoint `src/pages/api/connections/[id]/sync.ts`.
   - Evidencia: “última sync” y “registros” son `new Date()` y un número aleatorio (`ConnectionsView.tsx` L21-22, L65). El esquema destino ya existe (`database.mjs` L311-430), pero no hay nada que lo llene desde una API real.

**Exportaciones**

6. **Corregir cifras infladas en exportaciones con desagregación (bug de datos que se ve en la UI).** Con breakdown, `getMetaExportRows` hace JOIN contra la tabla de desglose pero sigue sumando las métricas de `meta_ad_insights` (`${f.agg}(i.${f.column})`, L1154). Así, cada segmento recibe el total del anuncio.
   - Verificado en el box (campaña Leads_Posgrados_Q1, histórico completo): sin desagregar, inversión = 62.720,99 y leads = 4.508. Con “Edad y género”, la suma de los 12 segmentos da 741.981,25 y 53.427 leads (**×11,8**). Con “País”, 519.510,74 (**×8,3**).
   - Dónde: `src/lib/database.mjs` `getMetaExportRows()` L1137-1155. Hay que usar las columnas del desglose (`b.impressions`, `b.leads`, `g.spend`, `p.spend`…) y, en el diálogo, deshabilitar los campos que ese desglose no tiene (p. ej. `spend` no existe en `meta_audience_breakdown`). Añadir el test correspondiente en `test/bi.test.mjs`.

7. **Exportación a PDF del dashboard y de los reportes.** Un PDF con portada (cuenta, filtros, periodo), KPIs, gráficos y tablas.
   - Dónde: opción “PDF” en `ExportDialog.tsx` (L126-133) y nuevo `src/components/export/DashboardPdfButton.tsx`; generación en el servidor en el nuevo `src/pages/api/export/pdf.ts` (p. ej. Playwright/Chromium sobre una ruta de impresión nueva, `src/pages/print/[account].astro`, o en el cliente con `echarts.getDataURL` + jsPDF).
   - Evidencia: los formatos se limitan a `csv|xlsx` (`ExportDialog.tsx` L130-131; `export.ts` L26). Enviar `format:"pdf"` hoy cae en silencio a CSV. Solo existe PNG por gráfico (`echarts-options.mjs` L15).

8. **Exportar lo que se está viendo en todas las vistas, no solo en Meta → Resumen.** Hace falta un botón de exportar en Creatividades, Audiencia, Comercial, Avanzado y en las 3 vistas de Instagram.
   - Dónde: `AccountDashboardView.tsx` (el `ExportDialog` solo está en L65; `InstagramAccountDashboard` L111-144 no tiene ninguno); `ExportDialog.tsx` debe aceptar una prop `source: 'meta' | 'instagram'` y una prop de vista; hay que ampliar `export-catalog.mjs` con un catálogo de Instagram y `api/export.ts` con su rama.
   - Evidencia: `getMetaExportRows` es el único generador; `api/instagram-dashboard.ts` no tiene export; el título del diálogo está fijado a “Exportar reporte de Meta Ads” (L71).

9. **Exportar el resultado del agente de IA.** Cada respuesta (`BiChart`/`RecordsTable`) debería tener “Descargar CSV/XLSX”, “Copiar SQL” y “Descargar PDF/PNG”, e indicar si la vista previa está truncada.
   - Dónde: `src/components/BiChart.tsx` (barra de acciones junto al selector “Visualization”, L62-70) y `src/components/RecordsTable.tsx`; nuevo endpoint `src/pages/api/report/export.ts` que **vuelva a ejecutar el SQL validado sin el límite de vista previa**.
   - Evidencia: `queryDatabase` corta a 100 filas (`database.mjs` L7, L744-747) y `tools.mjs` L63-66 solo avisa con un texto. El informe ya trae `sql`, `columns` y `rows` (`tools.mjs` L50-62), pero la UI no ofrece descargarlos.

### P1 — Importantes

**Conectores**

10. **Explorador de esquema/catálogo.** Una vista para ver tablas, columnas, tipos, relaciones, métricas oficiales y consultas verificadas de cada conexión, y editar descripciones y sinónimos (que mejoran al agente).
    - Dónde: nuevo `src/components/connections/SchemaBrowser.tsx` y `MetricCatalogEditor.tsx`; endpoints `src/pages/api/connections/[id]/schema.ts` y `catalog.ts`.
    - Evidencia: `getSchema()` existe (`database.mjs` L671-682) pero ningún endpoint ni componente lo usa; el catálogo `__bi_*` (L431-435) solo se puebla en código y lo usa el agente (`searchBiCatalog`, L688). Una SQLite externa sin `__bi_*` deja al agente inservible (verificado).

11. **Asistente de onboarding del catálogo para bases personalizadas.** Proponer las tablas `__bi_*` automáticamente a partir del esquema y dejar que el usuario las revise.
    - Dónde: nuevo `src/components/connections/CatalogSetupWizard.tsx` + `src/lib/catalog-bootstrap.mjs`.
    - Evidencia: `validateCatalogTables` (`database.mjs` L729-736) rechaza cualquier tabla que no esté documentada.

12. **Programación de sincronización persistente y real.** El selector de frecuencia de `WarehouseCard` tiene que guardarse en el servidor y ejecutarse con un planificador. Hace falta zona horaria, ventana de reintento y la opción de pausar o reanudar.
    - Dónde: `ConnectionsView.tsx` L91-112 → nuevo `src/components/connections/SyncScheduleForm.tsx`; nuevo `src/lib/scheduler.mjs`.
    - Evidencia: `useState('06:00,12:00,18:00')` (L56) no persiste ni dispara nada.

13. **Historial de sincronizaciones y log de errores por conexión,** con duración, filas, error y botón “reintentar”.
    - Dónde: nuevo `src/components/connections/SyncHistoryTable.tsx`; endpoint `src/pages/api/connections/[id]/runs.ts`.
    - Evidencia: no existe ningún registro de ejecuciones.

14. **Indicador de fuente y frescura en los dashboards.** Por ejemplo: “Datos de: Meta Ads · act_… · actualizado hace 2 h”, aviso de datos de demostración o desactualizados, y enlace a la conexión.
    - Dónde: nuevo `src/components/DataSourceBanner.tsx` dentro de `AccountDashboardView.tsx` (encabezado, L148-152).
    - Evidencia: hoy solo muestra `account.name` (L151). El agente recibe “account_id demo” en texto (`AccountDashboardView.tsx` L103, L138).

15. **Permisos/alcances de Meta visibles.** Mostrar qué permisos se concedieron (`ads_read`, `instagram_manage_insights`, `pages_read_engagement`…) y cuáles faltan para cada pestaña.
    - Dónde: `ConnectionFormDialog.tsx` / `ConnectionStatusBadge.tsx`.
    - Evidencia: no existe ningún manejo de permisos.

**Exportaciones**

16. **Exportaciones programadas (envíos recurrentes).** Crear, editar, pausar y borrar programaciones: reporte, formato, frecuencia, hora y zona horaria, destinatarios por email, Slack o webhook, y asunto o mensaje.
    - Dónde: nuevo `src/components/export/ScheduledExportsView.tsx` y `ScheduleExportDialog.tsx` (con botón “Programar” en `ExportDialog.tsx`, junto a “Descargar”, L140-142); nuevo `src/pages/api/export/schedules.ts`; reutilizar `src/lib/scheduler.mjs`.
    - Evidencia: `ExportDialog` solo descarga en el momento (L31-62).

17. **Historial de exportaciones.** Una lista con quién, cuándo, qué parámetros, formato, tamaño y estado, y la opción de volver a descargar o repetir con los mismos parámetros.
    - Dónde: nuevo `src/components/export/ExportHistory.tsx`; endpoint `src/pages/api/export/history.ts`; almacenar archivos en `data/exports/`.
    - Evidencia: `api/export.ts` genera el archivo en memoria y no guarda nada (L51-66).

18. **Plantillas o presets de exportación guardados.** Guardar una combinación de nivel, campos, desagregación y rango con un nombre (p. ej. “Reporte semanal CPL por país”) y cargarla con un clic.
    - Dónde: `ExportDialog.tsx` (selector “Plantilla” arriba del formulario + “Guardar como plantilla”); nuevo `src/pages/api/export/templates.ts`.
    - Evidencia: el estado del diálogo se reinicia en cada apertura (`useState` L13-19, valores por defecto fijos).

19. **Compartir.** Enlace compartible de solo lectura a un reporte o dashboard con filtros, con caducidad y revocación. También enviar el archivo generado por email.
    - Dónde: nuevo `src/components/export/ShareDialog.tsx`; nueva ruta `src/pages/share/[token].astro`; endpoint `src/pages/api/share.ts`.
    - Evidencia: los filtros viven solo en el estado de React (`AccountDashboardView.tsx` L38-39); no hay URL con estado.

20. **Exportaciones grandes o asíncronas con progreso.** Para rangos largos o niveles “por anuncio”: un job en segundo plano, barra de progreso, cancelación y aviso al terminar.
    - Dónde: `ExportDialog.tsx` (estado “Generando…” L141 → panel de progreso); `api/export.ts` → `POST /api/export/jobs` + `GET /api/export/jobs/[id]`.
    - Evidencia: la generación es síncrona en la petición (`export.ts` L44-66) y el doc ya anticipa el modelo asíncrono de Meta (`docs/meta-ads-insights-catalog.md`, “export_format… async”).

21. **Validaciones y vista previa en el diálogo de exportación.** Validar desde ≤ hasta y fechas requeridas en “personalizado”. Mostrar una vista previa de las primeras filas y el número total, avisar cuando no hay datos y deshabilitar campos que no se pueden combinar con el desglose elegido.
    - Dónde: `ExportDialog.tsx` L96-108 y L110-123; endpoint `POST /api/export/preview`.
    - Evidencia: un rango invertido devuelve un archivo vacío sin aviso (verificado: since > until → 0 filas, HTTP 200). El catálogo se carga sin manejar errores (`ExportDialog.tsx` L24: sin `.catch`, se queda en “Cargando opciones…”).

### P2 — Pulido

**Conectores**

22. **Catálogo de conectores con búsqueda y categorías** (Ads, Social, Bases de datos, Archivos/Sheets, APIs REST), en lugar de la lista fija, y conectores de archivo (CSV/Excel/Google Sheets) como fuente.
    - Dónde: nuevo `src/components/connections/ConnectorCatalog.tsx` + `src/lib/connectors/registry.mjs`.
    - Evidencia: array fijo `connectors` (`ConnectionsView.tsx` L5-11); TikTok, LinkedIn y Google Ads deshabilitados.

23. **Conector genérico de API REST/webhook** (URL, autenticación por header, paginación y mapeo JSON → tabla).
    - Dónde: nuevo `src/components/connections/RestApiForm.tsx`.
    - Evidencia: no existe.

24. **Tooltip y accesibilidad.** La descripción de cada conector solo está en `title=` del `CardTitle` (L40). Hace falta un texto visible o un tooltip accesible, y estados con texto además del color del punto (L28-32, L39).

25. **Desconectar o borrar una conexión** con confirmación y explicación del impacto (dashboards y programaciones afectados).
    - Dónde: `ConnectionFormDialog.tsx` / acciones de `ConnectorCard`.
    - Evidencia: solo existen los botones “Conectar/Reconectar” (L46-48).

**Exportaciones**

26. **Encabezados legibles e idioma en archivos.** Hoy salen claves técnicas (`campaign_name`, `age`, `spend`). Faltan etiquetas en español (las del catálogo), formatos de moneda y porcentaje en XLSX, una hoja “Parámetros” (filtros y periodo) y el ancho de columna.
    - Dónde: `api/export.ts` L57-60 y `getMetaExportRows` (headers, L1165-1169).
    - Evidencia: CSV probado: `campaign_name,spend,leads`.

27. **CSV compatible con Excel en español.** BOM UTF-8 para que salgan bien los acentos, opción de separador `;`/`,`, y escapar valores que empiezan con `=`, `+`, `-` o `@` (inyección de fórmulas).
    - Dónde: `toCsv` en `api/export.ts` L9-16 (y opción en `ExportDialog.tsx`).

28. **Nivel “Cuenta completa” y presets que faltan** (ayer, este mes, mes pasado, trimestre, año) y `time_increment` (diario, semanal, mensual) en el selector, como describe el doc.
    - Dónde: `export-catalog.mjs` L1-5 y L34-55; `ExportDialog.tsx`.
    - Evidencia: `level:'account'` → “Nivel de exportación desconocido” (verificado). El doc lista `account`, `yesterday`, `this_month`, etc.

29. **Nombre de archivo y fechas en hora local.** `resolveDatePreset` usa `toISOString()` (UTC). A las 19:27 del 16 nov en Ecuador, “último mes” generó `meta-ads-export-2026-10-18_a_2026-11-17.csv` (un día adelantado).
    - Dónde: `export-catalog.mjs` L47; `api/export.ts` L49 (incluir cuenta y nivel en el nombre).

30. **Exportar imagen o PDF por gráfico con marca y título coherentes,** más “Copiar al portapapeles”. Hoy solo existe el `saveAsImage` genérico de ECharts.
    - Dónde: `src/components/charts/EChartFrame.tsx` (menú de acciones), `echarts-options.mjs` L15.

31. **Ocultar detalles internos del catálogo.** `GET /api/export` expone `column` y `agg` de cada campo (`export.ts` L6). Conviene devolver solo `key`, `label` y `description`.

32. **Dependencia `xlsx` con vulnerabilidad alta sin parche en npm** (`npm audit`: “xlsx * Severity: high”, sin corrección disponible). Hay que migrar a `exceljs` o al build oficial de SheetJS desde su CDN antes de exponer exportaciones a terceros.
    - Dónde: `package.json` (dependencia `xlsx`), `api/export.ts` L1.

## Resultados de herramientas y tests (en el box, Node v24.22.1)

| Paso | Resultado |
|---|---|
| `npm install` | OK: 331 paquetes. `npm audit`: 3 vulnerabilidades (2 moderadas: `astro` 5.14.3–7.4.6 y `@astrojs/node` ≤11.1.11, con fix vía `npm audit fix`; 1 alta: `xlsx`, sin fix). |
| `npm test` | **30/30 pasan** (≈7 s). Cubren esquema demo, validación SQL, catálogo, KPIs, constructores ECharts, parseo plan/resultado, normalización Gemini. **Ningún test cubre `getMetaExportRows`, `/api/export`, `resolveDatePreset` ni conectores** (por eso no se detectó el bug de cifras infladas). |
| `npm run build` | **OK** (adaptador Node standalone). Aviso: chunk > 500 kB (ECharts sin code-splitting). |
| `npx astro check` (con `@astrojs/check` + `typescript` instalados sin guardar) | **Falla: 47 errores, 0 warnings, 3 hints.** Casi todos son `ts2322` (objetos de opciones ECharts no tipados como `EChartsOption`) en `AdvancedView`, `AudienceView`, `CommercialView`, `CreativityView`, `DashboardView`, vistas de Instagram, `BiChart`, `InsightCard`; más `RecordsTable` (ts2345), y `any` implícitos en `api/report.ts` (8) y `api/meta-dashboard.ts` (1), y la falta de `@types/node` (`process`). `ConnectionsView`, `ExportDialog` y `api/export.ts` no tienen errores. |
| Servidor (`node dist/server/entry.mjs`) | `/` → 200. `GET /api/export` → catálogo OK. `POST /api/export` CSV → 200 con `content-disposition` correcto. XLSX (nivel anuncio, rango personalizado) → 200, 18,8 kB. `format:"pdf"` + “personalizado” sin fechas → 400 “Rango de fechas inválido.” `POST /api/report` → 503 “Set GEMINI_API_KEY…” (esperado, no había clave; no se probó el LLM en vivo). |
| Sondas adicionales | Export con desagregación infla las cifras ×8–×12 (ver #6). Nivel `account` no soportado. Rango invertido → archivo vacío sin error. `BI_SQLITE_PATH` inexistente → vuelve a la demo en silencio. SQLite externa sin `__bi_*` → el agente y los dashboards fallan. `openDatabase()` en demo tarda ≈200 ms por llamada porque regenera la base. |

Notas: no se tocó el Mac del usuario; todo se ejecutó sobre la copia en el box. El archivo suelto `sa…` en la raíz del proyecto contiene un error de otro proyecto (`campanas-etl-app/.venv/bin/python: No module named scraper`). Parece un resto de una redirección de shell y puede borrarse.
