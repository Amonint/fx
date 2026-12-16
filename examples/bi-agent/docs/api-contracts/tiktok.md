# Contrato TikTok API for Business (Marketing API) v1.3

- **API:** TikTok API for Business, Marketing API (anunciantes). Base: `https://business-api.tiktok.com/open_api/v1.3`.
- **Versión documentada:** v1.3 (todas las páginas de referencia consultadas declaran `version 1.3`).
- **Fecha de consulta:** 2026-11-22.
- **Mock que implementa este contrato:** `src/lib/mock/tiktok-ads.mjs` (tests: `test/mock-tiktok.test.mjs`).

## Fuentes (solo oficiales)

El portal `business-api.tiktok.com/portal/docs` se renderiza en el cliente, así que la consulta se hizo contra el servicio de contenido que alimenta ese mismo portal (`/gateway/api/doc/client/node/get/v2/?doc_id=<id>`), que devuelve el texto de cada página de la documentación. Páginas leídas (id de doc):

| Tema | doc_id |
|---|---|
| Run a synchronous report (`/report/integrated/get/`) | 1740302848100353 |
| Basic reports, dimensiones, métricas, filtros | 1738864915188737, 1751443956638721, 1751443967255553, 1751443975608321 |
| Report types, Overview (data level), Data latency, FAQs | 1738864835805186, 1751087777884161, 1738864894606337, 1738864850353154 |
| Async: create, check, download, cancel, guía | 1740302766489602, 1740302781443073, 1740302808815618, 1803615367145537, 1738864800380930 |
| Get campaigns / ad groups / ads | 1739315828649986, 1739314558673922, 1735735588640770 |
| Get ad account details | 1739593083610113 |
| Return codes, Rate limits, Enumeration, Authentication | 1737172488964097, 1740029171730433, 1737174886619138, 1738373164380162 |

Complementos: el repositorio oficial `github.com/tiktok/tiktok-business-api-sdk` (carpeta `yml_files/`, especificación OpenAPI de `report_integrated_get`, `report_task_*`, `advertiser_info`; SDK 1.0.1) para confirmar rutas, métodos, tipos y enumeraciones de petición. Una llamada GET sin credenciales a `/open_api/v1.3/report/integrated/get/` el 2026-11-22 devolvió `{"code": 40104, "message": "Access token is null, you should set it in http header with key Access-Token.", "request_id": "...", "data": {}}`; se usó solo para confirmar el envoltorio de error. No se usó ninguna credencial ni se llamó a datos reales.

## Convenciones generales

- **Envoltorio:** toda respuesta JSON es `{ "code": number, "message": string, "request_id": string, "data": object }`. `code: 0` = éxito (`20001` = éxito parcial). Los códigos de retorno mandan sobre el estado HTTP: un HTTP 200 con `code` de error es una llamada fallida. Un HTTP 404 aparece con método o ruta incorrectos.
- **Auth:** cabecera `Access-Token` (obligatoria). Sin credenciales en el mock; `requireToken` lo simula con valores ficticios.
- **Parámetros:** en GET, los arrays y objetos viajan como JSON en el query string (`dimensions=["campaign_id","stat_time_day"]`). La doc de `report/integrated/get` también muestra un GET con cuerpo JSON; el mock acepta ambas formas.
- **IDs:** `advertiser_id`, `campaign_id`, `adgroup_id`, `ad_id` son **string** en v1.3 (en v1.2 eran number).
- **Valores de métricas:** en reportes todas las métricas y dimensiones llegan como **string** (`"spend": "14.68"`). Las métricas sin dato o sin sentido se devuelven como `"-"`.
- **Paginación:** `page` (≥1, default 1) y `page_size` (1-1000, default 10) en query; respuesta con `data.page_info = { page, page_size, total_number, total_page }`. `advertiser/info` no pagina. El async no pagina.
- **Orden por defecto:** `campaign/get`, `adgroup/get`, `ad/get` devuelven en orden descendente de su ID. Los borrados no se devuelven por defecto.

## Jerarquía

`advertiser (advertiser_id)` > `campaign (campaign_id)` > `adgroup (adgroup_id)` > `ad (ad_id)`.

