# Propuesta visual del frontend — `fx-demo-bi-agent`

**Especificación de diseño en historias de usuario**
Proyecto: `~/Documents/fx/examples/bi-agent` · Stack: Astro 7 + React 19 + Tailwind 4 + componentes `ui/` estilo shadcn + ECharts 6
Fecha: 16 nov 2026 (hora de Ecuador, UTC-5) · Versión: 1.0

> **Qué es este documento.** Es la especificación visual y funcional de **todas** las pantallas de la app, escrita para que un frontend developer pueda construirlas desde cero sin ambigüedad. No contiene código: describe pantallas, componentes, textos, comportamiento, estados y criterios de aceptación.
>
> **Documentos hermanos en la misma carpeta**
> - `audit-frontend.md`: backlog técnico priorizado (qué archivo tocar, errores de tipos, tests, bugs). Este documento dice **qué se ve y cómo se comporta**; aquel dice **qué hay que arreglar en el código**.
> - `meta-api-endpoints.md`: catálogo de campos de Meta (Facebook Ads, Instagram, WhatsApp) con etiqueta en español y nombre técnico de la API. Es **la fuente de datos del selector de exportación** (HU-12 a HU-18).
> - `informe-auditoria-bi-agent.md`: auditoría original de conectores y exportaciones (32 carencias).
>
> **Fuera de alcance:** login, registro, recuperación de contraseña y gestión de usuarios/roles.

---

## 0. Cómo leer las historias

Cada historia sigue la misma plantilla:

| Bloque | Contenido |
|---|---|
| **Número y título** | `HU-NN · Título` |
| **Pantalla** | Ruta/vista donde vive y su ubicación en la navegación |
| **Prioridad** | **P0** = imprescindible para que el MVP simulado se vea casi real (tipo Figma) · **P1** = importante · **P2** = pulido |
| **Historia** | “Como … quiero … para …” |
| **Flujo** | Pasos numerados desde que el usuario llega hasta que termina |
| **Elementos de UI** | Componentes concretos con sus textos exactos en español |
| **Comportamiento** | Qué pasa al interactuar con cada elemento |
| **Estados** | Vacío · Cargando · Error · Éxito · Sin permisos (y otros si aplica) |
| **Criterios de aceptación** | Lista verificable con casillas |
| **Componente existente** | Qué archivo de `src/components` se reemplaza, se extiende o se reutiliza |

Convenciones de texto:
- Los textos de interfaz van entre comillas tipográficas: “Conectar Meta”.
- Los nombres técnicos de la API van en `monoespaciado`: `gender`, `spend`, `cost_per_action_type`.
- **Etiqueta visible primero, nombre técnico después**: en toda la app un campo se muestra como **Género** y debajo, en gris y monoespaciado, `gender`. El valor técnico es el que viaja al backend; la etiqueta es lo que ve el usuario.
- Fechas y horas se muestran en la zona horaria elegida por el usuario (por defecto `America/Guayaquil`, UTC-5) con el formato `16 nov 2026, 19:45`.
- Números con formato `es-EC`: separador de miles “.”, decimal “,”, moneda `$1.234,56` (USD), porcentaje `2,35 %`.

**Sobre el MVP simulado.** El backend de conexiones todavía no existe (hoy `useMockConnection` en `ConnectionsView.tsx` solo hace `setTimeout` + `Math.random`). Todas las pantallas deben construirse para que **se vean y se comporten como reales** con datos simulados creíbles y deterministas (mismos números en cada recarga, persistidos en `localStorage` o en un mock de API). Cuando una historia diga “(simulado en MVP)”, el comportamiento visual es el definitivo y solo cambia la fuente de datos. Está prohibido mostrar en la UI frases como “Las conexiones de esta demo son simuladas”; en su lugar se usa un único distintivo discreto “Modo demo” en la cabecera (HU-01).

---

## 1. Índice de historias

