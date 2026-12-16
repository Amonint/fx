# Backlog de frontend — `fx-demo-bi-agent` (conectores, exportaciones, configuración, gráficos y chat)

> Documento para el desarrollador frontend. Deriva de `informe-auditoria-bi-agent.md` (misma carpeta, no modificado) y lo reorganiza como backlog de trabajo de UI. Fecha: 16 nov 2026 (hora de Ecuador, UTC-5).
> **Aviso importante:** todavía **no se hizo auditoría visual con capturas de pantalla**. Todo lo que aquí se dice sobre apariencia (espaciados, contraste, alineación, responsive) se infiere del código y **no está confirmado visualmente**. La primera tarea del sprint 0 (`FE-00`) es justamente esa auditoría.

---

## 1. Contexto

### Stack
- **Astro 7** (`output: 'server'`, adaptador `@astrojs/node` standalone) — `astro.config.mjs`.
- **React 19** como isla única: `src/pages/index.astro` monta `<AppShell client:load />`. No hay router: la navegación es un `useState<Screen>` en `src/components/AppShell.tsx` (L7-10).
- **Tailwind 4** (`@tailwindcss/vite`, `src/index.css`, con variante `dark` definida en L5 pero sin toggle en la UI).
- **Componentes UI estilo shadcn/radix** en `src/components/ui/`: `alert`, `badge`, `button`, `card`, `dialog`, `select`, `skeleton`, `table`, `tabs`, `interactive-ai-chat-input-with-micro-interactions`. **No existen** todavía: `toast`, `dropdown-menu`, `checkbox`, `input`, `label`, `tooltip`, `popover`, `sheet`, `switch`, `progress`, `separator`, `scroll-area`.
- **ECharts 6** vía `echarts-for-react`: `src/components/charts/EChartFrame.tsx` + constructores en `src/lib/echarts-options.mjs` (JS sin tipos) + temas `oderbiz-light/dark` en `src/components/charts/themes.ts`.
- **Backend** en el mismo proyecto: endpoints Astro en `src/pages/api/*.ts`, datos en `src/lib/database.mjs` (SQLite `node:sqlite`, base demo en memoria con datos mock deterministas de Meta Ads e Instagram), agente LLM con `libfx` + Gemini (`src/lib/gemini.mjs`, `src/pages/api/report.ts`).
- Exportación XLSX con la librería `xlsx` (vulnerabilidad alta sin parche, ver `BE-10`).

### Cómo correrlo
```sh
cd ~/Documents/fx/examples/bi-agent      # requiere Node >= 24
npm install
GEMINI_API_KEY=tu-clave npm run dev      # sin clave, la pestaña AI devuelve 503 (ver FE-12 / BE-05)
npm test                                 # node --test test/*.test.mjs → hoy 30/30 pasan
npm run build                            # compila OK (aviso: chunk > 500 kB por ECharts)
npm i -D @astrojs/check typescript && npx astro check   # hoy: 47 errores (ver FE-16)
```
Variables: `BI_SQLITE_PATH` (SQLite propia, solo lectura; si la ruta no existe, cae en silencio a la demo), `GEMINI_MODEL` (por defecto `gemini-3.5-flash-lite`).

### Estado de verificación (en el box, Node v24.22.1)
| Herramienta | Resultado |
|---|---|
| `npm test` | 30/30 OK. **Cero tests** de exportación (`getMetaExportRows`, `/api/export`, `resolveDatePreset`), de conectores o de componentes React. |
| `npm run build` | OK; aviso de chunk > 500 kB. |
| `npx astro check` (re-ejecutado hoy) | **47 errores, 0 warnings, 3 hints** (detalle en `FE-16`). |
| Servidor (`node dist/server/entry.mjs`) | `/` 200; `/api/export` CSV/XLSX OK; `/api/report` 503 sin `GEMINI_API_KEY`. |
| Auditoría visual | **No realizada.** |

### Documento complementario
En esta misma carpeta se está produciendo **`meta-api-endpoints.md`**: catálogo por red (**Facebook Ads, Instagram, WhatsApp**) con etiqueta en español + nombre técnico de la API + bloques JSON por red. **Debe alimentar el selector de campos de exportación** (`FE-08`): se convierte a un módulo tipado (`src/lib/catalogs/meta-api-endpoints.ts`) que leen tanto la UI como `/api/export`. Hoy el catálogo vive solo en `src/lib/export-catalog.mjs` (solo Meta Ads, 17 campos, 3 niveles, 4 desgloses).

---

## 2. Mapa de pantallas

### Hoy
```
AppShell (header solo con "← Atrás"; sin navegación global, sin URL)
├── 1. Conexiones & Fuentes ............ ConnectionsView.tsx   (100 % simulado)
│      └─ "Ver cuentas →" (avanza aunque no haya nada conectado)
├── 2. Selecciona una cuenta ........... AccountsView.tsx      (2 cuentas fijas en código)
└── 3. Dashboard de cuenta ............. AccountDashboardView.tsx
       ├─ Meta Ads: Resumen* | Creatividades | Audiencia | Comercial | Avanzado | AI
       │     (*único lugar con ExportDialog → modal CSV/XLSX solo Meta)
       └─ Instagram: Resumen | Contenido | Audiencia | AI   (sin exportar, sin filtros)
```
Recargar la página siempre vuelve a "Conexiones" (`AppShell.tsx` L10). No existe pantalla de configuración, ni de exportaciones, ni detalle de conexión.

### Propuesto
```
AppShell v2 (sidebar/topbar + breadcrumbs + rutas por hash)          → FE-01
├── #/conexiones ............ Conexiones (grid de conectores con estado real-looking)   FE-03
│     ├─ [modal] Asistente "Conectar Meta" (FB Ads / Instagram / WhatsApp)              FE-04
│     ├─ [modal] Conectar base de datos (+ Probar conexión)                              FE-05
│     └─ #/conexiones/:id ... Detalle: resumen · cuentas · historial sync · programación
│                              · permisos · esquema · zona de peligro                    FE-13, FE-17
├── #/cuentas ............... Cuentas derivadas de conexiones (vacío → CTA conectar)    FE-06
│     └─ #/cuentas/:id/:tab . Dashboard de cuenta (+ banner de fuente/frescura)         FE-07
│           ├─ Botón Exportar en TODAS las pestañas (Meta, Instagram, WhatsApp)          FE-10
│           └─ Pestaña AI (chat) + acciones de exportación por respuesta  FE-12, FE-14, FE-15, FE-19
├── #/exportaciones ......... Historial · Plantillas · Envíos programados               FE-20, FE-21, FE-22
├── #/configuracion ......... Configuración del usuario (NUEVA)                          FE-18
└── /print/:cuenta (ruta Astro) Vista imprimible → PDF                                    FE-23
[modal global] Exportar v2 (selector por red, CSV/Excel, plantillas, vista previa)       FE-08, FE-09
[global] Toasts, estados vacío/carga/error compartidos                                   FE-02
```

---

## 3. Convenciones del backlog

- **ID**: `FE-xx` = frontend · `BE-xx` = arreglo de backend del que depende el frontend · `QA-xx` = tests/verificación.
- **Prioridad**:
  - **P0** — lo necesario para que el **MVP simulado parezca casi real** (tipo Figma navegable): flujos mock convincentes, todos los estados, **sin callejones sin salida**, **sin pantallas en blanco ni "cargando" infinito**, consistencia visual, y **sin cifras falsas** en lo que se exporta.
  - **P1** — importante para madurez.
  - **P2** — pulido.
- **Tamaño**: S (≤ 1 día), M (2-3 días), L (4-6 días).
- **Estados**: cada ítem lista los que debe cubrir (vacío / carga / error / éxito, y otros específicos).
- **Persistencia del MVP simulado**: salvo que se diga lo contrario, el estado mock vive en el navegador (`localStorage`) mediante stores en `src/lib/mock/`, para no bloquear al frontend con backend. Los endpoints reales se listan como `BE-xx` P1.

---

## 4. Backend del que depende el frontend (hacer primero o en paralelo)