TikTok no tiene `adset`. El nivel intermedio es `adgroup` y el prefijo `act_` no existe. Niveles de reporte (`data_level`): `AUCTION_ADVERTISER`, `AUCTION_CAMPAIGN`, `AUCTION_ADGROUP`, `AUCTION_AD` (los `RESERVATION_*` están marcados deprecated en la doc). Existen Smart+ y `ad_id_v2` (nivel creativo/asset group de Upgraded Smart+) que el mock deja fuera.

## Endpoints

| Método y ruta | Auth | Parámetros clave | Respuesta (`data`) | Paginación |
|---|---|---|---|---|
| `GET /advertiser/info/` | `Access-Token` | `advertiser_ids` (string[], obligatorio), `fields` | `{ list: [advertiser] }` | no |
| `GET /campaign/get/` | idem | `advertiser_id` (obligatorio), `fields`, `filtering`, `page`, `page_size` | `{ list, page_info }` | sí |
| `GET /adgroup/get/` | idem | idem | `{ list, page_info }` | sí |
| `GET /ad/get/` | idem | idem | `{ list, page_info }` | sí |
| `GET /report/integrated/get/` | idem | ver "Reporte síncrono" | `{ page_info, list: [{dimensions, metrics}], total_metrics? }` | sí |
| `POST /report/task/create/` | idem | cuerpo JSON, ver "Flujo asíncrono" | `{ task_id }` | no |
| `GET /report/task/check/` | idem | `advertiser_id`, `task_id` (ambos obligatorios) | `{ status, message }` | no |
| `GET /report/task/download/` | idem | `advertiser_id`, `task_id` | flujo CSV, o `{ download_url, file_name, output_format }` | no |
| `POST /report/task/cancel/` | idem | `task_id` (obligatorio), `advertiser_id` | `{ status: "CANCELED" }` | no |

Filtros de objetos (`filtering` es un objeto, no una lista): campaign `campaign_ids` (≤100), `campaign_name` (difuso), `primary_status`, `secondary_status`, `objective_type`; adgroup `adgroup_ids`, `campaign_ids`, `adgroup_name`, `primary_status`, `secondary_status`, `objective_type`, `optimization_goal`; ad `ad_ids`, `adgroup_ids`, `campaign_ids`, `primary_status`, `secondary_status`, `objective_type`, `optimization_goal` (cada endpoint acepta más filtros en la doc; el mock solo implementa estos). Estados primarios: `STATUS_DELETE`, `STATUS_DELIVERY_OK`, `STATUS_DISABLE`, `STATUS_NOT_DELIVERY`, `STATUS_TIME_DONE`, `STATUS_RF_CLOSED`, `STATUS_FROZEN`, `STATUS_ALL`, `STATUS_NOT_DELETE`.

## Reporte síncrono `GET /report/integrated/get/`

Parámetros principales (todos documentados): `report_type` (obligatorio: `BASIC`, `AUDIENCE`, `PLAYABLE_MATERIAL`, `CATALOG`, `BC`, `TT_SHOP`), `service_type` (`AUCTION` por defecto), `advertiser_id` o `advertiser_ids` (string[], máx 5; si van ambos se ignora `advertiser_id`), `bc_id` (solo `BC`), `data_level` (obligatorio en `BASIC`/`AUDIENCE`/`CATALOG`), `dimensions` (obligatorio), `metrics` (por defecto `["spend","impressions"]`), `start_date`/`end_date` (`YYYY-MM-DD`, cerrado, zona horaria de la cuenta; obligatorios salvo `query_lifetime=true`), `query_lifetime`, `filtering` (lista de `{field_name, filter_type, filter_value}`), `order_field`, `order_type` (`ASC`/`DESC`, default `DESC`; sin `order_field` no hay orden documentado), `enable_total_metrics`, `multi_adv_report_in_utc_time`, `query_mode` (`REGULAR`/`CHUNK`, por deprecar), `page`, `page_size`.

### Dimensiones del reporte BASIC (campañas regulares)

- ID: `advertiser_id`, `campaign_id`, `adgroup_id`, `ad_id`, `ad_id_v2`.
- Tiempo: `stat_time_day` (`"2026-06-01 00:00:00"`), `stat_time_hour` (`"2026-06-01 10:00:00"`).
- Otras: `country_code`, `ad_type`, `custom_event_type`, `event_source_id`, `page_id`, `component_name`, `room_id`, `post_id`, `image_id`, `video_material_id`, `minis_id`, `search_terms`, `search_keyword`, `match_type`.

