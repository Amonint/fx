# Meta Ads (Marketing API v27.0)

Fecha de referencia: 2026-11-22. Fuente de verdad: `meta-api-endpoints.md` (catálogo completo) y `docs/meta-ads-insights-catalog.md` (selector de exportación). Este archivo no duplica esos catálogos; solo fija el alcance del mock.

## Qué es "Meta Ads" en la app

Agrupador de Marketing API: un `ad_account` cuyos Insights cubren varias ubicaciones (`publisher_platform`: facebook, instagram, messenger, audience_network). Por eso la ruta `#/reportes/meta` conserva el nombre "Meta Ads". "Facebook Ads" e "Instagram Ads" son filtros del mismo contrato (`filtering` o `breakdowns=publisher_platform`), no jerarquías propias. No hay ruta separada de Facebook Ads: no existe dashboard que la justifique.

Fuera de este contrato (otros contratos): Instagram orgánico → `instagram.md`; Insights de Página de Facebook y WhatsApp → sin mock todavía.

## Endpoints mock (`/api/graph/v27.0/...`, `src/lib/graph/router.mjs`)

| Endpoint | Método | Notas |
|---|---|---|
| `/act_{id}` , `/{campaign\|adset\|ad\|creative\|audience id}` | GET | nodo, `fields` validados contra catálogo |
| `/act_{id}/campaigns\|adsets\|ads\|adcreatives\|customaudiences` | GET | cursor `after`, `limit` 1–5000, `effective_status` |
| `/{campaign\|adset}/{adsets\|ads}`, `/{ad}/adcreatives` | GET | |
| `/{act\|campaign\|adset\|ad}/insights` | GET | `level`, `fields`, `breakdowns`, `time_range`, `date_preset`, `time_increment`, `summary`, `filtering`, `limit` |
| `/{act\|campaign\|adset\|ad}/insights` | POST | crea job async → `{report_run_id}` |
| `/{report_run_id}` , `/{report_run_id}/insights` | GET | `Job Running` → `Job Completed` |

Headers `x-fb-ads-insights-throttle` y `x-ad-account-usage`; errores 100, 803, 3018, 4 (429).

## Jerarquía

`ad_account → campaign → adset → ad → adcreative` (creative colgada de `ads.creative.id`); `custom_audiences` cuelga de la cuenta. Insights a nivel `account|campaign|adset|ad`.

## Campos no oficiales (prefijo `x_`) — marcados `derived`/interno

| Campo | Dónde | Origen | Uso |
|---|---|---|---|
| `x_target_cpl` | `campaigns` | interno del mock (objetivo de CPL del equipo, no existe en Meta) | `metaAdsViewModel.ts`: CPL objetivo y alerta |
| `x_inefficient` | `ads`, `ad_creatives` | interno del mock para sembrar anuncios ineficientes | solo generación de datos |

Ninguno aparece en `insights`. Métricas calculadas por la app (`derived`): `leads` (suma de `actions` lead), `cpl`, `targetCpl` ponderado, `alert`, `conversionRate`, `frequency` de series, `cpc` de series.

## Pendiente conocido

Las tablas planas `meta_*` (usadas por el agente BI y la exportación) duplican datos del mock Graph. `meta_geo_breakdown.city` no es un breakdown válido de Ads Insights y `meta_audience_breakdown.leads` se prorratea. Ver `meta-api-endpoints.md` §10.
