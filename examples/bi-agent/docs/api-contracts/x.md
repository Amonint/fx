# Contrato X Ads API (mock `src/lib/mock/x-ads.mjs`)

- API: X Ads API, base `https://ads-api.x.com`, version **12** en la ruta (`/12/...`). La pagina de versionado oficial lista 12.0 (introducida 2022-10-27) y 11.0, ambas sin fecha de deprecacion (TBD).
- Fecha de consulta: **2026-11-22**.
- Fuentes oficiales leidas: `docs.x.com/x-ads-api/` (analytics, campaign-management/reference, fundamentals: pagination, rate-limiting, error-codes-and-responses, making-authenticated-requests, versioning, hierarchy-and-terminology). `developer.x.com/en/docs/x-ads-api/...` respondio HTTP 402 a la herramienta de lectura, por lo que el contenido se leyo en `docs.x.com`, que es donde la busqueda web enlaza la documentacion vigente.
- Convencion de origen: `api` = devuelto por la API oficial; `derived` = calculado por la app (nunca devuelto por la API); `mock` = valor sintetico del mock (la estructura es oficial, los numeros no).

## Jerarquia (oficial)

```
account (account_id, base36)
 |- funding_instruments
 `- campaigns -> line_items -> promoted_tweets (-> tweet_id)