### Combinaciones válidas (documentadas)

- Solo **una** dimensión de ID y/o **una** de tiempo por petición: `["campaign_id"]`, `["stat_time_day"]`, `["campaign_id","stat_time_day"]`. Inválido: `["stat_time_hour","country_code"]`.
- `country_code` solo, o con una dimensión de ID, y opcionalmente `stat_time_day`. `stat_time_hour` no se combina con `country_code`.
- Con `advertiser_ids` (varios anunciantes) se permite `advertiser_id` más otra dimensión de ID.
- Con `stat_time_day` el rango no puede superar **30 días**; con `stat_time_hour`, **1 día**; sin dimensión de tiempo, **365 días**. El async no tiene límite de rango.
- Con `query_lifetime=true` se ignoran las fechas y `dimensions` no puede contener `stat_time_day`, `stat_time_hour` ni `country_code`.
- `enable_total_metrics` solo es válido con una dimensión de ID y/o `stat_time_day` (por ejemplo `["campaign_id","stat_time_day"]`); solo en reportes BASIC de subasta; añade `data.total_metrics`.
- Si el nivel de datos es `AUCTION_CAMPAIGN`/`AUCTION_ADGROUP`/`AUCTION_AD`, el filtro de estado de ese nivel (`campaign_status`/`adgroup_status`/`ad_status`) vale `STATUS_NOT_DELETE` por defecto; con `STATUS_ALL` se incluyen borrados. Cada nivel incluye todos los anuncios bajo sus entidades no borradas.
- Un filtro cuyo `field_name` no corresponde al `data_level` devuelve error: `Invalid value for filter field: xxxx is not supported`.
- Límite de 20.000 anuncios por reporte síncrono (cabecera de respuesta `X-Tt-Ads-Throttle` avisa del recorte).

### Métricas BASIC soportadas por el mock (nombres originales)

- Núcleo (`string`): `spend`, `impressions`, `clicks` (destino), `ctr`, `cpc`, `cpm`, `reach`, `cost_per_1000_reached`, `frequency`, `conversion`, `cost_per_conversion`, `conversion_rate_v2`.
- Atributo (válidas solo con dimensión de ID; nivel mínimo documentado): `advertiser_name`, `advertiser_id`, `currency` (todos los niveles con ID), `campaign_name`, `objective_type` (campaña y debajo), `campaign_id`, `adgroup_name` (adgroup y ad), `adgroup_id`, `ad_name`, `ad_id` (ad).
- Con `advertiser_ids`, la respuesta añade `currency`, `timezone` y `advertiser_id` a `metrics`.
- La doc define muchas más métricas (vídeo, social, app, web, TikTok Shop, SKAN). Quedan fuera del mock.

### Respuesta

```json
{
  "code": 0, "message": "OK", "request_id": "...",
  "data": {
    "page_info": { "page": 1, "page_size": 1000, "total_number": 2, "total_page": 1 },
    "list": [
      { "dimensions": { "ad_id": "...", "stat_time_day": "2025-12-03 00:00:00" },
        "metrics": { "ad_name": "...", "impressions": "1079", "spend": "14.68" } }
    ],
    "total_metrics": { "spend": "...", "impressions": "..." }
  }
}
```

`dimensions` devuelve las dimensiones pedidas; `metrics`, solo las métricas pedidas. `total_metrics` solo con `enable_total_metrics`; las métricas no agregables (por ejemplo `campaign_name`) valen `-`.

## Flujo asíncrono

1. `POST /report/task/create/` con cuerpo JSON: `report_type` y `dimensions` obligatorios; `advertiser_id` o `advertiser_ids`, `data_level`, `metrics`, `start_date`, `end_date`, `service_type`, `filtering`, `order_field`, `order_type`, `query_lifetime`, `output_format` (`CSV_STRING` default, `CSV_DOWNLOAD`, `XLSX_DOWNLOAD`), `file_name`, `enable_report_title_translation` (default `true`). Responde `{ task_id }`. Funcionalidad en allowlist según la doc.
2. `GET /report/task/check/?advertiser_id&task_id`: `data.status` en `QUEUING`, `PROCESSING`, `SUCCESS`, `FAILED`, `CANCELED`; `data.message` con el motivo si `FAILED`.
3. `GET /report/task/download/?advertiser_id&task_id`: con `CSV_STRING`, flujo de CSV; con `CSV_DOWNLOAD`/`XLSX_DOWNLOAD`, JSON con `download_url` (válida 1 hora), `file_name`, `output_format`.
4. `POST /report/task/cancel/` cancela una tarea en cola o procesando.