### BE-01 · Cifras infladas al exportar con desagregación — **P0 · S**
- **Pantalla/flujo**: Modal Exportar → "Desagregar por" Edad y género / País / Dispositivo y plataforma.
- **Archivos**: `src/lib/database.mjs` → `getMetaExportRows()` (L1108-1174, en particular L1137-1155); `src/lib/export-catalog.mjs`; `test/bi.test.mjs`.
- **Estado actual / evidencia**: con desglose se hace `JOIN` contra `meta_audience_breakdown` / `meta_geo_breakdown` / `meta_platform_breakdown`, pero las métricas siguen siendo `${f.agg}(i.${f.column})` sobre `meta_ad_insights` (L1154) → cada segmento recibe el total del anuncio. Medido en el box (campaña `Leads_Posgrados_Q1`, histórico): sin desglose inversión **62.720,99** / leads **4.508**; con Edad y género la suma de 12 segmentos da **741.981,25** / **53.427** (**×11,8**); con País **519.510,74** (**×8,3**).
- **Qué construir**:
  - [ ] Con desglose, agregar columnas de la tabla de desglose (`b.*`, `g.*`, `p.*`), no de `i.*`.
  - [ ] Exponer en el catálogo, por desglose, qué campos están disponibles (p. ej. `meta_audience_breakdown` no tiene `spend`; `meta_platform_breakdown` no tiene `reach`) para que la UI los deshabilite (`FE-08`).
  - [ ] Pedir un campo no disponible para ese desglose → 400 con mensaje en español.
  - [ ] Test: la suma por segmentos ≤ total sin desglose para cada campo aditivo.
- **Estados**: éxito (cifras coherentes) / error 400 claro.
- **Dependencias**: bloquea `FE-08`, `FE-09`. **Tamaño**: S.

### BE-02 · Validación estricta de `/api/export` — **P0 · S**
- **Archivos**: `src/pages/api/export.ts` (L18-49), `src/lib/export-catalog.mjs` (`resolveDatePreset`, L44-55).
- **Evidencia**: `format` desconocido (p. ej. `"pdf"`) cae en silencio a CSV (L26); rango con `since > until` devuelve HTTP 200 con archivo vacío (verificado: 0 filas); nivel `account` → error "Nivel de exportación desconocido" aunque `docs/meta-ads-insights-catalog.md` lo lista.
- **Qué construir**:
  - [ ] 400 si `format` ∉ {csv, xlsx} (y luego pdf cuando exista).
  - [ ] 400 si `since > until` o fechas mal formadas.
  - [ ] Soportar `level: 'account'`.
  - [ ] Respuesta de error siempre `{ error: string, field?: string }` en español.
- **Dependencias**: `FE-08`, `FE-09`. **Tamaño**: S.

### BE-03 · Exportación multi-red alimentada por `meta-api-endpoints.md` — **P0 · M**
- **Archivos**: nuevo `src/lib/catalogs/meta-api-endpoints.ts` (generado/escrito desde `meta-api-endpoints.md`); `src/pages/api/export.ts`; `src/lib/database.mjs` (nuevas `getInstagramExportRows`, `getWhatsappExportRows`); mock de WhatsApp (no existe ninguna tabla `whatsapp_*` hoy).
- **Evidencia**: solo existe `getMetaExportRows`; `api/instagram-dashboard.ts` no tiene export; no hay datos ni catálogo de WhatsApp. `GET /api/export` devuelve solo el catálogo de Meta Ads y además expone `column`/`agg` internos (L6).
- **Qué construir**:
  - [ ] `GET /api/export?network=facebook_ads|instagram|whatsapp` → `{ levels, fieldGroups:[{id,label,fields:[{key,label,apiName,description,availableFor:{breakdowns:[]}}]}], breakdowns, datePresets }` (sin `column`/`agg`).
  - [ ] `POST /api/export` acepta `network` y genera filas para las 3 redes (WhatsApp con datos mock deterministas como el resto).
  - [ ] Etiquetas en español y `apiName` técnico salen del catálogo compartido.
- **Dependencias**: `meta-api-endpoints.md`; bloquea `FE-08`, `FE-10`. **Tamaño**: M.

### BE-04 · Endpoints de dashboard con errores JSON y rendimiento — **P0 · S**
- **Archivos**: `src/pages/api/meta-dashboard.ts`, `src/pages/api/instagram-dashboard.ts`, `src/lib/database.mjs` → `openDatabase()` (L655-659).
- **Evidencia**: si la base no tiene las tablas, la excepción no se captura (verificado con una SQLite sin `meta_ad_insights`: "no such table") → 500 sin cuerpo JSON útil, y la UI queda en blanco. `openDatabase()` **regenera la base demo en cada llamada** (≈200 ms medidos; `/api/meta-dashboard` POST llama ~13 getters → varios segundos de "cargando").
- **Qué construir**:
  - [ ] `try/catch` → `{ error, code }` con status 500/503.
  - [ ] Cachear la base demo en un singleton (o en archivo temporal) en lugar de recrearla.
  - [ ] Si `BI_SQLITE_PATH` está definida pero no existe → error explícito (no caer en silencio a la demo) o flag `demo: true` en la respuesta.
- **Dependencias**: `FE-02`, `FE-07`. **Tamaño**: S.

### BE-05 · Modo demo del agente sin clave de Gemini — **P0 · M** (si el MVP se va a enseñar sin clave)
- **Archivos**: `src/pages/api/report.ts` (L41 devuelve 503), `src/lib/tools.mjs`, `src/lib/database.mjs` (`__bi_verified_queries`, ~50 consultas verificadas).
- **Evidencia**: sin `GEMINI_API_KEY` el chat solo muestra "Set GEMINI_API_KEY before starting the BI example." (en inglés).
- **Qué construir**:
  - [ ] Con `BI_DEMO_MODE=1` o sin clave: elegir la consulta verificada más parecida al prompt (`searchBiCatalog`), emitir un `---PLAN---` simulado, esperar aprobación y ejecutar `run_bi_query` real → mismo stream NDJSON (`text_delta`, `awaiting_approval`, `report`, `done`).
  - [ ] Mensajes de error del servidor en español (L72: "The BI agent could not respond.").
- **Dependencias**: `FE-12`. **Tamaño**: M.

### BE-06 · Exportar resultado completo del agente — **P1 · S**
- **Archivos**: nuevo `src/pages/api/report/export.ts`; `src/lib/database.mjs` → `queryDatabase()` (L738-751, corta a `previewRows = 100`, L7).
- **Qué construir**: [ ] re-ejecutar el SQL validado (`validateSql` + `validateCatalogTables`) sin límite de vista previa (tope configurable) y devolver CSV/XLSX.
- **Dependencias**: `FE-15`. **Tamaño**: S.

### BE-07 · Endpoints reales de conexiones (sustituyen al store mock) — **P1 · L**
- **Archivos nuevos**: `src/lib/connections.mjs`, `src/lib/secrets.mjs`, `src/pages/api/connections/index.ts`, `[id].ts`, `[id]/test.ts`, `[id]/sync.ts`, `[id]/runs.ts`, `[id]/schema.ts`, `oauth/meta/start.ts`, `oauth/meta/callback.ts`; ETL `src/lib/sync/{meta,instagram,whatsapp}.mjs`.
- **Evidencia**: no existe ningún endpoint de conexiones; la única credencial es `GEMINI_API_KEY` (`gemini.mjs` L18-22); `getSchema()` (`database.mjs` L671-682) existe pero ningún endpoint lo expone.
- **Qué construir**: [ ] misma interfaz que el store mock de `FE-03` para que el cambio sea transparente; [ ] secretos cifrados que nunca vuelven al navegador.
- **Tamaño**: L.

### BE-08 · Fechas en hora local y nombre de archivo — **P1 · S**
- **Archivos**: `src/lib/export-catalog.mjs` L47 (`toISOString()` = UTC), `src/pages/api/export.ts` L49.
- **Evidencia**: a las 19:27 del 16 nov (Ecuador) "Último mes" generó `meta-ads-export-2026-10-18_a_2026-11-17.csv` (un día adelantado).
- **Qué construir**: [ ] presets calculados en la zona horaria de Configuración (`FE-18`); [ ] nombre `<red>-<cuenta>-<nivel>-<desde>_a_<hasta>.<ext>`.
- **Tamaño**: S.

### BE-09 · Archivos legibles — **P1 · S**
- **Archivos**: `src/pages/api/export.ts` (`toCsv` L9-16, XLSX L57-60), `getMetaExportRows` headers (L1165-1169).
- **Evidencia**: el CSV sale con claves técnicas: `campaign_name,spend,leads`.
- **Qué construir**: [ ] encabezados en español (opción "incluir nombre técnico"); [ ] BOM UTF-8 y separador `;`/`,` configurable; [ ] escapar `= + - @` iniciales (inyección de fórmulas); [ ] XLSX con formatos de moneda/porcentaje, ancho de columna y hoja "Parámetros".
- **Dependencias**: `FE-18` (preferencias). **Tamaño**: S.