```

No existe `adset` ni `ad`. Limites oficiales: 200 campaigns activas por cuenta, 100 line items por campaign, 4000 line items activos por cuenta. Los ids de entidad son cadenas (base36); `tweet_id` es una cadena numerica.

## Autenticacion y generalidades

- OAuth 1.0a (firma HMAC-SHA1) en la cabecera `Authorization`, solo HTTPS. El mock no autentica.
- Respuesta JSON UTF-8. Las listas devuelven `{ request, next_cursor, data }` (y `total_count` si se pidio).
- Importes en micros de la moneda local (`*_local_micro`).

## Endpoints cubiertos

| Metodo y ruta | Auth | Respuesta | Paginacion |
|---|---|---|---|
| `GET accounts` | OAuth 1.0a | `data[]` cuentas | `count`, `cursor`, `with_total_count` |
| `GET accounts/:account_id` | OAuth 1.0a | `data` cuenta (+`industry_type`) | no |
| `GET accounts/:account_id/campaigns` | OAuth 1.0a | `data[]` campaigns | cursor |
| `GET accounts/:account_id/line_items` | OAuth 1.0a | `data[]` line items | cursor |
| `GET accounts/:account_id/promoted_tweets` | OAuth 1.0a | `data[]` promoted tweets | cursor |
| `GET accounts/:account_id/funding_instruments` | OAuth 1.0a | `data[]` funding instruments | cursor |
| `GET stats/accounts/:account_id` | OAuth 1.0a | `data_type:"stats"`, `time_series_length`, `data[]`, `request` | no (se pagina por ventana temporal) |
| `POST stats/jobs/accounts/:account_id` | OAuth 1.0a | `data` = job (`status:"PROCESSING"`) | no |
| `GET stats/jobs/accounts/:account_id` | OAuth 1.0a | `data[]` jobs + `next_cursor` | `job_ids` (hasta 200) |
| descarga de `url` del job | n/d | fichero gzip, mismo esquema que el sincrono | no |

Parametros de listado (oficiales): `count` (1 a 1000, por defecto 200), `cursor`, `with_total_count` (exclusivo con `cursor`, limite de tasa mas bajo), `with_deleted` (por defecto false), `sort_by`, `q` (prefijo sobre `name`, en accounts, campaigns y line_items), y filtros `account_ids`, `campaign_ids`, `funding_instrument_ids`, `line_item_ids`, `promoted_tweet_ids` (hasta 200 ids). `with_draft` existe en campaigns y line_items.

### Paginacion

`next_cursor` es una cadena opaca; se pasa como `cursor` para la pagina siguiente. Es `null` cuando se devuelven menos de `count` entidades. Los endpoints de stats no usan cursor.

## Analytics

### Parametros (sincrono y asincrono)

| Parametro | Valores / regla |
|---|---|
| `entity` | `ACCOUNT`, `CAMPAIGN`, `FUNDING_INSTRUMENT`, `LINE_ITEM`, `PROMOTED_ACCOUNT`, `PROMOTED_TWEET` |
| `entity_ids` | hasta 20 ids separados por coma |
| `granularity` | `HOUR`, `DAY`, `TOTAL` |
| `placement` | `ALL_ON_TWITTER`, `SPOTLIGHT`, `TREND`; un solo valor por peticion |
| `metric_groups` | `ENGAGEMENT`, `BILLING`, `VIDEO`, `WEB_CONVERSION`, `MOBILE_CONVERSION`, `LIFE_TIME_VALUE_MOBILE_CONVERSION`; `MOBILE_CONVERSION` se pide por separado |
| `start_time`, `end_time` | ISO 8601 en horas completas; `end_time` exclusivo |
| `segmentation_type` | solo asincrono; una sola dimension (sin multi-segmentacion) |
| `country` | obligatorio con `METROS` y `REGIONS` |

Reglas de ventana: `TOTAL` y `HOUR` aceptan cualquier rango dentro del limite; `DAY` exige inicio y fin a medianoche en la zona horaria de la cuenta.

| Modo | Ventana maxima |
|---|---|
| Sincrono | 7 dias, sin segmentacion |
| Asincrono sin segmentar | 90 dias |
| Asincrono segmentado | 45 dias (recomendado: ventanas de 30 dias para backfills) |

### Segmentaciones habilitadas (septiembre de 2026)

`AGE`, `GENDER`, `METROS` (requiere `country`, devuelve codigos numericos como cadena), `REGIONS` (requiere `country`), `PLATFORMS`, `CONVERSION_TAGS` (solo con `WEB_CONVERSION`). Los valores segmentados no suman necesariamente el 100 % del no segmentado.

### Combinaciones validas entidad x grupo

| Entidad | ENGAGEMENT | BILLING | VIDEO | WEB_CONVERSION | MOBILE_CONVERSION | LIFE_TIME_VALUE_MOBILE_CONVERSION |
|---|---|---|---|---|---|---|
| `ACCOUNT` | subconjunto | no | no | no | no | no |
| `FUNDING_INSTRUMENT` | subconjunto | si | no | no | no | no |
| `CAMPAIGN`, `LINE_ITEM`, `PROMOTED_TWEET` | si | si | si | si | si | si |

Subconjunto de ENGAGEMENT para `ACCOUNT` y `FUNDING_INSTRUMENT`: `engagements`, `impressions`, `retweets`, `replies`, `likes`, `follows`.

### Metricas por grupo (oficiales)

- ENGAGEMENT: `engagements`, `impressions`, `retweets`, `replies`, `likes`, `follows`, `card_engagements`, `clicks`, `app_clicks`, `url_clicks`, `qualified_impressions`, `carousel_swipes`.
- BILLING: `billed_engagements`, `billed_charge_local_micro` (gasto en micros).
- VIDEO: `video_total_views`, `video_views_25`, `video_views_50`, `video_views_75`, `video_views_100`, `video_cta_clicks`, `video_content_starts`, `video_3s100pct_views`, `video_6s_views`, `video_15s_views`.
- WEB_CONVERSION (cada metrica es un objeto JSON): `conversion_purchases`, `conversion_sign_ups`, `conversion_site_visits`, `conversion_downloads`, `conversion_custom`, `conversion_add_to_carts`, `conversion_checkouts_initiated`, `conversion_content_views`, `conversion_payment_info_additions`, `conversion_add_to_wishlists`, `conversion_searches`, `conversion_landing_page_views`, `conversion_subscriptions`. Segmentacion: `PLATFORMS` en todas; `CONVERSION_TAGS` ademas en las ultimas ocho.
- MOBILE_CONVERSION y LIFE_TIME_VALUE_MOBILE_CONVERSION: solo cuentas MACT; lista completa en la documentacion oficial (no se replica en el mock).

Cada metrica es un array con un valor por cubo temporal; `null` equivale a 0 en la UI.

### Respuesta sincrona

`GET stats/accounts/:id` devuelve `data_type: "stats"`, `time_series_length`, `data[]` con `id` e `id_data[]` (`segment`, `metrics`) y `request.params`. `segment` es `null` sin segmentacion.

### Flujo asincrono

1. `POST stats/jobs/accounts/:id` con los parametros anteriores. Devuelve un job con `status: "PROCESSING"`, `url: null`, `expires_at: null`; el id esta en `id` e `id_str`.
2. `GET stats/jobs/accounts/:id?job_ids=...` (hasta 200 ids; sin `job_ids` lista los jobs de la cuenta) hasta `status: "SUCCESS"`.
3. Con `SUCCESS`, `url` apunta a un fichero **gzip** y `expires_at` se rellena. En la documentacion el campo se llama `url` (no `data_url`).
4. El fichero descomprimido tiene el mismo esquema JSON que la respuesta sincrona.

Campos del job: `start_time`, `end_time`, `segmentation_type`, `url`, `id`, `id_str`, `entity_ids`, `country`, `placement`, `expires_at`, `account_id`, `status`, `granularity`, `entity`, `created_at`, `updated_at`, `platform`, `metric_groups`. Limite de cuenta: 100 jobs concurrentes.

En el mock: el primer `GET` que incluye el job devuelve `PROCESSING` y el segundo `SUCCESS` (regla del mock, no de la API); la `url` es `https://mock.x-ads.invalid/download/<id>.json.gz`, resoluble con `handleX`.