Reglas documentadas: sin paginación; sin límite de rango de fechas; filtros solo `campaign_ids`, `adgroup_ids`, `ad_ids` (≤20.000) y `country_code`; no hay reportes `PLAYABLE_MATERIAL` asíncronos; una tarea vive 30 días; los datos se refrescan cada varias horas y el del día en curso puede ser inexacto; `data_level` debe coincidir con la dimensión de ID.

## Errores y rate limits

| `code` | Significado | Uso en el mock |
|---|---|---|
| 0 | Éxito | sí |
| 40000 / 40002 | Parámetros inválidos / error de parámetro (el mensaje detalla la causa) | 40002 para todo parámetro inválido |
| 40001 | Sin permiso sobre el objeto | `advertiser_id` desconocido |
| 40007 | El objeto no existe | `task_id` desconocido |
| 40008 | Endpoint no implementado | ruta o método desconocido, con HTTP 404 |
| 40100 | Demasiadas peticiones (límite de la app) | opción `throttleAfter` |
| 40133 | Límite por anunciante | no |
| 40102 / 40104 / 40105 | Token caducado / vacío / inválido | opción `requireToken` |
| 50000 | Error de sistema | excepción interna |

Rate limits (nivel de app, por defecto "Basic"): QPS 10, QPM 600, QPD 864.000; Advanced 20/1.200/1.728.000; Premium 30/1.800/2.592.000; Ultimate 50/3.000/4.320.000. Al superar QPM hay que esperar 5 minutos; el QPD se reinicia a las 00:00 UTC. El async tiene límite propio en la tabla de endpoints (`/report/task/create/`: 2 QPS, 60 QPM, 4.500 QPD en todos los niveles) y la página de create añade 500 creaciones por hora por cuenta publicitaria.

## Qué hace el mock

Endpoints: los nueve de la tabla. Solo `report_type=BASIC`, `service_type=AUCTION`, `data_level` `AUCTION_ADVERTISER|CAMPAIGN|ADGROUP|AD`, dimensiones `advertiser_id|campaign_id|adgroup_id|ad_id|stat_time_day`, las métricas de "Métricas BASIC soportadas por el mock", y los filtros `campaign_ids`, `adgroup_ids`, `ad_ids`, `campaign_status`, `adgroup_status`, `ad_status`, `objective_type` (solo `IN`).

Datos: 1 advertiser, 3 campañas, 6 adgroups, 13 anuncios (uno borrado), 90 días terminando el 2026-06-30. Todos los valores son sintéticos y deterministas (semilla). El estado de las tareas asíncronas se avanza con cada `check` (`QUEUING`, `PROCESSING`, `SUCCESS`; configurable con `taskSteps`).

## Incertidumbres (no confirmado en la doc; dejado fuera o decidido por el mock)