### BE-10 · Sustituir `xlsx` (vulnerabilidad alta) — **P2 · S**
- **Archivos**: `package.json`, `src/pages/api/export.ts` L1. `npm audit`: `xlsx * Severity: high`, sin fix. Además 2 moderadas (`astro`, `@astrojs/node`) con `npm audit fix`.
- **Qué construir**: [ ] migrar a `exceljs` (o SheetJS desde su CDN oficial); [ ] `npm audit fix` para las moderadas.

---

## 5. Backlog de frontend

### P0 — MVP simulado casi real

#### FE-00 · Auditoría visual con capturas — **P0 · S**
- **Pantalla/flujo**: todas (mapa §2).
- **Archivos**: nuevo `docs/visual-audit/` (capturas + notas); opcional `scripts/screenshots.mjs` (Playwright).
- **Estado actual**: no se ha hecho; los problemas visuales de este documento son inferidos del código.
- **Qué construir**:
  - [ ] Capturas desktop (1440) y móvil (390) de cada pantalla/pestaña, en claro y oscuro (forzando `.dark`).
  - [ ] Capturas de estados: cargando, sin datos, error (con `BI_SQLITE_PATH` a una SQLite vacía), sin clave de Gemini.
  - [ ] Lista de hallazgos visuales confirmados que se añade como ítems a este backlog.
- **Estados**: n/a. **Dependencias**: ninguna. **Tamaño**: S.

#### FE-01 · AppShell v2: navegación global, rutas y breadcrumbs — **P0 · M**
- **Pantalla/flujo**: todas.
- **Archivos**: editar `src/components/AppShell.tsx`; crear `src/lib/router.ts` (router por hash, sin dependencias), `src/components/layout/AppSidebar.tsx`, `src/components/layout/Breadcrumbs.tsx`, `src/components/layout/PageHeader.tsx`.
- **Estado actual / evidencia**: `AppShell.tsx` L7-10 guarda la pantalla en `useState` y arranca siempre en `connections`; el header (L19-25) solo tiene "← Atrás" alineado a la derecha y vacío en la primera pantalla; no hay marca, ni menú, ni URL → recargar pierde contexto; no existe acceso a Exportaciones ni Configuración.
- **Qué construir**:
  - [ ] Sidebar (desktop) / menú hamburguesa (móvil) con: Conexiones, Cuentas, Exportaciones, Configuración; ítem activo resaltado; nombre/logo del producto.
  - [ ] Rutas hash: `#/conexiones`, `#/conexiones/:id`, `#/cuentas`, `#/cuentas/:id/:tab`, `#/exportaciones/:tab`, `#/configuracion/:seccion`; atrás/adelante del navegador funcionan; recargar conserva la pantalla y la pestaña.
  - [ ] Ruta inicial: `#/cuentas` si hay alguna conexión activa, si no `#/conexiones`.
  - [ ] Breadcrumbs (`Cuentas › Meta Ads — Cuenta demo › Audiencia`) sustituyen al botón "← Atrás".
  - [ ] `PageHeader` común (título, subtítulo, acciones a la derecha) usado por todas las pantallas.
  - [ ] Ruta desconocida → pantalla 404 con enlace a inicio (sin callejón sin salida).
- **Estados**: ruta válida / ruta desconocida / cuenta inexistente (→ "Esta cuenta ya no está conectada" + CTA).
- **Dependencias**: ninguna. **Tamaño**: M.

#### FE-02 · Estados compartidos: vacío, carga, error, toasts y `useApi` — **P0 · M**
- **Pantalla/flujo**: todas las que hacen `fetch`.
- **Archivos**: crear `src/components/states/EmptyState.tsx`, `ErrorState.tsx`, `LoadingState.tsx` (skeletons por tipo: KPI, gráfico, tabla); `src/hooks/useApi.ts`; `src/components/ui/toast.tsx` (o `sonner`) + `Toaster` en `AppShell`. Editar `AccountsView.tsx`, `AccountDashboardView.tsx`, `DashboardView.tsx`, `InstagramOverviewView.tsx`, `ExportDialog.tsx`.
- **Estado actual / evidencia**:
  - `AccountsView.loadSummary` (L20-27) lee `data.kpis` sin comprobar `response.ok` → si el endpoint falla, la promesa rechaza y la tabla queda con skeleton infinito (L67-69).
  - `AccountDashboardView.tsx` L42-50 y L115-117: `fetch` sin `.catch` ni estado de carga; mientras `data` es `null` las pestañas renderizan nada (`{data && …}` L71, L82, L86, L89).
  - `DashboardView.tsx` L142 y `InstagramOverviewView.tsx` L14: `if (!data) return null` → pantalla en blanco durante la carga.
  - `ExportDialog.tsx` L24: carga del catálogo sin `.catch` → "Cargando opciones…" para siempre si falla.
  - Mensajes vacíos inconsistentes: "Sin datos.", "Sin datos para estos filtros.", "Sin datos geográficos.", "No hay datos de audiencia para este filtro." (`DashboardView` L158-198, `AudienceView` L104-163).
- **Qué construir**:
  - [ ] `useApi(url, options)` → `{ data, error, loading, retry }` que trata `!response.ok` como error y lee `{ error }` del JSON.
  - [ ] `LoadingState` con skeletons del mismo tamaño que el contenido final (sin saltos de layout).
  - [ ] `ErrorState` con mensaje humano en español, detalle técnico plegable y botón "Reintentar".
  - [ ] `EmptyState` con icono, texto y CTA contextual (p. ej. "Quitar filtros", "Conectar fuente").
  - [ ] Toasts para acciones (exportación lista, conexión guardada, sync terminada, error).
  - [ ] Reemplazar todos los casos listados arriba; prohibido `return null` mientras se carga.
- **Estados**: vacío / carga / error / éxito en cada vista.
- **Dependencias**: `BE-04` (errores JSON). **Tamaño**: M.

#### FE-03 · Pantalla Conexiones con estado convincente (sustituir la simulación) — **P0 · M**
- **Pantalla/flujo**: `#/conexiones`.
- **Archivos**: reescribir `src/components/ConnectionsView.tsx`; crear `src/lib/mock/connectionsStore.ts` (store en `localStorage` con la misma interfaz que tendrá `BE-07`), `src/hooks/useConnections.ts`, `src/components/connections/ConnectorCard.tsx`, `src/components/connections/ConnectionStatusBadge.tsx`, `src/lib/connectors/registry.ts` (metadatos: id, nombre, categoría, icono, disponible).
- **Estado actual / evidencia** (simulación falsa):
  - `useMockConnection()` (L13-26): `setTimeout(900 ms)` → `connected`, `lastSync = new Date()`, `records += Math.round(500 + Math.random() * 4000)`; no llama a nada y el estado se pierde al recargar o al salir de la pantalla.
  - El texto lo admite: "Las conexiones de esta demo son simuladas." (L91).
  - Lista fija `connectors` (L5-11); TikTok/LinkedIn/Google Ads deshabilitados con opacidad.
  - Estado solo por color del punto (L28-32, L39); descripción solo en `title=` del `CardTitle` (L40).
  - Únicas acciones: "Conectar/Reconectar" (L46-48) y "Sincronizar ahora" (L79-81); no hay desconectar, configurar ni ver detalle.
  - `WarehouseCard` (L54-85): frecuencia en `useState('06:00,12:00,18:00')`, no persiste.
  - "Ver cuentas →" (L96) avanza aunque no haya ninguna conexión.
- **Qué construir**:
  - [ ] Store mock persistente con conexiones `{id, network, name, status, accounts[], lastSyncAt, lastError, recordCount, schedule, scopes[], tokenExpiresAt}`; escenarios sembrados: Meta Ads conectado, Instagram con "token por vencer en 5 días", WhatsApp sin conectar; opción "restablecer demo" (en `FE-18`).
  - [ ] Tarjeta por conector con: icono de red, nombre, descripción visible, `ConnectionStatusBadge` (texto + color: *Sin conectar*, *Conectando*, *Sincronizando*, *Conectado*, *Error*, *Token por vencer*), "Última sincronización hace 2 h", nº de registros (estable, no aleatorio por clic), cuentas vinculadas.
  - [ ] Menú de acciones (`dropdown-menu`): Sincronizar ahora (progreso simulado 2-4 s con barra, luego toast), Configurar, Ver detalle (`#/conexiones/:id`), Desconectar (diálogo de confirmación que lista dashboards/programaciones afectados).
  - [ ] "Conectar" abre el asistente correspondiente (`FE-04`/`FE-05`), nunca conecta directamente.
  - [ ] Conectores "Próximamente" con botón "Avisarme" (toast de confirmación) en lugar de un botón muerto.
  - [ ] Botón "Ver cuentas" deshabilitado con tooltip si no hay conexiones; sustituir el texto "simuladas" por un badge discreto "Modo demo".
  - [ ] Agrupar por categoría: Publicidad y redes (Meta Ads, Instagram, WhatsApp, TikTok, LinkedIn, Google Ads) · Bases de datos.
