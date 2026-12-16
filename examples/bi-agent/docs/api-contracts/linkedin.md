# Contrato LinkedIn Marketing API (Advertising + Reporting)

Contrato oficial usado por el mock `src/lib/mock/linkedin-ads.mjs`. Solo recoge lo confirmado en la documentación oficial; lo no confirmado está en [Incertidumbres](#incertidumbres).

## Versión y fecha de consulta

| Dato | Valor |
| --- | --- |
| API | LinkedIn Marketing API, variante REST versionada |
| Base URL | `https://api.linkedin.com/rest/` |
| Última versión publicada | `202611` (November 2026) |
| Versiones documentadas (monikers `li-lms-*`) | `202601` a `202611` |
| Aviso de sunset | `202601` se retira el 2027-01-15 |
| Fecha de consulta | 2026-11-22 |
| Fuente | `learn.microsoft.com/en-us/linkedin/marketing/` vista `li-lms-2026-11` |

Páginas consultadas: `versioning`, `integrations/ads-reporting/ads-reporting`, `integrations/ads-reporting/ads-reporting-schema`, `integrations/ads/account-structure/create-and-manage-accounts`, `.../create-and-manage-campaign-groups`, `.../create-and-manage-campaigns`, `.../create-and-manage-creatives`, `error-responses`, `shared/api-guide/concepts/rate-limits`, `shared/api-guide/concepts/pagination`.

Nota: la página de campañas se leyó hasta el carácter 100000 de 104925 (faltan secciones finales, entre ellas el detalle de batch get).

## Cabeceras

| Cabecera | Obligatoria | Detalle |
| --- | --- | --- |
| `Authorization: Bearer {token}` | sí | OAuth2. Sin token: 401 `EMPTY_ACCESS_TOKEN`. |
| `Linkedin-Version: YYYYMM` | sí | No se aplica "la última" por defecto. Ausente: 400 `VERSION_MISSING`. Versión retirada: 426 `NONEXISTENT_VERSION`. |
| `X-Restli-Protocol-Version: 2.0.0` | sí en la práctica | "Required for most calls to /adAccounts"; los ejemplos oficiales la envían en todos los endpoints. |
| `X-RestLi-Method` | solo en operaciones batch/FINDER | `BATCH_CREATE`, `BATCH_PARTIAL_UPDATE`, `PARTIAL_UPDATE`, `FINDER`. |

Errores documentados de versión:

```json
{ "status": 400, "code": "VERSION_MISSING", "message": "A version must be present. Please specify a version by adding the Linkedin-Version header." }
{ "status": 426, "code": "NONEXISTENT_VERSION", "message": "Requested version yyyymmdd is not active" }
```

## Jerarquía

```
adAccount            urn:li:sponsoredAccount:{id}          id: long
  adCampaignGroup    urn:li:sponsoredCampaignGroup:{id}    id: long
    adCampaign       urn:li:sponsoredCampaign:{id}         id: long
      creative       urn:li:sponsoredCreative:{id}         id: URN (string)
```

Límites documentados: 5.000 campañas por cuenta, 15.000 creatives por cuenta, 2.000 campañas por campaign group no default, 1.000 campañas ACTIVE concurrentes, 15 creatives activos y 85 inactivos por campaña. No existe `adset` ni `ad` (conceptos de Meta).

## Endpoints

Todos con `Authorization`, `Linkedin-Version` y `X-Restli-Protocol-Version`. El mock solo implementa lectura (GET).

| Endpoint | Método | Scope | Paginación | Respuesta |
| --- | --- | --- | --- | --- |
| `/rest/adAccounts?q=search&search=(...)` | GET | `r_ads` / `rw_ads` | cursor: `pageSize` (máx 1.000), `pageToken`; `metadata.nextPageToken` | `{ elements, metadata }` |
| `/rest/adAccounts/{id}` | GET | idem | no | entidad |
| `/rest/adAccounts/{id}/adCampaignGroups?q=search&search=(...)` | GET | idem | cursor: `pageSize` (defecto 100, máx 1.000), `pageToken` | `{ elements, metadata }` |
| `/rest/adAccounts/{id}/adCampaignGroups?ids=List(a,b)` | GET (batch get) | idem | no | `{ results, errors, statuses }` |
| `/rest/adAccounts/{id}/adCampaignGroups/{gid}` | GET | idem | no | entidad |
| `/rest/adAccounts/{id}/adCampaigns?q=search&search=(...)` | GET | idem | cursor: `pageSize` (defecto 100, máx 1.000) | `{ elements, metadata }` |
| `/rest/adAccounts/{id}/adCampaigns/{cid}` | GET | idem | no | entidad |
| `/rest/adAccounts/{id}/creatives?q=criteria&...` | GET (`X-RestLi-Method: FINDER`) | idem | cursor: `pageSize` (defecto 100, máx 100) | `{ metadata, elements }` |
| `/rest/adAccounts/{id}/creatives/{urn codificado}` | GET | idem | no | entidad |
| `/rest/adAnalytics?q=analytics` | GET | `r_ads_reporting` | no soportada | `{ elements, paging }` |
| `/rest/adAnalytics?q=statistics` | GET | `r_ads_reporting` | no soportada | `{ elements, paging }` |
| `/rest/adAnalytics?q=attributedRevenueMetrics` | GET | `r_ads_reporting` | no soportada | no modelado en el mock |

Creación, actualización parcial (`POST` con `$set`), borrado y batch create/update existen en la API pero el mock no los modela.

### Paginación

- Cursor (finders de entidades desde 202401): `pageSize` y `pageToken`; la respuesta trae `metadata.nextPageToken`. Si se devuelven menos de `pageSize` elementos, el token es null.
- Índice (`start`/`count`): "non-search APIs" de `adCampaignGroups`. `count` máximo 1.000; por encima, 400 "Specified count is larger than 1000". Defecto compartido: `start=0`, `count=10`. Respuesta con `paging: { start, count, links }`.
- `adAnalytics`: "does not currently support pagination". Límite de 15.000 elementos por respuesta.

### Finders de entidades

| Recurso | Finder | Parámetros de búsqueda |
| --- | --- | --- |
| adAccounts | `q=search` | `search.status`, `reference`, `name`, `id`, `type` (listas `(campo:(values:List(...)))`), `test` (escalar), `sortOrder`. Sin criterios devuelve todas las cuentas accesibles. |
| adCampaignGroups | `q=search` | `id` (URN), `status`, `name`, `test`, `sortOrder`. Criterios obligatorios. |
| adCampaigns | `q=search` | `id`, `campaignGroup`, `associatedEntity`, `status`, `type`, `name`, `test`, `sortOrder`. Criterios obligatorios. |
| creatives | `q=criteria` | `campaigns`, `contentReferences`, `creatives`, `intendedStatuses`, `isTestAccount`, `leadgenCreativeCallToActionDestinations`, `sortOrder` (por id), `pageSize`, `pageToken`, `isTotalIncluded`. |

Formas equivalentes aceptadas en los ejemplos: `search=(status:(values:List(ACTIVE)))` y `search.status.values[0]=ACTIVE`.

## adAnalytics

### Parámetros

| Parámetro | `analytics` | `statistics` | Formato |
| --- | --- | --- | --- |
| `q` | sí | sí | `analytics` o `statistics` |
| `pivot` | sí (un valor) | no | enum, p. ej. `pivot=CREATIVE` o `pivot=(MEMBER_COUNTRY_V2)` |
| `pivots` | no | sí (hasta 3) | `pivots=List(A,B,C)` |
| `dateRange` | `start` obligatorio, `end` opcional | idem | `(start:(year:2024,month:1,day:1),end:(year:2024,month:9,day:30))`, inclusivo, UTC. `end` por defecto hoy. |
| `timeGranularity` | sí | sí | `ALL`, `DAILY`, `MONTHLY`, `YEARLY` |
| `accounts`, `campaigns`, `campaignGroups`, `shares`, `companies` | al menos una faceta | idem | `List(urn1,urn2)` |
| `campaignType` | no | no | `TEXT_AD`, `SPONSORED_UPDATES`, `SPONSORED_INMAILS`, `DYNAMIC`; requiere otra faceta |
| `objectiveType` | no | no (solo statistics) | `LEAD_GENERATION`, `CREATIVE_ENGAGEMENT`, `WEBSITE_TRAFFIC`, `VIDEO_VIEW`, `BRAND_AWARENESS`, `WEBSITE_CONVERSION`, `WEBSITE_VISIT`, `ENGAGEMENT`, `JOB_APPLICANT` |
| `sortBy.field` / `sortBy.order` | juntos | juntos | campos `COST_IN_LOCAL_CURRENCY`, `IMPRESSIONS`, `CLICKS`, `ONE_CLICK_LEADS`, `OPENS`, `SENDS`, `EXTERNAL_WEBSITE_CONVERSIONS`; orden `ASCENDING`/`DESCENDING` |
| `fields` | no (defecto `impressions`, `clicks`) | idem | lista separada por comas, máximo 20 |

### Pivots

`analytics` (uno): `COMPANY`, `ACCOUNT`, `SHARE`, `CAMPAIGN`, `CREATIVE`, `CAMPAIGN_GROUP`, `CONVERSION`, `CONVERSATION_NODE`, `CONVERSATION_NODE_OPTION_INDEX`, `SERVING_LOCATION`, `CARD_INDEX`, `MEMBER_COMPANY_SIZE`, `MEMBER_INDUSTRY`, `MEMBER_SENIORITY`, `MEMBER_JOB_TITLE`, `MEMBER_JOB_FUNCTION`, `MEMBER_COUNTRY_V2`, `MEMBER_REGION_V2`, `MEMBER_COMPANY`, `MEMBER_DESIGNATED_MARKET_AREA` (desde 202609), `PLACEMENT_NAME`, `IMPRESSION_DEVICE_TYPE`, `EVENT_STAGE`. `MEMBER_COUNTY` aparece en la sección Bing Locations con ejemplo, pero no en la tabla de enums.

`statistics` (hasta tres): `COMPANY`, `ACCOUNT`, `SHARE`, `CAMPAIGN`, `CREATIVE`, `CAMPAIGN_GROUP`, `CONVERSION`, `CONVERSATION_NODE`, `CONVERSATION_NODE_OPTION_INDEX`, `SERVING_LOCATION`, `OBJECTIVE_TYPE`, `CARD_INDEX`, `PLACEMENT_NAME`, `IMPRESSION_DEVICE_TYPE`, `EVENT_STAGE`. Ningún pivot `MEMBER_*`.

`attributedRevenueMetrics` (no modelado): solo `ACCOUNT`, `CAMPAIGN_GROUP`, `CAMPAIGN`; requiere `account`; `dateRange` entre 30 y 366 días.

### Restricciones de combinación y de request

Confirmadas:

1. `q=analytics` agrupa por un solo pivot; `q=statistics` por hasta tres.
2. Los pivots demográficos `MEMBER_*` solo existen en `q=analytics`, es decir, no se combinan con ningún otro pivot.
3. Con pivots demográficos no se devuelven `conversionValueInLocalCurrency`, `cardImpressions`, `cardClicks`, `viralCardImpressions`, `viralCardClicks` ni `approximateMemberReach`. Tampoco hay métricas de carousel.
4. `IMPRESSION_DEVICE_TYPE`: no hay métricas de alcance ni de conversión.
5. `approximateMemberReach` solo si el rango tiene 92 días o menos. `audiencePenetration` es null si el rango supera 92 días, y requiere `ACCOUNT`, `CAMPAIGN_GROUP` o `CAMPAIGN` entre los pivots.
6. `fields`: hasta 20 métricas por request. Sin `fields` solo se devuelven `impressions` y `clicks`.
7. Pivots demográficos: top 100 valores por creative y día; mínimo 3 eventos por valor; valores con pocos miembros no se devuelven; datos aproximados y con retraso de 24 a 48 horas.
8. Retención: rendimiento 10 años; demografía 2 años. Con `timeGranularity=ALL`, fuera de los 6 meses de datos diarios las fechas se redondean a límites de mes.
9. Máximo 15.000 elementos por respuesta.
10. Cuota: 45 millones de valores de métrica (métricas pedidas por elementos devueltos) en una ventana de 5 minutos; superarla da 429.
11. Respuesta vacía (`elements: []`) si no hay actividad o no hay acceso de lectura.
12. Cuentas de test no devuelven datos en `adAnalytics`.

No documentado: qué combinaciones concretas de dos o tres pivots de `statistics` son válidas más allá de lo anterior.

### Métricas

La tabla oficial lista 122 nombres (incluidos `dateRange`, `pivotValues` y `revenueAttributionMetrics`). Tipos: `long`, `double`, `BigDecimal` (serializado como string, p. ej. `"19.91833"`), `DateRange`. Restricciones de versión documentadas: `appointmentsScheduled` desde 202605, `averageDwellTime` y `audiencePenetration` desde 202411, `memberFollows` y `memberProfileClicks` desde 202610.

El mock genera estas 22 (nombres tal cual): `impressions`, `clicks`, `landingPageClicks`, `costInLocalCurrency`, `costInUsd`, `externalWebsiteConversions`, `externalWebsitePostClickConversions`, `externalWebsitePostViewConversions`, `conversionValueInLocalCurrency`, `reactions`, `likes`, `comments`, `shares`, `follows`, `otherEngagements`, `totalEngagements`, `companyPageClicks`, `oneClickLeadFormOpens`, `oneClickLeads`, `videoStarts`, `videoViews`, `videoCompletions`. El resto de nombres documentados se aceptan en `fields` y se omiten del elemento.

### Respuesta

```json
{
  "elements": [
    {
      "pivotValues": ["urn:li:sponsoredCampaign:1234567"],
      "dateRange": { "start": { "year": 2024, "month": 5, "day": 28 }, "end": { "year": 2024, "month": 5, "day": 28 } },
      "impressions": 165,
      "costInLocalCurrency": "19.91833"
    }
  ],
  "paging": { "count": 10, "links": [], "start": 0 }
}
```

`pivotValues` contiene URN serializados (`urn:li:sponsoredCreative:...`, `urn:li:geo:...`, `urn:li:organization:...`); se resuelven con la API de URN Resolution (no modelada). Con `fields` solo salen los campos pedidos (incluidos `dateRange` y `pivotValues` si se piden).

## Errores

Esquema: `{ message, serviceErrorCode, status, code, errorDetailType?, errorDetails? }`. El campo `code` indica el formato nuevo (solo en `adAccounts`, `adCampaignGroups` y `adCampaigns`).

| HTTP | `code` | Cuándo |
| --- | --- | --- |
| 400 | `MISSING_FIELD` | Falta `q`, `pivot`/`pivots`, etc. |
| 400 | `INVALID_VALUE_FOR_FIELD` | Valor inválido de pivot, `timeGranularity`, etc. |
| 400 | `START_DATE_AFTER_END_DATE` | `dateRange.start` posterior a `end`. |
| 400 | `DATE_TOO_EARLY` | Fuera de retención. |
| 400 | `FIELD_VALUE_TOO_HIGH` / `FIELD_VALUE_TOO_LOW` | Valores fuera de rango. |
| 400 | `INVALID_VALUE_DUPLICATE_EXIST` | Valores duplicados. |
| 400 | `VERSION_MISSING` | Falta `Linkedin-Version`. |
| 401 | `EMPTY_ACCESS_TOKEN` | Token vacío o expirado. |
| 403 | `USER_NOT_AUTHORIZED`, `NO_PERMISSION_ON_ENTITY` | Sin acceso al dato o a la entidad. |
| 404 | `NOT_FOUND` | URN o recurso inexistente. |
| 414 | `REQUEST_URI_TOO_LONG` | URL demasiado larga; usar query tunneling. |
| 426 | `NONEXISTENT_VERSION` | Versión no activa. |
| 429 | `TOO_MANY_REQUESTS` | Cuota excedida. |
| 500 | `INTERNAL_ERROR` | Error del servidor. |
| 501 | `NOT_IMPLEMENTED` | No implementado. |
| 503 | `UNDER_MAINTENANCE` | Servicio en mantenimiento. |

`serviceErrorCode: 10007` aparece en los ejemplos de validación de campañas.

### Rate limits

- Límites diarios por aplicación y por miembro (por aplicación), reinicio a medianoche UTC. Los valores no se publican en la documentación; se consultan en la pestaña Analytics de la app en el Developer Portal.
- Excederlos devuelve 429. LinkedIn también puede devolver 429 como protección de infraestructura.
- No se documentan cabeceras de rate limit ni `Retry-After`.
- `adAnalytics` añade el límite de 45 millones de valores de métrica por 5 minutos.

## Tabla de campos

Origen: `api` = lo devuelve LinkedIn; `derived` = lo calcula la app a partir de campos `api`. Nulabilidad: LinkedIn omite los campos opcionales ausentes (Rest.li), no devuelve `null` explícito, salvo que se indique.

### adAccounts

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
| --- | --- | --- | --- | --- |
| `id` | adAccounts | long | no nulo | api |
| `name` | adAccounts | string | no nulo | api |
| `currency` | adAccounts | string (ISO 4217), defecto `USD` | no nulo | api |
| `type` | adAccounts | enum `BUSINESS`, `ENTERPRISE` | no nulo | api |
| `status` | adAccounts | enum `ACTIVE`, `CANCELED`, `DRAFT`, `PENDING_DELETION`, `REMOVED` | no nulo (defecto `ACTIVE`) | api |
| `servingStatuses` | adAccounts | string[] (`RUNNABLE`, `STOPPED`, `BILLING_HOLD`, `ACCOUNT_TOTAL_BUDGET_HOLD`, `ACCOUNT_END_DATE_HOLD`, `RESTRICTED_HOLD`, `INTERNAL_HOLD`) | no nulo | api |
| `test` | adAccounts | boolean, defecto false | no nulo | api |
| `reference` | adAccounts | URN `urn:li:organization:{id}` o `urn:li:person:{id}` | opcional | api |
| `notifiedOnCampaignOptimization`, `notifiedOnCreativeApproval`, `notifiedOnCreativeRejection`, `notifiedOnEndOfCampaign` | adAccounts | boolean | no nulos (defecto false) | api |
| `changeAuditStamps` | adAccounts | `{ created: { time, actor? }, lastModified: { time, actor? } }` | no nulo (`actor` opcional) | api |
| `version.versionTag` | adAccounts | string | no nulo | api |
| `billingReference`, `originatingCustomer`, `productType` | adAccounts | URN / URN / enum | solo ENTERPRISE; el mock los omite | api |

### adCampaignGroups

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
| --- | --- | --- | --- | --- |
| `id` | adCampaignGroups | long | no nulo | api |
| `account` | adCampaignGroups | URN `urn:li:sponsoredAccount:{id}` | no nulo, inmutable | api |
| `name` | adCampaignGroups | string (máx 200 bytes UTF-8) | no nulo | api |
| `status` | adCampaignGroups | enum `ACTIVE`, `ARCHIVED`, `CANCELLED`, `DRAFT`, `PAUSED`, `PENDING_DELETION`, `REMOVED` | no nulo | api |
| `servingStatuses` | adCampaignGroups | string[] (`RUNNABLE`, `STOPPED`, `BILLING_HOLD`, `ACCOUNT_TOTAL_BUDGET_HOLD`, `ACCOUNT_END_DATE_HOLD`, `CAMPAIGN_GROUP_TOTAL_BUDGET_HOLD`, `CAMPAIGN_GROUP_START_DATE_HOLD`, `CAMPAIGN_GROUP_END_DATE_HOLD`) | no nulo | api |
| `runSchedule.start` | adCampaignGroups | long (epoch ms, inclusivo) | no nulo | api |
| `runSchedule.end` | adCampaignGroups | long (epoch ms, exclusivo) | opcional; obligatorio si hay `totalBudget` | api |
| `totalBudget.amount` | adCampaignGroups | BigDecimal (string) | opcional | api |
| `totalBudget.currencyCode` | adCampaignGroups | string | presente si hay `totalBudget`; igual a la moneda de la cuenta | api |
| `backfilled` | adCampaignGroups | boolean | no nulo | api |
| `test` | adCampaignGroups | boolean | no nulo | api |
| `changeAuditStamps` | adCampaignGroups | objeto | no nulo | api |
| `allowedCampaignTypes` | adCampaignGroups | string[] | solo cuentas ENTERPRISE; el mock lo omite | api |
| `objectiveType`, `budgetOptimization.*`, `dailyBudget`, `buyingType`, `beneficiaryReference` | adCampaignGroups | varios (algunos por versión) | opcionales; el mock los omite | api |

### adCampaigns

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
| --- | --- | --- | --- | --- |
| `id` | adCampaigns | long | no nulo | api |
| `account` | adCampaigns | URN `urn:li:sponsoredAccount:{id}` | no nulo, inmutable | api |
| `campaignGroup` | adCampaigns | URN `urn:li:sponsoredCampaignGroup:{id}` | no nulo | api |
| `name` | adCampaigns | string | no nulo | api |
| `type` | adCampaigns | enum `TEXT_AD`, `SPONSORED_UPDATES`, `SPONSORED_INMAILS`, `DYNAMIC` | no nulo | api |
| `status` | adCampaigns | enum `ACTIVE`, `PAUSED`, `ARCHIVED`, `COMPLETED`, `CANCELED`, `DRAFT`, `PENDING_DELETION`, `REMOVED` | no nulo | api |
| `costType` | adCampaigns | enum `CPM`, `CPC`, `CPV` | no nulo | api |
| `objectiveType` | adCampaigns | enum del schema: `BRAND_AWARENESS`, `ENGAGEMENT`, `JOB_APPLICANTS`, `LEAD_GENERATION`, `WEBSITE_CONVERSIONS`, `WEBSITE_VISITS`, `VIDEO_VIEWS` | opcional | api |
| `locale.country`, `locale.language` | adCampaigns | string (ISO 3166 mayúsculas / ISO 639 minúsculas) | no nulos | api |
| `dailyBudget.amount` / `.currencyCode` | adCampaigns | BigDecimal (string) / string | obligatorio salvo que haya `totalBudget` | api |
| `totalBudget.*` | adCampaigns | idem | opcional | api |
| `unitCost.amount` / `.currencyCode` | adCampaigns | BigDecimal (string) / string | no nulo | api |
| `runSchedule.start` / `.end` | adCampaigns | long (epoch ms) | `start` no nulo; `end` opcional (abierto) | api |
| `servingStatuses` | adCampaigns | string[] (`RUNNABLE`, `STOPPED`, `ACCOUNT_TOTAL_BUDGET_HOLD`, `ACCOUNT_END_DATE_HOLD`, `CAMPAIGN_START_DATE_HOLD`, `CAMPAIGN_END_DATE_HOLD`, `CAMPAIGN_TOTAL_BUDGET_HOLD`, `CAMPAIGN_AUDIENCE_COUNT_HOLD`, `CAMPAIGN_GROUP_START_DATE_HOLD`, `CAMPAIGN_GROUP_END_DATE_HOLD`, `CAMPAIGN_GROUP_TOTAL_BUDGET_HOLD`, `CAMPAIGN_GROUP_STATUS_HOLD`, `ACCOUNT_SERVING_HOLD`) | no nulo | api |
| `associatedEntity` | adCampaigns | URN | solo Sponsored Content, Dynamic Ads o Lead Gen Forms; si no, ausente | api |
| `optimizationTargetType` | adCampaigns | enum (`NONE` por defecto) | opcional | api |
| `creativeSelection` | adCampaigns | enum `OPTIMIZED`, `ROUND_ROBIN` | opcional | api |
| `audienceExpansionEnabled`, `offsiteDeliveryEnabled`, `connectedTelevisionOnly` | adCampaigns | boolean | no nulos | api |
| `test` | adCampaigns | boolean | no nulo | api |
| `changeAuditStamps`, `version.versionTag` | adCampaigns | objeto / string | no nulos | api |
| `targetingCriteria`, `format`, `pacingStrategy`, `politicalIntent`, `offsitePreferences`, `optimizationPreference` | adCampaigns | varios | el mock los omite | api |

### creatives

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
| --- | --- | --- | --- | --- |
| `id` | creatives | URN `urn:li:sponsoredCreative:{id}` (string) | no nulo | api |
| `account` | creatives | URN `urn:li:sponsoredAccount:{id}` | no nulo, solo lectura | api |
| `campaign` | creatives | URN `urn:li:sponsoredCampaign:{id}` | no nulo | api |
| `content.reference` | creatives | URN (`urn:li:share:...`, `urn:li:ugcPost:...`) | opcional | api |
| `name` | creatives | string | opcional | api |
| `intendedStatus` | creatives | enum `ACTIVE`, `PAUSED`, `DRAFT`, `ARCHIVED`, `CANCELED`, `PENDING_DELETION`, `REMOVED` | opcional | api |
| `isServing` | creatives | boolean | opcional, solo lectura | api |
| `isTest` | creatives | boolean | opcional | api |
| `servingHoldReasons` | creatives | string[] (`STOPPED`, `UNDER_REVIEW`, `REJECTED`, `CAMPAIGN_STOPPED`, `CAMPAIGN_GROUP_STATUS_HOLD`, `CAMPAIGN_END_DATE_HOLD`, ...) | ausente si se está sirviendo | api |
| `review.status` | creatives | enum `PENDING`, `APPROVED`, `REJECTED`, `NEEDS_REVIEW` | ausente en DRAFT | api |
| `createdAt`, `lastModifiedAt` | creatives | long (epoch ms) | opcionales | api |
| `createdBy`, `lastModifiedBy` | creatives | URN de persona | opcionales | api |
| `leadgenCallToAction`, `inlineContent`, `metadata` (desde 202610) | creatives | varios | el mock los omite | api |

### adAnalytics (elemento)

| Campo | Endpoint | Tipo | Nulabilidad | Origen |
| --- | --- | --- | --- | --- |
| `pivotValues` | adAnalytics | string[] de URN (un valor por pivot, en el orden pedido: ver U-9) | no nulo | api |
| `dateRange.start`, `dateRange.end` | adAnalytics | `{ year, month, day }` | no nulos | api |
| `impressions`, `clicks`, `landingPageClicks`, `externalWebsiteConversions`, `externalWebsitePostClickConversions`, `externalWebsitePostViewConversions`, `reactions`, `likes`, `comments`, `shares`, `follows`, `otherEngagements`, `totalEngagements`, `companyPageClicks`, `oneClickLeadFormOpens`, `oneClickLeads`, `videoStarts`, `videoViews`, `videoCompletions` | adAnalytics | long | presentes solo si se piden en `fields` | api |
| `costInLocalCurrency`, `costInUsd`, `conversionValueInLocalCurrency` | adAnalytics | BigDecimal (string); `conversionValueInLocalCurrency` solo pivots no demográficos | presentes solo si se piden | api |
| `approximateMemberReach`, `cardImpressions`, `cardClicks` | adAnalytics | long | solo pivots no demográficos; el mock no los genera | api |
| `paging` | adAnalytics | `{ count, start, links }` | aparece en los ejemplos aunque no hay paginación | api |
| `ctr` | app | number = `clicks / impressions` | null si `impressions = 0` | derived |
| `cpc` | app | number = `costInLocalCurrency / clicks` | null si `clicks = 0` | derived |
| `cpm` | app | number = `costInLocalCurrency / impressions * 1000` | null si `impressions = 0` | derived |

La API sí devuelve `costPerQualifiedLead` (api) y `costPerEventView*`; `ctr`, `cpc` y `cpm` no existen en `adAnalytics` y los calcula la app.

## Mock

`handleLinkedIn({ method, path, query, headers }, { seed? })` devuelve `{ status, body }`. `query` es un objeto de strings ya decodificados (las listas Rest.li `List(a,b)` y `(k:v)` se parsean; los URN codificados con `%3A` también se aceptan). Dataset determinista con `mulberry32` y seed por defecto `202611`: 3 cuentas (USD, EUR, USD en DRAFT), 7 campaign groups, 14 campañas, 36 creatives y datos diarios del 2026-09-01 al 2026-11-22 (el "hoy" del mock es 2026-11-22).

Decisiones propias del mock (no vienen de la API):

- Orden de validación: `Authorization`, `Linkedin-Version`, `X-Restli-Protocol-Version`, error forzado, ruta.
- Cualquier Bearer no vacío es válido. Versiones activas: `202601` a `202611`.
- `x-mock-force-error: 403 | 429 | 500 | 503` fuerza el error correspondiente (mensajes redactados por el mock).
- Cabecera de protocolo ausente: 400 sin `code` (la documentación no define ese error).
- Facetas combinadas en AND; los valores dentro de una faceta, en OR.
- 1 EUR = 1,08 USD para `costInUsd` de la cuenta en EUR.
- Pivots documentados sin formato de `pivotValues` confirmado responden 501 `NOT_IMPLEMENTED`: `SHARE`, `COMPANY`, `CONVERSION`, `CONVERSATION_NODE`, `CONVERSATION_NODE_OPTION_INDEX`, `SERVING_LOCATION`, `OBJECTIVE_TYPE`, `CARD_INDEX`, `PLACEMENT_NAME`, `IMPRESSION_DEVICE_TYPE`, `EVENT_STAGE`, `MEMBER_COMPANY_SIZE`, `MEMBER_INDUSTRY`, `MEMBER_SENIORITY`, `MEMBER_JOB_TITLE`, `MEMBER_JOB_FUNCTION`, `MEMBER_DESIGNATED_MARKET_AREA`.
- Pivots demográficos modelados: `MEMBER_COUNTRY_V2`, `MEMBER_REGION_V2`, `MEMBER_COUNTY`, `MEMBER_COMPANY` (valores `urn:li:geo:*` y `urn:li:organization:*` sintéticos, sin nombres).
- Los buckets sin actividad no se emiten; `MONTHLY` y `YEARLY` recortan `dateRange` al rango pedido.

## Incertidumbres

Registradas porque la documentación consultada no lo confirma. El mock las resuelve de la forma indicada, o las deja fuera.

| Id | Incertidumbre | Tratamiento en el mock |
| --- | --- | --- |
| U-1 | `fields` figura como "Yes" (obligatorio) en la tabla de parámetros, pero el texto dice que sin `fields` se devuelven `impressions` y `clicks`. | Sigue el texto: `fields` opcional. |
| U-2 | No se confirma si `dateRange` y `pivotValues` cuentan dentro del máximo de 20 `fields`. | Cuentan (criterio conservador). |
| U-3 | Comportamiento ante un nombre de `fields` desconocido, o ante una métrica documentada que no aplica al pivot (p. ej. `conversionValueInLocalCurrency` con `MEMBER_*`). | Nombre desconocido: 400 `INVALID_VALUE_FOR_FIELD`. No aplicable al pivot: se omite sin error (la documentación dice que solo están presentes en pivots no demográficos). |
| U-4 | Combinaciones válidas de 2 o 3 pivots en `statistics`: la documentación solo fija el máximo de 3. Tampoco se define el formato de `pivotValues` multi-pivot más allá de "una URN por pivot". | Acepta cualquier combinación de `ACCOUNT`, `CAMPAIGN_GROUP`, `CAMPAIGN`, `CREATIVE`, sin duplicados. |
| U-5 | Semántica de varias facetas a la vez (`accounts` y `campaigns`): AND u OR. | AND entre facetas, OR dentro de cada una. |
| U-6 | Facet `creatives` en `adAnalytics`: no aparece en la tabla oficial de parámetros. | Se ignora (no se filtra por creative). Para un creative usar `pivot=CREATIVE` y filtrar el resultado. |
| U-7 | Método que usa `start`/`count` en `adCampaignGroups` (la documentación habla de "several methods" sin nombrarlos). | Se expone como `GET .../adCampaignGroups` sin `q` ni `ids`. Defecto `count=10`; 400 si `count` > 1000. |
| U-8 | Formato exacto de `metadata.nextPageToken` ausente en la última página ("null"). | Se omite la clave en la última página. Token opaco del mock. |
| U-9 | Orden de `pivotValues` en `statistics` con varios pivots. | Mismo orden que `pivots`. |
| U-10 | Valores de `objectiveType` en campañas: la tabla usa `WEBSITE_VISITS`, `JOB_APPLICANTS`, `VIDEO_VIEWS`, `WEBSITE_CONVERSIONS`, pero los ejemplos y el filtro de `statistics` usan `WEBSITE_VISIT`, `JOB_APPLICANT`, `VIDEO_VIEW`, `WEBSITE_CONVERSION`, `WEBSITE_TRAFFIC`, `CREATIVE_ENGAGEMENT`. | Entidades con los valores de la tabla del schema. El filtro `objectiveType` y el pivot `OBJECTIVE_TYPE` responden 501. |
| U-11 | Validez de combinaciones `type` / `costType` / `objectiveType` / `optimizationTargetType` (la página `ad-budget-pricing-type-combinations` no se consultó). | El mock no las valida; los datos usan combinaciones que aparecen en ejemplos oficiales (`SPONSORED_UPDATES` o `TEXT_AD` con `CPC`; `SPONSORED_INMAILS` con `CPM`). |
| U-12 | Valores y formato de `pivotValues` de `SHARE`, `COMPANY`, `CONVERSION`, `SERVING_LOCATION` (`ON_SITE`/`OFF_SITE`/`UNKNOWN` solo mencionados), `OBJECTIVE_TYPE`, `MEMBER_INDUSTRY`, `MEMBER_SENIORITY`, `MEMBER_JOB_TITLE`, `MEMBER_JOB_FUNCTION`, `MEMBER_COMPANY_SIZE`. | Fuera del mock (501). |
| U-13 | Cómo se calcula `costInUsd` y si agregar monedas distintas sin pivot de cuenta es válido. | Conversión fija del mock; los pivots de entidad nunca mezclan monedas, los demográficos sí si se piden varias cuentas. |
| U-14 | Orden por defecto de `elements` sin `sortBy`. | Por fecha y luego por pivot. |
| U-15 | `X-Restli-Protocol-Version` ausente: la documentación solo cita un error cuando sobra la cabecera en test accounts ("Syntax exception in path variables"). | 400 propio del mock sin `code`. |
| U-16 | Error exacto al superar 15.000 elementos y a los 1.000 resultados de un finder (`Request would return too many entities.`). | El mock trunca a 15.000 en analytics; no simula el segundo (dataset pequeño). |
| U-17 | Cuerpo y cabeceras del 429: solo se documenta el código `TOO_MANY_REQUESTS` y su descripción. No hay `Retry-After` documentado. | Cuerpo `{ status, code, message }`; sin cabeceras. |
| U-18 | `paging` en `adAnalytics`: los ejemplos muestran `{ count: 10, start: 0, links: [] }` aunque se dice que no hay paginación. Algunos ejemplos incluyen un `link` `next`. | Siempre `{ count: 10, links: [], start: 0 }` y todos los elementos en una respuesta. |
| U-19 | Redondeo `ALL` a límites de mes fuera de los 6 meses diarios; umbral de 3 eventos (qué métrica cuenta); top 100 por creative y día; `approximateMemberReach` y `audiencePenetration` no aditivos. | Datos del mock dentro de 83 días, así que el redondeo no se simula. Umbral aplicado a `impressions` agregadas por fila. `approximateMemberReach` y `audiencePenetration` no se generan. |
| U-20 | Retraso de 24-48 h y aproximación de datos demográficos. | No se simula. |
| U-21 | Formato de fechas en `dateRange` por query con claves punteadas (`dateRange.start`). | Solo sintaxis Rest.li `(start:(year:..,month:..,day:..))`. |
| U-22 | Identificadores `id` de entidades: rangos y formato real. | IDs sintéticos de 9 dígitos. |
| U-23 | Proyección de campos (`fields`) en endpoints de entidades. | No modelada. |
| U-24 | `totalEngagements`: definición exacta ("all user interactions"). | El mock la fija como `clicks + reactions + comments + shares + follows + otherEngagements`. |

No se usaron fuentes ajenas a la documentación oficial. Todo lo marcado como decisión del mock es una convención de pruebas, no comportamiento verificado de LinkedIn.
