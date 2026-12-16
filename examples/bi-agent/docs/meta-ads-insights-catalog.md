# Catálogo de datos exportables — Meta Ads Insights API

Investigado contra `GET /{ad_account|campaign|adset|ad}/insights` (Marketing API v27.0). Fuente: Context7 `/websites/developers_facebook_ads-commerce_marketing-api`.

Este documento es la base para el selector de exportación: cada fila es un **field** o **breakdown** real de la API, con nombre fácil + descripción, listo para mapear 1:1 a checkboxes en la UI.

## Cómo funciona una request real

```
GET /act_<AD_ACCOUNT_ID>/insights
  ?level=campaign              // account | campaign | adset | ad
  &fields=impressions,spend,actions,cost_per_action_type
  &breakdowns=age,gender        // opcional, cruza las métricas por dimensión
  &date_preset=last_30d         // o time_range={since,until}
  &time_increment=1             // 1 fila por día; "all_days" = todo el rango en una fila
  &export_format=csv            // xls | csv — Meta genera el reporte de forma async
```

Nuestro módulo replica esta forma (nivel, fields, breakdowns, rango de fechas) pero genera el CSV/XLSX nosotros mismos en vez de depender del `export_format` async de Meta (que requiere token real + polling).

## Nivel (`level`)

| Valor | Nombre fácil | Descripción |
|---|---|---|
| `account` | Cuenta completa | Todo lo invertido en la cuenta, sin desagregar |
| `campaign` | Por campaña | Una fila por campaña |
| `adset` | Por conjunto de anuncios | Una fila por adset |
| `ad` | Por anuncio | Una fila por anuncio individual |

## Rango de fechas (`date_preset` / `time_range`)

| Valor | Nombre fácil |
|---|---|
| `today` | Hoy |
| `yesterday` | Ayer |
| `last_7d` | Últimos 7 días |
| `last_14d` | Últimos 14 días |
| `last_30d` | Último mes |
| `last_90d` | Últimos 3 meses |
| `this_month` | Este mes |
| `last_month` | Mes pasado |
| `this_quarter` / `last_quarter` | Este/último trimestre |
| `this_year` / `last_year` | Este/último año |
| `maximum` | Todo el histórico disponible |
| rango personalizado | `time_range: {since, until}` — selector de fechas libre (ej. "hace 6 meses hasta hoy") |

`time_increment`: cada cuánto se corta el rango en filas — `1` (diario), `7`, `monthly`, o `all_days` (una sola fila con el total del periodo).

## Métricas (`fields`) — las que tiene nuestro mock hoy

| Field real | Nombre fácil | Descripción |
|---|---|---|
| `impressions` | Impresiones | Veces que se mostró el anuncio |
| `reach` | Alcance | Personas únicas que lo vieron |
| `frequency` | Frecuencia | Veces promedio que cada persona lo vio |
| `clicks` | Clics | Clics totales (todos los tipos) |
| `ctr` | CTR | Clics / Impresiones |
| `spend` | Inversión | Gasto en USD |
| `cpc` | CPC | Costo por clic |
| `cpm` | CPM | Costo por mil impresiones |
| `actions` (tipo `lead`) | Leads | Formularios/leads generados (desglose de `actions`) |
| `actions` (tipo `offsite_conversion`) | Conversiones | Conversiones atribuidas (desglose de `actions`) |
| `cost_per_action_type` | Costo por lead/conversión | Costo dividido por tipo de acción |
| `campaign_name` / `adset_name` / `ad_name` | Nombre de campaña/conjunto/anuncio | Identificador legible |
| `date_start` / `date_stop` | Fecha inicio / fin | Rango de la fila |

## Métricas reales de la API que NO están en nuestro mock (catalogadas, no implementadas)

| Field real | Nombre fácil | Nota |
|---|---|---|
| `unique_clicks` / `unique_impressions` | Clics/impresiones únicas | Requiere tracking de usuario único, no lo generamos |
| `cpp` | Costo por 1000 personas alcanzadas | Variante de CPM sobre `reach` |
| `*_roas` (ej. `website_purchase_roas`) | Retorno de inversión publicitaria | Requiere valor de conversión en nuestro mock, no existe |
| `video_*` (ej. `video_play_actions`) | Métricas de video | Solo aplica a creativos de video, fuera de alcance |

## Breakdowns (desagregación) — los que tiene nuestro mock hoy

| Breakdown real | Nombre fácil | Descripción |
|---|---|---|
| `age` | Edad | Rango de edad (ej. 25-34) |
| `gender` | Género | male / female / unknown |
| `country` | País | País del usuario alcanzado |
| (sin breakdown) | Sin desagregar | Una fila por nivel elegido, sin cruzar por dimensión |

## Breakdowns reales de la API no implementados

`region`, `dma`, `publisher_platform`, `platform_position`, `device_platform`, `impression_device`, `product_id`, `hourly_stats_aggregated_by_advertiser_time_zone`, entre ~60 más — catalogados en la doc de Meta, fuera de alcance porque nuestro mock no genera esas dimensiones.

## Targeting (no es una métrica, es configuración)

`AdSet.targeting` (age_min/age_max, genders, geo_locations, flexible_spec.interests) ya existe en `meta_adsets` — se puede ofrecer como exportación aparte ("configuración de audiencia por conjunto"), no se mezcla con el reporte de insights porque no varía por fecha.