## Limites de tasa y cabeceras

Cabeceras de usuario: `x-rate-limit-limit`, `x-rate-limit-remaining`, `x-rate-limit-reset`. Cabeceras de cuenta (solo GET): `x-account-rate-limit-limit`, `-remaining`, `-reset`; si se devuelven, tienen prioridad.

| Categoria | Limite oficial |
|---|---|
| Analytics sincronos | 250 por 15 min (usuario) |
| Lecturas de entidades principales (campaigns, line items) | 10 000 por 15 min (cuenta) |
| Otras lecturas con `:account_id` | 2 000 por 15 min |
| Lecturas globales (GET sin `:account_id`, p. ej. `accounts`) | 5 por 15 min |
| Escrituras | 450 por minuto |
| `accounts` con `with_total_count` | 200 por 15 min |
| Analytics asincronos | 100 jobs concurrentes por cuenta |

Con HTTP 429, reintentar solo tras `x-rate-limit-reset`; con HTTP 503, tras `retry-after`.

## Errores

Cuerpo: `{ "errors": [{ "code", "message", "parameter"?, "details"?, "value"? }], "request": { "params": {...} } }`; `code` es una constante en mayusculas. Codigos oficiales usados por el mock:

| HTTP | code | Uso en el mock |
|---|---|---|
| 400 | `INVALID_PARAMETER` | valor fuera de enum, `count` fuera de 1 a 1000, cursor invalido, horas no completas |
| 400 | `MISSING_PARAMETER` | falta un parametro obligatorio, o `country` con `METROS`/`REGIONS` |
| 400 | `EXCLUSIVE_PARAMETERS` | `with_total_count` junto con `cursor` |
| 400 | `INVALID_TIME_WINDOW` | ventana mayor que 7, 45 o 90 dias |
| 403 | `ACCOUNT_NOT_FOUND` | cuenta inexistente |
| 404 | `CAMPAIGN_NOT_FOUND`, `LINE_ITEM_NOT_FOUND`, `PROMOTED_TWEET_NOT_FOUND`, `FUNDING_INSTRUMENT_NOT_FOUND`, `NOT_FOUND`, `ROUTE_NOT_FOUND` | entidad, descarga o ruta inexistente |
| 405 | `METHOD_NOT_ALLOWED` | metodo no permitido |
| 429 | `TOO_MANY_REQUESTS` | cuota agotada |