1. **Formato numérico de `ctr`, `conversion_rate_v2` y similares:** la doc los describe como porcentaje y como `string`, pero no muestra un ejemplo. El mock usa porcentaje con 2 decimales (`"1.65"`).
2. **`reach` y derivadas:** en la API real es de usuarios únicos y no aditivo. El mock lo hace aditivo y calcula `frequency` y `cost_per_1000_reached` con él.
3. **Orden de un reporte sin `order_field`:** no está documentado. El mock ordena por ID descendente y fecha ascendente.
4. **`total_page` con cero resultados** y comportamiento de `page` fuera de rango: no documentados. El mock devuelve `list` vacío y `total_page = 0` si no hay filas.
5. **Atributo fuera de nivel o sin dimensión de ID:** la doc dice que las métricas de atributo exigen una dimensión de ID y que las métricas sin sentido valen `-`, pero no el error exacto. El mock responde `40002`.
6. **Dimensión de ID ausente con `data_level` de campaña/adgroup/ad:** la guía async exige que coincidan; la síncrona no lo dice. El mock lo permite (agrega) y solo rechaza una dimensión de ID de otro nivel.
7. **Formato de `create_time`/`modify_time` en campañas:** la doc de campañas no lo especifica (adgroups y ads usan `YYYY-MM-DD HH:MM:SS`). El mock usa ese formato en los tres. En `advertiser/info`, `create_time` es epoch en segundos (entero).
8. **Nulabilidad en objetos:** la doc solo muestra `null` para ciertos campos de `advertiser/info` (`address`, `contacter`, `email`, `cellphone_number`, `telephone_number`) y para `video_id` en Spark Ads. `schedule_end_time` no se documenta como nulo con `SCHEDULE_FROM_NOW`; el mock lo omite. El parámetro `exclude_field_types_in_response` no se implementa.
9. **Mapeo de estado primario a secundario** (por ejemplo `CAMPAIGN_STATUS_DISABLE` a `STATUS_DISABLE`) y `operation_status` de un anuncio borrado: inferidos. Los valores de `secondary_status` usados existen en la enumeración, pero no se confirmó su emparejamiento.
10. **Longitud de los IDs:** la doc solo garantiza 19 dígitos para IDs de etiquetas; el mock usa 19 dígitos para todos. Los IDs de vídeo e identidad son de relleno.
11. **Cabecera de CSV asíncrono:** la doc muestra títulos traducidos (`Campaign ID`, `Cost`, `Impression`, `Click`) pero no la tabla completa de traducciones. El mock usa nombres técnicos (equivale a `enable_report_title_translation=false`).
12. **`check` y `download_url`:** la doc de check solo lista `status` y `message`. El mock entrega la URL en `download`.
13. **Rate limit del reporte síncrono:** no tiene fila propia en la tabla de endpoints. Se asume el límite de nivel de app. La doc de create dice 1 QPS por app, mientras la tabla dice 2 QPS: no se reconcilia.
14. **Errores de `task_id` inexistente / descarga antes de `SUCCESS`:** el código exacto no está documentado. El mock usa `40007` y `40002`.
15. **Cuentas sin acceso:** el código para un `advertiser_id` no autorizado no está documentado. El mock usa `40001`.
16. **`enable_total_metrics` con dimensiones no válidas:** la doc dice "solo válido"; no queda claro si falla o se ignora. El mock lo ignora.
17. **Filtros de objetos desconocidos:** el mock devuelve `40002`; el mensaje de la doc solo está confirmado para reportes.
18. **Cancelación (`task/cancel`) y estados terminales:** la doc solo describe el éxito. El mock devuelve `40002` si la tarea ya terminó.
19. **Retraso de datos:** latencias por métrica (UV, `ad_type`, etc. hasta 16 horas; `billed_cost` hasta 11 horas) no se simulan.

## Tabla de campos

Origen: `api` = lo devuelve TikTok; `derived` = lo calcula la app (solo `deriveReportRow` en el mock). Nulabilidad: `no` = siempre presente con valor; `sí` = puede ser `null`; `condicional` = solo aparece si se cumple lo indicado.

### Envoltorio (todos los endpoints)

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
|---|---|---|---|---|
| `code` | todos | number | no | api |
| `message` | todos | string | no | api |
| `request_id` | todos | string | no | api |
| `data` | todos | object (`{}` en error) | no | api |
| `data.page_info.page` / `page_size` / `total_number` / `total_page` | campaign, adgroup, ad, report/integrated | number | no | api |

### `advertiser/info` (`data.list[]`)

| Campo | Tipo | Nulabilidad | Origen |
|---|---|---|---|
| `advertiser_id` | string | no | api |
| `name`, `company`, `description`, `license_no`, `license_url`, `rejection_reason` | string | no (puede ser `""`) | api |
| `status` (por ejemplo `STATUS_ENABLE`), `role` (`ROLE_ADVERTISER`), `advertiser_account_type` (`AUCTION`/`RESERVATION`) | string (enum) | no | api |
| `currency` (ISO 4217), `country`, `language`, `industry` | string | no | api |
| `timezone`, `display_timezone` | string | no | api |
| `balance` | number | no | api |
| `create_time` | number (epoch s) | no | api |
| `address`, `contacter`, `email`, `cellphone_number`, `telephone_number` | string | sí (`null`) | api |
| `owner_bc_id` | string | condicional (acceso admin al Business Center) | api (fuera del mock) |

### `campaign/get` (`data.list[]`)