| HU | Título | Pantalla | Prioridad |
|---|---|---|---|
| [HU-01](#hu-01) | Navegación global y armazón de la app | App shell (todas) | P0 |
| [HU-02](#hu-02) | Selector de cuenta activa | Cabecera + `/cuentas` | P0 |
| [HU-03](#hu-03) | Catálogo de conexiones | `/conexiones` | P0 |
| [HU-04](#hu-04) | Conectar Meta (Facebook Ads) | `/conexiones` → modal | P0 |
| [HU-05](#hu-05) | Conectar Instagram | `/conexiones` → modal | P0 |
| [HU-06](#hu-06) | Conectar WhatsApp Business | `/conexiones` → modal | P0 |
| [HU-07](#hu-07) | Conectar base de datos | `/conexiones` → modal | P1 |
| [HU-08](#hu-08) | Configurar sincronización tras conectar | Tarjeta de conexión (desplegable) | P0 |
| [HU-09](#hu-09) | Detalle de conexión: estado, historial, reconectar y desconectar | `/conexiones/:id` | P0 |
| [HU-10](#hu-10) | Banner de fuente y frescura de datos | Cabecera de reportes | P1 |
| [HU-11](#hu-11) | Entrar al exportador | `/exportar` + accesos directos | P0 |
| [HU-12](#hu-12) | Elegir red y cuenta a exportar | `/exportar` (paso 1) | P0 |
| [HU-13](#hu-13) | Explorar y marcar campos por categoría | `/exportar` (paso 2) | P0 |
| [HU-14](#hu-14) | Panel de campos seleccionados | `/exportar` (lateral) | P0 |
| [HU-15](#hu-15) | Parámetros: fechas, nivel, desglose y granularidad | `/exportar` (paso 3) | P0 |
| [HU-16](#hu-16) | Vista previa del archivo | `/exportar` (paso 4) | P1 |
| [HU-17](#hu-17) | Exportar a CSV o Excel con un clic | `/exportar` (barra inferior) | P0 |
| [HU-18](#hu-18) | Exportación rápida desde un dashboard | Modal en reportes | P1 |
| [HU-19](#hu-19) | Vista de reportes de Meta Ads | `/reportes/meta/:cuenta` | P0 |
| [HU-20](#hu-20) | Gráficos de barras bien etiquetados | Componente de gráfico | P0 |
| [HU-21](#hu-21) | Gráficos de líneas bien etiquetados | Componente de gráfico | P0 |
| [HU-22](#hu-22) | Acciones y estados de cada gráfico | Componente de gráfico | P1 |
| [HU-23](#hu-23) | Reportes de Instagram y WhatsApp | `/reportes/instagram/:cuenta`, `/reportes/whatsapp/:cuenta` | P1 |
| [HU-24](#hu-24) | Chat del agente: inicio, sugerencias y entrada | `/agente` | P0 |
| [HU-25](#hu-25) | Chat: mensajes, razonamiento y aprobación del plan | `/agente` | P0 |
| [HU-26](#hu-26) | Chat: resultados, exportación, SQL y errores | `/agente` | P0 |
| [HU-27](#hu-27) | Historial de conversaciones del agente | `/agente` (panel lateral) | P2 |
| [HU-28](#hu-28) | Configuración: perfil y región | `/configuracion/perfil` | P1 |
| [HU-29](#hu-29) | Configuración: preferencias de exportación | `/configuracion/exportacion` | P1 |
| [HU-30](#hu-30) | Configuración: notificaciones | `/configuracion/notificaciones` | P2 |
| [HU-31](#hu-31) | Configuración: conexiones y credenciales | `/configuracion/conexiones` | P1 |
| [HU-32](#hu-32) | Configuración: apariencia y tema | `/configuracion/apariencia` | P2 |
| [HU-33](#hu-33) | Historial de exportaciones | `/exportaciones/historial` | P1 |
| [HU-34](#hu-34) | Galería de plantillas de reportes | `/plantillas` | P1 |
| [HU-35](#hu-35) | Crear y editar una plantilla | `/plantillas/nueva`, `/plantillas/:id` | P1 |
| [HU-36](#hu-36) | Listado de envíos programados | `/envios` | P1 |
| [HU-37](#hu-37) | Crear y editar un envío programado | `/envios/nuevo` (asistente) | P1 |
| [HU-38](#hu-38) | Compartir un reporte | Modal “Compartir” | P2 |
| [HU-39](#hu-39) | Estados globales, errores y notificaciones (toasts) | Transversal | P0 |
| [HU-40](#hu-40) | Responsive y accesibilidad | Transversal | P1 |

**Orden de construcción recomendado (P0 primero, tipo Figma navegable):** HU-01 → HU-39 → HU-03/04/05/06/08/09 → HU-02 → HU-19/20/21 → HU-11 a HU-17 → HU-24/25/26 → resto de P1 → P2.

---

## 2. Mapa de pantallas

```mermaid
flowchart LR
  subgraph Shell["App shell (HU-01)"]
    NAV[Barra lateral]
    TOP[Cabecera: cuenta activa · Modo demo · notificaciones]
  end

  NAV --> INICIO["Inicio / Cuentas (HU-02)"]
  NAV --> CONX["Conexiones (HU-03)"]
  NAV --> REP["Reportes (HU-19, HU-23)"]
  NAV --> AG["Agente IA (HU-24–27)"]
  NAV --> EXP["Exportar datos (HU-11–17)"]
  NAV --> HIST["Historial de exportaciones (HU-33)"]
  NAV --> PLT["Plantillas (HU-34–35)"]
  NAV --> ENV["Envíos programados (HU-36–37)"]
  NAV --> CFG["Configuración (HU-28–32)"]

  CONX -->|Conectar Meta| M1["Modal Meta (HU-04)"]
  CONX -->|Conectar Instagram| M2["Modal Instagram (HU-05)"]
  CONX -->|Conectar WhatsApp| M3["Modal WhatsApp (HU-06)"]
  CONX -->|Conectar base de datos| M4["Modal Base de datos (HU-07)"]
  M1 & M2 & M3 & M4 --> SYNC["Desplegable de sincronización (HU-08)"]
  CONX --> DET["Detalle de conexión (HU-09)"]

  INICIO -->|Abrir cuenta| REP
  REP -->|Exportar| QX["Exportación rápida (HU-18)"]
  QX -->|Más opciones| EXP
  REP -->|Compartir| SH["Compartir (HU-38)"]
  REP -->|Preguntar al agente| AG
  AG -->|Exportar resultado| HIST

  EXP -->|Guardar como plantilla| PLT
  EXP -->|Programar envío| ENV
  EXP -->|Descargar| HIST
  PLT -->|Usar plantilla| EXP
  PLT -->|Programar| ENV
  CFG --> CFGC["Conexiones y credenciales (HU-31)"]
  CFGC --> DET
```

**Rutas propuestas** (hoy `AppShell.tsx` es una máquina de estados `connections → accounts → account` sin URL; la propuesta es que cada pantalla tenga URL propia para que “Atrás” del navegador, compartir y recargar funcionen):

| Ruta | Pantalla | Historia |
|---|---|---|
| `/` | Inicio / Cuentas (redirige a `/conexiones` si no hay ninguna conexión) | HU-02 |
| `/conexiones` · `/conexiones/:id` | Catálogo y detalle de conexión | HU-03 a HU-09 |
| `/reportes/:red/:cuenta?tab=resumen` | Dashboards | HU-19, HU-23 |
| `/agente` · `/agente/:conversacion` | Chat | HU-24 a HU-27 |
| `/exportar?red=facebook_ads&plantilla=:id` | Selector de campos | HU-11 a HU-17 |
| `/exportaciones/historial` | Historial | HU-33 |
| `/plantillas` · `/plantillas/:id` | Plantillas | HU-34, HU-35 |
| `/envios` · `/envios/nuevo` · `/envios/:id` | Envíos programados | HU-36, HU-37 |
| `/configuracion/:seccion` | Configuración | HU-28 a HU-32 |

---

## 3. Notas de sistema de diseño

### 3.1 Tokens existentes (fuente: `src/index.css`) — se reutilizan, no se inventan

| Token | Valor | Uso |
|---|---|---|
| `--primary` | `#d91480` (magenta marca) | Botón principal, enlaces activos, foco de selección, burbuja de usuario en el chat |
| `--ring` | `#56048c` (morado) | Anillo de foco de teclado |
| `--chart-1…5` | `#d91480`, `#56048c`, `#150140`, `#f2b441`, `#e86e53` | Series de gráficos, en ese orden (igual que `DASHBOARD_COLORS` en `lib/dashboardColors.ts`) |
| `--destructive` | rojo `oklch(0.577 0.245 27.325)` | Errores, “Desconectar”, “Eliminar” |
| `--muted` / `--muted-foreground` | gris claro / gris medio | Fondos secundarios, textos de ayuda, nombre técnico de campos |
| `--border` / `--input` | gris `oklch(0.922 0 0)` | Bordes de tarjetas e inputs |
| `--radius` | `0.625rem` (10 px) | Radio base; `sm` 6 px, `md` 8 px, `lg` 10 px, `xl` 14 px |
| Fuente | Geist Variable (`--sans`) | Toda la UI. Monoespaciado del sistema para nombres técnicos y SQL |

**Colores semánticos de estado** (derivados de la paleta, documentar como tokens nuevos `--success`, `--warning`, `--info` para no usar hex sueltos):
- Conectado / Éxito: morado `--chart-2` con fondo al 10 %, **siempre acompañado de texto** (“Conectado”), nunca solo un punto de color.
- Sincronizando / En curso: ámbar `--chart-4` con animación de pulso.
- Requiere atención (token por vencer, permisos faltantes): coral `--chart-5`.
- Error / Desconectado por fallo: `--destructive`.
- Sin conectar / Inactivo: `--muted-foreground` al 30 %.

**Incoherencias a corregir (visuales):**
1. `lib/echarts-options.mjs` usa `corporatePalette` (azul `#1f6feb`, verde azulado, etc.), distinta de la paleta de marca. **Todos los gráficos deben usar `--chart-1…5` / tema `oderbiz-light|dark`** de `charts/themes.ts`.
2. No hay bloque `.dark` en `index.css` aunque existe la variante `dark` y el tema `oderbiz-dark`. HU-32 define el modo oscuro.
3. Textos en inglés en la UI: “Visualization”, “Showing X of Y rows”, “Request failed.” → traducir (“Visualización”, “Mostrando X de Y filas”, “No se pudo completar la solicitud.”).
4. Las series de los gráficos muestran claves técnicas (`spend`, `cpl`) en leyendas y tooltips → usar siempre la etiqueta en español del catálogo.

### 3.2 Tipografía

| Rol | Tamaño / peso | Ejemplo |
|---|---|---|
| Título de página (H1) | 24 px / 600, tracking ajustado | “Conexiones y fuentes” |
| Subtítulo de página | 14 px / 400, `muted-foreground` | “Conecta tus cuentas para traer datos actualizados.” |
| Título de sección / tarjeta (H2/H3) | 16 px / 600 | “Inversión y CPL por campaña” |
| Cuerpo | 14 px / 400 | — |
| Etiqueta de formulario | 14 px / 500 | “Rango de fechas” |
| Ayuda / metadatos | 12 px / 400, `muted-foreground` | “Última sincronización: hace 2 h” |
| KPI | 24–28 px / 600, `tabular-nums` | “$62.720,99” |
| Técnico (campo API, SQL) | 12 px monoespaciado, `muted-foreground` | `cost_per_action_type` |

Todos los números en tablas, KPIs y ejes usan cifras tabulares (`tabular-nums`) y alineación a la derecha en tablas.

### 3.3 Espaciado y layout
- Escala de 4 px (Tailwind por defecto). Uso habitual: 8 (`gap-2`) entre controles, 16 (`gap-4`) entre tarjetas, 24 (`space-y-6`) entre secciones, 32 entre bloques de página.
- Contenido principal: ancho máximo 1280 px (hoy `max-w-6xl` = 1152 px; ampliar a `max-w-7xl` para que quepan tablas anchas y el selector de exportación de 3 columnas), padding lateral 24 px (16 px en móvil).
- Barra lateral: 240 px expandida, 64 px colapsada (solo íconos con tooltip).
- Cabecera: 56 px de alto, fija, con fondo `background/95` y desenfoque (ya existe en `AppShell`).
- Tarjetas: borde 1 px `--border`, radio `lg`, padding 16–24 px, sin sombra o sombra mínima.
- Rejillas: 1 columna en < 640 px, 2 en ≥ 640 px, 3 en ≥ 1024 px, 4 en ≥ 1280 px (KPIs).

### 3.4 Íconos
`lucide-react` (ya instalado). Tamaño 16 px en botones y listas, 20 px en navegación, 40 px en estados vacíos. Logos de redes (Meta, Instagram, WhatsApp) como SVG oficiales monocromo o a color en tarjetas de conexión, 32 px.

### 3.5 Patrón de estado vacío (reutilizable: `EmptyState`)
Bloque centrado dentro de la tarjeta o página:
1. Ícono `lucide` 40 px en `muted-foreground`.
2. Título 16 px/600 (“Todavía no tienes exportaciones”).
3. Texto de 1–2 líneas, máx. 420 px de ancho, explicando qué hacer.
4. Un botón principal con la acción (“Crear exportación”) y opcionalmente un enlace secundario (“Ver cómo funciona”).
Nunca dejar un área en blanco ni una tabla con solo encabezados.

### 3.6 Patrón de carga
- Primera carga de una vista: `Skeleton` con la forma final (tarjetas KPI, barras de tabla, rectángulo del gráfico con la altura definitiva para evitar saltos de layout).
- Acción del usuario: el botón muestra spinner + texto en gerundio (“Exportando…”, “Probando conexión…”) y queda deshabilitado.
- Más de 10 s: mostrar barra de progreso o mensaje “Esto está tardando más de lo normal…” con botón “Cancelar”.
- **Nunca** un “Cargando…” infinito: todo `fetch` tiene estado de error (hoy `ExportDialog` y `AccountDashboardView` se quedan colgados si falla la petición).

### 3.7 Patrón de toast (nuevo componente `Toaster`, p. ej. Sonner con estilo shadcn)
- Posición: abajo a la derecha en escritorio, arriba centrado en móvil. Máximo 3 visibles apilados.
- Variantes: **Éxito** (ícono check, borde `--chart-2`), **Error** (ícono alerta, borde `--destructive`), **Info** (ícono info), **En curso** (spinner, se transforma en éxito/error al terminar).
- Duración: 4 s éxito/info, 8 s error, persistente “en curso”. Botón cerrar siempre visible.
- Pueden llevar **una** acción: “Descargar”, “Deshacer”, “Ver detalle”, “Reintentar”.
- Texto: frase corta en pasado o presente: “Exportación lista: meta-ads_campaña_2026-10-17_a_2026-11-16.xlsx”.

### 3.8 Patrón de confirmación destructiva
`Dialog` con título en pregunta (“¿Desconectar Meta Ads?”), cuerpo con el impacto concreto (“Se pausarán 2 envíos programados y los dashboards de 3 cuentas dejarán de actualizarse.”), botones “Cancelar” (secundario, foco inicial) y acción en rojo (“Desconectar”). Para borrados irreversibles, pedir escribir el nombre.

### 3.9 Componentes base disponibles en `src/components/ui/` y nuevos necesarios
- **Existentes:** `alert`, `badge`, `button`, `card`, `dialog`, `select`, `skeleton`, `table`, `tabs`, `interactive-ai-chat-input-with-micro-interactions` (AIChatInput).
- **Nuevos (estilo shadcn sobre `radix-ui`, ya instalado):** `accordion`, `checkbox`, `input`, `label`, `textarea`, `switch`, `radio-group`, `dropdown-menu`, `popover`, `tooltip`, `sheet` (panel lateral), `toast/sonner`, `progress`, `separator`, `scroll-area`, `calendar` + `date-range-picker`, `command` (búsqueda), `breadcrumb`, `avatar`, `toggle-group`, `stepper` (asistentes).
- Todos con estados `hover`, `focus-visible` (anillo `--ring`), `disabled` (opacidad 50 %, cursor no permitido) y `aria-*` correctos.

---
## 4. Historias de usuario

### Épica A — Armazón y navegación

<a id="hu-01"></a>
#### HU-01 · Navegación global y armazón de la app
- **Pantalla:** App shell (envuelve todas las pantallas) · **Prioridad:** P0
- **Historia:** Como analista de marketing quiero una navegación fija y siempre visible para moverme entre conexiones, reportes, agente y exportaciones sin perder el contexto de la cuenta que estoy mirando.

**Flujo**
1. El usuario abre la app. Si no hay ninguna conexión activa, aterriza en “Conexiones”; si la hay, en “Inicio” (lista de cuentas).
2. Ve a la izquierda la barra lateral con las secciones y arriba la cabecera con la cuenta activa.
3. Hace clic en cualquier sección: el contenido cambia, la URL cambia y la sección queda resaltada.
4. Usa “Atrás” del navegador o las migas de pan para volver.

**Elementos de UI**
- **Barra lateral** (240 px, colapsable a 64 px):
  - Arriba: logotipo + nombre “BI Agent”.
  - Grupo “Analizar”: “Inicio” (ícono `LayoutGrid`), “Reportes” (`BarChart3`), “Agente IA” (`Sparkles`).
  - Grupo “Datos”: “Conexiones” (`Plug`), “Exportar datos” (`Download`), “Historial de exportaciones” (`History`), “Plantillas” (`LayoutTemplate`), “Envíos programados” (`CalendarClock`).
  - Abajo: “Configuración” (`Settings`) y botón “Contraer menú” (`PanelLeftClose`).
  - Contador en badge junto a “Conexiones” cuando alguna requiere atención (p. ej. badge coral “1”).
- **Cabecera** (56 px, fija):
  - Izquierda: migas de pan (“Reportes / Meta Ads / Cuenta Posgrados”).
  - Centro-derecha: **Selector de cuenta activa** (HU-02).
  - Derecha: badge “Modo demo” (gris, con tooltip “Los datos que ves son de ejemplo. Conecta tus cuentas para ver datos reales.”), campana de notificaciones con contador, avatar con menú (“Configuración”, “Apariencia”).
- **Área de contenido:** ancho máx. 1280 px, padding 24 px, título H1 + subtítulo + acciones de página alineadas a la derecha.

**Comportamiento**
- El ítem activo usa fondo `--primary` al 10 % y texto/ícono `--primary`; el resto texto `foreground`, hover `muted`.
- “Contraer menú” guarda la preferencia (persistente). En colapsado, cada ícono muestra tooltip con el nombre.
- En < 1024 px la barra lateral se oculta y aparece un botón hamburguesa en la cabecera que la abre como `Sheet` desde la izquierda; se cierra al elegir un destino.
- La campana abre un `Popover` con las últimas 10 notificaciones (exportación lista, sincronización fallida, envío enviado), cada una con hora relativa y enlace; botón “Marcar todo como leído”.
- “Reportes”, “Agente IA” y “Exportar datos” usan la cuenta activa como contexto. Si no hay cuenta activa, llevan a “Inicio” con el aviso “Elige una cuenta para continuar”.

**Estados**
- **Vacío (sin conexiones):** “Reportes”, “Agente IA” y “Exportar datos” aparecen con candado gris y tooltip “Conecta una cuenta primero”; al hacer clic llevan a “Conexiones”.
- **Cargando:** la estructura (barra y cabecera) aparece de inmediato; solo el contenido muestra skeleton.
- **Error global (API caída):** franja `Alert` roja bajo la cabecera: “No pudimos conectar con el servidor. Reintentando…” con botón “Reintentar ahora”.
- **Sin permisos:** no aplica (sin roles en este alcance).

**Criterios de aceptación**
- [ ] Cada sección tiene URL propia; recargar mantiene la pantalla y la cuenta activa.
- [ ] El botón “← Atrás” actual se sustituye por migas de pan + historial del navegador.
- [ ] La app **ya no arranca siempre en Conexiones**: arranca en Inicio si existe al menos una conexión activa.
- [ ] Ningún texto de la UI dice “demo simulada”; solo el badge “Modo demo” en la cabecera.
- [ ] Navegable solo con teclado (Tab, Enter, Esc cierra `Sheet` y `Popover`).
- [ ] Barra colapsada y expandida verificadas en 1440, 1280, 1024, 768 y 375 px de ancho.

**Componente existente:** reemplaza `AppShell.tsx` (estado `Screen` + botón “← Atrás”). Nuevos: `layout/Sidebar.tsx`, `layout/Topbar.tsx`, `layout/Breadcrumbs.tsx`, `layout/NotificationsPopover.tsx`. Cambiar `pages/index.astro` por páginas Astro por ruta o un enrutador cliente.

---

<a id="hu-02"></a>
#### HU-02 · Selector de cuenta activa
- **Pantalla:** Cabecera (desplegable) + `/` “Inicio / Cuentas” · **Prioridad:** P0
- **Historia:** Como usuario con varias cuentas conectadas quiero ver todas mis cuentas con sus métricas clave y cambiar de cuenta activa desde cualquier pantalla para no volver al inicio cada vez.

**Flujo**
1. En “Inicio” ve una tabla/tarjetas con todas las cuentas que salen de sus conexiones (no fijas en código).
2. Hace clic en una cuenta: pasa a ser la cuenta activa y se abre “Reportes” de esa cuenta.
3. Desde cualquier pantalla abre el selector de la cabecera, busca otra cuenta y la elige: la vista actual se recarga con la nueva cuenta.

**Elementos de UI**
- **Página Inicio:** H1 “Tus cuentas”, subtítulo “Cada cuenta tiene su propio dashboard y agente de BI.” Acción de página: botón secundario “+ Conectar otra cuenta” (lleva a Conexiones).
- **Filtro por red:** `ToggleGroup` “Todas · Facebook Ads · Instagram · WhatsApp · Bases de datos”.
- **Tabla de cuentas** (`Table`): columnas “Cuenta” (logo de red 20 px + nombre + ID técnico en gris, p. ej. `act_1234567890`), “Red”, “Estado” (badge), “Métrica principal” y “Métrica secundaria” con su nombre de columna real según la red (Facebook Ads: “Inversión (30 d)” y “CPL (30 d)”; Instagram: “Alcance (30 d)” y “Seguidores”; WhatsApp: “Conversaciones (30 d)” y “Costo (30 d)”), “Última sincronización”, y menú `⋯` (“Abrir reportes”, “Preguntar al agente”, “Exportar”, “Ver conexión”).
- **Selector de cabecera** (`Popover` + `Command`): botón con logo + nombre de la cuenta activa + chevron; dentro, buscador “Buscar cuenta…”, cuentas agrupadas por red, check en la activa, pie “Administrar conexiones”.

**Comportamiento**
- Clic en una fila → cuenta activa + navega a `/reportes/:red/:cuenta`.
- Hover en fila → fondo `muted`; cursor puntero; la fila es enfocable con teclado (Enter abre).
- El selector guarda la última cuenta usada; al volver a abrir la app se restaura.
- Las cuentas con estado “Error” o “Requiere reconexión” se muestran pero al abrirlas muestran el banner de HU-10 en modo alerta.

**Estados**
- **Vacío:** `EmptyState` con ícono `Plug`, “Aún no conectaste ninguna cuenta”, texto “Conecta Meta, Instagram o WhatsApp para ver tus datos aquí.”, botón “Ir a Conexiones”.
- **Cargando:** 3 filas skeleton con la forma de la tabla.
- **Error por cuenta:** la métrica de esa fila muestra “—” y un ícono de alerta con tooltip “No se pudo cargar el resumen. Reintentar”; el resto de filas carga normal (hoy un fallo rompe toda la tabla porque no se comprueba `response.ok`).
- **Éxito:** valores con formato es-EC (`$62.720,99`, `$13,91`).

**Criterios de aceptación**
- [ ] Ninguna cuenta está escrita a mano en el componente; todas vienen de las conexiones (mock persistente en MVP).
- [ ] Las columnas “Métrica 1/Métrica 2” desaparecen; cada columna tiene el nombre real de la métrica.
- [ ] Moneda sin `$` pegado a mano: se usa el formateador global con la moneda de la cuenta.
- [ ] El selector de cabecera funciona en todas las pantallas que dependen de cuenta.
- [ ] Un fallo de una cuenta no bloquea las demás.

**Componente existente:** reemplaza `AccountsView.tsx` (array `accounts` fijo y columnas “Métrica 1/2”). Nuevos: `accounts/AccountSwitcher.tsx`, `accounts/AccountsTable.tsx`.

---

### Épica B — Conexiones

<a id="hu-03"></a>
#### HU-03 · Catálogo de conexiones
- **Pantalla:** `/conexiones` “Conexiones y fuentes” · **Prioridad:** P0
- **Historia:** Como usuario quiero ver de un vistazo qué fuentes puedo conectar, cuáles ya están conectadas y en qué estado, para saber de dónde salen mis datos.

**Flujo**
1. Entra a “Conexiones”.
2. Ve dos bloques: “Tus conexiones” (las activas) y “Agregar conexión” (catálogo).
3. Busca o filtra por categoría y pulsa “Conectar” en una fuente → abre el modal de esa fuente (HU-04 a HU-07).
4. Tras conectar, la tarjeta pasa a “Tus conexiones” y despliega la configuración de sincronización (HU-08).

**Elementos de UI**
- H1 “Conexiones y fuentes”, subtítulo “Conecta tus cuentas publicitarias, redes sociales y bases de datos. Los datos se sincronizan automáticamente.”
- **Bloque “Tus conexiones”:** rejilla de `ConnectionCard` (3 columnas en escritorio). Cada tarjeta:
  - Logo 32 px + nombre de la fuente (“Meta Ads”) + nombre de la conexión (“Business Manager · Oderbiz”).
  - `ConnectionStatusBadge`: “Conectado” · “Sincronizando…” · “Requiere reconexión” · “Error” · “Pausado”.
  - Línea de metadatos: “Última sincronización: hace 2 h · 3 cuentas · 48.210 registros”.
  - Línea “Próxima sincronización: hoy, 18:00”.
  - Botones: “Sincronizar ahora” (secundario), “Configurar” (fantasma, abre el desplegable de HU-08) y menú `⋯` (“Ver detalle”, “Reconectar”, “Pausar sincronización”, “Desconectar”).
- **Bloque “Agregar conexión”:**
  - Buscador “Buscar fuente…” + `ToggleGroup` de categorías “Todas · Publicidad · Redes sociales · Mensajería · Bases de datos · Archivos”.
  - Tarjetas de catálogo: logo, nombre, descripción visible de una línea (no solo en `title=`), badge de categoría y botón principal:
    - “Conectar Meta” — Facebook Ads (Publicidad). Descripción: “Inversión, alcance, leads y resultados de tus campañas de Facebook e Instagram Ads.”
    - “Conectar Instagram” — Instagram (Redes sociales). “Alcance, interacciones, seguidores y audiencia de tu cuenta profesional.”
    - “Conectar WhatsApp” — WhatsApp Business (Mensajería). “Conversaciones, mensajes entregados y costos de tu cuenta de WhatsApp Business.”
    - “Conectar base de datos” — Bases de datos. “SQLite hoy; PostgreSQL, MySQL y BigQuery próximamente.”
    - TikTok Ads, LinkedIn Ads, Google Ads: tarjeta atenuada con badge “Próximamente” y botón “Avisarme” (registra interés y muestra toast “Te avisaremos cuando esté disponible.”).
- Se elimina el botón suelto “Ver cuentas →”; la navegación a cuentas es por la barra lateral.

**Comportamiento**
- “Conectar …” abre el modal específico (HU-04 a HU-07).
- Si la fuente ya tiene conexión, el botón del catálogo dice “Agregar otra cuenta” en vez de “Conectar”.
- “Sincronizar ahora” cambia el badge a “Sincronizando…” con barra de progreso fina en el borde inferior de la tarjeta; al terminar, toast “Meta Ads sincronizado: 1.284 registros nuevos.” y se actualizan los metadatos.
- Clic en el cuerpo de la tarjeta (no en botones) → `/conexiones/:id` (HU-09).
- Una tarjeta con “Requiere reconexión” muestra un `Alert` coral dentro: “El acceso a Meta vence en 3 días.” + botón “Reconectar”.

**Estados**
- **Vacío (ninguna conexión):** el bloque “Tus conexiones” se sustituye por un `EmptyState` grande: “Conecta tu primera fuente”, “Empieza por Meta para ver tus campañas.”, botón principal “Conectar Meta”.
- **Cargando:** 3 tarjetas skeleton en cada bloque.
- **Error al cargar la lista:** `Alert` “No pudimos cargar tus conexiones.” + “Reintentar”. El catálogo de fuentes sigue visible (es estático).
- **Éxito tras conectar:** la nueva tarjeta aparece con animación de entrada y resaltado `--primary` 2 s.
- **Sin permisos (permiso insuficiente en la fuente):** badge coral “Permisos incompletos” + texto “Faltan permisos para leer Insights.” + botón “Revisar permisos”.

**Criterios de aceptación**
- [ ] El estado de cada conexión persiste al recargar (mock persistente en MVP, sin `Math.random`).
- [ ] La “última sincronización” y los “registros” son valores coherentes y deterministas, no aleatorios.
- [ ] El estado nunca se comunica solo por color: siempre badge con texto.
- [ ] La descripción de cada fuente es visible (no solo tooltip).
- [ ] El texto “Las conexiones de esta demo son simuladas” se elimina.
- [ ] En móvil las tarjetas pasan a una columna y los botones a ancho completo.

**Componente existente:** reescribe `ConnectionsView.tsx` (`connectors`, `ConnectorCard`, `WarehouseCard`, `useMockConnection`). Nuevos: `connections/ConnectionCard.tsx`, `connections/ConnectorCatalog.tsx`, `connections/ConnectionStatusBadge.tsx`.

---

<a id="hu-04"></a>
#### HU-04 · Conectar Meta (Facebook Ads)
- **Pantalla:** `/conexiones` → modal “Conectar Meta” · **Prioridad:** P0
- **Historia:** Como responsable de pauta quiero conectar mi cuenta de Meta y elegir qué cuentas publicitarias traer para ver y exportar sus métricas reales.

**Flujo (asistente de 4 pasos con `Stepper` arriba: “Autorizar · Elegir negocio · Elegir cuentas · Sincronización”)**
1. Pulsa “Conectar Meta”. Se abre un `Dialog` (640 px) en el paso **Autorizar**: explica qué se va a leer y qué permisos se pedirán.
2. Pulsa “Continuar con Facebook”. Se abre la ventana emergente de inicio de sesión de Meta (en MVP: una pantalla simulada con el logo de Meta y botón “Permitir” que se cierra a los 1,5 s).
3. Al volver, paso **Elegir negocio**: lista de Business Managers con radio (“Oderbiz S.A.”, “Agencia Cliente X”).
4. Paso **Elegir cuentas**: tabla con checkbox de las cuentas publicitarias del negocio: nombre, ID (`act_…`), moneda, zona horaria, estado de la cuenta en Meta (“Activa”, “Deshabilitada”). Casilla “Seleccionar todas”.
5. Paso **Sincronización**: el mismo formulario de HU-08 (frecuencia, hora, historial inicial).
6. Pulsa “Conectar y sincronizar”. El modal se cierra, aparece la tarjeta en “Tus conexiones” con “Sincronizando…” y un toast en curso “Importando datos de 3 cuentas de Meta…”.

**Elementos de UI**
- Paso Autorizar: logo Meta, título “Conectar Meta Ads”, lista de permisos con ícono check y explicación en lenguaje llano:
  - “Leer el rendimiento de tus anuncios” (`ads_read`)
  - “Ver tus cuentas publicitarias y negocios” (`business_management`)
  - “Leer métricas de tus páginas” (`pages_read_engagement`)
  - Nota: “Solo lectura. No publicaremos ni cambiaremos tus campañas.”
  - Botón principal “Continuar con Facebook” (azul Meta permitido solo en este botón) y secundario “Cancelar”.
- Paso Elegir negocio: `RadioGroup` con nombre + ID del negocio + nº de cuentas.
- Paso Elegir cuentas: `Table` con `Checkbox`; badge “Deshabilitada” en gris (no seleccionable, tooltip “Meta tiene esta cuenta deshabilitada.”). Contador “3 de 5 cuentas seleccionadas”.
- Pie del modal: “Atrás” · “Siguiente” / “Conectar y sincronizar”.

**Comportamiento**
- “Siguiente” deshabilitado hasta elegir negocio / al menos una cuenta.
- Si el usuario cierra la ventana de Meta sin permitir: vuelve al paso 1 con `Alert` “No completaste la autorización en Meta. Inténtalo de nuevo.”
- Si concede menos permisos de los necesarios: paso intermedio “Faltan permisos” listando los que faltan, con qué pestañas dejan de funcionar (“Sin `ads_read` no verás Reportes ni Exportar.”) y botón “Volver a autorizar”.
- Esc o “Cancelar” en cualquier paso pide confirmación si ya se autorizó: “¿Cancelar la conexión? Se perderá la autorización.”

**Estados**
- **Cargando:** spinner en la lista de negocios/cuentas con texto “Buscando tus cuentas en Meta…”.
- **Vacío:** “Este negocio no tiene cuentas publicitarias.” + “Elegir otro negocio”.
- **Error:** “Meta no respondió. Reintentar” (botón) sin perder el paso.
- **Éxito:** toast “Meta Ads conectado. Importando 3 cuentas…”; tarjeta nueva en estado “Sincronizando…”.
- **Sin permisos:** pantalla “Faltan permisos” descrita arriba.

**Criterios de aceptación**
- [ ] El asistente muestra siempre el paso actual y permite volver atrás sin perder selecciones.
- [ ] Las cuentas elegidas aparecen luego en Inicio (HU-02) y en el selector de cuenta.
- [ ] Nunca se muestra un token ni un secreto en pantalla.
- [ ] Los permisos se muestran con texto llano y su nombre técnico entre paréntesis.
- [ ] Funciona en móvil (modal a pantalla completa en < 640 px).

**Componente existente:** sustituye el botón “Conectar” de `ConnectorCard` en `ConnectionsView.tsx`. Nuevos: `connections/ConnectionWizardDialog.tsx`, `connections/MetaOAuthStep.tsx`, `connections/AccountPickerStep.tsx`, `connections/PermissionsList.tsx`.

---

<a id="hu-05"></a>
#### HU-05 · Conectar Instagram
- **Pantalla:** `/conexiones` → modal “Conectar Instagram” · **Prioridad:** P0
- **Historia:** Como community manager quiero conectar mi cuenta profesional de Instagram para ver alcance, interacciones y audiencia, y poder exportarlos.

**Flujo** (mismo asistente que HU-04, 4 pasos: “Autorizar · Elegir página · Elegir cuenta de Instagram · Sincronización”)
1. Pulsa “Conectar Instagram”. Paso Autorizar con permisos:
   - “Leer las métricas de tu cuenta de Instagram” (`instagram_manage_insights`)
   - “Ver tu perfil y publicaciones” (`instagram_basic`)
   - “Ver las páginas de Facebook vinculadas” (`pages_show_list`, `pages_read_engagement`)
2. Si ya existe una conexión de Meta, se ofrece “Usar la autorización de Meta existente” (casilla marcada por defecto) y se salta la ventana de Meta.
3. Elige la página de Facebook vinculada y luego la cuenta de Instagram (foto de perfil 32 px, @usuario, seguidores).
4. Configura sincronización (HU-08) y pulsa “Conectar y sincronizar”.

**Elementos de UI**
- Lista de cuentas IG como tarjetas seleccionables (avatar, @usuario, “12.430 seguidores”, tipo “Empresa”/“Creador”).
- Aviso informativo: “Instagram solo entrega datos demográficos si la cuenta tiene al menos 100 seguidores.”
- Aviso: “Las métricas de historias solo están disponibles durante 24 horas después de publicarse; las sincronizaremos cada hora mientras estén activas.”

**Comportamiento**
- Si la cuenta es personal (no profesional): tarjeta deshabilitada con enlace “Cómo pasar a cuenta profesional”.
- Si la página no tiene cuenta de IG vinculada: mensaje “Esta página no tiene una cuenta de Instagram vinculada.” y opción de elegir otra página.

**Estados**
- **Cargando:** “Buscando cuentas de Instagram vinculadas…”.
- **Vacío:** “No encontramos cuentas profesionales de Instagram en tus páginas.” + enlace de ayuda.
- **Error / Éxito / Sin permisos:** como HU-04 (sin `instagram_manage_insights` → “No podrás ver métricas ni audiencia.”).

**Criterios de aceptación**
- [ ] Reutiliza el mismo `ConnectionWizardDialog` de HU-04 con pasos parametrizados.
- [ ] La cuenta de IG aparece en Inicio con sus métricas “Alcance (30 d)” y “Seguidores”.
- [ ] Los avisos de limitaciones de la API se muestran antes de conectar, no después.

**Componente existente:** sustituye el `ConnectorCard` de Instagram en `ConnectionsView.tsx`. Nuevo paso: `connections/InstagramAccountStep.tsx`.

---

<a id="hu-06"></a>
#### HU-06 · Conectar WhatsApp Business
- **Pantalla:** `/conexiones` → modal “Conectar WhatsApp” · **Prioridad:** P0
- **Historia:** Como responsable de ventas por chat quiero conectar mi cuenta de WhatsApp Business para analizar conversaciones, mensajes y su costo junto con mis campañas.

**Flujo** (asistente: “Autorizar · Elegir cuenta de WhatsApp · Elegir números · Sincronización”)
1. Pulsa “Conectar WhatsApp”. Permisos: “Leer la actividad y costos de tu cuenta de WhatsApp Business” (`whatsapp_business_management`).
2. Elige la cuenta de WhatsApp Business (WABA): nombre, ID, moneda, zona horaria.
3. Elige números de teléfono (checkbox): número con formato internacional, nombre visible verificado, “Calificación de calidad” (badge Alta/Media/Baja = verde/ámbar/rojo con texto), límite de mensajes.
4. Sincronización (HU-08) → “Conectar y sincronizar”.

**Elementos de UI**
- Nota informativa: “Las métricas de WhatsApp se agrupan por conversación y por tipo (marketing, utilidad, autenticación, servicio).”
- Badge de calidad del número siempre con texto (“Calidad: Alta”).

**Estados**
- **Vacío:** “No encontramos cuentas de WhatsApp Business en este negocio.”
- **Error / Éxito / Sin permisos:** como HU-04.

**Criterios de aceptación**
- [ ] WhatsApp aparece como red independiente en Inicio, Reportes y en el selector de exportación (HU-12).
- [ ] La calidad del número se muestra con texto e ícono, no solo color.

**Componente existente:** nuevo (hoy no existe WhatsApp como conector; solo hay campos `conversations_started`, `first_replies`, `conversations_replied` dentro del export de Meta). Nuevo paso `connections/WhatsAppNumbersStep.tsx`.

---

<a id="hu-07"></a>
#### HU-07 · Conectar base de datos
- **Pantalla:** `/conexiones` → modal “Conectar base de datos” · **Prioridad:** P1
- **Historia:** Como analista quiero conectar mi base de datos corporativa, probar la conexión antes de guardarla y saber exactamente qué falla si algo está mal.

**Flujo**
1. Pulsa “Conectar base de datos”. Paso 1: elige motor en tarjetas: “SQLite” (disponible), “PostgreSQL”, “MySQL”, “BigQuery”, “Snowflake” (badge “Próximamente”).
2. Paso 2: formulario según motor.
   - SQLite: “Nombre de la conexión”, “Ruta del archivo” (input + botón “Examinar…”), “Solo lectura” (switch, activo y bloqueado).
   - PostgreSQL/MySQL (diseño listo aunque esté deshabilitado): “Host”, “Puerto”, “Base de datos”, “Usuario”, “Contraseña” (enmascarada con botón mostrar/ocultar), “Usar SSL” (switch).
3. Pulsa “Probar conexión”. Resultado en línea: éxito con “Conexión correcta · 14 tablas encontradas” o error concreto.
4. Paso 3: “Tablas para el agente”: lista de tablas con checkbox y aviso si faltan tablas del catálogo BI (`__bi_*`) con botón “Generar catálogo automáticamente”.
5. Paso 4: sincronización (HU-08; para SQLite “Actualizar esquema cada…”). “Guardar conexión”.

**Elementos de UI**
- Botón “Probar conexión” (secundario) siempre a la izquierda de “Guardar conexión” (principal, deshabilitado hasta que la prueba sea correcta).
- Resultado de prueba como `Alert` en línea: verde-morado “Conexión correcta”, rojo con título del error y detalle.
- Mensajes de error definidos: “El archivo no existe en esa ruta.”, “Usuario o contraseña incorrectos.”, “No se puede alcanzar el servidor (tiempo de espera agotado).”, “La base no tiene las tablas del catálogo BI; el agente no podrá responder hasta generarlas.”

**Comportamiento**
- Cambiar cualquier campo invalida la prueba anterior (vuelve a pedir “Probar conexión”).
- La contraseña nunca se vuelve a mostrar después de guardar: en edición aparece “••••••••  Cambiar”.

**Estados**
- **Cargando:** “Probando conexión…” con spinner en el botón.
- **Error:** mensajes concretos arriba; **jamás** volver en silencio a la base demo (hoy `openDatabase()` lo hace).
- **Éxito:** toast “Base de datos conectada.”
- **Sin permisos:** “El usuario no tiene permiso de lectura sobre estas tablas: …”.

**Criterios de aceptación**
- [ ] No se puede guardar sin una prueba correcta.
- [ ] Los secretos se muestran enmascarados y nunca vuelven al navegador tras guardar.
- [ ] Una ruta inexistente muestra error, no datos de demo.

**Componente existente:** reemplaza `WarehouseCard` en `ConnectionsView.tsx`. Nuevos: `connections/DatabaseForm.tsx`, `connections/TestConnectionResult.tsx`, `connections/CatalogSetupWizard.tsx`.

---

<a id="hu-08"></a>
#### HU-08 · Configurar sincronización tras conectar
- **Pantalla:** último paso de los asistentes HU-04 a HU-07 y desplegable “Configurar” en cada `ConnectionCard` · **Prioridad:** P0
- **Historia:** Como usuario quiero que, al elegir y conectar una fuente, se despliegue la opción de sincronizar con la frecuencia y el horario que yo decida, para que mis reportes estén siempre al día sin hacer nada.

**Flujo**
1. Justo después de conectar (o al pulsar “Configurar” en la tarjeta), se despliega bajo la tarjeta un panel (`Collapsible`) titulado “Sincronización”.
2. El usuario elige frecuencia, hora(s) y zona horaria; ve en vivo “Próximas sincronizaciones”.
3. Pulsa “Guardar”. El panel se pliega y la tarjeta muestra “Próxima sincronización: hoy, 18:00”.

**Elementos de UI**
- `Switch` “Sincronización automática” (activado por defecto).
- `Select` “Frecuencia”: “Cada hora”, “Cada 6 horas”, “Tres veces al día (06:00, 12:00, 18:00)”, “Diaria”, “Semanal”, “Manual”.
- Si “Diaria”: `Select` “Hora” (intervalos de 30 min). Si “Semanal”: `ToggleGroup` días “L M X J V S D” + “Hora”.
- `Select` “Zona horaria” (por defecto la del perfil, “América/Guayaquil (UTC-5)”).
- `Select` “Traer historial desde” (solo al conectar): “Últimos 30 días”, “Últimos 90 días”, “Últimos 12 meses”, “Últimos 37 meses (máximo de Meta)”.
- Lista “Próximas sincronizaciones”: 3 fechas calculadas (“hoy 18:00”, “mañana 06:00”, “mañana 12:00”).
- Botones “Guardar” y “Cancelar”; enlace “Sincronizar ahora”.

**Comportamiento**
- Cambiar frecuencia actualiza al instante la lista de próximas sincronizaciones.
- “Manual” oculta hora/zona y muestra “Solo se sincronizará cuando pulses Sincronizar ahora.”
- “Sincronizar ahora” lanza el proceso: badge “Sincronizando…”, barra de progreso con etapas (“Conectando · Descargando campañas · Descargando métricas · Guardando”), botón “Cancelar”.
- Al terminar: toast éxito “Sincronización completada: 1.284 registros en 42 s.” con acción “Ver historial”.

**Estados**
- **Cargando (guardando):** botón “Guardando…”.
- **Error al sincronizar:** badge “Error”, `Alert` en la tarjeta con el motivo (“Meta limitó las solicitudes. Reintentaremos a las 18:30.”) + “Reintentar ahora”.
- **Éxito:** metadatos actualizados en la tarjeta.
- **Pausado:** badge gris “Pausado” y botón “Reanudar”.

**Criterios de aceptación**
- [ ] La configuración persiste al recargar (hoy `useState('06:00,12:00,18:00')` se pierde).
- [ ] La lista “Próximas sincronizaciones” respeta la zona horaria elegida.
- [ ] El progreso de sincronización es visible y cancelable.
- [ ] El panel es el mismo componente en el asistente y en la tarjeta.

**Componente existente:** sustituye el `select` “Frecuencia de sincronización” y “Sincronizar ahora” de `WarehouseCard`. Nuevos: `connections/SyncScheduleForm.tsx`, `connections/SyncProgress.tsx`.

---

<a id="hu-09"></a>
#### HU-09 · Detalle de conexión: estado, historial, reconectar y desconectar
- **Pantalla:** `/conexiones/:id` · **Prioridad:** P0
- **Historia:** Como usuario quiero ver la salud de cada conexión, su historial de sincronizaciones y poder reconectarla o desconectarla sabiendo qué se verá afectado.

**Flujo**
1. Desde una tarjeta, pulsa “Ver detalle”.
2. Ve cabecera con estado, pestañas “Resumen”, “Cuentas”, “Sincronizaciones”, “Permisos”, “Esquema” (solo bases de datos).
3. Puede pulsar “Reconectar”, “Pausar”, “Sincronizar ahora” o “Desconectar”.

**Elementos de UI**
- Cabecera: logo, nombre editable en línea (“Meta · Oderbiz” + ícono lápiz), `ConnectionStatusBadge`, acciones “Sincronizar ahora”, “Reconectar”, menú `⋯` (“Pausar sincronización”, “Desconectar”).
- **Resumen:** 4 tarjetas KPI: “Estado”, “Última sincronización” (“16 nov 2026, 12:00 · hace 7 h”), “Próxima sincronización”, “Registros totales”. Debajo, `SyncScheduleForm` en modo lectura con botón “Editar”. Para Meta/IG: “Acceso válido hasta: 15 ene 2027” con badge coral si faltan < 7 días.
- **Cuentas:** tabla de cuentas incluidas con switch “Incluir” por fila y botón “Agregar cuentas”.
- **Sincronizaciones:** tabla “Fecha y hora”, “Tipo” (Automática/Manual), “Duración”, “Registros”, “Estado” (badge), “Detalle” (botón “Ver error” → `Sheet` con el mensaje completo y botón “Reintentar”). Paginación de 20.
- **Permisos:** lista de permisos concedidos (check) y faltantes (alerta), con qué pantallas dependen de cada uno y botón “Volver a autorizar”.
- **Esquema (BD):** árbol de tablas → columnas con tipo; descripciones y sinónimos editables (alimentan al agente).

**Comportamiento**
- “Desconectar” abre la confirmación destructiva (§3.8): “¿Desconectar Meta · Oderbiz?” · impacto: “3 cuentas dejarán de actualizarse. 2 envíos programados se pausarán. Los datos ya importados se conservarán 30 días.” · casilla “Eliminar también los datos importados” · botones “Cancelar” / “Desconectar”.
- “Reconectar” relanza el paso Autorizar de HU-04/05/06 y conserva la configuración.
- “Pausar sincronización” cambia el badge a “Pausado” y el botón a “Reanudar”.

**Estados**
- **Vacío (sin sincronizaciones):** “Aún no hay sincronizaciones. La primera será hoy a las 18:00.” + “Sincronizar ahora”.
- **Cargando:** skeleton de KPIs y tabla.
- **Error:** banner rojo arriba con el último error y “Reintentar”.
- **Éxito:** toast tras cada acción (“Conexión pausada”, “Conexión reanudada”, “Meta desconectado”).
- **Sin permisos:** pestaña “Permisos” marcada con punto coral y banner “Faltan 1 permiso”.

**Criterios de aceptación**
- [ ] Toda desconexión pide confirmación y explica el impacto concreto.
- [ ] El historial muestra al menos las últimas 20 ejecuciones con estado y error.
- [ ] La fecha de vencimiento del acceso se muestra y alerta con 7 días de antelación.
- [ ] Ningún secreto visible.

**Componente existente:** nuevo. Componentes: `connections/ConnectionDetail.tsx`, `connections/SyncHistoryTable.tsx`, `connections/PermissionsPanel.tsx`, `connections/SchemaBrowser.tsx`, `connections/DisconnectDialog.tsx`.

---

<a id="hu-10"></a>
#### HU-10 · Banner de fuente y frescura de datos
- **Pantalla:** cabecera de toda vista de Reportes y del Agente · **Prioridad:** P1
- **Historia:** Como usuario quiero saber de qué cuenta y de cuándo son los datos que estoy viendo, para confiar en ellos antes de presentarlos.

**Elementos de UI**
- Franja fina bajo el H1: logo de red + “Datos de: Meta Ads · Cuenta Posgrados (`act_1234567890`) · actualizado hace 2 h” + enlace “Ver conexión”.
- Variantes:
  - Normal (gris): actualizado hace < 24 h.
  - Atención (coral): “Datos desactualizados: última sincronización hace 3 días.” + botón “Sincronizar ahora”.
  - Error (rojo): “La conexión falló. Los datos pueden estar incompletos.” + “Reconectar”.
  - Demo (gris con ícono `FlaskConical`): “Estás viendo datos de ejemplo.” + “Conectar cuenta real”.

**Criterios de aceptación**
- [ ] Visible en todas las pestañas de Reportes y en el Agente.
- [ ] La hora relativa se actualiza cada minuto sin recargar.
- [ ] El agente recibe como contexto el nombre e ID reales de la cuenta, no “account_id demo”.

**Componente existente:** se agrega dentro del encabezado de `AccountDashboardView.tsx` (hoy solo muestra `account.name` en monoespaciado). Nuevo `DataSourceBanner.tsx`.

---
### Épica C — Exportación de datos (selector de campos por red)

> **Fuente de datos del selector.** Todas las listas de campos de esta épica salen de `meta-api-endpoints.md` (o de su versión estructurada que generará backend). La UI necesita, por campo: **etiqueta en español**, **nombre técnico de la API**, **red** (Facebook Ads, Instagram, WhatsApp), **categoría**, **tipo** (Número, Moneda, Porcentaje, Texto, Fecha, Lista), **descripción breve**, y **compatibilidad** (con qué niveles y desgloses se puede combinar). Los campos listados en estas historias son **ejemplos de cómo se ven**; la lista completa no se escribe a mano en los componentes.
>
> **Categorías y orden fijo del acordeón** (igual en las tres redes; si una red no tiene campos en una categoría, la categoría no se muestra):
> 1. Métricas de costo · 2. Métricas de rendimiento (entrega) · 3. Métricas de engagement · 4. Métricas de conversiones · 5. Métricas de video · 6. Calidad y rankings · 7. Dimensiones (desgloses) · 8. Parámetros (atributos de campaña, conjunto, anuncio, fechas)
>
> **Diseño de la página `/exportar`:** tres zonas en escritorio (≥ 1280 px):
> - Columna izquierda (≈ 60 %): red + categorías y campos (HU-12, HU-13).
> - Columna derecha fija (≈ 40 %, `sticky`): panel de seleccionados + parámetros (HU-14, HU-15).
> - Barra inferior fija: formato + vista previa + “Exportar” (HU-16, HU-17).
> En 768–1279 px el panel derecho pasa a debajo; en móvil, el panel de seleccionados se abre como `Sheet` desde un botón flotante “Campos (12)”.

<a id="hu-11"></a>
#### HU-11 · Entrar al exportador
- **Pantalla:** `/exportar` (“Exportar datos”) y accesos directos · **Prioridad:** P0
- **Historia:** Como analista quiero llegar al exportador desde cualquier parte (menú, dashboard, chat, plantilla) con el contexto ya cargado, para no repetir selecciones.

**Flujo**
1. Entra por: barra lateral “Exportar datos”; botón “Exportar” en cualquier pestaña de Reportes → “Más opciones”; menú `⋯` de una cuenta en Inicio; “Usar plantilla” en Plantillas; “Repetir” en Historial.
2. La página abre con la red y cuenta del contexto preseleccionadas y, si viene de plantilla/historial, con campos y parámetros cargados (badge “Plantilla: Reporte semanal CPL por país” junto al H1).

**Elementos de UI**
- H1 “Exportar datos”, subtítulo “Elige la red, marca los campos que necesitas y descarga en CSV o Excel.”
- Acciones de página (derecha): `Select` “Cargar plantilla…” y botón fantasma “Ver historial”.
- Indicador de pasos no bloqueante: “1 Red y cuenta · 2 Campos · 3 Parámetros · 4 Formato” (marca con check los pasos completos; no obliga a ir en orden).

**Estados**
- **Vacío (sin conexiones):** `EmptyState` “Conecta una cuenta para exportar sus datos” + “Ir a Conexiones”.
- **Cargando catálogo:** skeleton del acordeón (8 filas).
- **Error al cargar el catálogo:** `Alert` “No pudimos cargar la lista de campos.” + “Reintentar” (hoy `ExportDialog` se queda en “Cargando opciones…” para siempre).

**Criterios de aceptación**
- [ ] Todos los accesos directos abren `/exportar` con red, cuenta y (si aplica) filtros activos precargados en la URL.
- [ ] Cargar una plantilla rellena campos, parámetros y formato, y muestra qué plantilla está activa.
- [ ] Si el usuario cambia algo de una plantilla cargada, el badge pasa a “Plantilla modificada” con acción “Guardar cambios”.

**Componente existente:** nueva página; reemplaza el uso principal de `ExportDialog.tsx` (que queda como exportación rápida, HU-18). Nuevo `export/ExportBuilderPage.tsx`.

---

<a id="hu-12"></a>
#### HU-12 · Elegir red y cuenta a exportar
- **Pantalla:** `/exportar`, cabecera de la columna izquierda · **Prioridad:** P0
- **Historia:** Como usuario quiero elegir primero la red (Facebook Ads, Instagram o WhatsApp) y la cuenta, para ver solo los campos que esa red puede exportar.

**Elementos de UI**
- `Tabs` de red con logo + nombre + contador de campos disponibles: “Facebook Ads (n)”, “Instagram (n)”, “WhatsApp (n)”. Las redes sin conexión aparecen atenuadas con candado y tooltip “Conecta Instagram para exportar sus datos” y enlace “Conectar”.
- `Select` “Cuenta” al lado de las pestañas (lista de cuentas conectadas de esa red, con ID técnico en gris). Para Facebook Ads admite selección múltiple (“3 cuentas”) para exportar varias cuentas en un mismo archivo.
- Para Instagram, `SegmentedControl` “Origen”: “Cuenta (perfil)” · “Publicaciones” · “Historias” · “Audiencia” (cada origen tiene su propio conjunto de campos).
- Para WhatsApp, `SegmentedControl` “Origen”: “Mensajes” · “Conversaciones” · “Precios” · “Plantillas de mensaje”.

**Comportamiento**
- Cambiar de red con campos ya seleccionados abre confirmación: “¿Cambiar a Instagram? Se quitarán los 12 campos seleccionados de Facebook Ads.” · “Cancelar” / “Cambiar de red”. (Cada red tiene su selección; no se mezclan en un mismo archivo.)
- Cambiar de cuenta dentro de la misma red conserva los campos.

**Estados**
- **Vacío:** si la red elegida no tiene cuentas: “No hay cuentas de Instagram conectadas.” + “Conectar Instagram”.
- **Sin permisos:** si la conexión no tiene el permiso necesario: `Alert` coral “Esta cuenta no tiene permiso para leer Insights (`instagram_manage_insights`).” + “Revisar permisos”.

**Criterios de aceptación**
- [ ] Solo se muestran redes de Meta: Facebook Ads, Instagram, WhatsApp.
- [ ] El contador de cada pestaña coincide con el número de campos del catálogo de esa red/origen.
- [ ] La red y la cuenta quedan reflejadas en la URL.

**Componente existente:** nuevo `export/NetworkAccountPicker.tsx` (hoy `ExportDialog` está fijo a “Exportar reporte de Meta Ads”).

---

<a id="hu-13"></a>
#### HU-13 · Explorar y marcar campos por categoría
- **Pantalla:** `/exportar`, columna izquierda · **Prioridad:** P0
- **Historia:** Como usuario quiero ver todos los campos exportables de la red ordenados por categoría, con su nombre en español y su nombre técnico como referencia, buscarlos y marcarlos con casillas, para armar mi archivo sin conocer la API.

**Flujo**
1. Ve el acordeón de categorías (todas plegadas salvo “Métricas de costo” y “Métricas de rendimiento”).
2. Busca “CPL” o “género” en el buscador: la lista se filtra en todas las categorías a la vez y se abren las que tienen resultados.
3. Marca campos uno a uno o con “Seleccionar todo” de la categoría.
4. Los campos marcados aparecen al instante en el panel de seleccionados (HU-14).

**Elementos de UI**
- **Buscador** (`Input` con ícono lupa): placeholder “Buscar por nombre en español o técnico (p. ej. CPL, gender, alcance)…”. Busca en etiqueta, nombre técnico, descripción y sinónimos, sin distinguir acentos ni mayúsculas.
- **Filtros rápidos** (`ToggleGroup`): “Todos · Seleccionados · Recomendados”. “Recomendados” muestra un set curado por defecto (Inversión, Impresiones, Alcance, Clics, CTR, CPC, CPM, Leads, CPL).
- **Acordeón por categoría** (`Accordion`, varias abiertas a la vez). Cabecera de cada categoría:
  - Ícono + nombre (“Métricas de costo”) + contador “3 / 14 seleccionados”.
  - `Checkbox` “Seleccionar todo” con estado intermedio (guion) cuando hay selección parcial.
- **Fila de campo** (altura 52 px, clic en toda la fila alterna la casilla):
  - `Checkbox`.
  - Línea 1: **etiqueta en español** 14 px/500 (p. ej. “Costo por lead (CPL)”).
  - Línea 2: nombre técnico 12 px monoespaciado gris (p. ej. `cost_per_action_type` · `lead`) + botón icono “copiar” que aparece en hover.
  - Derecha: badge de tipo (“Moneda”, “Número”, “Porcentaje”, “Texto”, “Fecha”) y ícono `Info` con `Tooltip` que muestra la descripción (“Gasto promedio por cada lead obtenido.”).
- **Ejemplos de cómo deben verse las filas (Facebook Ads):**

| Categoría | Etiqueta visible | Referencia técnica | Tipo |
|---|---|---|---|
| Métricas de costo | Importe gastado | `spend` | Moneda |
| Métricas de costo | Costo por mil impresiones (CPM) | `cpm` | Moneda |
| Métricas de costo | Costo por clic (CPC) | `cpc` | Moneda |
| Métricas de costo | Costo por lead (CPL) | `cost_per_action_type` · `lead` | Moneda |
| Métricas de rendimiento | Impresiones | `impressions` | Número |
| Métricas de rendimiento | Alcance | `reach` | Número |
| Métricas de rendimiento | Frecuencia | `frequency` | Número |
| Métricas de engagement | CTR (todos) | `ctr` | Porcentaje |
| Métricas de engagement | Clics en el enlace | `inline_link_clicks` | Número |
| Métricas de conversiones | Leads | `actions` · `lead` | Número |
| Métricas de conversiones | Conversaciones iniciadas | `actions` · `onsite_conversion.messaging_conversation_started_7d` | Número |
| Métricas de video | Reproducciones hasta el 25 % | `video_p25_watched_actions` | Número |
| Métricas de video | ThruPlays | `video_thruplay_watched_actions` | Número |
| Calidad y rankings | Ranking de calidad | `quality_ranking` | Texto |
| Calidad y rankings | Ranking de tasa de interacción | `engagement_rate_ranking` | Texto |
| Dimensiones | Edad | `age` | Texto |
| Dimensiones | Género | `gender` | Texto |
| Dimensiones | País | `country` | Texto |
| Dimensiones | Plataforma | `publisher_platform` | Texto |
| Parámetros | Nombre de la campaña | `campaign_name` | Texto |
| Parámetros | Objetivo | `objective` | Texto |
| Parámetros | Fecha de inicio | `date_start` | Fecha |

  Instagram (ejemplos): “Alcance” `reach`, “Visualizaciones” `views`, “Interacciones totales” `total_interactions`, “Me gusta” `likes`, “Comentarios” `comments`, “Guardados” `saved`, “Seguidores” `follower_count`, dimensión “Ciudad” `city` (de `follower_demographics`), parámetro “Tipo de publicación” `media_product_type`.
  WhatsApp (ejemplos): “Mensajes enviados” `sent`, “Mensajes entregados” `delivered`, “Conversaciones” `conversation`, “Costo” `cost`, dimensión “Categoría de conversación” `conversation_category`, “Número de teléfono” `phone`, parámetro “Granularidad” `granularity`.

- **Métricas derivadas** (calculadas por la app, no nativas de la API) llevan badge “Calculada” y en la descripción la fórmula en texto (“Inversión ÷ Leads”), p. ej. “CPL objetivo”, “Tasa de conversión lead → venta”.

**Comportamiento**
- Marcar/desmarcar actualiza contador de la categoría, contador global y panel derecho sin parpadeo.
- “Seleccionar todo” marca solo los campos **visibles y compatibles** (si hay búsqueda activa, solo los filtrados).
- **Compatibilidad (evita el bug de cifras infladas):** al elegir un desglose en HU-15, los campos que la API no entrega con ese desglose se deshabilitan (opacidad 50 %, casilla bloqueada) con tooltip “No disponible con el desglose Edad y género”. Si ya estaban marcados, se desmarcan y aparece un toast info “Quitamos 2 campos no compatibles con Edad y género. Deshacer”.
- Campos de **Dimensiones** marcados se reflejan automáticamente como desglose en HU-15 (y viceversa) para no duplicar el concepto.
- Clic en el ícono copiar → copia el nombre técnico y muestra toast “`cost_per_action_type` copiado”.

**Estados**
- **Vacío de búsqueda:** “No encontramos campos para ‘xyz’.” + “Limpiar búsqueda”.
- **Vacío de selección (filtro Seleccionados):** “Todavía no marcaste ningún campo.”
- **Cargando:** skeleton del acordeón.
- **Error:** ver HU-11.

**Criterios de aceptación**
- [ ] Cada campo muestra **primero la etiqueta en español** y **debajo el nombre técnico** en monoespaciado.
- [ ] Las 8 categorías aparecen en el orden fijado; las vacías no se muestran.
- [ ] La búsqueda encuentra “CPL”, “cpl”, “género”, “genero” y “gender”.
- [ ] “Seleccionar todo” tiene estado intermedio correcto.
- [ ] Los campos incompatibles con el desglose elegido no se pueden marcar.
- [ ] Ningún campo está escrito a mano en el componente: todo sale del catálogo.
- [ ] La lista soporta más de 300 campos sin lentitud (virtualización si hace falta).

**Componente existente:** reemplaza la rejilla “Campos a exportar” de `ExportDialog.tsx` (checkbox nativos, 2 columnas, `max-h-48`). Nuevos: `export/FieldCatalogAccordion.tsx`, `export/FieldRow.tsx`, `export/FieldSearch.tsx`.

---

<a id="hu-14"></a>
#### HU-14 · Panel de campos seleccionados
- **Pantalla:** `/exportar`, columna derecha (arriba) · **Prioridad:** P0
- **Historia:** Como usuario quiero ver en todo momento qué columnas tendrá mi archivo y en qué orden, y poder quitarlas o reordenarlas.

**Elementos de UI**
- Título “Columnas del archivo” + contador badge “12”.
- Lista ordenable (arrastrar con asa `GripVertical`, o botones subir/bajar accesibles por teclado). Cada ítem: etiqueta en español, nombre técnico gris pequeño, badge de categoría de color suave, botón “×” (“Quitar”).
- Orden por defecto: Parámetros → Dimensiones → Métricas (en el orden de categorías).
- Acciones al pie: “Ordenar por categoría” y “Quitar todos” (con “Deshacer” en toast).
- Aviso si > 60 columnas: “Muchas columnas: el archivo puede ser difícil de leer en Excel.”

**Comportamiento**
- Quitar un campo aquí desmarca la casilla en el acordeón.
- Reordenar define el orden real de columnas en el archivo y en la vista previa.

**Estados**
- **Vacío:** ilustración pequeña + “Marca campos a la izquierda para armar tu archivo.” y botón “Usar recomendados”.

**Criterios de aceptación**
- [ ] El orden de la lista es el orden de columnas del archivo exportado.
- [ ] Reordenar es posible con mouse, táctil y teclado.
- [ ] El contador coincide siempre con el acordeón.

**Componente existente:** nuevo `export/SelectedFieldsPanel.tsx`.

---

<a id="hu-15"></a>
#### HU-15 · Parámetros: fechas, nivel, desglose y granularidad
- **Pantalla:** `/exportar`, columna derecha (debajo del panel de seleccionados) · **Prioridad:** P0
- **Historia:** Como usuario quiero definir el periodo, el nivel de detalle, el desglose y los filtros del archivo, con validaciones claras, para exportar exactamente lo que necesito.

**Elementos de UI** (tarjeta “Parámetros”)
- **“Rango de fechas”**: `DateRangePicker` con presets a la izquierda: “Hoy”, “Ayer”, “Últimos 7 días”, “Últimos 30 días”, “Este mes”, “Mes pasado”, “Últimos 90 días”, “Este trimestre”, “Este año”, “Todo el histórico”, “Personalizado”; calendario doble a la derecha. Muestra el rango resuelto: “17 oct 2026 – 16 nov 2026 (31 días)” en la zona horaria del usuario.
- **“Nivel”** (solo Facebook Ads): `Select` “Cuenta completa”, “Por campaña”, “Por conjunto de anuncios”, “Por anuncio” (técnico `level`: `account`/`campaign`/`adset`/`ad`).
- **“Desglose”**: `Select` con “Sin desglose” + desgloses de la red (FB: “Edad”, “Género”, “Edad y género”, “País”, “Región”, “Plataforma”, “Ubicación”, “Dispositivo”; IG: “Edad”, “Género”, “Ciudad”, “País”, “Tipo de seguimiento”; WA: “Categoría de conversación”, “Tipo de conversación”, “País”, “Número de teléfono”).
- **“Agrupar por tiempo”**: `ToggleGroup` “Total del periodo · Diario · Semanal · Mensual” (técnico `time_increment` en FB, `granularity` en WA, `period` en IG).
- **“Filtros”** (colapsable): campañas, conjuntos, anuncios (multiselección con búsqueda), estado de entrega (“Activos”, “Pausados”, “Todos”). Hereda los filtros activos del dashboard si se vino desde allí (chips removibles “Campaña: Leads_Posgrados_Q1 ×”).
- **“Ventana de atribución”** (FB, avanzado): “Clic 7 días + visualización 1 día (predeterminado)”, “Clic 1 día”, “Clic 7 días”, “Clic 28 días”.

**Comportamiento**
- Al cambiar el desglose se aplica la compatibilidad de HU-13 (campos deshabilitados + toast con deshacer).
- Validación en línea:
  - “La fecha de inicio debe ser anterior a la de fin.” (hoy un rango invertido descarga un archivo vacío sin aviso).
  - “Elige ambas fechas para un rango personalizado.”
  - Meta limita el histórico a 37 meses: fechas anteriores deshabilitadas en el calendario con tooltip.
  - Combinaciones costosas (“Por anuncio” + “Diario” + > 90 días): aviso ámbar “Este archivo puede tener más de 100.000 filas. Lo generaremos en segundo plano y te avisaremos.”
- Nota fija bajo el desglose (texto pequeño): “Los valores por segmento suman el total del periodo; no se repite el total en cada fila.” (comunica que el bug de cifras infladas está resuelto).

**Estados**
- **Error de validación:** borde `--destructive` en el campo + mensaje debajo; el botón “Exportar” se deshabilita con tooltip del motivo.
- **Sin permisos:** desgloses no disponibles por permisos aparecen deshabilitados con tooltip.

**Criterios de aceptación**
- [ ] Todas las fechas se calculan en la zona horaria del usuario (hoy `toISOString()` adelanta un día por la noche en Ecuador).
- [ ] No se puede exportar con un rango inválido.
- [ ] Los presets “Ayer”, “Este mes”, “Mes pasado”, “Este trimestre”, “Este año” y el nivel “Cuenta completa” existen.
- [ ] Al elegir un desglose, la vista previa (HU-16) muestra que la suma de segmentos coincide con el total sin desglose.

**Componente existente:** sustituye los `Select` “Nivel”, “Desagregar por” y “Rango de fechas” (con dos `input type=date` sin validar) de `ExportDialog.tsx`. Nuevos: `export/ExportParamsCard.tsx`, `ui/date-range-picker.tsx`.

---

<a id="hu-16"></a>
#### HU-16 · Vista previa del archivo
- **Pantalla:** `/exportar`, barra inferior → `Sheet` o sección expandible · **Prioridad:** P1
- **Historia:** Como usuario quiero ver las primeras filas del archivo antes de descargarlo para comprobar que las columnas y cifras son las que espero.

**Elementos de UI**
- Botón “Vista previa” (secundario) en la barra inferior. Abre un `Sheet` inferior (60 % de alto) con:
  - Resumen: “Aprox. 1.284 filas · 12 columnas · Facebook Ads · Cuenta Posgrados · 17 oct – 16 nov 2026”.
  - `Table` con las primeras 20 filas; encabezados con la etiqueta en español y, bajo cada encabezado, el nombre técnico gris; valores con formato es-EC; columnas numéricas alineadas a la derecha.
  - Fila de totales al final para métricas sumables (marcada “Total”).
  - `ToggleGroup` “Encabezados: Español · Técnico · Ambos” (aplica también al archivo; predeterminado desde Configuración, HU-29).

**Estados**
- **Cargando:** skeleton de tabla + “Generando vista previa…”.
- **Vacío:** “No hay datos para estos filtros y fechas.” + sugerencia “Prueba con un rango más amplio o quita filtros.”; el botón “Exportar” muestra aviso “El archivo saldrá vacío” y pide confirmar.
- **Error:** “No pudimos generar la vista previa.” + “Reintentar”.

**Criterios de aceptación**
- [ ] La vista previa usa exactamente los mismos parámetros que la exportación.
- [ ] Los encabezados por defecto están en español (hoy salen `campaign_name,spend,leads`).
- [ ] La fila de totales coincide con el KPI del dashboard para el mismo periodo.

**Componente existente:** nuevo `export/ExportPreviewSheet.tsx` (reutiliza `ui/table` y el estilo de `RecordsTable.tsx`).

---

<a id="hu-17"></a>
#### HU-17 · Exportar a CSV o Excel con un clic
- **Pantalla:** `/exportar`, barra inferior fija · **Prioridad:** P0
- **Historia:** Como usuario quiero, una vez elegidos los campos, exportar todo a CSV o Excel con un solo clic y recibir el archivo listo para abrir en Excel en español.

**Elementos de UI** (barra inferior, 64 px, fondo `background/95`, borde superior)
- Izquierda: resumen “12 campos · Facebook Ads · 17 oct – 16 nov 2026 · Por campaña · Sin desglose”.
- Centro: `ToggleGroup` “Formato”: “CSV” · “Excel (.xlsx)” (predeterminado desde HU-29). Junto al CSV, `Popover` “Opciones” con “Separador: Punto y coma (;) · Coma (,)” y “Codificación: UTF-8 con BOM (recomendado para Excel)”.
- Derecha: menú `⋯` (“Guardar como plantilla”, “Programar envío”, “Copiar enlace a esta configuración”), botón secundario “Vista previa”, botón principal **“Exportar”** con ícono `Download` (texto dinámico “Exportar CSV” / “Exportar Excel”).

**Comportamiento**
- Un clic en “Exportar”:
  - Archivos pequeños (estimado < 50.000 filas): el botón pasa a “Exportando…” con spinner; al terminar se descarga el archivo y aparece toast éxito “Exportación lista: meta-ads_posgrados_por-campaña_2026-10-17_a_2026-11-16.xlsx” con acción “Ver en historial”.
  - Archivos grandes: toast “en curso” persistente “Generando exportación (35 %)…” con barra de progreso y “Cancelar”; el usuario puede seguir navegando. Al terminar, notificación en la campana y toast con “Descargar”.
- Nombre de archivo: `red_cuenta_nivel[_desglose]_desde_a_hasta.ext`, sin acentos ni espacios, fechas locales.
- Excel incluye: hoja “Datos” con encabezados en español (o técnico/ambos según preferencia), formato de moneda y porcentaje en las celdas, anchos de columna ajustados, primera fila congelada; hoja “Parámetros” con red, cuenta, periodo, nivel, desglose, filtros, fecha de generación y lista de columnas con su nombre técnico.
- CSV: separador elegido, UTF-8 con BOM, valores que empiezan con `=`, `+`, `-`, `@` escapados.
- “Guardar como plantilla” abre modal pequeño: “Nombre de la plantilla” (obligatorio), “Descripción” (opcional), casilla “Guardar también el rango de fechas como relativo (p. ej. Últimos 7 días)” → “Guardar”. Toast “Plantilla guardada” con “Ver plantillas”.
- “Programar envío” lleva a HU-37 con esta configuración precargada.

**Estados**
- **Deshabilitado:** sin campos seleccionados (tooltip “Selecciona al menos un campo”), con errores de validación o sin cuenta.
- **Error:** toast error “No se pudo generar la exportación: Meta limitó las solicitudes. Reintenta en unos minutos.” + “Reintentar”; la configuración no se pierde.
- **Éxito:** archivo descargado + registro en Historial (HU-33).
- **Sin permisos:** botón deshabilitado con motivo.

**Criterios de aceptación**
- [ ] Con los campos ya elegidos, exportar requiere **un solo clic**.
- [ ] El archivo abre en Excel en español con acentos correctos y números como números.
- [ ] Las cifras con desglose suman lo mismo que sin desglose (validado contra el caso de la auditoría: Leads_Posgrados_Q1, inversión total 62.720,99).
- [ ] Cada exportación queda registrada en el Historial.
- [ ] Elegir “PDF” no existe en este selector (el PDF es del dashboard, HU-22); nunca se descarga un CSV cuando se pidió otro formato.

**Componente existente:** reemplaza el `Select` “Formato” (CSV/XLSX) y el botón “Descargar/Generando…” de `ExportDialog.tsx`. Nuevos: `export/ExportActionBar.tsx`, `export/SaveTemplateDialog.tsx`, `export/ExportProgressToast.tsx`.

---

<a id="hu-18"></a>
#### HU-18 · Exportación rápida desde un dashboard
- **Pantalla:** botón “Exportar” en la cabecera de cada pestaña de Reportes · **Prioridad:** P1
- **Historia:** Como usuario que está mirando un dashboard quiero exportar “lo que estoy viendo” en dos clics, sin ir al exportador completo.

**Elementos de UI**
- Botón “Exportar” (secundario, ícono `Download`) con menú `DropdownMenu`:
  - “Datos de esta vista (Excel)”
  - “Datos de esta vista (CSV)”
  - “Dashboard en PDF”
  - “Imagen de todos los gráficos (PNG, .zip)”
  - separador · “Más opciones…” (abre `/exportar` con contexto, HU-11)
- Para “Datos de esta vista” se usa la plantilla implícita de la pestaña (p. ej. Audiencia → Edad, Género, País + Impresiones, Alcance, Leads, CPL) con los filtros y fechas actuales.

**Comportamiento**
- Selección → descarga directa con toast (mismo patrón que HU-17).
- “Dashboard en PDF” genera un PDF con portada (logo, cuenta, periodo, filtros, fecha de generación), KPIs, todos los gráficos de la pestaña y tablas; toast en curso → éxito con “Descargar”.

**Criterios de aceptación**
- [ ] El botón existe en **todas** las pestañas de Meta (Resumen, Creatividades, Audiencia, Comercial, Avanzado) y de Instagram/WhatsApp (hoy solo en Meta → Resumen).
- [ ] El título no está fijo a “Meta Ads”; refleja la red actual.
- [ ] Respeta filtros y fechas activos.

**Componente existente:** `ExportDialog.tsx` se reduce a este menú rápido; se monta desde `AccountDashboardView.tsx` en cada `TabsContent`. Nuevo `export/QuickExportMenu.tsx` y `export/DashboardPdfButton.tsx`.

---
### Épica D — Reportes y gráficos

<a id="hu-19"></a>
#### HU-19 · Vista de reportes de Meta Ads
- **Pantalla:** `/reportes/facebook_ads/:cuenta?tab=resumen` · **Prioridad:** P0
- **Historia:** Como responsable de pauta quiero un dashboard claro de mi cuenta con KPIs, filtros y fechas, organizado en pestañas, para entender el rendimiento de un vistazo.

**Flujo**
1. Abre una cuenta desde Inicio o el selector de cuenta.
2. Ve H1 con el nombre de la cuenta, el banner de fuente (HU-10), la barra de filtros y las pestañas.
3. Cambia fechas o filtros: todas las tarjetas y gráficos de la pestaña se recargan con skeleton individual.
4. Cambia de pestaña: los filtros se conservan y la pestaña queda en la URL.

**Elementos de UI**
- **Encabezado:** H1 “Cuenta Posgrados” (nombre real, no “Dashboard de Cuenta”), subtítulo “Facebook Ads · `act_1234567890`”. Acciones: “Exportar” (HU-18), “Compartir” (HU-38), “Preguntar al agente” (abre `/agente` con la cuenta y filtros como contexto).
- **Barra de filtros** (una sola, fija bajo el encabezado al hacer scroll, compartida por todas las pestañas):
  - `DateRangePicker` “Periodo” (mismos presets que HU-15) — **nuevo, hoy los dashboards no tienen selector de fechas**.
  - Casilla “Comparar con el periodo anterior”.
  - `Select` “Campaña”, “Conjunto de anuncios”, “Anuncio” (con búsqueda; opción “Todas”/“Todos”).
  - Chips de filtros activos con “×” y enlace “Limpiar filtros”.
  - Etiquetas de los filtros en estilo normal 12 px/500 (no MAYÚSCULAS en negrita como hoy en `FilterBar`).
- **Pestañas:** “Resumen”, “Creatividades”, “Audiencia”, “Comercial”, “Avanzado”. (La pestaña “AI” se elimina; el agente vive en su propia sección y se abre con “Preguntar al agente”.)
- **Fila de KPIs** (Resumen): 4–6 `Card` con: etiqueta en español sin sufijos técnicos (“Inversión”, “Leads”, “CPL”, “CTR”, “Alcance”, “Frecuencia”), valor grande, variación vs. periodo anterior (“▲ 12,4 %” en verde-morado si mejora, “▼ 3,1 %” en rojo si empeora; para CPL/CPC/CPM bajar es mejorar) y ayuda pequeña (“Objetivo: $15,00”). Tooltip `Info` con definición y nombre técnico (“Inversión = `spend`”).
- **Rejilla de gráficos:** 2 columnas en escritorio, 1 en móvil. Cada gráfico en `Card` con título fuera del canvas (H3) + subtítulo de unidad/periodo, y el canvas con altura fija (320 px; 400 px para gráficos con muchas categorías).
- **Tablas** (“Ranking completo de anuncios”, etc.): encabezados en español, ordenables, números a la derecha, paginación o “Ver más”, búsqueda.

**Comportamiento**
- Cambiar filtros/fechas actualiza la URL (compartible y recargable).
- Clic en una barra o punto de un gráfico filtra el dashboard por ese valor (p. ej. clic en campaña → filtro “Campaña”), con toast info “Filtrado por Leads_Posgrados_Q1. Deshacer”.
- Desde “Creatividades”, “Ver detalle” de un anuncio abre “Avanzado” con ese anuncio (comportamiento actual conservado).

**Estados**
- **Cargando:** skeleton por tarjeta y por gráfico con su altura final; nunca una página en blanco.
- **Vacío:** si el periodo no tiene datos, cada gráfico muestra mini-estado vacío “Sin datos en este periodo” y arriba un `Alert` “No hay actividad entre 1 nov y 16 nov. Prueba otro periodo.”
- **Error:** si la petición falla, `Alert` en la pestaña “No pudimos cargar los datos del dashboard.” + “Reintentar” (hoy el `fetch` no tiene `.catch` y queda en skeleton para siempre).
- **Sin permisos:** pestañas que dependen de un permiso faltante muestran candado y `EmptyState` “Necesitas el permiso `ads_read` para ver esta pestaña.” + “Revisar permisos”.

**Criterios de aceptación**
- [ ] Hay un selector de periodo y funciona en todas las pestañas.
- [ ] Ningún KPI, título o leyenda muestra nombres técnicos entre paréntesis (“Inversión (spend)”, “Leads (de actions)”, “(AdSet.optimization_goal)”, “(Meta Ads Insights breakdown)” se eliminan; el técnico va solo en tooltip).
- [ ] Todos los números usan formato es-EC.
- [ ] Filtros y pestaña persisten en la URL.
- [ ] Todo `fetch` tiene estado de error visible con “Reintentar”.

**Componente existente:** extiende `AccountDashboardView.tsx` (`MetaAccountDashboard`), `DashboardView.tsx`, `CreativityView.tsx`, `AudienceView.tsx`, `CommercialView.tsx`, `AdvancedView.tsx`, `FilterBar.tsx`. Nuevos: `reports/KpiCard.tsx`, `reports/ReportHeader.tsx`, `reports/ChartCard.tsx`.

---

<a id="hu-20"></a>
#### HU-20 · Gráficos de barras bien etiquetados
- **Pantalla:** componente de gráfico usado en Reportes, Agente y PDF · **Prioridad:** P0
- **Historia:** Como lector de un reporte quiero que cada gráfico de barras tenga ejes, unidades, leyendas y valores legibles, para entenderlo sin preguntar.

**Reglas de diseño (aplican a barras verticales, horizontales y apiladas)**
- **Título** fuera del canvas, en la tarjeta (H3 16 px), redactado como pregunta respondida o “Métrica por dimensión”: “CPL por país”. **Subtítulo** 12 px gris con unidad y periodo: “USD · 17 oct – 16 nov 2026”.
- **Eje de categorías:**
  - Barras **horizontales** cuando hay > 6 categorías o etiquetas largas (nombres de campaña/anuncio). Ordenadas de mayor a menor (la mayor arriba).
  - Etiquetas truncadas a 24 caracteres con “…” y nombre completo en el tooltip; nunca rotadas más de 45°; nunca superpuestas.
  - Máximo 10 categorías visibles; el resto se agrupa en “Otros” o se ofrece “Ver todas” (abre tabla).
- **Eje de valores:**
  - Título del eje con unidad: “Inversión (USD)”, “Leads”, “CTR (%)”.
  - Etiquetas abreviadas es-EC: `1,2 mil`, `3,4 M`, `$12 mil`, `2,5 %`. Empieza en 0 siempre en barras.
  - 4–6 líneas de cuadrícula horizontales tenues (`#e2e8f0`), sin eje vertical dibujado.
- **Etiquetas de valor** sobre/al final de cada barra cuando hay ≤ 12 barras, con formato completo abreviado (“$62,7 mil”); se ocultan si no caben.
- **Leyenda** solo si hay > 1 serie; arriba a la derecha (no abajo encimada con el eje), con nombres en español (“Mujeres”, “Hombres”, “Desconocido” — nunca `female`, `male`, `unknown`).
- **Apiladas:** mismo orden de series en leyenda y pila; tooltip muestra cada segmento y el total.
- **Tooltip** (`trigger: 'axis'`): título = categoría completa; filas = punto de color + serie + valor formateado; para costos, también el valor comparado si hay comparación.
- **Colores:** paleta de marca `--chart-1…5` en orden; una sola serie usa `--chart-1`; resaltado de la barra seleccionada con borde `--ring`; resto atenuado al 40 % al pasar el mouse.
- **Doble eje** (p. ej. “Inversión y CPL por campaña”): barras para la métrica de volumen y línea para la de costo, cada eje con su título y unidad y el color de su serie.
- **Responsive:** < 640 px → todas las barras pasan a horizontales, se ocultan etiquetas de valor si hay > 6, la leyenda pasa debajo del título, altura mínima 280 px.
- **Herramientas:** se elimina el `toolbox.saveAsImage` dentro del canvas; las acciones van al menú de la tarjeta (HU-22).

**Estados**
- **Cargando:** skeleton rectangular de la altura final.
- **Vacío:** ícono `BarChart3` + “Sin datos para mostrar”.
- **Un solo valor:** se muestra como KPI en vez de una barra solitaria.

**Criterios de aceptación**
- [ ] Ningún gráfico de barras sin título de eje con unidad.
- [ ] Ninguna etiqueta del eje se superpone en 375, 768, 1280 px.
- [ ] Todas las leyendas y tooltips en español con formato es-EC.
- [ ] Todos los gráficos usan la paleta de marca (no `corporatePalette`).
- [ ] Barras horizontales ordenadas de mayor a menor.

**Componente existente:** reglas para `lib/echarts-options.mjs` (`buildBarOption`, `buildStackedBarOption`, horizontales y doble eje), `components/charts/EChartFrame.tsx`, `charts/themes.ts` y `BiChart.tsx`. Nuevo: un formateador numérico compartido es-EC.

---

<a id="hu-21"></a>
#### HU-21 · Gráficos de líneas bien etiquetados
- **Pantalla:** componente de gráfico (series temporales) · **Prioridad:** P0
- **Historia:** Como lector quiero que las series temporales muestren fechas legibles, unidades y comparaciones claras, para ver tendencias sin confusión.

**Reglas de diseño (líneas y áreas)**
- **Eje X (tiempo):** fechas cortas en español según la granularidad: diario “16 nov”, semanal “sem. 10–16 nov”, mensual “nov 2026”. Máximo ~8 etiquetas visibles (intervalo automático); sin rotación salvo en < 640 px (máx. 45°).
- **Eje Y:** título con unidad, formato abreviado es-EC; en métricas de tasa (CTR, frecuencia) el eje no necesita empezar en 0 pero debe indicarlo con un corte visible.
- **Líneas:** 2 px, suavizado leve; puntos visibles solo al pasar el mouse o si hay ≤ 14 puntos. Área rellena solo en acumulados (“Inversión acumulada”), con opacidad 15 %.
- **Comparación con periodo anterior:** misma métrica en línea discontinua gris con leyenda “Periodo anterior”; tooltip muestra ambos valores y la variación (“▲ 8,2 %”).
- **Máximo 5 series**; si hay más, selector “Series” (multiselección) arriba del gráfico.
- **Leyenda** arriba a la derecha, clic para ocultar/mostrar serie.
- **Línea de objetivo** opcional (p. ej. “CPL objetivo $15,00”) como línea horizontal punteada `--chart-5` con etiqueta al final.
- **Tooltip** con fecha completa (“lunes, 16 nov 2026”) y valores formateados.
- **Zoom** con `dataZoom` deslizante bajo el eje X cuando hay > 60 puntos.
- **Huecos de datos:** días sin datos se muestran como hueco, no como 0, con nota en tooltip “Sin datos”.

**Criterios de aceptación**
- [ ] Las fechas del eje están en español y en la zona horaria del usuario.
- [ ] La comparación con el periodo anterior se distingue sin depender del color (discontinua).
- [ ] Nada se superpone con 90 puntos diarios en 375 px.
- [ ] Series con nombres en español, nunca la clave técnica.

**Componente existente:** `lib/echarts-options.mjs` (`buildLineOption`, `buildAreaOption`, `dual-axis-line`, `categoryAxisLabel`), `DashboardView.tsx` (“Inversión acumulada en el periodo”), `AdvancedView.tsx` (series del anuncio), `InstagramOverviewView.tsx`.

---

<a id="hu-22"></a>
#### HU-22 · Acciones y estados de cada gráfico
- **Pantalla:** cabecera de cada `ChartCard` · **Prioridad:** P1
- **Historia:** Como usuario quiero descargar, ampliar o ver los datos de un gráfico concreto para usarlo en una presentación.

**Elementos de UI**
- Menú `⋯` en la esquina superior derecha de la tarjeta:
  - “Ver como tabla” (alterna gráfico ↔ tabla con los mismos datos)
  - “Pantalla completa” (`Dialog` a 90 % de la ventana)
  - “Descargar PNG” (con título, subtítulo, leyenda y logo; fondo blanco)
  - “Descargar CSV de este gráfico”
  - “Copiar imagen” (al portapapeles)
  - “Preguntar al agente sobre este gráfico” (abre el chat con el título y filtros como contexto)
- Selector de métrica/dimensión del gráfico (cuando aplica, como hoy en Audiencia) a la izquierda del menú, con etiquetas en español.

**Estados**
- **Cargando / Vacío:** ver HU-20.
- **Error:** “No se pudo dibujar este gráfico.” + “Reintentar” dentro de la tarjeta, sin afectar a los demás.
- **Éxito:** toast “Imagen copiada” / “Descarga iniciada”.

**Criterios de aceptación**
- [ ] Todas las tarjetas de gráfico tienen el mismo menú en la misma posición.
- [ ] El PNG incluye título, unidad y periodo.
- [ ] “Ver como tabla” es accesible por teclado y por lector de pantalla (alternativa textual al gráfico).

**Componente existente:** extiende `charts/EChartFrame.tsx`; nuevo `reports/ChartCard.tsx` con `ChartActionsMenu`.

---

<a id="hu-23"></a>
#### HU-23 · Reportes de Instagram y WhatsApp
- **Pantalla:** `/reportes/instagram/:cuenta`, `/reportes/whatsapp/:cuenta` · **Prioridad:** P1
- **Historia:** Como community manager o responsable de ventas por chat quiero dashboards propios de Instagram y WhatsApp con la misma calidad visual que Meta Ads.

**Elementos de UI**
- **Instagram**, pestañas: “Resumen” (KPIs: Alcance, Visualizaciones, Interacciones totales, Seguidores, Visitas al perfil; línea de alcance diario; barras de interacciones por tipo de publicación), “Contenido” (tabla/galería de publicaciones con miniatura, tipo, fecha, alcance, interacciones, guardados; orden por cualquier columna), “Audiencia” (barras de edad y género, top ciudades y países; aviso si la cuenta tiene < 100 seguidores).
- **WhatsApp**, pestañas: “Resumen” (KPIs: Mensajes enviados, Entregados, Tasa de entrega, Conversaciones, Costo total), “Conversaciones” (líneas por categoría: marketing, utilidad, autenticación, servicio; barras por país), “Plantillas de mensaje” (tabla: plantilla, enviados, entregados, leídos, clics, tasa de lectura), “Números” (calidad y límite por número).
- Mismo encabezado, banner de fuente, barra de filtros (con filtros propios de la red), botón “Exportar” y “Preguntar al agente” que en HU-19.

**Estados:** igual que HU-19. Vacío específico IG: “Esta cuenta aún no tiene publicaciones en el periodo.”; WA: “No hubo conversaciones en el periodo.”

**Criterios de aceptación**
- [ ] Mismos componentes (`KpiCard`, `ChartCard`, `ReportHeader`) que Meta Ads.
- [ ] Instagram y WhatsApp tienen botón “Exportar” (hoy Instagram no tiene ninguno).
- [ ] Ninguna pestaña “AI” embebida; se usa “Preguntar al agente”.

**Componente existente:** extiende `InstagramOverviewView.tsx`, `InstagramContentView.tsx`, `InstagramAudienceView.tsx` y `InstagramAccountDashboard` dentro de `AccountDashboardView.tsx`. WhatsApp: nuevos `reports/whatsapp/*View.tsx`.

---

### Épica E — Chat del agente

<a id="hu-24"></a>
#### HU-24 · Chat del agente: inicio, sugerencias y entrada
- **Pantalla:** `/agente` (“Agente IA”) · **Prioridad:** P0
- **Historia:** Como usuario quiero hacer preguntas de negocio en lenguaje natural sobre la cuenta activa, con sugerencias para empezar, para obtener respuestas sin saber SQL.

**Flujo**
1. Entra a “Agente IA” (o desde “Preguntar al agente” en un reporte, con contexto precargado).
2. Ve la pantalla de bienvenida con contexto y sugerencias.
3. Escribe o elige una sugerencia y envía.

**Elementos de UI**
- **Layout:** columna central de 760 px máx. para los mensajes; entrada fija abajo; panel lateral opcional de conversaciones (HU-27).
- **Barra de contexto** (arriba, fija): chip “Cuenta: Cuenta Posgrados · Facebook Ads” (clic abre el selector de cuenta), chip “Periodo: Últimos 30 días” (editable), chips de filtros heredados (“Campaña: Leads_Posgrados_Q1 ×”). Botón “Nueva conversación” (ícono `SquarePen`).
- **Bienvenida (estado vacío):** ícono `Sparkles` 40 px, título “¿Qué quieres saber de tus datos?”, texto “Pregunta en lenguaje natural. Te mostraré un plan antes de consultar y el resultado con gráficos y tablas.” y 4–6 **tarjetas de sugerencia** en rejilla 2×3 con ícono y texto (específicas por red; p. ej. Facebook Ads: “¿Qué anuncios superan la meta de CPL en más de 30 %?”, “¿Cuál es el CPL por país?”, “¿Qué combinación de edad y género tiene mejor CTR?”, “¿Qué campaña debería escalar según el score comercial?”).
- **Entrada** (AIChatInput existente): placeholder “Pregúntale a tus datos…”, pista “Enter para enviar · Shift + Enter para nueva línea”, botón enviar (ícono `ArrowUp`, `--primary`), contador de caracteres desde 1.800/2.000. Durante una respuesta, el botón enviar se convierte en “Detener” (ícono `Square`).
- Tras la primera pregunta, las sugerencias pasan a **chips** compactos sobre la entrada (“Sugerencias de seguimiento”), generadas a partir de la última respuesta.

**Comportamiento**
- Enviar con Enter; Shift+Enter salto de línea; flecha arriba en entrada vacía recupera la última pregunta.
- “Detener” cancela la respuesta en curso y marca el mensaje “Respuesta detenida”.
- Cambiar la cuenta en la barra de contexto con conversación abierta pregunta: “¿Empezar una nueva conversación con Cuenta X?”.

**Estados**
- **Vacío:** bienvenida descrita.
- **Sin clave de modelo configurada:** `Alert` en lugar de la entrada: “El agente no está disponible: falta configurar la clave del modelo de IA.” + enlace “Ver configuración” (hoy la API responde 503 “Set GEMINI_API_KEY…” en inglés).
- **Sin conexión de datos:** `EmptyState` “Conecta una cuenta para hablar con tus datos.”

**Criterios de aceptación**
- [ ] El agente siempre muestra con qué cuenta y periodo está trabajando.
- [ ] Las sugerencias cambian según la red de la cuenta activa.
- [ ] Se puede detener una respuesta en curso.
- [ ] La entrada no tapa el último mensaje (scroll automático con margen).

**Componente existente:** extiende `AgentView.tsx` (`quickPrompts` como botones-píldora y `AIChatInput` con `showAttachment` y `showVoice` en falso), `ui/interactive-ai-chat-input-with-micro-interactions.tsx`. Nuevos: `agent/AgentContextBar.tsx`, `agent/SuggestionGrid.tsx`.

---

<a id="hu-25"></a>
#### HU-25 · Chat: mensajes, razonamiento y aprobación del plan
- **Pantalla:** `/agente` · **Prioridad:** P0
- **Historia:** Como usuario quiero ver qué está haciendo el agente, revisar su plan y aprobarlo o corregirlo antes de que consulte mis datos.

**Flujo**
1. Tras enviar, aparece la burbuja del usuario (derecha) y la del agente (izquierda) en estado “Analizando…”.
2. El agente muestra su **plan** en una tarjeta de aprobación.
3. El usuario pulsa “Aprobar y ejecutar” o “Rechazar” (escribe cómo mejorarlo).
4. Al aprobar, el estado pasa a ejecución con pasos visibles, y luego llega la conclusión y el resultado (HU-26).

**Elementos de UI**
- **Burbuja de usuario:** fondo `--primary`, texto blanco, radio `xl` con esquina inferior derecha recta, máx. 80 % del ancho, hora debajo en 11 px gris (“19:45”). Menú en hover: “Copiar”, “Editar y reenviar”.
- **Burbuja del agente:** fondo `card`, borde 1 px, avatar 28 px con `Sparkles`, nombre “Agente BI”, ancho completo de la columna (los gráficos necesitan espacio). Se elimina el borde izquierdo ámbar grueso actual.
- **Estado pensando** (`ThinkingState`): fila con spinner + “Analizando…”, desplegable con pasos y su estado: fase plan “Interpretando la pregunta”, “Redactando el plan”; fase ejecución “Consultando el catálogo BI”, “Ejecutando la consulta”, “Redactando la conclusión”. Cada paso: pendiente (círculo gris), en curso (spinner), hecho (check), error (x roja). Tiempo transcurrido a la derecha (“12 s”).
- **Tarjeta de plan** (`ApprovalCard`): título “Plan propuesto”, el plan en lista numerada legible (no en cursiva gris con emoji 🧠 como hoy), chips con “Tablas: `meta_ad_insights`” y “Métricas: Inversión, Leads, CPL”. Botones “Aprobar y ejecutar” (principal) y “Rechazar” (secundario); enlace “Editar plan” (abre textarea con el plan editable).
- **Rechazo:** textarea “¿Qué debería cambiar el agente?” (placeholder “Por ejemplo: usa solo campañas activas y agrupa por semana”), botones “Cancelar” y “Enviar corrección”.
- Una vez decidido, la tarjeta se colapsa a una línea: “✓ Plan aprobado · 19:46” o “↺ Plan corregido · 19:46” (expandible).

**Comportamiento**
- Mientras espera aprobación, la entrada muestra “Aprueba o rechaza el plan para continuar” y queda deshabilitada.
- El texto del agente se transmite en vivo (streaming) sin saltos de layout.
- Atajo: Ctrl/Cmd+Enter aprueba el plan visible.

**Estados**
- **Cargando:** `ThinkingState` siempre visible hasta el primer token.
- **Error en plan:** burbuja con `Alert` rojo “No pude preparar un plan para esta pregunta.” + “Reintentar” + “Reformular”.
- **Sin permisos de datos:** “No tengo acceso a las tablas de Instagram de esta cuenta. Revisa la conexión.” + enlace.

**Criterios de aceptación**
- [ ] El plan se lee como lista, en texto normal, con las tablas y métricas que usará.
- [ ] El usuario siempre sabe en qué paso está el agente y cuánto lleva.
- [ ] Tras decidir, la tarjeta de aprobación se colapsa y queda como registro.
- [ ] Todos los textos en español (“Request failed.” → “No se pudo completar la solicitud.”).

**Componente existente:** extiende `AgentView.tsx` (render de `messages`), `ApprovalCard.tsx`, `ThinkingState.tsx`. Nuevos: `agent/MessageBubble.tsx`, `agent/PlanCard.tsx`.

---

<a id="hu-26"></a>
#### HU-26 · Chat: resultados, exportación, SQL y errores
- **Pantalla:** `/agente`, dentro de la respuesta del agente · **Prioridad:** P0
- **Historia:** Como usuario quiero ver el resultado como gráfico, tabla o KPI, descargarlo, ver la consulta usada y entender cualquier error, para reutilizar la respuesta en mi trabajo.

**Elementos de UI** (bloque de resultado dentro de la burbuja del agente)
- **Conclusión** en texto con formato (párrafos, negritas, listas), arriba del resultado.
- **Tarjeta de resultado** con cabecera: título del reporte, subtítulo “1.284 filas · Facebook Ads · 17 oct – 16 nov 2026”, y a la derecha:
  - `Select` “Visualización” (no “Visualization”): “Barras”, “Líneas”, “Área”, “Circular”, “Tabla”, “KPI” (solo las compatibles con los datos).
  - Botón “Exportar” con menú: “Excel (.xlsx)”, “CSV”, “Imagen PNG”, “PDF de esta respuesta”.
  - Botón icono “Ver SQL” (`Code`).
  - Menú `⋯`: “Guardar como plantilla”, “Fijar en el dashboard” (P2), “Programar envío”.
- **Cuerpo:** gráfico con las reglas HU-20/21, tabla (`RecordsTable` con encabezados en español, orden y paginación) o KPI (`InsightCard`).
- **Aviso de vista previa truncada:** `Alert` info “Mostrando 100 de 1.284 filas. La exportación incluye todas las filas.” (hoy “Showing X of Y rows” en inglés).
- **Panel SQL** (colapsable bajo la tarjeta): bloque de código monoespaciado con resaltado, botón “Copiar SQL” (toast “SQL copiado”), nota “Consulta de solo lectura validada”.
- **Pie de respuesta:** botones “👍 Útil” / “👎 No útil” (abre motivo), “Copiar respuesta”, “Regenerar”.

**Comportamiento**
- “Exportar → Excel/CSV” vuelve a ejecutar la consulta sin límite de vista previa y descarga; toast éxito con “Ver en historial”; queda en Historial (HU-33) con origen “Agente IA”.
- Cambiar la visualización no vuelve a consultar.

**Estados**
- **Vacío:** “La consulta no devolvió filas. Prueba con otro periodo o quita filtros.” + chips de sugerencia.
- **Error de ejecución:** `Alert` rojo con mensaje legible (“La tabla `__bi_tables` no existe en esta base. Genera el catálogo desde Conexiones.”) + “Reintentar” + “Ver detalle técnico” (colapsable con el error crudo).
- **Error de red / modelo:** “Se perdió la conexión con el agente.” + “Reintentar” (conserva la pregunta).
- **Éxito:** resultado + conclusión.

**Criterios de aceptación**
- [ ] Cada respuesta con datos ofrece Excel, CSV, PNG y “Ver SQL / Copiar SQL”.
- [ ] El aviso de truncado está en español y aclara que la exportación es completa.
- [ ] Los errores se explican en lenguaje llano con una acción siguiente.
- [ ] Las exportaciones del chat aparecen en el Historial.

**Componente existente:** extiende `BiChart.tsx` (selector “Visualization”, aviso “Showing … rows”), `RecordsTable.tsx`, `InsightCard.tsx`. Nuevos: `agent/ResultCard.tsx`, `agent/SqlPanel.tsx`, `agent/ResultExportMenu.tsx`.

---

<a id="hu-27"></a>
#### HU-27 · Historial de conversaciones del agente
- **Pantalla:** `/agente`, panel lateral izquierdo colapsable · **Prioridad:** P2
- **Historia:** Como usuario quiero volver a conversaciones anteriores para retomar un análisis.

**Elementos de UI**
- Panel 260 px con buscador “Buscar conversaciones…”, botón “Nueva conversación” y lista agrupada “Hoy”, “Ayer”, “Últimos 7 días”, “Anteriores”. Cada ítem: título (primera pregunta resumida), chip de red, hora. Menú `⋯`: “Renombrar”, “Eliminar” (confirmación).

**Estados:** vacío “Tus conversaciones aparecerán aquí.”; cargando skeleton de 5 ítems.

**Criterios de aceptación**
- [ ] Al recargar `/agente/:conversacion` se ve la conversación completa con sus resultados.
- [ ] Eliminar pide confirmación.

**Componente existente:** nuevo `agent/ConversationList.tsx` (hoy los mensajes viven solo en `useState` y se pierden al recargar).

---
### Épica F — Configuración de usuario

> **Layout común de Configuración:** H1 “Configuración”; a la izquierda un menú secundario vertical (200 px) con “Perfil y región”, “Exportación”, “Notificaciones”, “Conexiones y credenciales”, “Apariencia”; a la derecha el formulario de la sección en tarjetas. En móvil el menú secundario pasa a `Select` arriba. Cada sección tiene barra inferior fija “Guardar cambios” / “Descartar” que aparece **solo cuando hay cambios sin guardar**; si el usuario intenta salir con cambios, `Dialog` “Tienes cambios sin guardar” · “Seguir editando” / “Salir sin guardar”.

<a id="hu-28"></a>
#### HU-28 · Configuración: perfil y región
- **Pantalla:** `/configuracion/perfil` · **Prioridad:** P1
- **Historia:** Como usuario quiero definir mi nombre, idioma, zona horaria, moneda y formatos para que todas las cifras y fechas de la app se vean como yo las uso.

**Elementos de UI**
- Tarjeta “Perfil”: `Avatar` con botón “Cambiar foto”, “Nombre” (input), “Correo” (solo lectura, gris), “Empresa” (input), “Cargo” (input).
- Tarjeta “Idioma y región”:
  - “Idioma de la interfaz”: `Select` “Español (Ecuador)” (predeterminado), “Español (España)”, “English”.
  - “Zona horaria”: `Select` con búsqueda, predeterminado “América/Guayaquil (UTC-5)”; texto de ayuda con la hora actual “Ahora son las 19:45”.
  - “Moneda de visualización”: “USD — Dólar estadounidense” (predeterminado) y otras; nota “Las cuentas con otra moneda se muestran en su moneda original.”
  - “Formato de números”: `RadioGroup` “1.234,56 (es-EC)” · “1,234.56 (en-US)”, con vista previa en vivo “$62.720,99 · 2,35 %”.
  - “Formato de fecha”: “16/11/2026” · “16 nov 2026” · “2026-11-16”.
  - “Primer día de la semana”: “Lunes” · “Domingo” (afecta a “Semanal” y al calendario).

**Comportamiento**
- Al guardar, toda la app (KPIs, ejes, tablas, nombres de archivo, envíos programados) usa la nueva configuración sin recargar. Toast “Preferencias guardadas”.

**Estados:** cargando skeleton de formulario; error al guardar toast rojo con “Reintentar” y los cambios se mantienen.

**Criterios de aceptación**
- [ ] Cambiar el formato de números cambia todos los números de la app.
- [ ] La zona horaria afecta a fechas mostradas, presets de fechas, sincronizaciones y envíos.
- [ ] La vista previa del formato se actualiza en vivo.

**Componente existente:** nuevo `settings/ProfileRegionSettings.tsx` y un proveedor global de preferencias (`PreferencesProvider`) que consumen los formateadores (hoy cada componente usa `toLocaleString()` sin locale fijo).

---

<a id="hu-29"></a>
#### HU-29 · Configuración: preferencias de exportación
- **Pantalla:** `/configuracion/exportacion` · **Prioridad:** P1
- **Historia:** Como usuario quiero fijar mis valores por defecto de exportación (formato, separador, encabezados) para no elegirlos cada vez.

**Elementos de UI**
- “Formato predeterminado”: `RadioGroup` “Excel (.xlsx)” · “CSV”.
- “Separador del CSV”: `RadioGroup` “Punto y coma ( ; ) — recomendado para Excel en español” · “Coma ( , )” · “Tabulación”.
- “Codificación del CSV”: “UTF-8 con BOM (recomendado)” · “UTF-8 sin BOM”.
- “Encabezados de columna”: `RadioGroup` “Nombre en español (Género)” · “Nombre técnico (`gender`)” · “Ambos (Género [gender])”.
- “Incluir hoja de parámetros en Excel”: `Switch` (activado).
- “Incluir fila de totales”: `Switch`.
- “Patrón de nombre de archivo”: input con tokens insertables como chips (`{red}`, `{cuenta}`, `{nivel}`, `{desde}`, `{hasta}`, `{fecha}`) y vista previa “meta-ads_posgrados_por-campaña_2026-10-17_a_2026-11-16.xlsx”.
- “Conservar archivos en el historial durante”: “7 días” · “30 días” · “90 días”.
- “Campos recomendados por red”: botón “Editar campos recomendados” → abre el selector de HU-13 en modo edición del conjunto “Recomendados”.

**Criterios de aceptación**
- [ ] El exportador (HU-17), la exportación rápida (HU-18), el chat (HU-26) y los envíos (HU-37) usan estos valores por defecto.
- [ ] La vista previa del nombre de archivo es correcta y sin acentos ni espacios.

**Componente existente:** nuevo `settings/ExportSettings.tsx`.

---

<a id="hu-30"></a>
#### HU-30 · Configuración: notificaciones
- **Pantalla:** `/configuracion/notificaciones` · **Prioridad:** P2
- **Historia:** Como usuario quiero elegir qué avisos recibo y por qué canal, para enterarme de fallos sin recibir ruido.

**Elementos de UI**
- Tabla de preferencias: filas = eventos; columnas = canales “En la app” · “Correo” (checkbox por celda):
  - “Exportación lista”
  - “Exportación fallida”
  - “Sincronización fallida”
  - “Acceso a una conexión por vencer (7 días antes)”
  - “Envío programado enviado”
  - “Envío programado fallido”
  - “Resumen semanal de la cuenta”
- “Correo de notificaciones”: input (por defecto el del perfil).
- “No molestar”: `Switch` + rango horario “de 22:00 a 07:00”.

**Criterios de aceptación**
- [ ] Los eventos de error están activados por defecto en ambos canales.
- [ ] La campana de la cabecera (HU-01) respeta estas preferencias.

**Componente existente:** nuevo `settings/NotificationSettings.tsx`.

---

<a id="hu-31"></a>
#### HU-31 · Configuración: conexiones y credenciales
- **Pantalla:** `/configuracion/conexiones` · **Prioridad:** P1
- **Historia:** Como usuario quiero ver en un solo lugar todas mis credenciales (conexiones de datos y clave del modelo de IA), su vencimiento y su estado, para mantenerlas al día sin buscar.

**Elementos de UI**
- Tarjeta “Fuentes de datos”: `Table` con “Conexión”, “Tipo de acceso” (“Autorización de Meta”, “Usuario y contraseña”, “Archivo local”), “Estado” (badge), “Vence” (“15 ene 2027” o “No vence”), “Último uso”, acciones “Reconectar”, “Ver detalle” (→ HU-09), “Revocar”.
- Tarjeta “Modelo de IA del agente”: “Proveedor: Gemini”, “Modelo: gemini-…” (solo lectura), “Clave de API: Configurada ✓ / No configurada ✕” — nunca se muestra la clave; texto “La clave se configura en el servidor.” y botón “Probar agente” (envía una consulta mínima y muestra “El agente responde correctamente (1,2 s)” o el error).
- Tarjeta “Seguridad”: texto fijo “Las credenciales se cifran en el servidor y nunca se envían al navegador.”

**Comportamiento**
- “Revocar” → confirmación destructiva con impacto (como HU-09).
- Filas con vencimiento < 7 días resaltadas en coral y ordenadas primero.

**Estados:** vacío “No tienes conexiones. Ir a Conexiones”; error de prueba del agente en `Alert` con el mensaje en español.

**Criterios de aceptación**
- [ ] Ningún secreto se muestra ni se puede copiar.
- [ ] Se ve de un vistazo qué credencial vence primero.
- [ ] El estado del modelo de IA es visible (hoy solo se descubre al fallar el chat).

**Componente existente:** nuevo `settings/CredentialsSettings.tsx` (reutiliza `ConnectionStatusBadge` y `DisconnectDialog`).

---

<a id="hu-32"></a>
#### HU-32 · Configuración: apariencia y tema
- **Pantalla:** `/configuracion/apariencia` · **Prioridad:** P2
- **Historia:** Como usuario quiero elegir tema claro, oscuro o del sistema y la densidad de la interfaz.

**Elementos de UI**
- “Tema”: 3 tarjetas seleccionables con miniatura: “Claro”, “Oscuro”, “Según el sistema”.
- “Densidad”: “Cómoda” · “Compacta” (reduce alto de filas de tabla de 52 a 40 px y paddings de tarjetas).
- “Animaciones”: `Switch` “Reducir animaciones” (respeta `prefers-reduced-motion` por defecto).

**Comportamiento**
- El cambio de tema es inmediato, incluido el tema de ECharts (`oderbiz-light` ↔ `oderbiz-dark`).

**Criterios de aceptación**
- [ ] Se define el bloque de tokens oscuros (`.dark`) en `index.css` con contraste AA en textos y gráficos.
- [ ] Los gráficos cambian de tema sin recargar.

**Componente existente:** nuevo `settings/AppearanceSettings.tsx`; usa `charts/themes.ts` (`resolveChartTheme`).

---

### Épica G — Historial, plantillas, envíos y compartir

<a id="hu-33"></a>
#### HU-33 · Historial de exportaciones
- **Pantalla:** `/exportaciones/historial` · **Prioridad:** P1
- **Historia:** Como usuario quiero ver todas las exportaciones que hice o que se generaron automáticamente, volver a descargarlas o repetirlas con los mismos parámetros.

**Elementos de UI**
- H1 “Historial de exportaciones”, subtítulo “Los archivos se conservan 30 días.” (según HU-29).
- Barra de filtros: buscador “Buscar por nombre de archivo o plantilla…”, `Select` “Red” (Todas/Facebook Ads/Instagram/WhatsApp), `Select` “Origen” (“Exportador”, “Exportación rápida”, “Agente IA”, “Envío programado”), `Select` “Estado” (“Completada”, “En curso”, “Fallida”, “Caducada”), `DateRangePicker` “Fecha”.
- `Table`:
  - “Archivo” (ícono por formato: hoja verde para Excel, documento para CSV, PDF rojo; nombre de archivo truncado con tooltip),
  - “Red y cuenta” (logo + nombre),
  - “Periodo” (“17 oct – 16 nov 2026”),
  - “Campos” (“12 campos” con `Popover` que lista etiquetas en español + técnico),
  - “Origen” (badge),
  - “Fecha” (“16 nov 2026, 19:52”),
  - “Tamaño” (“18,8 kB”),
  - “Estado” (badge; “En curso” con barra de progreso pequeña),
  - Acciones: “Descargar” (icono), menú `⋯` (“Repetir con los mismos parámetros”, “Abrir en el exportador”, “Guardar como plantilla”, “Programar”, “Eliminar”).
- Selección múltiple con checkbox → barra de acciones masivas “Descargar (3)”, “Eliminar (3)”.
- Paginación de 25 por página.

**Comportamiento**
- “Repetir” lanza la misma exportación con el rango relativo actualizado (si era “Últimos 7 días”, toma los últimos 7 días de hoy) y muestra toast en curso.
- “Abrir en el exportador” abre `/exportar` con todo precargado (HU-11).
- Clic en una fila con estado “Fallida” abre `Sheet` con el error, parámetros y “Reintentar”.
- Archivos “Caducada”: “Descargar” deshabilitado con tooltip “El archivo expiró. Usa Repetir.”

**Estados**
- **Vacío:** `EmptyState` ícono `History`, “Todavía no tienes exportaciones”, “Cuando exportes datos, aparecerán aquí para volver a descargarlos.”, botón “Crear exportación”.
- **Vacío por filtros:** “No hay exportaciones con estos filtros.” + “Limpiar filtros”.
- **Cargando:** 6 filas skeleton.
- **Error:** `Alert` + “Reintentar”.

**Criterios de aceptación**
- [ ] Toda exportación de cualquier origen aparece aquí con estado correcto.
- [ ] “Repetir” y “Abrir en el exportador” reproducen exactamente red, cuenta, campos, parámetros y formato.
- [ ] Eliminar pide confirmación y ofrece “Deshacer” 5 s.

**Componente existente:** nuevo `export/ExportHistory.tsx` (hoy no se guarda nada).

---

<a id="hu-34"></a>
#### HU-34 · Galería de plantillas de reportes
- **Pantalla:** `/plantillas` · **Prioridad:** P1
- **Historia:** Como usuario quiero guardar y reutilizar combinaciones de campos y parámetros (“Reporte semanal CPL por país”) y partir de plantillas recomendadas, para exportar o programar en un clic.

**Elementos de UI**
- H1 “Plantillas de reportes”, acción principal “+ Nueva plantilla”.
- `Tabs`: “Mis plantillas” · “Recomendadas”.
- Filtros: buscador, `ToggleGroup` por red.
- **Tarjetas** (rejilla 3 columnas): logo de red, nombre (“Reporte semanal CPL por país”), descripción de 2 líneas, chips de resumen (“14 campos”, “Por campaña”, “País”, “Últimos 7 días”, “Excel”), “Usada 12 veces · Editada hace 3 días”, badge “Programada” si tiene envíos activos. Botones “Usar” (principal) y menú `⋯` (“Editar”, “Duplicar”, “Programar envío”, “Compartir con el equipo” P2, “Eliminar”).
- **Recomendadas** (solo lectura, botón “Usar” y “Duplicar para editar”), p. ej.:
  - “Rendimiento por campaña” (Facebook Ads)
  - “CPL por país y plataforma” (Facebook Ads)
  - “Audiencia por edad y género” (Facebook Ads)
  - “Rendimiento de creatividades y video” (Facebook Ads)
  - “Resumen mensual de Instagram” (Instagram)
  - “Publicaciones con más interacción” (Instagram)
  - “Conversaciones y costo por categoría” (WhatsApp)

**Comportamiento**
- “Usar” → `/exportar?plantilla=:id` (HU-11).
- “Eliminar” una plantilla con envíos programados avisa: “Esta plantilla tiene 2 envíos programados que se pausarán.”
- Hover en la tarjeta muestra `Popover` con la lista de campos (etiqueta + técnico).

**Estados**
- **Vacío (Mis plantillas):** `EmptyState` ícono `LayoutTemplate`, “Aún no tienes plantillas”, “Guarda una exportación como plantilla o empieza con una recomendada.”, botones “Ver recomendadas” y “Nueva plantilla”.
- **Cargando:** 6 tarjetas skeleton.
- **Error:** `Alert` + “Reintentar”.

**Criterios de aceptación**
- [ ] Una plantilla guarda red, origen, campos con su orden, nivel, desglose, granularidad, filtros, rango relativo y formato.
- [ ] “Usar” carga todo en el exportador en < 1 s.
- [ ] Las plantillas recomendadas solo usan campos que existen en `meta-api-endpoints.md`.

**Componente existente:** nuevo `templates/TemplatesGallery.tsx`, `templates/TemplateCard.tsx` (hoy el estado de `ExportDialog` se reinicia en cada apertura).

---

<a id="hu-35"></a>
#### HU-35 · Crear y editar una plantilla
- **Pantalla:** `/plantillas/nueva`, `/plantillas/:id` · **Prioridad:** P1
- **Historia:** Como usuario quiero crear o editar una plantilla con el mismo selector de campos del exportador, para no aprender otra pantalla.

**Elementos de UI**
- Reutiliza **íntegro** el layout del exportador (HU-12 a HU-16) con dos diferencias:
  - Arriba, tarjeta “Datos de la plantilla”: “Nombre” (obligatorio, máx. 80), “Descripción” (opcional), “Rango de fechas relativo” (`Select` de presets relativos; no se permite rango fijo salvo marcando “Usar fechas fijas”).
  - Barra inferior: “Cancelar”, “Vista previa”, “Guardar plantilla” (principal) y “Guardar y exportar ahora”.
- En edición: aviso “Los cambios afectan a 2 envíos programados que usan esta plantilla.”

**Estados**
- **Validación:** nombre vacío o duplicado → “Ya tienes una plantilla con ese nombre.”; sin campos → “Selecciona al menos un campo.”
- **Éxito:** toast “Plantilla guardada” y vuelve a la galería con la tarjeta resaltada.

**Criterios de aceptación**
- [ ] El editor de plantillas y el exportador comparten componentes (sin duplicar el selector).
- [ ] Salir con cambios sin guardar pide confirmación.

**Componente existente:** reutiliza `export/*` (HU-12 a HU-16); nuevo `templates/TemplateEditorPage.tsx`.

---

<a id="hu-36"></a>
#### HU-36 · Listado de envíos programados
- **Pantalla:** `/envios` (“Envíos programados”) · **Prioridad:** P1
- **Historia:** Como responsable de reportes quiero ver todos mis envíos automáticos, cuándo salen, a quién y si fallaron, y pausarlos o ejecutarlos ya.

**Elementos de UI**
- H1 “Envíos programados”, subtítulo “Reportes que se generan y envían solos.” Acción principal “+ Nuevo envío”.
- Filtros: buscador, `Select` “Estado” (“Activo”, “Pausado”, “Con errores”), `Select` “Red”.
- `Table`:
  - “Nombre” (“CPL semanal para gerencia”) + plantilla usada en gris,
  - “Red y cuenta”,
  - “Frecuencia” (“Cada lunes, 08:00 (UTC-5)”),
  - “Próximo envío” (“lun 23 nov 2026, 08:00”),
  - “Destinatarios” (avatares/chips “3 correos”, ícono de canal: correo, Slack, webhook),
  - “Formato” (Excel/CSV/PDF),
  - “Último envío” (“lun 16 nov, 08:00 · Enviado” o “Fallido” en rojo),
  - `Switch` “Activo”,
  - menú `⋯` (“Editar”, “Enviar ahora”, “Ver ejecuciones”, “Duplicar”, “Eliminar”).
- **Sheet “Ejecuciones”**: tabla con fecha, estado, destinatarios entregados, tamaño, enlace al archivo (en Historial), error si falló + “Reintentar”.
- Vista alternativa “Calendario” (`ToggleGroup` “Lista · Calendario”, P2): calendario mensual con los envíos de cada día.

**Comportamiento**
- `Switch` “Activo” pausa/reanuda al instante con toast (“Envío pausado” · “Deshacer”).
- “Enviar ahora” → confirmación “¿Enviar ahora a 3 destinatarios?” → toast en curso → éxito/error.
- Filas con último envío fallido muestran ícono de alerta y quedan arriba.

**Estados**
- **Vacío:** `EmptyState` ícono `CalendarClock`, “No tienes envíos programados”, “Programa un reporte para que llegue solo a tu correo o al de tu equipo.”, botón “Programar mi primer envío”.
- **Cargando / Error:** como HU-33.
- **Sin permisos:** si la conexión de la cuenta está desconectada, badge “Conexión pausada” y switch bloqueado con tooltip.

**Criterios de aceptación**
- [ ] Se ve el próximo envío en la zona horaria del usuario.
- [ ] Pausar, reanudar, enviar ahora y eliminar funcionan desde la tabla.
- [ ] Los fallos son visibles y reintentables.

**Componente existente:** nuevo `schedules/ScheduledExportsView.tsx`, `schedules/ScheduleRunsSheet.tsx`.

---

<a id="hu-37"></a>
#### HU-37 · Crear y editar un envío programado
- **Pantalla:** `/envios/nuevo`, `/envios/:id` (asistente de 4 pasos) · **Prioridad:** P1
- **Historia:** Como usuario quiero programar que un reporte se genere y se envíe automáticamente con la frecuencia, hora y destinatarios que elija, revisando antes cómo llegará.

**Flujo (`Stepper`: “Qué enviar · Cuándo · A quién · Revisar”)**
1. **Qué enviar:** `RadioGroup` “Usar una plantilla” (selector con búsqueda de HU-34) · “Configuración actual del exportador” (si se vino desde HU-17) · “Dashboard en PDF” (elige cuenta y pestañas). `Select` “Formato”: “Excel (.xlsx)”, “CSV”, “PDF”.
2. **Cuándo:** “Frecuencia”: “Diaria”, “Semanal” (días L–D), “Mensual” (día del mes o “último día”), “Personalizada”; “Hora”; “Zona horaria” (predeterminada del perfil); “Fecha de inicio”, “Fecha de fin (opcional)”. Panel “Próximos envíos” con las 3 próximas fechas. Nota: “El periodo del reporte se calcula en cada envío (p. ej. Últimos 7 días hasta el día anterior).”
3. **A quién:** `Tabs` de canal:
   - “Correo”: input de destinatarios con chips (valida formato), “Asunto” (con tokens `{plantilla}`, `{periodo}`), “Mensaje” (textarea), casilla “Adjuntar archivo” / “Enviar enlace de descarga”.
   - “Slack” (P2): `Select` canal (requiere conexión de Slack; si no hay, botón “Conectar Slack”).
   - “Webhook” (P2): URL + método + encabezado de autenticación (enmascarado).
4. **Revisar:** resumen en tarjeta (qué, cuándo, a quién), vista previa del correo (asunto, cuerpo, nombre de archivo), botón “Enviar prueba a mí” y “Guardar envío” (principal); casilla “Activar ahora” marcada.

**Comportamiento**
- “Enviar prueba a mí” genera y envía solo al correo del usuario; toast “Prueba enviada a tu correo.”
- En edición, el asistente abre directamente en “Revisar” con enlaces “Editar” por bloque.

**Estados**
- **Validación:** sin destinatarios, correo inválido, hora vacía, fin antes de inicio → mensajes en línea; “Siguiente” deshabilitado.
- **Error al guardar:** toast rojo con “Reintentar”; datos conservados.
- **Éxito:** vuelve al listado con la fila resaltada y toast “Envío programado. Primer envío: lun 23 nov, 08:00.”

**Criterios de aceptación**
- [ ] Se puede programar desde el exportador, una plantilla, el historial o el chat con datos precargados.
- [ ] Las próximas fechas mostradas coinciden con la zona horaria elegida.
- [ ] Siempre se puede enviar una prueba antes de activar.
- [ ] Ningún envío se crea sin revisar el resumen.

**Componente existente:** nuevo `schedules/ScheduleExportWizard.tsx`; reutiliza `SyncScheduleForm` (HU-08) para la parte de frecuencia y `ui/stepper`.

---

<a id="hu-38"></a>
#### HU-38 · Compartir un reporte
- **Pantalla:** modal “Compartir” desde Reportes, resultado del chat o Historial · **Prioridad:** P2
- **Historia:** Como usuario quiero compartir un enlace de solo lectura a un dashboard con sus filtros, con caducidad, para mostrarlo sin enviar archivos.

**Elementos de UI**
- `Dialog` “Compartir reporte”: resumen (“Cuenta Posgrados · Resumen · Últimos 30 días · Campaña: Leads_Posgrados_Q1”), `Select` “El enlace caduca en”: “24 horas”, “7 días”, “30 días”, “Nunca”; `Switch` “Permitir descargar datos”; botón “Crear enlace” → campo de solo lectura con la URL + “Copiar enlace”.
- Lista “Enlaces activos” con fecha de creación, caducidad, vistas y botón “Revocar”.
- Pestaña “Enviar por correo”: destinatarios + mensaje + formato adjunto.

**Criterios de aceptación**
- [ ] El enlace reproduce exactamente filtros, periodo y pestaña.
- [ ] Revocar invalida el enlace al instante y lo indica en la lista.
- [ ] La vista compartida muestra el badge “Solo lectura” y oculta navegación y acciones de edición.

**Componente existente:** nuevo `share/ShareDialog.tsx` y página pública `share/[token]`.

---

### Épica H — Transversales

<a id="hu-39"></a>
#### HU-39 · Estados globales, errores y notificaciones (toasts)
- **Pantalla:** toda la app · **Prioridad:** P0
- **Historia:** Como usuario quiero que la app siempre me diga qué está pasando —cargando, vacío, error o éxito— y qué puedo hacer, para no quedarme mirando una pantalla en blanco.

**Elementos de UI (componentes compartidos a crear antes que las pantallas)**
- `EmptyState` (ícono, título, texto, acción principal, acción secundaria) — §3.5.
- `ErrorState` (ícono `AlertTriangle`, título “Algo salió mal”, mensaje legible, botón “Reintentar”, colapsable “Detalle técnico”).
- `LoadingSkeleton` por tipo: `KpiSkeleton`, `ChartSkeleton` (altura fija), `TableSkeleton` (n filas), `CardGridSkeleton`.
- `Toaster` global (§3.7) con variantes éxito, error, info, en curso + acción.
- `ConfirmDialog` destructivo (§3.8).
- `PermissionGate`: envuelve vistas que dependen de un permiso; si falta, muestra `EmptyState` con candado, el permiso en lenguaje llano + técnico y “Revisar permisos”.
- Página 404 “No encontramos esta página” + “Ir al inicio”.
- Banner sin conexión a internet: “Sin conexión. Mostrando los últimos datos cargados.”

**Catálogo de mensajes (tono: claro, en segunda persona, sin culpa, con acción)**
| Situación | Mensaje |
|---|---|
| Petición fallida genérica | “No pudimos cargar esta información.” + “Reintentar” |
| Sin datos en el periodo | “No hay datos entre {desde} y {hasta}.” + “Cambiar periodo” |
| Límite de la API de Meta | “Meta limitó las solicitudes por un momento. Reintentaremos automáticamente a las {hora}.” |
| Acceso vencido | “El acceso a {red} venció. Reconecta para seguir viendo datos.” + “Reconectar” |
| Exportación lista | “Exportación lista: {archivo}” + “Descargar” |
| Exportación fallida | “No se pudo generar la exportación: {motivo}.” + “Reintentar” |
| Guardado | “Cambios guardados.” |
| Copiado | “{elemento} copiado.” |

**Criterios de aceptación**
- [ ] Ninguna vista queda en “Cargando…” indefinido: todo `fetch` tiene error con reintento y tiempo de espera (30 s).
- [ ] Todas las vistas listadas en este documento tienen definidos sus 4 estados (vacío, cargando, error, éxito).
- [ ] Ningún mensaje de error en inglés ni con trazas crudas visibles por defecto.
- [ ] Los toasts son anunciados por lectores de pantalla (`aria-live`).

**Componente existente:** usar `ui/alert.tsx`, `ui/skeleton.tsx`, `ui/dialog.tsx`; nuevos `feedback/EmptyState.tsx`, `feedback/ErrorState.tsx`, `feedback/Toaster.tsx`, `feedback/ConfirmDialog.tsx`, `feedback/PermissionGate.tsx`.

---

<a id="hu-40"></a>
#### HU-40 · Responsive y accesibilidad
- **Pantalla:** toda la app · **Prioridad:** P1
- **Historia:** Como usuario que revisa reportes en el celular o con teclado/lector de pantalla quiero que todo sea usable y legible, para trabajar desde cualquier dispositivo.

**Reglas**
- **Puntos de corte:** 375 (móvil), 640, 768 (tableta), 1024 (barra lateral visible), 1280, 1440.
- **Móvil:** barra lateral en `Sheet`; tablas anchas con desplazamiento horizontal y primera columna fija, o convertidas en tarjetas apiladas (Historial, Envíos); modales a pantalla completa; barra inferior del exportador conserva solo “Formato” y “Exportar”; KPIs en 2 columnas.
- **Áreas táctiles** mínimas de 44×44 px.
- **Contraste** AA: texto normal ≥ 4,5:1, incluido el blanco sobre `--primary` y el texto sobre colores de gráfico (usar `contrastingForeground` de `lib/dashboardColors.ts`).
- **Teclado:** orden de foco lógico, foco visible con anillo `--ring`, Esc cierra modales/menús, atajos “/” para buscar en el selector de campos, Ctrl/Cmd+K para el selector de cuenta.
- **Lectores de pantalla:** cada gráfico con `aria-label` descriptivo (“Gráfico de barras: CPL por país, 8 países, máximo Perú $21,40”) y alternativa “Ver como tabla”; casillas del selector con `aria-describedby` apuntando a la descripción y al nombre técnico.
- **Movimiento:** respetar `prefers-reduced-motion`.
- **Texto:** ningún texto cortado sin tooltip; nada de MAYÚSCULAS en negrita para etiquetas largas.

**Criterios de aceptación**
- [ ] Todas las pantallas revisadas en 375, 768, 1280 y 1440 px sin desbordes ni textos superpuestos.
- [ ] Recorrido completo (conectar → exportar → descargar) posible solo con teclado.
- [ ] Auditoría automática de accesibilidad (axe/Lighthouse) ≥ 90 en Inicio, Conexiones, Reportes, Exportar y Agente.

**Componente existente:** afecta a todos; especialmente `RecordsTable.tsx`, `FilterBar.tsx`, `EChartFrame.tsx`, `ExportDialog.tsx`.

---

## 5. Trazabilidad con la auditoría

| Carencia de la auditoría (`informe-auditoria-bi-agent.md`) | Historias que la cubren visualmente |
|---|---|
| #1–#5 Conexión real, formulario y credenciales, probar conexión, cuentas derivadas, salud y sync | HU-02, HU-03, HU-04, HU-05, HU-06, HU-07, HU-08, HU-09 |
| #6 Cifras infladas con desglose | HU-13 (compatibilidad), HU-15 (nota y validación), HU-16 (fila de totales), HU-17 (criterio) |
| #7 PDF | HU-18, HU-22, HU-37 |
| #8 Exportar en todas las vistas e Instagram | HU-12, HU-18, HU-23 |
| #9 Exportar resultado del agente | HU-26 |
| #10–#11 Explorador de esquema y catálogo BI | HU-07, HU-09 (pestaña Esquema) |
| #12–#13 Programación y historial de sync | HU-08, HU-09 |
| #14 Indicador de fuente y frescura | HU-10 |
| #15 Permisos de Meta visibles | HU-04, HU-09, HU-39 (`PermissionGate`) |
| #16 Envíos programados | HU-36, HU-37 |
| #17 Historial de exportaciones | HU-33 |
| #18 Plantillas | HU-34, HU-35 |
| #19 Compartir | HU-38 |
| #20 Exportaciones asíncronas con progreso | HU-17 |
| #21 Validaciones y vista previa | HU-15, HU-16 |
| #22–#25 Catálogo de conectores, REST, accesibilidad, desconectar | HU-03, HU-09, HU-40 |
| #26–#27 Encabezados en español, CSV para Excel | HU-16, HU-17, HU-29 |
| #28 Nivel cuenta y presets de fecha | HU-15 |
| #29 Fechas en hora local | HU-15, HU-28 |
| #30 Imagen/PDF por gráfico | HU-22 |

Los puntos puramente técnicos (47 errores de tipos de `astro check`, tests faltantes de exportación y conectores, vulnerabilidad de `xlsx`, catálogo que expone `column`/`agg`) no tienen pantalla propia y se detallan en `audit-frontend.md`.

## 6. Definición de “terminado” para cada pantalla
- [ ] Coincide con esta especificación en textos (español), estados y comportamiento.
- [ ] Usa solo tokens de `index.css` y componentes de `src/components/ui` (o nuevos con el mismo estilo).
- [ ] Tiene sus 4 estados (vacío, cargando, error, éxito) y, si aplica, “sin permisos”.
- [ ] Probada en 375, 768, 1280 y 1440 px y con teclado.
- [ ] Números y fechas con formato es-EC y zona horaria del usuario.
- [ ] Sin textos técnicos visibles salvo el nombre de API como referencia secundaria.