La lista oficial incluye ademas, por ejemplo, 401 `UNAUTHORIZED_ACCESS`, 500 `INTERNAL_ERROR` y 503 `SERVICE_UNAVAILABLE`, que el mock no genera.

## Incertidumbres (no confirmadas en la documentacion; excluidas o marcadas como mock)

1. Forma del objeto `segment` en `id_data` con segmentacion (`segment_name`, `segment_value`, etc.): ningun ejemplo oficial la muestra. El mock valida `segmentation_type` pero el fichero del job segmentado trae `data: []`.
2. Forma de los objetos de WEB_CONVERSION, MOBILE_CONVERSION y LIFE_TIME_VALUE_MOBILE_CONVERSION: no se generan; se responde 400 `INVALID_PARAMETER`.
3. Valores validos de `status` del job: solo `PROCESSING` y `SUCCESS` aparecen en la documentacion; no se confirma `FAILED`, `QUEUED` ni `EXPIRED`. Tampoco se confirma el endpoint de cancelacion de jobs.
4. Politica de retencion de `expires_at` (el mock usa creacion + 7 dias) y codigo HTTP del `POST` de jobs (el mock usa 200).
5. Valores permitidos de `AGE`, `GENDER` y `PLATFORMS`, y el significado exacto de `platform` en el job.
6. Enums de `goal`, `bid_strategy`, `pay_by`, `entity_status` de line items y promoted tweets, `approval_status` y `effective_status` de campaign: el mock solo usa valores vistos en ejemplos (`ENGAGEMENT`, `MAX`, `ENGAGEMENT`, `ACTIVE`/`PAUSED`, `ACCEPTED`, `RUNNING`/`UNKNOWN`).
7. Restricciones de `placement` por entidad o grupo de metricas: no especificadas.
8. Cual categoria de limite aplica a `funding_instruments` y `promoted_tweets` (el mock usa "otras lecturas", 2 000) y si el endpoint `GET stats/jobs` tiene limite propio (el mock no lo aplica).
9. Si un GET de cuenta devuelve las cabeceras de usuario y de cuenta a la vez (el mock emite ambas con los mismos valores).
10. Formato de `next_cursor` (opaco) y comportamiento exacto cuando la ultima pagina tiene exactamente `count` elementos (el mock sigue la regla oficial: `null` si se devuelven menos de `count`).
11. `sort_by` y `with_draft` se aceptan pero se ignoran; `PROMOTED_ACCOUNT` no se genera.
12. Nulabilidad: la documentacion no ofrece esquemas formales; los tipos y los `null` se infieren de los ejemplos oficiales.

## Tabla de campos

Origen `api` salvo indicacion. `?` = nulable (null en ejemplos oficiales o documentado como nulable). Todos los ids son string.

### accounts (`GET accounts`, `GET accounts/:id`)

| Campo | Endpoint | Tipo | Nulable | Origen |
|---|---|---|---|---|
| `id`, `name`, `timezone`, `approval_status` | accounts | string | no | api |
| `business_name`, `business_id` | accounts | string | si | api |
| `timezone_switch_at`, `created_at`, `updated_at` | accounts | string (fecha-hora) | no | api |
| `deleted` | accounts | boolean | no | api |
| `industry_type` | accounts/:id | string | no | api |

### campaigns

| Campo | Tipo | Nulable | Origen |
|---|---|---|---|
| `id`, `name`, `funding_instrument_id`, `currency` | string | no | api |
| `budget_optimization`, `effective_status`, `entity_status` | string | no | api |
| `reasons_not_servable` | array de string | no | api |
| `servable` | boolean | si (null en un ejemplo) | api |
| `purchase_order_number` | string | si | api |
| `daily_budget_amount_local_micro`, `total_budget_amount_local_micro` | long | si | api |
| `duration_in_days` | int | si | api |
| `standard_delivery` | boolean | si | api |
| `frequency_cap` | object | si | api |
| `created_at`, `updated_at` | string | no | api |
| `deleted` | boolean | no | api |

### line_items