| Campo | Tipo | Nulabilidad | Origen |
|---|---|---|---|
| `advertiser_id`, `campaign_id`, `campaign_name` | string | no | api |
| `create_time`, `modify_time` | string | no | api |
| `objective_type` (`TRAFFIC`, `VIDEO_VIEWS`, `REACH`, ...) | string (enum) | no | api |
| `campaign_type` (`REGULAR_CAMPAIGN`/`IOS14_CAMPAIGN`), `campaign_automation_type` (`MANUAL`/`SMART_PLUS`/`UPGRADED_SMART_PLUS`) | string (enum) | no | api |
| `is_smart_performance_campaign`, `is_search_campaign` | boolean | no | api |
| `budget_mode` (`BUDGET_MODE_DAY`, ...), `budget` | string, number | no | api |
| `operation_status` (`ENABLE`/`DISABLE`), `secondary_status` | string (enum) | no | api |

### `adgroup/get` (`data.list[]`)

| Campo | Tipo | Nulabilidad | Origen |
|---|---|---|---|
| `advertiser_id`, `campaign_id`, `campaign_name`, `adgroup_id`, `adgroup_name` | string | no | api |
| `create_time`, `modify_time` | string (`YYYY-MM-DD HH:MM:SS`) | no | api |
| `promotion_type`, `placement_type`, `optimization_goal`, `bid_type`, `billing_event`, `pacing` | string (enum) | no | api |
| `comment_disabled`, `is_hfss` | boolean | no | api |
| `audience_ids` | string[] | no | api |
| `budget_mode`, `budget` | string, number | no | api |
| `schedule_type`, `schedule_start_time` | string | no | api |
| `schedule_end_time` | string | condicional (`SCHEDULE_START_END`) | api |
| `operation_status` (`ENABLE`/`DISABLE`/`FROZEN`), `secondary_status` | string (enum) | no | api |

### `ad/get` (`data.list[]`)

| Campo | Tipo | Nulabilidad | Origen |
|---|---|---|---|
| `advertiser_id`, `campaign_id`, `campaign_name`, `adgroup_id`, `adgroup_name`, `ad_id`, `ad_name` | string | no | api |
| `create_time`, `modify_time` | string | no | api |
| `ad_format` (`SINGLE_VIDEO`, ...), `call_to_action`, `identity_type`, `operation_status`, `secondary_status` | string (enum) | no | api |
| `video_id` | string | sí (`null` en Spark Ads de publicaciones orgánicas) | api |
| `ad_text`, `landing_page_url`, `display_name`, `identity_id` | string | no | api |
| `is_aco`, `is_new_structure` | boolean | no | api |

### `report/integrated/get` (`data.list[]`)

| Campo | Tipo | Nulabilidad | Origen |
|---|---|---|---|
| `dimensions.advertiser_id` / `campaign_id` / `adgroup_id` / `ad_id` | string | condicional (si está en `dimensions`) | api |
| `dimensions.stat_time_day` | string `YYYY-MM-DD 00:00:00` | condicional | api |
| `metrics.spend`, `impressions`, `clicks`, `reach`, `conversion` | string (número) | no (`-` sin dato) | api |
| `metrics.ctr`, `cpc`, `cpm`, `frequency`, `cost_per_1000_reached`, `cost_per_conversion`, `conversion_rate_v2` | string (número) | no (`-` sin denominador) | api |
| `metrics.campaign_name`, `adgroup_name`, `ad_name`, `advertiser_name`, `objective_type`, `campaign_id`, `adgroup_id`, `ad_id` | string | condicional (si se pide y el nivel lo permite) | api |
| `metrics.currency`, `timezone`, `advertiser_id` | string | condicional (`advertiser_ids`; valen `0` sin dimensión de ID) | api |
| `total_metrics.*` | string | condicional (`enable_total_metrics`; atributos `-`) | api |
| `date` (ISO `YYYY-MM-DD`) | string | `null` sin `stat_time_day` | derived |
| métricas numéricas (`Number(...)`, `-` a `null`) | number | sí | derived |

### Asíncrono

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
|---|---|---|---|---|
| `data.task_id` | create | string | no | api |
| `data.status` | check, cancel | string (enum) | no | api |
| `data.message` | check | string | no (`""` si no falla) | api |
| `data.download_url`, `file_name`, `output_format` | download | string | condicional (`CSV_DOWNLOAD`/`XLSX_DOWNLOAD`) | api |
| cuerpo CSV | download | text/csv | condicional (`CSV_STRING`) | api |