- **Estados**: sin conexiones (vacío con CTA) / cargando store / conectando / sincronizando / conectado / error (con "Ver detalle" y "Reintentar") / token por vencer (CTA "Reautorizar").
- **Dependencias**: `FE-01`, `FE-02`. **Tamaño**: M.

#### FE-04 · Asistente "Conectar con Meta" (Facebook Ads, Instagram, WhatsApp) — **P0 · L**
- **Pantalla/flujo**: modal desde `#/conexiones`.
- **Archivos**: crear `src/components/connections/MetaConnectWizard.tsx`, `src/components/connections/wizard/StepPermissions.tsx`, `StepFacebookLogin.tsx`, `StepSelectAssets.tsx`, `StepInitialSync.tsx`; datos mock en `src/lib/mock/metaAssets.ts`; nombres/permisos de `src/lib/catalogs/meta-api-endpoints.ts`.
- **Estado actual / evidencia**: no existe ningún flujo; "Conectar" es un `setTimeout` (`ConnectionsView.tsx` L17-24). No hay manejo de permisos ni de tokens.
- **Qué construir** (todo simulado, aspecto real):
  - [ ] Paso 1 — Permisos: explica qué se pedirá por red (`ads_read`, `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `whatsapp_business_management`) en español con el nombre técnico en mono.
  - [ ] Paso 2 — "Continuar con Facebook": pantalla/ventana simulada con el branding adecuado y spinner; escenarios: aceptado / cancelado por el usuario / permiso denegado parcialmente.
  - [ ] Paso 3 — Seleccionar activos: Business Manager → cuentas publicitarias (`act_…`, moneda, zona horaria) / perfil de Instagram / número de WhatsApp Business (WABA); checkboxes con búsqueda; al menos uno obligatorio.
  - [ ] Paso 4 — Sincronización inicial: progreso por activo ("Importando campañas… 3/3", "Importando insights de 243 días…"), luego resumen y CTA "Ir a cuentas".
  - [ ] Navegación Atrás/Siguiente, indicador de pasos, cerrar con confirmación si hay progreso.
  - [ ] Resultado persistido en el store mock (`FE-03`).
- **Estados**: cargando activos / sin activos ("Tu usuario no administra cuentas publicitarias") / permiso denegado (qué falta y "Volver a intentar") / cancelado / error de red simulado / éxito.
- **Dependencias**: `FE-03`; nombres de `meta-api-endpoints.md`. **Tamaño**: L.

#### FE-05 · Conectar base de datos + "Probar conexión" — **P0 · M**
- **Pantalla/flujo**: modal desde la tarjeta "Base de datos personalizada".
- **Archivos**: sustituir `WarehouseCard` (`ConnectionsView.tsx` L54-85) por `src/components/connections/DatabaseConnectionDialog.tsx`; crear `src/components/connections/SyncScheduleField.tsx`; crear `src/components/ui/input.tsx`, `label.tsx`, `switch.tsx`.
- **Estado actual / evidencia**: `WarehouseCard` no tiene ni un campo de conexión; la única forma real es `BI_SQLITE_PATH` (`database.mjs` L656), y si la ruta no existe cae en silencio a la demo (L657-658; verificado).
- **Qué construir**:
  - [ ] Motor: SQLite (ruta de archivo), PostgreSQL, MySQL, BigQuery, Snowflake (los no-SQLite marcados "Demo").
  - [ ] Campos según motor: host, puerto, base, usuario, contraseña (enmascarada con "mostrar"), SSL; validación inline.
  - [ ] "Probar conexión" con resultados simulados según entrada: éxito (lista de tablas detectadas), credenciales inválidas, host inalcanzable (timeout tras 5 s), "Conectado, pero faltan tablas del catálogo BI (`__bi_*`)" con enlace a `FE-24`.
  - [ ] "Guardar" deshabilitado hasta prueba exitosa; programación de sincronización (`SyncScheduleField`: cada N horas / diaria a HH:MM / semanal, zona horaria) persistida.
- **Estados**: formulario vacío / validando / probando / éxito / error por tipo / guardando / guardado (toast).
- **Dependencias**: `FE-03`. **Tamaño**: M.

#### FE-06 · Pantalla Cuentas derivada de conexiones — **P0 · M**
- **Pantalla/flujo**: `#/cuentas`.
- **Archivos**: editar `src/components/AccountsView.tsx`; usar `useConnections` (`FE-03`) y `useApi` (`FE-02`).
- **Estado actual / evidencia**: cuentas fijas (`accounts`, L9-12: "Meta Ads — Cuenta demo", "Instagram — Cuenta demo"); columnas genéricas "Métrica 1 / Métrica 2" (L52-53); fila entera clicable sin indicación; skeleton infinito si falla un fetch (L34-36, L67-69).
- **Qué construir**:
  - [ ] Lista a partir de los activos conectados (varias cuentas por conexión) con: icono de red, nombre, ID (`act_…`/`@usuario`/número WABA), estado de la conexión, última sync, 2 KPIs con nombre real en la cabecera de la columna.
  - [ ] Filtro por red y búsqueda.
  - [ ] Filas con error/desconectadas: no navegables, con CTA "Reconectar".
  - [ ] Carga de KPIs por fila independiente (una fila que falla no bloquea las demás).
- **Estados**: sin conexiones (vacío → "Conecta tu primera fuente") / cargando (skeleton por fila) / error por fila / éxito.
- **Dependencias**: `FE-02`, `FE-03`, `BE-04`. **Tamaño**: M.

#### FE-07 · Banner de fuente y frescura en el dashboard — **P0 · S**
- **Pantalla/flujo**: `#/cuentas/:id/:tab`.
- **Archivos**: crear `src/components/DataSourceBanner.tsx`; editar `src/components/AccountDashboardView.tsx` (encabezado L148-152).
- **Estado actual / evidencia**: solo muestra `account.name` en mono (L151); el prompt del agente recibe "account_id demo" en texto (L103, L138).
- **Qué construir**:
  - [ ] "Fuente: Meta Ads · act_1234567890 · actualizado hace 2 h" + botón "Sincronizar" + enlace a la conexión.
  - [ ] Badge "Datos de demostración" cuando la respuesta indica demo (`BE-04`).
  - [ ] Aviso amarillo si la última sync > 24 h o hay error, con CTA.
- **Estados**: al día / desactualizado / error de sync / demo.
- **Dependencias**: `FE-03`, `BE-04`. **Tamaño**: S.

#### FE-08 · Modal Exportar v2 con selector de campos por red — **P0 · L**
- **Pantalla/flujo**: modal global "Exportar".
- **Archivos**: reescribir `src/components/ExportDialog.tsx` → `src/components/export/ExportDialog.tsx`; crear `src/components/export/FieldSelector.tsx`, `FieldGroup.tsx`, `ExportSummary.tsx`, `ExportPreview.tsx`; crear `src/lib/catalogs/meta-api-endpoints.ts` (desde `meta-api-endpoints.md`); crear `src/components/ui/checkbox.tsx`, `tooltip.tsx`, `popover.tsx` (date range picker).
- **Estado actual / evidencia**:
  - Título fijo "Exportar reporte de Meta Ads" (L71); catálogo único de `export-catalog.mjs` (17 campos planos, L7-25).
  - Checklist plana sin grupos ni búsqueda, en una caja de `max-h-48` (L112); sin "seleccionar todo".
  - Fechas personalizadas con dos `<input type="date">` sin validación (L102-107).
  - El estado se reinicia en cada montaje (`useState` L13-19).
  - No se avisa de que ciertos campos no aplican a un desglose (ver `BE-01`).
- **Qué construir**:
  - [ ] Pestañas o selector de red: **Facebook Ads · Instagram · WhatsApp** (preseleccionada la red de la cuenta actual).
  - [ ] Campos agrupados por categoría según `meta-api-endpoints.md` (p. ej. Rendimiento, Costos, Conversiones, Mensajería, Video, Identificadores), cada uno con **etiqueta en español** + **nombre técnico** (`spend`, `actions:lead`…) en fuente mono + tooltip con descripción.
  - [ ] Búsqueda por etiqueta o nombre técnico; "Todos/Ninguno" por grupo; contador "8 campos seleccionados".
  - [ ] Nivel (incluye "Cuenta completa"), desglose, rango de fechas (presets + date range picker con validación desde ≤ hasta), corte temporal (total / diario / semanal / mensual).
  - [ ] Campos incompatibles con el desglose elegido deshabilitados con tooltip "No disponible al desagregar por País".
  - [ ] Filtros actuales (campaña/conjunto/anuncio) mostrados como chips eliminables.
  - [ ] Resumen lateral/inferior: red, nivel, periodo, nº de campos, formato.
  - [ ] Vista previa de las primeras 10 filas (`ExportPreview`) con nº total estimado.
  - [ ] Recordar la última configuración por red (localStorage).
  - [ ] Ancho adecuado (`max-w-3xl`), scroll interno, botones fijos abajo.
- **Estados**: cargando catálogo (skeleton) / error de catálogo (reintentar) / sin campos seleccionados (botón deshabilitado + mensaje) / rango inválido / vista previa vacía ("No hay datos en ese periodo") / listo.
- **Dependencias**: `BE-01`, `BE-02`, `BE-03`, `meta-api-endpoints.md`, `FE-02`. **Tamaño**: L.

#### FE-09 · Flujo de descarga CSV / Excel con feedback — **P0 · M**
- **Pantalla/flujo**: pie del modal Exportar.
- **Archivos**: `src/components/export/ExportDialog.tsx`, crear `src/components/export/FormatPicker.tsx`, `src/lib/download.ts`.
- **Estado actual / evidencia**: `Select` con "CSV / XLSX" (L126-133); `handleDownload` (L31-62) sin `catch` (un fallo de red deja el error sin mostrar), cierra el modal sin confirmación de éxito; nombre de archivo no visible antes de descargar.
- **Qué construir**:
  - [ ] Selector de formato en tarjetas: **CSV** ("ideal para otras herramientas") y **Excel (.xlsx)** ("con formato"); PDF visible como "Próximamente" hasta `FE-23`.
  - [ ] Opciones CSV avanzadas plegables: separador `,`/`;`, codificación con BOM (por defecto desde Configuración).
  - [ ] Nombre de archivo previsualizado y editable.
  - [ ] Botón con progreso ("Generando…" → spinner), `try/catch/finally` completo.
  - [ ] Éxito: toast "Archivo meta-ads-…csv descargado" con acción "Abrir historial"; registro en historial mock (`FE-20`).
  - [ ] Error: mensaje del servidor en el modal (no cerrar), botón reintentar.
- **Estados**: inactivo / generando / éxito / error / sin datos (avisar antes de descargar un archivo vacío).
- **Dependencias**: `FE-08`, `BE-02`, `BE-09` (para BOM/separador). **Tamaño**: M.

#### FE-10 · Botón Exportar en todas las vistas y redes — **P0 · M**
- **Pantalla/flujo**: todas las pestañas del dashboard.
- **Archivos**: editar `src/components/AccountDashboardView.tsx` (hoy `ExportDialog` solo en L65); crear `src/components/dashboard/DashboardToolbar.tsx` (filtros + exportar + sincronizar) usado por todas las pestañas; editar `CreativityView.tsx`, `AudienceView.tsx`, `CommercialView.tsx`, `AdvancedView.tsx`, `InstagramOverviewView.tsx`, `InstagramContentView.tsx`, `InstagramAudienceView.tsx`.
- **Estado actual / evidencia**: export solo en Meta → Resumen; `InstagramAccountDashboard` (L111-144) sin exportar ni filtros; `FilterBar` repetido en cada `TabsContent` (L64, L70, L81, L85) y ausente en Avanzado.
- **Qué construir**:
  - [ ] `DashboardToolbar` único sobre las pestañas (no repetido por pestaña) con filtros, rango de fechas (cuando exista `FE-25`) y botón "Exportar".
  - [ ] El modal se abre preconfigurado según la pestaña (Audiencia → desglose Edad y género; Creatividades → nivel Anuncio; Instagram Contenido → campos de publicaciones).
  - [ ] Disponible también para Instagram (y WhatsApp cuando haya cuenta).
- **Estados**: igual que `FE-08`.
- **Dependencias**: `FE-08`, `BE-03`. **Tamaño**: M.

#### FE-11 · Gráficos: `ChartCard` común, formato y consistencia visual — **P0 · M**
- **Pantalla/flujo**: todas las vistas con gráficos + respuestas del chat.
- **Archivos**: crear `src/components/charts/ChartCard.tsx`, `src/lib/format.ts` (moneda, %, números, fechas con locale/zona de `FE-18`), `src/lib/metricLabels.ts` (clave → etiqueta en español); editar `src/lib/echarts-options.mjs`, `DashboardView.tsx`, `AudienceView.tsx`, `CommercialView.tsx`, `CreativityView.tsx`, `AdvancedView.tsx`, vistas de Instagram, `BiChart.tsx`.
- **Estado actual / evidencia**:
  - El título va dentro del canvas de ECharts (`base(title)`, `echarts-options.mjs` L9-18) en vez de en el header de la tarjeta; algunas tarjetas usan `CardHeader` con controles y otras no (`DashboardView` L156-200) → probable inconsistencia (sin confirmar visualmente, `FE-00`).
  - Series con nombres técnicos: `yKeys` como `spend`, `cpl`, `cumulativeSpend`, `value` se usan como `name` de la serie (`echarts-options.mjs` L24) → leyenda y tooltip en inglés/camelCase.
  - Sin formato de moneda/porcentaje en ejes ni tooltips; `formatCurrency` duplicado en `DashboardView.tsx` L7 y `AccountsView.tsx` L14.
  - Cada gráfico trae `toolbox.saveAsImage` genérico (L15) con icono flotante.
  - Tema oscuro registrado (`themes.ts` L28-49) pero sin forma de activarlo.
- **Qué construir**:
  - [ ] `ChartCard` = título + subtítulo + controles (métrica/dimensión) en el header, cuerpo con alto fijo, menú "⋯" (Descargar PNG, Descargar CSV de los datos del gráfico, Ver tabla).
  - [ ] Pasar etiquetas en español a las series y formatear ejes/tooltips por tipo de métrica.
  - [ ] Quitar `toolbox` del canvas (lo sustituye el menú).
  - [ ] Estados internos uniformes: skeleton, `EmptyState` compacto, error.
  - [ ] Paleta y tipografía únicas (`corporatePalette` vs `dashboardColors.ts`: unificar).
- **Estados**: carga / vacío / error / éxito; claro y oscuro.
- **Dependencias**: `FE-02`. **Tamaño**: M.

#### FE-12 · Chat (pestaña AI): idioma, estados y errores — **P0 · M**
- **Pantalla/flujo**: pestaña AI de cada cuenta.
- **Archivos**: editar `src/components/AgentView.tsx`, `src/components/BiChart.tsx`, `src/components/ApprovalCard.tsx`, `src/components/ThinkingState.tsx`.
- **Estado actual / evidencia**:
  - Textos en inglés mezclados: `BiChart.tsx` L38 "Showing … of … rows.", L41 "No rows matched this question.", L63 "Visualization", nombres de tipos de gráfico (`line`, `bar`…, L10, L67); `AgentView.tsx` L44 "Request failed."; servidor `report.ts` L41 "Set GEMINI_API_KEY…", L72 "The BI agent could not respond."; avisos de `tools.mjs` L64-65 ("The query returned no rows.", "Showing a preview…").
  - Sin clave de Gemini, el usuario solo ve el error en rojo en una burbuja.
  - `JSON.parse(line)` sin `try` (`AgentView.tsx` L58): una línea corrupta rompe el stream.
  - Sin estado inicial (la pantalla arranca solo con los botones de prompts rápidos).
- **Qué construir**:
  - [ ] Todos los textos visibles en español (incluyendo nombres de tipos de gráfico: Líneas, Barras, Área, Torta…).
  - [ ] Estado vacío: saludo + explicación ("Pregunta en lenguaje natural; te propondré un plan antes de consultar los datos") + prompts rápidos.
  - [ ] Sin clave: banner informativo "El agente está en modo demo" (con `BE-05`) o "Configura la clave de Gemini" con enlace a Configuración → Agente IA; nunca un error crudo.
  - [ ] Parse NDJSON robusto; errores con "Reintentar".
  - [ ] Auto-scroll al último mensaje; el input queda fijo abajo.
  - [ ] `ApprovalCard`: mostrar el plan dentro de la tarjeta de aprobación (hoy el plan va aparte en cursiva, `AgentView` L118).
- **Estados**: vacío / pensando (plan) / esperando aprobación / ejecutando / resultado / resultado vacío / error / sin clave o modo demo.
- **Dependencias**: `BE-05` (opcional, para modo demo). **Tamaño**: M.

### P1 — Importantes

#### FE-13 · Detalle de conexión — **P1 · L**
- **Pantalla/flujo**: `#/conexiones/:id`.
- **Archivos**: crear `src/components/connections/ConnectionDetailView.tsx`, `SyncHistoryTable.tsx`, `PermissionsPanel.tsx`, `SyncSchedulePanel.tsx`, `DangerZone.tsx`.
- **Estado actual / evidencia**: no existe; no hay historial de ejecuciones, permisos ni programación persistente (`ConnectionsView.tsx` L56).
- **Qué construir**:
  - [ ] Resumen: estado, cuentas vinculadas, registros, última/próxima sync.
  - [ ] Historial de sincronizaciones (mock): fecha, duración, filas, resultado, error plegable, "Reintentar".
  - [ ] Programación editable (frecuencia, hora, zona, pausar/reanudar).
  - [ ] Permisos concedidos vs. requeridos por pestaña del dashboard (p. ej. "Falta `instagram_manage_insights` → la pestaña Audiencia no tendrá datos") + "Reautorizar".
  - [ ] Caducidad del token con cuenta atrás.
  - [ ] Zona de peligro: desconectar / eliminar con confirmación escrita.
- **Estados**: cargando / sin historial / error de sync / pausada / éxito.
- **Dependencias**: `FE-03`; luego `BE-07`. **Tamaño**: L.

#### FE-14 · Chat: historial, cancelar y transparencia del resultado — **P1 · M**
- **Archivos**: `src/components/AgentView.tsx`, `src/components/BiChart.tsx`; crear `src/components/agent/SqlPanel.tsx`, `src/lib/mock/chatHistory.ts`.
- **Estado actual / evidencia**: `messages` en `useState` (L30) → se pierden al cambiar de pestaña o cuenta; no hay botón de detener (el `fetch` no usa `AbortController`); el informe trae `sql`, `sources`, `metrics`, `warnings` (`tools.mjs` L50-67) pero la UI no muestra SQL ni fuentes.
- **Qué construir**:
  - [ ] Historial por cuenta persistido; "Nueva conversación"; lista de conversaciones previas.
  - [ ] Botón "Detener" con `AbortController`.
  - [ ] Panel plegable "Cómo se calculó": SQL con resaltado y "Copiar", tablas fuente, métricas oficiales, filas totales, avisos.
- **Estados**: sin historial / cargando historial / detenido por el usuario / éxito.
- **Dependencias**: `FE-12`. **Tamaño**: M.

#### FE-15 · Exportar desde la respuesta del chat — **P1 · M**
- **Archivos**: `src/components/BiChart.tsx` (barra de acciones junto al selector, L62-70), `src/components/RecordsTable.tsx`; crear `src/components/agent/ReportActions.tsx`.
- **Estado actual / evidencia**: no hay ninguna acción de exportación en las respuestas; `queryDatabase` corta a 100 filas (`database.mjs` L7, L744-747) y solo se avisa con texto.
- **Qué construir**:
  - [ ] Acciones: Descargar CSV, Descargar Excel, Descargar PNG del gráfico, Copiar SQL, Copiar tabla.
  - [ ] Si `truncated`, avisar "La vista previa muestra 100 de N filas" y descargar el resultado completo vía `BE-06`.
- **Estados**: generando / éxito (toast) / error.
- **Dependencias**: `BE-06`, `FE-11`. **Tamaño**: M.

#### FE-16 · Corregir los 47 errores de `astro check` — **P1 · M** (recomendado en el sprint 0: barato y evita regresiones)
- **Archivos**: ver tabla; añadir `@astrojs/check`, `typescript`, `@types/node` a `devDependencies` y un script `"check": "astro check"` en `package.json`.
- **Estado actual / evidencia** (re-ejecutado hoy: **47 errores, 0 warnings, 3 hints**):

| Archivo | Errores | Líneas | Causa | Arreglo |
|---|---|---|---|---|
| `src/components/AdvancedView.tsx` | 6 × ts2322 | 180, 186, 187, 193, 194, 207 | El objeto de `echarts-options.mjs` (JS sin tipos) se infiere con `type: string` y no encaja en `EChartsOption` de `EChartFrame` (prop `option`, L12). | **Arreglo raíz único**: tipar los constructores. Opción A: añadir `src/lib/echarts-options.d.mts` declarando `export function buildOption(r: …): EChartsOption \| null` y el resto de `build*`. Opción B: convertir a `echarts-options.ts` con `as const`/`satisfies EChartsOption`. Esto elimina los 38 ts2322 de gráficos de una vez. |
| `src/components/AudienceView.tsx` | 5 × ts2322 | 117, 135, 153, 158, 163 | Ídem. | Ídem (arreglo raíz). |
| `src/components/BiChart.tsx` | 1 × ts2322 | 71 | Ídem. | Ídem. *Hint*: import sin uso en L8 (`Table…`), borrarlo. |
| `src/components/CommercialView.tsx` | 6 × ts2322 + 2 × ts2352 | 135, 136, 140, 141, 153, 163; ts2352 en 43 (×2) | ts2322: ídem. ts2352: cast `(a as Record<string, number>)` de `OptimizationRow`. | ts2322: arreglo raíz. ts2352: indexar con `a[optimizationMetric as keyof OptimizationRow]` y tipar las métricas como unión de claves (o `as unknown as Record<…>`). |
| `src/components/CreativityView.tsx` | 4 × ts2322 | 105, 109, 114, 120 | Ídem. | Arreglo raíz. |
| `src/components/DashboardView.tsx` | 5 × ts2322 | 158, 164, 186, 193, 198 | Ídem. | Arreglo raíz. |
| `src/components/InsightCard.tsx` | 1 × ts2322 | 44 | Ídem (además pasa `sparkline: true`, que `buildOption` no declara). | Arreglo raíz + añadir `sparkline?` al tipo del parámetro o quitarlo. |
| `src/components/InstagramAudienceView.tsx` | 2 × ts2322 | 42, 47 | Ídem. | Arreglo raíz. |
| `src/components/InstagramContentView.tsx` | 2 × ts2322 | 56, 57 | Ídem. | Arreglo raíz. |
| `src/components/InstagramOverviewView.tsx` | 1 × ts2322 | 38 | Ídem. | Arreglo raíz. |
| `src/components/RecordsTable.tsx` | 1 × ts2345 | 15 | `pickDashboardColor(index)` recibe `number`, pero la firma es `(seed: string, offset?)` (`dashboardColors.ts` L40). | Usar `barPaletteByRowIndex(index)` (L56) o `pickDashboardColor(text)` para color estable por valor. |
| `src/pages/api/meta-dashboard.ts` *(backend)* | 1 × ts7031 | 22 | `POST({ request })` sin tipo. | `export const POST: APIRoute = async ({ request }) => …` (`import type { APIRoute } from 'astro'`). |
| `src/pages/api/report.ts` *(backend)* | 10: 4 × ts7006 (15 ×2, 45, 50), 1 × ts7031 (26), 1 × ts2591 (41), 4 × ts2339 (66, 72 ×3) | ver columna | Parámetros sin tipo; `process` sin `@types/node`; `catch (error)` es `unknown` y se lee `.message`/`.status`. | Tipar `buildAgent(instructions: string, onReport: (r: unknown) => void)`, `write(event: Record<string, unknown>)`, `POST: APIRoute`; instalar `@types/node` y añadir `"types": ["node"]`; normalizar `const err = error as { message?: string; status?: number }`. |
| **Total** | **47** | | 38 ts2322 de gráficos · 2 ts2352 · 1 ts2345 · 11 en endpoints | |

  *Hints* (no son errores): `AccountDashboardView.tsx` L35 parámetro `account` sin usar; `BiChart.tsx` L8 import sin usar; `ThinkingState.tsx` L46 variable `i` sin usar.
- **Qué construir**:
  - [ ] `npm run check` termina con 0 errores.
  - [ ] Añadir `check` al flujo de CI/pre-commit junto a `npm test`.
- **Estados**: n/a. **Dependencias**: ninguna. **Tamaño**: M (el arreglo raíz resuelve 38 de 47).

#### FE-17 · Exploración de esquema / catálogo BI — **P1 · L**
- **Pantalla/flujo**: pestaña "Esquema" en `#/conexiones/:id`.
- **Archivos**: crear `src/components/connections/SchemaBrowser.tsx`, `MetricCatalogEditor.tsx`.
- **Estado actual / evidencia**: `getSchema()` (`database.mjs` L671-682) y el catálogo `__bi_tables/__bi_columns/__bi_metrics/__bi_verified_queries` (L431-435) existen pero no tienen UI; una SQLite externa sin `__bi_*` deja al agente sin funcionar (verificado: "no such table: __bi_tables").
- **Qué construir**:
  - [ ] Árbol de tablas → columnas (tipo, rol, descripción, sinónimos), relaciones, métricas oficiales con su SQL, consultas verificadas.
  - [ ] Búsqueda; edición de descripción/sinónimos (mock persistido).
- **Estados**: cargando / sin catálogo (CTA asistente `FE-24`) / error / éxito.
- **Dependencias**: `FE-13`; `BE-07` (`/schema`). **Tamaño**: L.

#### FE-18 · Pantalla de Configuración del usuario (nueva) — **P1 · M**
- **Pantalla/flujo**: `#/configuracion/:seccion`.
- **Archivos**: crear `src/components/settings/SettingsView.tsx`, `GeneralSettings.tsx`, `AppearanceSettings.tsx`, `ExportSettings.tsx`, `ConnectionSettings.tsx`, `AgentSettings.tsx`, `DemoDataSettings.tsx`; `src/hooks/useSettings.ts` (localStorage + contexto).
- **Estado actual / evidencia**: no existe ninguna pantalla de configuración; formatos de número/moneda fijos (`toLocaleString(undefined…)`, `formatCurrency` con `$`); tema oscuro definido (`index.css` L5, `themes.ts` L28-49) sin toggle; la zona horaria implícita es UTC en exportaciones (`export-catalog.mjs` L47); modelo y clave de Gemini solo por variables de entorno (`gemini.mjs` L3-22). *(Se excluyen perfil, login y seguridad.)*
- **Qué construir**:
  - [ ] **General**: idioma (es por defecto), zona horaria (por defecto la del navegador), formato de fecha, separador decimal, moneda de visualización.
  - [ ] **Apariencia**: tema Claro / Oscuro / Sistema (aplica `.dark` y `resolveChartTheme`), densidad de tablas.
  - [ ] **Exportaciones**: formato por defecto (CSV/Excel), separador CSV, BOM, encabezados en español o técnicos, patrón de nombre de archivo, destinatarios por defecto para envíos.
  - [ ] **Conexiones**: frecuencia de sync por defecto, avisar cuando falle una sync o un token esté por vencer.
  - [ ] **Agente IA**: estado de la clave (configurada / no / modo demo, solo lectura), modelo (solo lectura), "pedir aprobación del plan" (on por defecto), editar prompts rápidos por red.
  - [ ] **Datos de demostración**: restablecer el estado mock (conexiones, historial, plantillas).
  - [ ] Guardado automático con toast "Preferencias guardadas"; "Restablecer valores".
- **Estados**: cargando preferencias / guardado / error al guardar.
- **Dependencias**: `FE-01`, `FE-02`; alimenta `FE-09`, `FE-11`, `BE-08`, `BE-09`. **Tamaño**: M.

#### FE-19 · Vincular respuestas del chat con el dashboard — **P1 · S**
- **Archivos**: `src/components/BiChart.tsx`, `src/components/AgentView.tsx`.
- **Estado actual / evidencia**: el selector de visualización ofrece los 12 tipos aunque los datos no encajen (L10, L64-69): p. ej. heatmap o funnel con una sola serie; la respuesta no se puede fijar ni reutilizar.
- **Qué construir**:
  - [ ] Mostrar solo los tipos de gráfico compatibles con la forma de los datos (`chooseChart`, `report.mjs` L31-42).
  - [ ] Acción "Fijar en el dashboard" (mock: tarjeta en Resumen, persistida).
- **Estados**: compatible / no compatible (tipo deshabilitado con tooltip).
- **Dependencias**: `FE-11`. **Tamaño**: S.

#### FE-20 · Historial de exportaciones — **P1 · M**
- **Pantalla/flujo**: `#/exportaciones/historial`.
- **Archivos**: crear `src/components/export/ExportsView.tsx` (con pestañas Historial / Plantillas / Programadas), `ExportHistoryTable.tsx`, `src/lib/mock/exportHistory.ts`.
- **Estado actual / evidencia**: `api/export.ts` genera en memoria y no guarda nada (L51-66); no hay registro de lo exportado.
- **Qué construir**:
  - [ ] Tabla: fecha, red/cuenta, parámetros (chips), formato, filas, tamaño, estado; acciones "Descargar de nuevo" (re-ejecuta con los mismos parámetros) y "Abrir en el modal".
  - [ ] Filtros por red, formato y fecha.
- **Estados**: vacío ("Aún no has exportado nada" + CTA) / cargando / error / éxito.
- **Dependencias**: `FE-09`. **Tamaño**: M.

#### FE-21 · Plantillas de exportación — **P1 · M**
- **Archivos**: `src/components/export/ExportDialog.tsx` (selector "Plantilla" arriba + "Guardar como plantilla"), crear `ExportTemplatesList.tsx`, `src/lib/mock/exportTemplates.ts`.
- **Estado actual / evidencia**: valores por defecto fijos en cada apertura (`ExportDialog.tsx` L13-19: `campaign`, `none`, `last_30d`, `['impressions','spend','leads']`).
- **Qué construir**:
  - [ ] Guardar la configuración actual con nombre; cargar, renombrar, duplicar, borrar.
  - [ ] 3 plantillas sembradas por red (p. ej. "CPL semanal por país", "Engagement de publicaciones", "Conversaciones de WhatsApp").
- **Estados**: sin plantillas / guardando / nombre duplicado / éxito.
- **Dependencias**: `FE-08`. **Tamaño**: M.

#### FE-22 · Envíos programados — **P1 · L**
- **Pantalla/flujo**: `#/exportaciones/programadas` + botón "Programar" en el modal Exportar (junto a "Descargar", hoy `ExportDialog.tsx` L140-142).
- **Archivos**: crear `src/components/export/ScheduleExportDialog.tsx`, `ScheduledExportsTable.tsx`, `src/lib/mock/exportSchedules.ts`.
- **Estado actual / evidencia**: el modal solo descarga al momento (L31-62); no existe ningún planificador.
- **Qué construir**:
  - [ ] Crear desde plantilla o configuración actual: frecuencia (diaria/semanal/mensual), hora, zona horaria, formato, destinatarios (email; Slack/webhook como "Demo"), asunto y mensaje.
  - [ ] Tabla: próximo envío, último resultado, activar/pausar, editar, eliminar, "Enviar ahora" (simulado + toast).
- **Estados**: sin programaciones / guardando / pausada / último envío fallido / éxito.
- **Dependencias**: `FE-21`, `FE-18`. **Tamaño**: L.

#### FE-23 · Exportar a PDF — **P1 · L**
- **Pantalla/flujo**: botón "PDF" en `DashboardToolbar` y en el modal Exportar.
- **Archivos**: crear `src/pages/print/[account].astro` (vista imprimible), `src/components/export/PrintLayout.tsx`, `src/styles/print.css`; editar `FormatPicker.tsx`.
- **Estado actual / evidencia**: solo `csv|xlsx` (`ExportDialog.tsx` L130-131, `export.ts` L26); lo único visual es el PNG por gráfico (`echarts-options.mjs` L15).
- **Qué construir**:
  - [ ] Vista imprimible con portada (cuenta, filtros, periodo, fecha de generación), KPIs, gráficos (`echarts.getDataURL` o render SVG) y tablas, con saltos de página limpios.
  - [ ] MVP: `window.print()` sobre la vista; luego generación en el servidor (Playwright) si se requiere.
- **Estados**: generando / éxito / error.
- **Dependencias**: `FE-11`. **Tamaño**: L.

#### FE-24 · Asistente de catálogo para bases personalizadas — **P1 · M**
- **Archivos**: crear `src/components/connections/CatalogSetupWizard.tsx`.
- **Estado actual / evidencia**: `validateCatalogTables` (`database.mjs` L729-736) rechaza tablas no documentadas; sin `__bi_*` el agente no funciona.
- **Qué construir**: [ ] proponer tablas, descripciones y métricas a partir del esquema (mock); [ ] revisar, editar y confirmar.
- **Estados**: analizando / propuesta / guardado / error.
- **Dependencias**: `FE-05`, `FE-17`. **Tamaño**: M.

#### FE-25 · Rango de fechas en dashboards — **P1 · M**
- **Archivos**: `src/components/FilterBar.tsx` (hoy solo Campaña/Conjunto/Anuncio, L18-65), `AccountDashboardView.tsx`; backend: `meta-dashboard.ts` e `instagram-dashboard.ts` deben aceptar `since/until`.
- **Estado actual / evidencia**: el dashboard no tiene periodo (muestra todo el histórico de 243 días) mientras que el export sí → lo que se ve y lo que se exporta no coinciden.
- **Qué construir**: [ ] date range picker compartido con el modal Exportar; [ ] periodo visible en el banner (`FE-07`) y en los archivos.
- **Estados**: periodo sin datos / cargando / éxito.
- **Dependencias**: cambio pequeño de backend (parámetros de fecha en los 2 endpoints). **Tamaño**: M.

### P2 — Pulido

#### FE-26 · Compartir — **P2 · M**
- **Archivos**: crear `src/components/export/ShareDialog.tsx`; ruta `src/pages/share/[token].astro` (mock, solo lectura).
- **Evidencia**: filtros solo en estado React (`AccountDashboardView.tsx` L38-39); sin URL con estado (se resuelve en parte con `FE-01`).
- **Criterios**: [ ] "Copiar enlace" con los filtros en la URL; [ ] enlace de solo lectura con caducidad y revocación (mock); [ ] enviar por email (simulado).
- **Estados**: generando / copiado / caducado / revocado. **Dependencias**: `FE-01`. **Tamaño**: M.

#### FE-27 · Catálogo de conectores con búsqueda — **P2 · S**
- **Archivos**: `src/components/connections/ConnectorCatalog.tsx`, `src/lib/connectors/registry.ts`.
- **Evidencia**: lista fija `connectors` (`ConnectionsView.tsx` L5-11).
- **Criterios**: [ ] búsqueda y filtros por categoría; [ ] conectores de archivo (CSV/Excel/Google Sheets) como "Demo".
- **Estados**: sin resultados / éxito. **Tamaño**: S.

#### FE-28 · Conector genérico de API REST / webhook — **P2 · M**
- **Archivos**: `src/components/connections/RestApiConnectionDialog.tsx`.
- **Evidencia**: no existe.
- **Criterios**: [ ] URL, autenticación por header, paginación, mapeo JSON → tabla con vista previa (mock); [ ] "Probar".
- **Estados**: probando / error / éxito. **Tamaño**: M.

#### FE-29 · Accesibilidad de conectores y estados — **P2 · S**
- **Archivos**: `ConnectorCard.tsx`, `ConnectionStatusBadge.tsx`.
- **Evidencia**: estado solo por color (`ConnectionsView.tsx` L28-32, L39); descripción solo en `title=` (L40); fila clicable sin rol/teclado en `AccountsView.tsx` L60 y `RecordsTable.tsx` L72-75.
- **Criterios**: [ ] texto + icono en cada estado; [ ] tooltips accesibles; [ ] filas navegables con teclado (`role="link"`, Enter); [ ] contraste AA (verificar en `FE-00`).
- **Tamaño**: S.

#### FE-30 · Rendimiento: dividir ECharts — **P2 · S**
- **Archivos**: `src/components/charts/echartsSetup.ts`, `EChartFrame.tsx`, `astro.config.mjs`.
- **Evidencia**: `npm run build` avisa de un chunk > 500 kB.
- **Criterios**: [ ] `import()` dinámico de ECharts/pestañas pesadas; [ ] chunk inicial < 500 kB.
- **Tamaño**: S.

#### FE-31 · Limpieza y documentación — **P2 · S**
- **Archivos**: `README.md` (dice que el ejemplo no incluye exports: desactualizado), archivo suelto `sa…` en la raíz (contiene un error de otro proyecto: "campanas-etl-app … No module named scraper").
- **Criterios**: [ ] README con flujos de conexiones/exportación/configuración y modo demo; [ ] borrar `sa…`.
- **Tamaño**: S.

---

## 6. Tests y verificación

#### QA-01 · Tests de exportación (backend) — **P0 · S**
- **Archivos**: `test/bi.test.mjs` (hoy 30 tests, **ninguno** de export).
- **Criterios**: [ ] `getMetaExportRows` por nivel y por desglose (regresión de `BE-01`); [ ] `resolveDatePreset` (presets, custom, zona horaria de `BE-08`); [ ] `POST /api/export` con formato inválido, rango invertido y nivel `account` (`BE-02`); [ ] export de Instagram y WhatsApp (`BE-03`).
- **Dependencias**: `BE-01`…`BE-03`.

#### QA-02 · Tests de componentes (frontend) — **P1 · M**
- **Archivos**: añadir `vitest` + `@testing-library/react` + `jsdom`; crear `test/components/*.test.tsx`.
- **Evidencia**: no existe ningún test de React.
- **Criterios**: [ ] `connectionsStore` (transiciones de estado, persistencia); [ ] `ExportDialog` (validaciones, incompatibilidades por desglose, deshabilitado sin campos); [ ] `useApi` (error / reintentar); [ ] `AgentView` (parse NDJSON, estados).

#### QA-03 · E2E y regresión visual — **P2 · M**
- **Archivos**: Playwright en `test/e2e/`.
- **Criterios**: [ ] flujo conectar Meta → cuentas → dashboard → exportar CSV/Excel; [ ] capturas de referencia (reutilizar `FE-00`).

---

## 7. Orden sugerido de sprints

| Sprint | Objetivo | Ítems |
|---|---|---|
| **0 (2-3 días)** | Base sana y cifras correctas | `FE-00` auditoría visual · `BE-01` + `QA-01` bug de SUM · `BE-02` validación export · `BE-04` errores JSON + caché demo · `FE-16` tipos (al menos el arreglo raíz de ECharts) |
| **1** | Esqueleto navegable sin callejones | `FE-01` AppShell/rutas · `FE-02` estados compartidos + toasts · `FE-11` ChartCard y formato · `FE-12` chat en español y estados |
| **2** | Conectores con apariencia real | `FE-03` Conexiones · `FE-04` asistente Meta (FB/IG/WhatsApp) · `FE-05` base de datos + probar · `FE-06` Cuentas · `FE-07` banner de fuente · `BE-05` modo demo del agente (si se enseña sin clave) |
| **3** | Exportar de forma convincente | `BE-03` catálogo multi-red (con `meta-api-endpoints.md`) · `FE-08` modal v2 con selector por red · `FE-09` CSV/Excel con feedback · `FE-10` exportar desde todas las vistas → **fin del MVP simulado (P0)** |
| **4** | Madurez de exportación y configuración | `FE-18` Configuración · `BE-08`, `BE-09` archivos legibles/zona horaria · `FE-20` historial · `FE-21` plantillas · `FE-15` + `BE-06` export desde chat · `FE-25` rango de fechas |
| **5** | Madurez de conectores y chat | `FE-13` detalle de conexión · `FE-14` historial del chat · `FE-19` · `FE-17` esquema · `FE-24` asistente de catálogo · `QA-02` |
| **6** | Programación y PDF | `FE-22` envíos programados · `FE-23` PDF · `BE-07` endpoints reales (sustituyen mocks) |
| **7 (pulido)** | P2 | `FE-26` compartir · `FE-27` · `FE-28` · `FE-29` · `FE-30` · `FE-31` · `BE-10` · `QA-03` |

## 8. Recuento

| Prioridad | Frontend (FE) | Backend (BE) | Tests (QA) | Total |
|---|---|---|---|---|
| P0 | 13 (FE-00…FE-12) | 5 (BE-01…BE-05) | 1 (QA-01) | **19** |
| P1 | 13 (FE-13…FE-25) | 4 (BE-06…BE-09) | 1 (QA-02) | **18** |
| P2 | 6 (FE-26…FE-31) | 1 (BE-10) | 1 (QA-03) | **8** |
| **Total** | **32** | **10** | **3** | **45** |
