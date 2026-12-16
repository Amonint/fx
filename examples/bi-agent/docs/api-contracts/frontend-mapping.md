# Mapeo de frontend

## Rutas

Áreas y rutas viven en `src/lib/model.mjs`: `#/inicio`, `#/tablero`, `#/campanas`, `#/informes`, `#/asistente`, `#/datos/{fuentes,cruce,exportar}` y `#/configuracion`. `#/panel` redirige a Tablero, `#/ajustes` a Configuración, `#/envios` a Informes › Programados.

| Parámetro | Uso |
|---|---|
| `periodo` (más `since` y `until` si es `custom`) | Periodo común del selector superior. Se conserva al navegar. |
| `red` | `meta`, `google`, `tiktok`, `linkedin` o `x`; en Campañas, además `instagram`. Se conserva al navegar y `red=todas` lo quita. Tablero y Datos › Cruce muestran todas las redes y lo avisan en pantalla. |
| `pregunta` | Pregunta que otra pantalla deja escrita en el Asistente (`#/asistente?pregunta=...`). |

Filtro por red: `#/campanas?red=meta`, `#/campanas?red=google` (pauta de búsqueda y display; no es red social), `#/organico` (Instagram es orgánico, fuera de la pauta; se llega desde Datos › Fuentes), `#/campanas?red=tiktok`, `#/campanas?red=linkedin` y `#/campanas?red=x`.

## Pantallas y API

| Ruta | API consumida | Contenido |
|---|---|---|
| `#/inicio` | `/api/facts`, `/api/daily-report`, `/api/alerts` | Resumen del día, alertas (máx. 5) y acciones. |
| `#/tablero` | `/api/overview` | Cifras del periodo, KPI con meta y variación, embudo. |
| `#/informes` | `/api/daily-report` | Biblioteca; Programados absorbe los envíos. |
| `#/campanas` y `#/campanas/creatividades` | `/api/overview`; el panel de una campaña usa `/api/networks-compare` | Rendimiento y anuncios, con filtro de red. |
| `#/campanas/audiencia` | `/api/graph/v27.0` (Meta), `/api/network-dashboard` (LinkedIn), `/api/instagram-dashboard` | Audiencia por red. |
| `#/campanas/organico` | `/api/instagram-dashboard` | Instagram orgánico. |
| `#/admisiones` | `/api/crm` | CRM del periodo. |
| `#/asistente` | `POST /api/report` | Plan, aprobación y respuesta. |
| `#/datos/exportar` | `/api/export`, `/api/feeds` | CSV, XLSX y feeds de Power BI. |

Los tipos de `/api/overview` y `/api/sources` están en `src/lib/model.d.ts`.

## `POST /api/report`

```json
{ "prompt": "...", "period": { "periodo": "last_7d", "since": null, "until": null, "red": "meta" }, "conversationId": "..." }
```

El periodo y la red llegan en `period`, aparte de la pregunta. El servidor calcula las fechas y responde 400 si el periodo no es válido. Para ejecutar un plan se añaden `plan` y `decision` (`approve` o `reject`).

## Gasto y CRM en el asistente

`pauta_crm` es una vista con una fila por fecha y campaña: gasto, impresiones, clics, leads de plataforma, leads del CRM (`leads_crm`), contactados, inscritos y matrículas. Respeta los permisos por red y cuenta, y los dominios permitidos al agente.

`run_bi_query` rechaza las consultas que pueden repetir el gasto: uniones sobre tablas de gasto, dos tablas de gasto a la vez o gasto junto a `crm_leads`. Las excepciones son `meta_adsets` y la subconsulta `SELECT DISTINCT` de nombres e ids de anuncio.

El costo por matrícula del Panel solo usa campañas cruzadas con el CRM; la consulta verificada del catálogo aplica esa misma regla.

## Reportería por red

- **X:** el gasto de las campañas pausadas cuenta en `pauta_diaria` y en el reporte.
- **TikTok, LinkedIn y X:** los campos calculados llevan la marca «calculado».
- **Exportación:** el periodo se aplica solo a las tablas de Meta; para las demás redes y los envíos programados, la pantalla lo avisa.

## Decisiones de contrato

- "Meta Ads" agrupa Facebook, Instagram, Messenger y Audience Network. No hay ruta "Facebook Ads".
- Instagram es orgánico: no tiene campañas ni CPL.
- La audiencia de Instagram muestra "Seguidores por edad" porque la API no cruza dimensiones.
- Una cifra sin campo en la API se muestra como «—», nunca como 0.
- El dinero se muestra como `US$ 1.234,56`.