| Campo | Tipo | Nulable | Origen |
|---|---|---|---|
| `id`, `name`, `advertiser_user_id`, `campaign_id`, `funding_instrument_id`, `currency` | string | no | api |
| `placements`, `categories` | array de string | no | api |
| `start_time`, `created_at`, `updated_at` | string | no | api |
| `end_time` | string | si | api |
| `bid_amount_local_micro` | long | no | api |
| `bid_strategy`, `pay_by`, `goal`, `objective`, `product_type`, `entity_status`, `creative_source` | string | no | api |
| `advertiser_domain`, `primary_web_event_tag`, `android_app_store_identifier`, `ios_app_store_identifier` | string | si | api |
| `target_cpa_local_micro`, `daily_budget_amount_local_micro`, `total_budget_amount_local_micro` | long | si | api |
| `duration_in_days` | int | si | api |
| `standard_delivery`, `automatic_tweet_promotion` | boolean | si | api |
| `frequency_cap` | object | si | api |
| `deleted` | boolean | no | api |

`objective`: `APP_ENGAGEMENTS`, `APP_INSTALLS`, `REACH`, `FOLLOWERS`, `ENGAGEMENTS`, `VIDEO_VIEWS`, `PREROLL_VIEWS`, `WEBSITE_CLICKS`. `product_type`: `MEDIA`, `PROMOTED_ACCOUNT`, `PROMOTED_TWEETS`.

### promoted_tweets

| Campo | Tipo | Nulable | Origen |
|---|---|---|---|
| `id`, `line_item_id`, `tweet_id` | string | no | api |
| `entity_status`, `approval_status` | string | no | api |
| `created_at`, `updated_at` | string | no | api |
| `deleted` | boolean | no | api |

### funding_instruments

| Campo | Tipo | Nulable | Origen |
|---|---|---|---|
| `id`, `account_id`, `description`, `currency`, `entity_status` | string | no | api |
| `type` | string (`AGENCY_CREDIT_LINE`, `CREDIT_CARD`, `CREDIT_LINE`, `INSERTION_ORDER`, `PARTNER_MANAGED`) | no | api |
| `start_time`, `created_at`, `updated_at` | string | no | api |
| `end_time` | string | si | api |
| `credit_limit_local_micro`, `credit_remaining_local_micro`, `funded_amount_local_micro` | long | si | api |
| `reasons_not_able_to_fund` | array de string | no | api |
| `io_header` | object | si | api |
| `able_to_fund`, `deleted` | boolean | no | api |

### Estadisticas (`stats/accounts/:id` y fichero del job)

| Campo | Endpoint | Tipo | Nulable | Origen |
|---|---|---|---|---|
| `data_type` (`"stats"`), `time_series_length` | stats | string, int | no | api |
| `data[].id` | stats | string | no | api |
| `data[].id_data[].segment` | stats | object | si (siempre null sin segmentar) | api |
| `data[].id_data[].metrics.<metrica>` | stats | array de number, un valor por cubo | metrica completa puede ser `null` | api (valores: mock) |
| `request.params` | stats | object | no | api |
| `ctr` = clicks / impressions | app | number | si (divisor 0 o nulo) | derived |
| `engagement_rate` = engagements / impressions | app | number | si | derived |
| `cpm_local_micro` = billed_charge_local_micro / impressions x 1000 | app | number | si | derived |
| `cost_per_billed_engagement_local_micro` | app | number | si | derived |

Los campos `derived` se calculan con `deriveXMetrics()` y no forman parte de ninguna respuesta de la API ni del mock.

### Jobs (`stats/jobs/accounts/:id`)

| Campo | Tipo | Nulable | Origen |
|---|---|---|---|
| `id`, `id_str`, `account_id`, `entity`, `granularity`, `placement`, `status` | string | no | api |
| `entity_ids`, `metric_groups` | array de string | no | api |
| `start_time`, `end_time`, `created_at`, `updated_at` | string | no | api |
| `url`, `expires_at` | string | si (null hasta `SUCCESS`) | api |
| `segmentation_type`, `country`, `platform` | string | si | api |
| `next_cursor` (nivel superior del GET) | string | si (siempre null en el mock) | api |
