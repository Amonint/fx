# Catálogo completo de campos exportables de Meta (Ads, Facebook, Instagram, WhatsApp, Messenger, Audience Network y Threads)

> **Propósito.** Fuente de datos del módulo de exportación de `fx-demo-bi-agent`: el usuario elige una red de Meta, ve **todos** los campos exportables (métricas, dimensiones y parámetros), marca los que quiere y exporta a CSV/Excel con un clic. Cada campo muestra primero el **nombre visible en español** y después el **nombre técnico de la API** como referencia.
>
> **Versión de API:** Graph API y Marketing API **v27.0** (publicada el 4 de noviembre de 2026; última versión según el changelog oficial). **Fecha del catálogo:** 16 de noviembre de 2026. **Fuente única:** documentación oficial de Meta en developers.facebook.com (referencias `.md` de /documentation y páginas de referencia /docs). No se inventó ningún campo: si un campo solo aparece en una de las dos referencias oficiales, se indica.

**Cómo usarlo en el ETL**

1. El selector carga el bloque JSON de la red elegida (§13). Los campos de Ads Insights son comunes a todas las ubicaciones de Meta y se definen una sola vez (`meta_ads_insights_common`); cada red los hereda y aplica su filtro (`publisher_platform`, etc.).
2. Las métricas y dimensiones de Ads Insights se piden en `fields`; los desgloses en `breakdowns`/`action_breakdowns`; las fechas con `date_preset` o `time_range` + `time_increment`.
3. Los campos tipo lista (`actions`, `cost_per_action_type`, `action_values`, `video_*`…) devuelven `[{action_type, value}]`: el ETL los aplana a una columna por `action_type` (§6). CPL, CPA, ROAS, etc. se calculan como en §11.
4. Las métricas orgánicas (Página de Facebook, Instagram, Threads, Messenger, WhatsApp Business) tienen endpoints propios y se piden con `metric` + `period`.

**Convenciones:** ✅ ya existe en la app (tablas `meta_*` / `instagram_*` de `src/lib/database.mjs`) · ⚠️ obsoleto, en retirada o no confirmado en la referencia vigente · `Red: X` = solo aplica a esa red. Los tipos son los de la referencia oficial (traducidos).

## Índice

- [1. Mapa de redes y fuentes de datos](#1-mapa-de-redes-y-fuentes-de-datos)
- [2. Endpoints de Ads Insights y flujo asíncrono](#2-endpoints-de-ads-insights-y-flujo-asíncrono)
- [3. Parámetros de Ads Insights](#3-parámetros-de-ads-insights)
- [4. Campos comunes de Ads Insights (todas las redes)](#4-campos-comunes-de-ads-insights-todas-las-redes)
- [5. Desgloses (breakdowns) y combinaciones válidas](#5-desgloses-breakdowns-y-combinaciones-válidas)
- [6. Tipos de acción (action_type) y ventanas de atribución](#6-tipos-de-acción-action_type-y-ventanas-de-atribución)
- [7. Objetos publicitarios: cuenta, campaña, conjunto, anuncio, creatividad y públicos](#7-objetos-publicitarios-cuenta-campaña-conjunto-anuncio-creatividad-y-públicos)
- [8. Campos por red](#8-campos-por-red)
  - [8.1. Facebook (Ads + Insights de Página)](#81-facebook-ads--insights-de-página)
  - [8.2. Instagram (Ads + Instagram Graph API)](#82-instagram-ads--instagram-graph-api)
  - [8.3. WhatsApp (Click-to-WhatsApp + WhatsApp Business Platform)](#83-whatsapp-click-to-whatsapp--whatsapp-business-platform)
  - [8.4. Messenger (Ads + Messaging Insights)](#84-messenger-ads--messaging-insights)
  - [8.5. Audience Network](#85-audience-network)
  - [8.6. Threads (Ads + Threads Insights API)](#86-threads-ads--threads-insights-api)
- [9. Obsolescencias relevantes](#9-obsolescencias-relevantes)
- [10. Diferencias con la app actual](#10-diferencias-con-la-app-actual)
- [11. Métricas derivadas para el ETL](#11-métricas-derivadas-para-el-etl)
- [12. Notas de ETL: límites, atribución y enlaces oficiales](#12-notas-de-etl-límites-atribución-y-enlaces-oficiales)
- [13. Bloques JSON para el selector de exportación](#13-bloques-json-para-el-selector-de-exportación)

## 1. Mapa de redes y fuentes de datos

| Red | Datos pagados (Marketing API · Ads Insights) | Datos orgánicos / propios de la red | Filtro en Ads Insights |
|---|---|---|---|
| Facebook | Campos comunes §4 + `newsfeed_*` | Page Insights `GET /{page-id}/insights`, `GET /{page-post-id}/insights` | `publisher_platform = facebook` |
| Instagram | Campos comunes §4 + `instagram_profile_*`, desgloses `instagram_ads_*` | Instagram Graph API: `GET /{ig-user-id}/insights`, `GET /{ig-media-id}/insights`, campos de IG User / IG Media, Business Discovery | `publisher_platform = instagram` |
| WhatsApp | Campos comunes §4 con acciones de mensajería (Click-to-WhatsApp) + `marketing_messages_*` | WhatsApp Business Management API: `GET /{waba-id}?fields=analytics / pricing_analytics / template_analytics / template_group_analytics / call_analytics / group_analytics` | Anuncios con destino WhatsApp (acciones `onsite_conversion.messaging_*`) |
| Messenger | Campos comunes §4 + acciones de mensajería | Messaging Insights `GET /{page-id}/insights?metric=page_messages_*` | `publisher_platform = messenger` |
| Audience Network | Campos comunes §4 | — (sin API orgánica) | `publisher_platform = audience_network` |
| Threads | Campos comunes §4 (ubicación `threads_feed`) | Threads Insights API `GET /{threads-media-id}/insights`, `GET /{threads-user-id}/threads_insights` | `publisher_platform = threads` |

## 2. Endpoints de Ads Insights y flujo asíncrono

| Nombre visible (español) | Endpoint | Método | Para qué sirve |
|---|---|---|---|
| Insights de la cuenta | /act_{ad_account_id}/insights | GET | Métricas síncronas a cualquier nivel (`level`). |
| Insights de campaña | /{campaign_id}/insights | GET | Métricas de una campaña. |
| Insights de conjunto de anuncios | /{adset_id}/insights | GET | Métricas de un conjunto. |
| Insights de anuncio | /{ad_id}/insights | GET | Métricas de un anuncio. |
| Crear reporte asíncrono | /{act\|campaign\|adset\|ad}/insights | POST | Devuelve `report_run_id` (mismos parámetros que GET). |
| Estado del reporte | /{report_run_id} | GET | `async_status` (Job Not Started, Job Started, Job Running, Job Completed, Job Failed, Job Skipped) y `async_percent_completion`. |
| Resultados del reporte | /{report_run_id}/insights | GET | Lee las filas cuando `async_status = Job Completed`. |
| Descargar reporte nativo | https://www.facebook.com/ads/ads_insights/export_report?report_run_id=…&format=csv\|xls&name=… | GET | Exportación nativa (`report_run_id`, `format`, `name`, `access_token`). |
| Funciones de insights de la cuenta | /act_{ad_account_id}/insights/feature-settings (+ /list-features) | GET / POST | Habilita desgloses opcionales: `comscore_market`, `impression_device`, `hourly_stats_aggregated_by_audience_time_zone`, `frequency_value` (~24 h). |
| Objetos | /act_{id}/campaigns · /act_{id}/adsets · /act_{id}/ads · /act_{id}/adcreatives · /act_{id}/customaudiences | GET | Dimensiones de estructura (§7). |

**Flujo asíncrono recomendado:** `POST …/insights` → `report_run_id` → sondear `GET /{report_run_id}` hasta `Job Completed` → `GET /{report_run_id}/insights` paginando con cursores. Probar primero síncrono y pasar a asíncrono si hay timeouts.

## 3. Parámetros de Ads Insights

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Nivel de agregación | `level` | Parámetro | enum {ad, adset, campaign, account} | Nivel al que se agregan las filas. | GET/POST /{objeto}/insights |
| Campos a exportar | `fields` | Parámetro | list<string> | Campos/métricas a devolver. Por defecto impressions y spend. | GET/POST /{objeto}/insights |
| Rango de fechas predefinido | `date_preset` | Parámetro | enum {today, yesterday, this_month, last_month, this_quarter, maxim… | Rango relativo (por defecto last_30d). Se ignora si se envía time_range o time_ranges. | GET/POST /{objeto}/insights |
| Rango de fechas personalizado | `time_range` | Parámetro | {since: YYYY-MM-DD, until: YYYY-MM-DD} | Rango absoluto. No admite timestamp UNIX. Máximo 37 meses hacia atrás (error 3018). | GET/POST /{objeto}/insights |
| Varios rangos de fechas | `time_ranges` | Parámetro | list<{since, until}> | Varios rangos (pueden solaparse); no combinable con time_increment. | GET/POST /{objeto}/insights |
| Granularidad temporal | `time_increment` | Parámetro | enum {monthly, all_days} o entero 1–90 | Divide el rango en filas: 1 = diario, 7 = semanal, monthly, all_days (por defecto). | GET/POST /{objeto}/insights |
| Desgloses | `breakdowns` | Parámetro | list<enum> | Dimensiones para segmentar las métricas (ver §5). | GET/POST /{objeto}/insights |
| Desgloses de acciones | `action_breakdowns` | Parámetro | list<enum {action_device, conversion_destination, matched_persona_i… | Cómo desglosar actions. Por defecto [action_type]. Requiere pedir el campo actions. | GET/POST /{objeto}/insights |
| Desgloses de acciones en el resumen | `summary_action_breakdowns` | Parámetro | list<enum> (mismos valores que action_breakdowns) | Desgloses de acciones para la sección summary. | GET/POST /{objeto}/insights |
| Ventanas de atribución | `action_attribution_windows` | Parámetro | list<enum {1d_view, 7d_view, 28d_view, 1d_click, 7d_click, 28d_clic… | Ventana/tipo de interacción para atribuir acciones. default = [7d_click, 1d_view]. | GET/POST /{objeto}/insights |
| Momento de reporte de acciones | `action_report_time` | Parámetro | enum {impression, conversion, mixed, lifetime} | Si la conversión se fecha el día de la impresión o el de la conversión. | GET/POST /{objeto}/insights |
| Usar atribución de la cuenta | `use_account_attribution_setting` | Parámetro | boolean | Si es true, usa la configuración de atribución de la cuenta (por defecto false). | GET/POST /{objeto}/insights |
| Usar atribución unificada | `use_unified_attribution_setting` | Parámetro | boolean | Si es true, usa la atribución definida en cada conjunto de anuncios (igual que el Administrador de anuncios). Recomendado. | GET/POST /{objeto}/insights |
| Filtros | `filtering` | Parámetro | list<{field, operator, value}> | Filtra filas. Operadores: EQUAL, NOT_EQUAL, GREATER_THAN, GREATER_THAN_OR_EQUAL, LESS_THAN, LESS_THAN_OR_EQUAL, IN_RANGE, NOT_IN_RANGE, CONTAIN, NOT_CONTAIN, CONTAINS_ANY, CONTAINS_ALL, NOT_CONTAINS_ANY, STEM_MATCH, IN, NOT_IN, STARTS_WITH, ENDS_WITH, ANY, ALL, AFTER, BEFORE, ON_OR_AFTER, ON_OR_BEFORE, NONE, TOP. | GET/POST /{objeto}/insights |
| Orden | `sort` | Parámetro | list<string> | Campo + _ascending/_descending (p. ej. reach_descending; actions:<action_type>). | GET/POST /{objeto}/insights |
| Límite de filas por página | `limit` | Parámetro | integer | Tamaño de página (paginación por cursores). | GET/POST /{objeto}/insights |
| Campos del resumen | `summary` | Parámetro | list<string> | Incluye una sección summary con estos campos. | GET/POST /{objeto}/insights |
| Incluir resumen por defecto | `default_summary` | Parámetro | boolean | Devuelve summary con los mismos campos de fields (por defecto false). | GET/POST /{objeto}/insights |
| Límite de productos | `product_id_limit` | Parámetro | integer | Máximo de product_id por anuncio al desglosar por product_id. | GET/POST /{objeto}/insights |
| Formato de exportación nativa | `export_format` | Parámetro | string ("xls" \| "csv") | Genera el archivo de forma asíncrona en Meta. | GET/POST /{objeto}/insights |
| Nombre del archivo exportado | `export_name` | Parámetro | string | Nombre del archivo del reporte exportado. | GET/POST /{objeto}/insights |
| Columnas exportadas | `export_columns` | Parámetro | list<string> | Columnas del archivo exportado (por defecto = fields). | GET/POST /{objeto}/insights |
| Solo CPAS | `cpas_only` | Parámetro | numeric string | Parámetro documentado en v27 (anuncios colaborativos / CPAS). | GET/POST /{objeto}/insights |
| Caché de Graph | `graph_cache` | Parámetro | boolean | Parámetro documentado en v27. | GET/POST /{objeto}/insights |
| Desde (dentro de time_range) | `since` | Parámetro | fecha YYYY-MM-DD | Inicio del rango (medianoche). | dentro de `time_range` |
| Hasta (dentro de time_range) | `until` | Parámetro | fecha YYYY-MM-DD | Fin del rango (inclusive). | dentro de `time_range` |

Valores completos de `date_preset`: `today`, `yesterday`, `this_month`, `last_month`, `this_quarter`, `maximum`, `data_maximum`, `last_3d`, `last_7d`, `last_14d`, `last_28d`, `last_30d`, `last_90d`, `last_week_mon_sun`, `last_week_sun_sat`, `last_quarter`, `last_year`, `this_week_mon_today`, `this_week_sun_today`, `this_year`.

## 4. Campos comunes de Ads Insights (todas las redes)

Todos los campos del objeto **AdsInsights** documentados (395 campos: unión de la tabla de la referencia v27.0 y de la referencia `.md` oficial). Aplican a Facebook, Instagram, Messenger, Audience Network, Threads y anuncios hacia WhatsApp, salvo que las notas indiquen otra cosa. Endpoint: `GET/POST /{act|campaign|adset|ad}/insights`.

### 4.1 Dimensión · Estructura y fechas (23)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Moneda de la cuenta | `account_currency` | Dimensión · Estructura y fechas | texto | Moneda en la que opera la cuenta publicitaria. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de cuenta publicitaria | `account_id` | Dimensión · Estructura y fechas | número (cadena) | ID de la cuenta publicitaria que agrupa campañas, anuncios y facturación. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Nombre de la cuenta | `account_name` | Dimensión · Estructura y fechas | texto | Nombre de la cuenta publicitaria. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID del anuncio | `ad_id` | Dimensión · Estructura y fechas | número (cadena) | ID del anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Nombre del anuncio | `ad_name` | Dimensión · Estructura y fechas | texto | Nombre del anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Fin del conjunto | `adset_end` | Dimensión · Estructura y fechas | texto | Oficial (EN): The date your ad set is scheduled to stop. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ID del conjunto de anuncios | `adset_id` | Dimensión · Estructura y fechas | número (cadena) | ID del conjunto de anuncios. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Nombre del conjunto de anuncios | `adset_name` | Dimensión · Estructura y fechas | texto | Nombre del conjunto de anuncios. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Inicio del conjunto | `adset_start` | Dimensión · Estructura y fechas | texto | Oficial (EN): The date your ad set is scheduled to start running. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Configuración de atribución | `attribution_setting` | Dimensión · Estructura y fechas | texto | Configuración de atribución con la que se reportan los resultados. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de compra | `buying_type` | Dimensión · Estructura y fechas | texto | Tipo de compra (subasta, alcance y frecuencia…). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Fin de campaña | `campaign_end` | Dimensión · Estructura y fechas | texto | Oficial (EN): The date your campaign is scheduled to stop. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ID de campaña | `campaign_id` | Dimensión · Estructura y fechas | número (cadena) | ID de la campaña. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Nombre de campaña | `campaign_name` | Dimensión · Estructura y fechas | texto | Nombre de la campaña. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Inicio de campaña | `campaign_start` | Dimensión · Estructura y fechas | texto | Oficial (EN): The date your campaign is scheduled to start. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Fecha de creación | `created_time` | Dimensión · Estructura y fechas | texto | Fecha de creación del objeto. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Fecha de inicio | `date_start` | Dimensión · Estructura y fechas | texto | Fecha de inicio del rango de la fila. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Fecha de fin | `date_stop` | Dimensión · Estructura y fechas | texto | Fecha de fin del rango de la fila. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Etiquetas | `labels` | Dimensión · Estructura y fechas | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ubicación geográfica | `location` | Dimensión · Estructura y fechas | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Objetivo | `objective` | Dimensión · Estructura y fechas | texto | Objetivo de la campaña. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Meta de optimización | `optimization_goal` | Dimensión · Estructura y fechas | texto | Meta de optimización del conjunto de anuncios. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Fecha de actualización | `updated_time` | Dimensión · Estructura y fechas | texto | Fecha de última actualización. | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.2 Dimensión · Desglose / atributo (93)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Recencia de actividad | `activity_recency` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Dominio de extensión del anuncio | `ad_extension_domain` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de formato de anuncio | `ad_format_asset` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Edad | `age` | Dimensión · Desglose / atributo | texto | Rango de edad de las personas alcanzadas (p. ej. 25-34). | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Edad segmentada | `age_targeting` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de la app | `app_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de texto principal | `body_asset` | Dimensión · Desglose / atributo | AdAssetBody | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de llamada a la acción | `call_to_action_asset` | Dimensión · Desglose / atributo | AdAssetCallToActionType | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de conversión aproximado (SKAN) | `coarse_conversion_value` | Dimensión · Desglose / atributo | texto | Oficial (EN): Allows advertisers and ad networks to receive directional post-install quality insights when the volume of campaign conversions isn't high enough to meet the privacy threshold needed to unlock the sta… | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Nodo de comparación | `comparison_node` | Dimensión · Desglose / atributo | AdsInsightsComparison | Oficial (EN): Parent node that encapsulates fields to be compared (current time range Vs comparison time range) | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Mercado comScore | `comscore_market` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| País | `country` | Dimensión · Desglose / atributo | texto | País (código ISO de 2 letras). | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| ID de recurso de automatización creativa | `creative_automation_asset_id` | Dimensión · Desglose / atributo | AdAssetMedia | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Huella de la creatividad | `creative_fingerprint` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clasificación de formato de creatividad | `creative_format_classification` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de medio de la creatividad | `creative_media_type` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de recurso de relajación creativa | `creative_relaxation_asset_type` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de descripción | `description_asset` | Dimensión · Desglose / atributo | AdAssetDescription | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Plataforma del dispositivo | `device_platform` | Dimensión · Desglose / atributo | texto | Tipo de dispositivo: mobile_app, mobile_web, desktop. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| DMA (área de mercado de EE. UU.) | `dma` | Dimensión · Desglose / atributo | texto | Área de mercado designada (EE. UU.). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de fidelidad (SKAN) | `fidelity_type` | Dimensión · Desglose / atributo | texto | Oficial (EN): To differentiate StoreKit-rendered ads from view-through ads, SKAdNetwork defines a fidelity-type parameter, which you include in the ad signature and receive in the install-validation postback. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de recurso de formato flexible | `flexible_format_asset_type` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de frecuencia | `frequency_value` | Dimensión · Desglose / atributo | texto | Número de veces que se vio el anuncio (bucket de frecuencia). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de recurso de IA generativa | `gen_ai_asset_type` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Género | `gender` | Dimensión · Desglose / atributo | texto | Género: male, female o unknown. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Género segmentado | `gender_targeting` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Hora del día (zona horaria del anunciante) | `hourly_stats_aggregated_by_advertiser_time_zone` | Dimensión · Desglose / atributo | texto | Franja horaria según la zona horaria del anunciante. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Hora del día (zona horaria del público) | `hourly_stats_aggregated_by_audience_time_zone` | Dimensión · Desglose / atributo | texto | Franja horaria según la zona horaria del público. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| HSID (SKAN) | `hsid` | Dimensión · Desglose / atributo | texto | Oficial (EN): The `hsid` key is available for ad impressions that use SKAdNetwork 4 and later. This integer can have up to four digits. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de imagen | `image_asset` | Dimensión · Desglose / atributo | AdAssetImage | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Dispositivo de la impresión | `impression_device` | Dimensión · Desglose / atributo | texto | Dispositivo concreto donde se vio la impresión (iphone, android_smartphone, desktop…). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Avance automático | `is_auto_advance` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de conversión modelado (SKAN) | `is_conversion_id_modeled` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Es video | `is_video` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Destino de llegada | `landing_destination` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de URL | `link_url_asset` | Dimensión · Desglose / atributo | AdAssetLinkURL | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso multimedia | `media_asset` | Dimensión · Desglose / atributo | AdAssetMedia | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID del medio | `media_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tipo de medio | `media_type` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de vendedor (MSA) | `msa_seller_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Nombre de vendedor (MSA) | `msa_seller_name` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Segmento de superposición | `overlap_segment` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Usuario IG del creador (anuncios de socio) | `pa_creator_ig_handle` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ubicación del anuncio | `placement` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ruta de ubicación | `placement_path` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ubicación dentro de la plataforma | `platform_position` | Dimensión · Desglose / atributo | texto | Ubicación dentro de la red (feed, story, reels, threads_feed…). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Índice de secuencia de postback (SKAN) | `postback_sequence_index` | Dimensión · Desglose / atributo | texto | Oficial (EN): Sequence of postbacks received from SkAdNetwork API version 4.0. Possible values of this breakdown are `0` (first postback), `1` (second postback) and `2` (third postback). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Marca del producto | `product_brand` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Marca del producto (desglose) | `product_brand_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Categoría del producto | `product_category` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Categoría del producto (desglose) | `product_category_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de contenido del producto | `product_content_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Etiqueta personalizada de producto 0 | `product_custom_label_0` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Etiqueta personalizada de producto 0 (desglose) | `product_custom_label_0_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Etiqueta personalizada de producto 1 | `product_custom_label_1` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Etiqueta personalizada de producto 1 (desglose) | `product_custom_label_1_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Etiqueta personalizada de producto 2 | `product_custom_label_2` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Etiqueta personalizada de producto 2 (desglose) | `product_custom_label_2_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Etiqueta personalizada de producto 3 | `product_custom_label_3` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Etiqueta personalizada de producto 3 (desglose) | `product_custom_label_3_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Etiqueta personalizada de producto 4 | `product_custom_label_4` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Etiqueta personalizada de producto 4 (desglose) | `product_custom_label_4_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Número personalizado de producto 0 | `product_custom_number_0` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Número personalizado de producto 1 | `product_custom_number_1` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Número personalizado de producto 2 | `product_custom_number_2` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Número personalizado de producto 3 | `product_custom_number_3` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Número personalizado de producto 4 | `product_custom_number_4` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ID de contenido del grupo de productos | `product_group_content_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ID de contenido del grupo de productos (desglose) | `product_group_content_id_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de minorista del grupo de productos | `product_group_retailer_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de producto | `product_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Nombre del producto | `product_name` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ID de minorista del producto | `product_retailer_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID del conjunto de productos (desglose) | `product_set_id_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de proveedor del producto | `product_vendor_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ID de proveedor del producto (desglose) | `product_vendor_id_breakdown` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Plataforma (red de Meta) | `publisher_platform` | Dimensión · Desglose / atributo | texto | Red de Meta donde se mostró: facebook, instagram, messenger, audience_network, threads. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Marca comprada | `purchased_brand` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Categoría comprada | `purchased_category` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Redescarga (SKAN) | `redownload` | Dimensión · Desglose / atributo | texto | Oficial (EN): Boolean flag that indicates the customer redownloaded and reinstalled the app when the value is true. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tema en tendencia de Reels | `reels_trending_topic` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Región | `region` | Dimensión · Desglose / atributo | texto | Región/estado/provincia. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Tema UGC (RTA) | `rta_ugc_topic` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de regla | `rule_asset` | Dimensión · Desglose / atributo | AdAssetRule | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID del conjunto de reglas | `rule_set_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Nombre del conjunto de reglas | `rule_set_name` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de campaña SKAN | `skan_campaign_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ID de conversión SKAN | `skan_conversion_id` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Versión de SKAdNetwork | `skan_version` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de título | `title_asset` | Dimensión · Desglose / atributo | AdAssetTitle | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clave de segmento de usuario | `user_segment_key` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Recurso de video | `video_asset` | Dimensión · Desglose / atributo | AdAssetVideo | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Código postal | `zip` | Dimensión · Desglose / atributo | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.3 Métrica · Rendimiento / alcance (13)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Alcance avanzado (retrospectiva 1 día) | `advanced_reach_1d_lookback` | Métrica · Rendimiento / alcance | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance avanzado (retrospectiva 28 días) | `advanced_reach_28d_lookback` | Métrica · Rendimiento / alcance | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance avanzado (retrospectiva 7 días) | `advanced_reach_7d_lookback` | Métrica · Rendimiento / alcance | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Frecuencia | `frequency` | Métrica · Rendimiento / alcance | número (cadena) | Promedio de veces que cada cuenta vio el anuncio (impresiones / alcance). | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Impresiones de visualización completa | `full_view_impressions` | Métrica · Rendimiento / alcance | número (cadena) | Impresiones con visualización completa del anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance de visualización completa | `full_view_reach` | Métrica · Rendimiento / alcance | número (cadena) | Personas con visualización completa del anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Impresiones | `impressions` | Métrica · Rendimiento / alcance | número (cadena) | Veces que los anuncios se mostraron en pantalla. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Impresiones por autoactualización | `impressions_auto_refresh` | Métrica · Rendimiento / alcance | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Impresiones brutas | `impressions_gross` | Métrica · Rendimiento / alcance | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Posición media en News Feed | `newsfeed_avg_position` | Métrica · Rendimiento / alcance | número (cadena) | Oficial (EN): The average position where your ad was inserted into news feeds on mobile and desktop. Position 1 is the one at the top of the feed. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar; no solicitable con breakdowns; Red: Facebook |
| Impresiones en News Feed | `newsfeed_impressions` | Métrica · Rendimiento / alcance | número (cadena) | Oficial (EN): The total number of times your ad was inserted into news feeds, on mobile and desktop. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar; no solicitable con breakdowns; Red: Facebook |
| Alcance | `reach` | Métrica · Rendimiento / alcance | número (cadena) | Cuentas únicas (estimadas) que vieron el anuncio al menos una vez. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Impresiones únicas | `unique_impressions` | Métrica · Rendimiento / alcance | número (cadena) | Oficial (EN): The number of Accounts Center accounts that saw your ads at least once. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |

### 4.4 Métrica · Costo (47)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Puja en subasta | `auction_bid` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Competitividad en subasta | `auction_competitiveness` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Puja máxima de competidores | `auction_max_competitor_bid` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por reproducción de video de 15 s | `cost_per_15_sec_video_view` | Métrica · Costo | lista<AdsActionStats> | Costo por reproducción de 15 s. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por reproducción continua de 2 s | `cost_per_2_sec_continuous_video_view` | Métrica · Costo | lista<AdsActionStats> | Costo por reproducción continua de 2 s. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por reproducción de video de 6 s | `cost_per_6_sec_video_view` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por resultado de acción | `cost_per_action_result` | Métrica · Costo | AdsActionStats | Oficial (EN): The average you paid for each action associated with your objective. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por tipo de acción (incluye CPL) | `cost_per_action_type` | Métrica · Costo | lista<AdsActionStats> | Costo medio por cada tipo de acción (lista). El CPL nativo es la entrada action_type=lead (o onsite_conversion.lead_grouped). | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Costo por clic en anuncio (in-app) | `cost_per_ad_click` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por reproducción completa | `cost_per_completed_video_view` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por contacto | `cost_per_contact` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por conversión | `cost_per_conversion` | Métrica · Costo | lista<AdsActionStats> | Costo medio por conversión. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por lead de conversión | `cost_per_conversion_lead` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por producto personalizado | `cost_per_customize_product` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por conversión (atribución DDA) | `cost_per_dda_countby_convs` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por donación | `cost_per_donate` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por permanencia | `cost_per_dwell` | Métrica · Costo | número (cadena) | Oficial (EN): The average cost per 1,000 Dwells | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por permanencia de 3 s | `cost_per_dwell_3_sec` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por permanencia de 5 s | `cost_per_dwell_5_sec` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por permanencia de 7 s | `cost_per_dwell_7_sec` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por búsqueda de ubicación | `cost_per_find_location` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por clic en el enlace | `cost_per_inline_link_click` | Métrica · Costo | número (cadena) | Costo medio por clic en el enlace. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por interacción con la publicación | `cost_per_inline_post_engagement` | Métrica · Costo | número (cadena) | Costo medio por interacción con la publicación. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por instalación acreditada por MMP | `cost_per_mmp_credited_install` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por resultado del objetivo | `cost_per_objective_result` | Métrica · Costo | lista<AdsInsightsResult> | Oficial (EN): The average cost per objective result from your ads. Objective results are what you're trying to get the most of in your ad campaign, based on the objective you selected. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por mil impresiones (in-app) | `cost_per_one_thousand_ad_impression` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por clic saliente | `cost_per_outbound_click` | Métrica · Costo | lista<AdsActionStats> | Costo medio por clic saliente. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por resultado | `cost_per_result` | Métrica · Costo | lista<AdsInsightsResult> | Costo medio por resultado según la meta de optimización. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por cita programada | `cost_per_schedule` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por prueba iniciada | `cost_per_start_trial` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por solicitud enviada | `cost_per_submit_application` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por suscripción | `cost_per_subscribe` | Métrica · Costo | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por ThruPlay | `cost_per_thruplay` | Métrica · Costo | lista<AdsActionStats> | Costo medio por ThruPlay (video visto completo o ≥15 s). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por acción total | `cost_per_total_action` | Métrica · Costo | número (cadena) | Oficial (EN): The average cost of a relevant action. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Costo por tipo de acción única | `cost_per_unique_action_type` | Métrica · Costo | lista<AdsActionStats> | Costo medio por acción única, por tipo. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por clic único (todos) | `cost_per_unique_click` | Métrica · Costo | número (cadena) | Costo medio por clic único (todos). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por conversión única | `cost_per_unique_conversion` | Métrica · Costo | lista<AdsActionStats> | Costo medio por conversión única. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por clic único en el enlace | `cost_per_unique_inline_link_click` | Métrica · Costo | número (cadena) | Costo medio por clic único en el enlace. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Costo por clic saliente único | `cost_per_unique_outbound_click` | Métrica · Costo | lista<AdsActionStats> | Costo medio por clic saliente único. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CPC (costo por clic, todos) | `cpc` | Métrica · Costo | número (cadena) | Costo medio por clic (todos) = gasto / clics. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| CPM (costo por mil impresiones) | `cpm` | Métrica · Costo | número (cadena) | Costo medio por 1.000 impresiones. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| CPP (costo por mil personas alcanzadas) | `cpp` | Métrica · Costo | número (cadena) | Costo medio por 1.000 cuentas alcanzadas. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Presupuesto de vendedor (MSA) | `msa_seller_budget` | Métrica · Costo | integer | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Gasto social | `social_spend` | Métrica · Costo | número (cadena) | Gasto en anuncios mostrados con información social. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Importe gastado | `spend` | Métrica · Costo | número (cadena) | Importe total gastado en el periodo, en la moneda de la cuenta. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Gasto de hoy | `today_spend` | Métrica · Costo | número (cadena) | Oficial (EN): How much money you've spent on your campaign, ad set or ad since 12 AM today (in your ad account's time zone). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Puja deseada | `wish_bid` | Métrica · Costo | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.5 Métrica · Clics y tráfico (30)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Acciones de clic en anuncio (in-app) | `ad_click_actions` | Métrica · Clics y tráfico | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics a la tienda de apps | `app_store_clicks` | Métrica · Clics y tráfico | número (cadena) | Oficial (EN): The number of clicks on links to an app store in your ads. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar; no solicitable con breakdowns |
| Clics en llamada a la acción | `call_to_action_clicks` | Métrica · Clics y tráfico | número (cadena) | Oficial (EN): The number of times Accounts Center accounts clicked the call-to-action button on your ad. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Clics (todos) | `clicks` | Métrica · Clics y tráfico | número (cadena) | Clics de todos los tipos (enlace, perfil, reacciones, expandir, etc.). | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Rendimiento por formato creativo: clics | `configurable_creative_format_performance_clicks` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR (todos) | `ctr` | Métrica · Clics y tráfico | número (cadena) | Porcentaje de impresiones que generaron un clic (todos). | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Clics en deep link | `deeplink_clicks` | Métrica · Clics y tráfico | número (cadena) | Oficial (EN): The number of clicks on links to specific parts of an app. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| CTR de clics en el enlace | `inline_link_click_ctr` | Métrica · Clics y tráfico | número (cadena) | Porcentaje de impresiones con clic en el enlace. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics en el enlace | `inline_link_clicks` | Métrica · Clics y tráfico | número (cadena) | Clics en enlaces del anuncio que llevan a destinos dentro o fuera de Meta. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Clics para abrir la experiencia instantánea | `instant_experience_clicks_to_open` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics para iniciar la experiencia instantánea | `instant_experience_clicks_to_start` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics salientes de la experiencia instantánea | `instant_experience_outbound_clicks` | Métrica · Clics y tráfico | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Acciones de vista de destino por clic en enlace | `landing_page_view_actions_per_link_click` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Vistas de página de destino por clic en enlace | `landing_page_view_per_link_click` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa de vistas de destino por compra | `landing_page_view_per_purchase_rate` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics en enlace por resultado | `link_clicks_per_results` | Métrica · Clics y tráfico | lista<AdsInsightsResult> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics en News Feed | `newsfeed_clicks` | Métrica · Clics y tráfico | número (cadena) | Oficial (EN): The total number of clicks your ad received in news feed, on mobile and desktop. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar; no solicitable con breakdowns; Red: Facebook |
| Clics salientes | `outbound_clicks` | Métrica · Clics y tráfico | lista<AdsActionStats> | Clics que llevan fuera de las tecnologías de Meta (lista por tipo). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR saliente | `outbound_clicks_ctr` | Métrica · Clics y tráfico | lista<AdsActionStats> | Porcentaje de impresiones con clic saliente. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Compras por clic en enlace | `purchases_per_link_click` | Métrica · Clics y tráfico | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics en tienda | `shop_clicks` | Métrica · Clics y tráfico | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics únicos (todos) | `unique_clicks` | Métrica · Clics y tráfico | número (cadena) | Personas únicas que hicieron clic (todos los tipos). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR único (todos) | `unique_ctr` | Métrica · Clics y tráfico | número (cadena) | Porcentaje de personas alcanzadas que hicieron clic (único). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR único de clics en el enlace | `unique_inline_link_click_ctr` | Métrica · Clics y tráfico | número (cadena) | Porcentaje de personas alcanzadas que hicieron clic en el enlace. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics únicos en el enlace | `unique_inline_link_clicks` | Métrica · Clics y tráfico | número (cadena) | Personas únicas que hicieron clic en el enlace. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR único de clics en enlace | `unique_link_clicks_ctr` | Métrica · Clics y tráfico | número (cadena) | CTR único de clics en enlace. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics salientes únicos | `unique_outbound_clicks` | Métrica · Clics y tráfico | lista<AdsActionStats> | Personas únicas con clics salientes. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR saliente único | `unique_outbound_clicks_ctr` | Métrica · Clics y tráfico | lista<AdsActionStats> | Porcentaje de personas alcanzadas con clic saliente. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Clics al sitio web | `website_clicks` | Métrica · Clics y tráfico | número (cadena) | Oficial (EN): The number of clicks on links to your website in your ads. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| CTR del sitio web | `website_ctr` | Métrica · Clics y tráfico | lista<AdsActionStats> | CTR hacia el sitio web, por tipo de acción. | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.6 Métrica · Engagement (20)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Acciones por impresión | `actions_per_impression` | Métrica · Engagement | número (cadena) | Oficial (EN): Total number of actions divided by the number of impessions. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Eventos de atención por impresión | `attention_events_per_impression` | Métrica · Engagement | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Eventos de atención únicos por alcance | `attention_events_unq_per_reach` | Métrica · Engagement | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Visualizaciones de tarjeta | `card_views` | Métrica · Engagement | número (cadena) | Oficial (EN): The number of times Accounts Center accounts viewed a product from your catalog in an ad. If you're using a carousel format, Accounts Center accounts may view multiple products in a single ad. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones con tiempo de atención > 10 s | `conditional_time_spent_ms_over_10s_actions` | Métrica · Engagement | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones con tiempo de atención > 15 s | `conditional_time_spent_ms_over_15s_actions` | Métrica · Engagement | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones con tiempo de atención > 2 s | `conditional_time_spent_ms_over_2s_actions` | Métrica · Engagement | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones con tiempo de atención > 3 s | `conditional_time_spent_ms_over_3s_actions` | Métrica · Engagement | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones con tiempo de atención > 6 s | `conditional_time_spent_ms_over_6s_actions` | Métrica · Engagement | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Permanencia de 3 s | `dwell_3_sec` | Métrica · Engagement | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Permanencia de 5 s | `dwell_5_sec` | Métrica · Engagement | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Permanencia de 7 s | `dwell_7_sec` | Métrica · Engagement | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Tasa de permanencia | `dwell_rate` | Métrica · Engagement | número (cadena) | Oficial (EN): The number of times someone dwells on your display ad divided by the total number of impressions | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Interacciones con la publicación | `inline_post_engagement` | Métrica · Engagement | número (cadena) | Total de acciones de interacción con la publicación del anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Seguimientos del perfil de Instagram | `instagram_profile_follow` | Métrica · Engagement | número (cadena) | Seguimientos del perfil de Instagram generados por el anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: Instagram |
| Visitas al perfil de Instagram | `instagram_profile_visits` | Métrica · Engagement | número (cadena) | Visitas al perfil de Instagram generadas por el anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: Instagram |
| Recordatorios de evento configurados (Instagram) | `instagram_upcoming_event_reminders_set` | Métrica · Engagement | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: Instagram |
| Toques en componentes interactivos | `interactive_component_tap` | Métrica · Engagement | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Detenciones del scroll (thumb stops) | `thumb_stops` | Métrica · Engagement | número (cadena) | Oficial (EN): The number of times someone dwells on your display ad. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Visualizaciones totales de tarjetas | `total_card_view` | Métrica · Engagement | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.7 Métrica · Conversiones y resultados (28)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Acciones (por tipo; incluye leads) | `actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Acciones atribuidas al anuncio (lista {action_type, value}): leads, compras, clics en enlace, mensajes, etc. | GET/POST /{act\|campaign\|adset\|ad}/insights; ✅ ya existe en la app |
| Resultados de acciones | `actions_results` | Métrica · Conversiones y resultados | AdsActionStats | Oficial (EN): The number of actions as a result of your ad. The results you see here are based on your objective. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones de impresión de anuncio (in-app) | `ad_impression_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Compras offline ajustadas | `adjusted_offline_purchase` | Métrica · Conversiones y resultados | número (cadena) | Oficial (EN): The number of purchase events that occurred offline and are attributed to your ads, after adjusting attribution settings and based on information received from your offline event set. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones avanzadas (28 días tras ver) | `advanced_actions_28d_view` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Suscripciones canceladas | `cancel_subscription_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Contactos | `contact_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Tasa de leads de conversión | `conversion_lead_rate` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Leads de conversión | `conversion_leads` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Conversiones | `conversions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Conversiones atribuidas (lista por tipo). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Productos personalizados | `customize_product_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Donaciones | `donate_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Búsquedas de ubicación | `find_location_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Tasa de resultados del objetivo | `objective_result_rate` | Métrica · Conversiones y resultados | lista<AdsInsightsResult> | Oficial (EN): The number of objective results you received divided by the number of impressions. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Resultados del objetivo | `objective_results` | Métrica · Conversiones y resultados | lista<AdsInsightsResult> | Oficial (EN): The number of responses you wanted to achieve from your ad campaign, based on your selected objective. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Compras por vista de página de destino | `purchase_per_landing_page_view` | Métrica · Conversiones y resultados | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa de respuestas calificadas (pregunta de calificación) | `qualifying_question_qualify_answer_rate` | Métrica · Conversiones y resultados | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Pagos de suscripción recurrentes | `recurring_subscription_payment_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Tasa de resultados | `result_rate` | Métrica · Conversiones y resultados | lista<AdsInsightsResult> | Oficial (EN): The percentage of results you received out of all the views of your ads. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Resultados | `results` | Métrica · Conversiones y resultados | lista<AdsInsightsResult> | Resultados según la meta de optimización. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Citas programadas | `schedule_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Pruebas iniciadas | `start_trial_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Solicitudes enviadas | `submit_application_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Suscripciones | `subscribe_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones totales | `total_actions` | Métrica · Conversiones y resultados | número (cadena) | Oficial (EN): The total number of actions Accounts Center accounts took that are attributed to your ads. Actions may include engagement, clicks or conversions. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones únicas totales | `total_unique_actions` | Métrica · Conversiones y resultados | número (cadena) | Oficial (EN): The number of Accounts Center accounts that took an action that was attributed to your ads. This metric is estimated. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Acciones únicas | `unique_actions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Personas únicas que realizaron cada tipo de acción. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Conversiones únicas | `unique_conversions` | Métrica · Conversiones y resultados | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.8 Métrica · Valor y ROAS (32)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Valor de las acciones | `action_values` | Métrica · Valor y ROAS | lista<AdsActionStats> | Valor monetario total de las conversiones atribuidas, por tipo de acción. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor medio de conversión de compras | `average_purchases_conversion_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de segmento de catálogo | `catalog_segment_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Oficial (EN): The total value of all conversions from your catalog segment attributed to your ads. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de segmento de catálogo (moneda del catálogo) | `catalog_segment_value_in_catalog_currency` | Métrica · Valor y ROAS | lista<AdsActionStats> | Oficial (EN): The total value of all conversions from your catalog segment attributed to your ads, in the same currency as the catalog. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ROAS de compras móviles (segmento de catálogo) | `catalog_segment_value_mobile_purchase_roas` | Métrica · Valor y ROAS | lista<AdsActionStats> | Oficial (EN): The total return on ad spend (ROAS) from mobile app purchases for your catalog segment. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ROAS de compras omnicanal (segmento de catálogo) | `catalog_segment_value_omni_purchase_roas` | Métrica · Valor y ROAS | lista<AdsActionStats> | Oficial (EN): The total return on ad spend (ROAS) from all purchases for your catalog segment. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ROAS de compras web (segmento de catálogo) | `catalog_segment_value_website_purchase_roas` | Métrica · Valor y ROAS | lista<AdsActionStats> | Oficial (EN): The total return on ad spend (ROAS) from website purchases for your catalog segment. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de acciones con atribución configurable | `configurable_attribution_actionvalue` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de contactos | `contact_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor de conversiones | `conversion_values` | Métrica · Valor y ROAS | lista<AdsActionStats> | Valor de las conversiones (lista por tipo). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: valor de compras en app | `converted_product_app_custom_event_fb_mobile_purchase_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: valor de compras offline | `converted_product_offline_purchase_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: valor de compras omnicanal | `converted_product_omni_purchase_values` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: valor | `converted_product_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Oficial (EN): The value of purchases recorded by your merchant partner's pixel or app SDK for a given product ID and driven by your ads. Has to be used together with converted product ID breakdown. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: valor de compras web (píxel) | `converted_product_website_pixel_purchase_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: valor de compras en app | `converted_promoted_product_app_custom_event_fb_mobile_purchase_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: valor de compras offline | `converted_promoted_product_offline_purchase_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: valor de compras omnicanal | `converted_promoted_product_omni_purchase_values` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: valor | `converted_promoted_product_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: valor de compras web (píxel) | `converted_promoted_product_website_pixel_purchase_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de productos personalizados | `customize_product_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor de donaciones | `donate_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor de búsquedas de ubicación | `find_location_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ROAS de compras en app móvil | `mobile_app_purchase_roas` | Métrica · Valor y ROAS | lista<AdsActionStats> | ROAS de compras en app móvil. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ROAS de compras | `purchase_roas` | Métrica · Valor y ROAS | lista<AdsActionStats> | Retorno del gasto publicitario de compras (valor de compras / gasto). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Indicador de rendimiento de valores de resultado | `result_values_performance_indicator` | Métrica · Valor y ROAS | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Valor de citas programadas | `schedule_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor de pruebas iniciadas | `start_trial_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor de solicitudes enviadas | `submit_application_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor de suscripciones | `subscribe_value` | Métrica · Valor y ROAS | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Valor total de acciones | `total_action_value` | Métrica · Valor y ROAS | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| ROAS de compras en sitio web | `website_purchase_roas` | Métrica · Valor y ROAS | lista<AdsActionStats> | ROAS de compras en el sitio web (píxel). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.9 Métrica · Video (27)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Tiempo de reproducción agregado por alcance | `aggregated_play_time_per_reach` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Porcentaje medio visto de la experiencia instantánea | `canvas_avg_view_percent` | Métrica · Video | número (cadena) | Oficial (EN): The average percentage of the Instant Experience that Accounts Center accounts saw. An Instant Experience is a screen that opens after someone interacts with your ad on a mobile device. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tiempo medio de visualización de la experiencia instantánea | `canvas_avg_view_time` | Métrica · Video | número (cadena) | Oficial (EN): The average total time, in seconds, that Accounts Center accounts spent viewing an Instant Experience. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Duración media del juego (anuncio jugable) | `playable_average_game_length` | Métrica · Video | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa de inicio de juego (anuncio jugable) | `playable_game_start_rate` | Métrica · Video | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones continuas de 2 s únicas | `unique_video_continuous_2_sec_watched_actions` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de 15 s únicas | `unique_video_view_15_sec` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video de 15 s | `video_15_sec_watched_actions` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video de 30 s | `video_30_sec_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones de al menos 30 s (o completas si es más corto). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video de 6 s | `video_6_sec_watched_actions` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tiempo medio de reproducción del video | `video_avg_time_watched_actions` | Métrica · Video | lista<AdsActionStats> | Tiempo medio de reproducción del video. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones completas de video | `video_complete_watched_actions` | Métrica · Video | lista<AdsActionStats> | Oficial (EN): This shows the number of total views of at least 30 seconds or to the end of your video, whichever occurs first. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Reproducciones completas o de 15 s | `video_completed_view_or_15s_passed_actions` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Reproducciones continuas de 2 s | `video_continuous_2_sec_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones continuas de al menos 2 s. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video hasta el 100% | `video_p100_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones hasta el 100%. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video hasta el 25% | `video_p25_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones hasta el 25% de la duración. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video hasta el 50% | `video_p50_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones hasta el 50%. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video hasta el 75% | `video_p75_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones hasta el 75%. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video hasta el 95% | `video_p95_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones hasta el 95%. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones de video | `video_play_actions` | Métrica · Video | lista<AdsActionStats> | Veces que el video empezó a reproducirse. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Curva de reproducción del video | `video_play_curve_actions` | Métrica · Video | lista<AdsHistogramStats> | Curva de retención de reproducción (histograma). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Retención del video 0–15 s | `video_play_retention_0_to_15s_actions` | Métrica · Video | lista<AdsHistogramStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Retención del video 20–60 s | `video_play_retention_20_to_60s_actions` | Métrica · Video | lista<AdsHistogramStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Gráfico de retención del video | `video_play_retention_graph_actions` | Métrica · Video | lista<AdsHistogramStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| ThruPlays | `video_thruplay_watched_actions` | Métrica · Video | lista<AdsActionStats> | Reproducciones completas o de al menos 15 s. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tiempo total de reproducción del video | `video_time_watched_actions` | Métrica · Video | lista<AdsActionStats> | Tiempo total de reproducción. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Reproducciones por impresión | `video_view_per_impression` | Métrica · Video | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.10 Métrica · Calidad / rankings (4)

> Las métricas de "rating" de Meta son los tres rankings de diagnóstico (`quality_ranking`, `engagement_rate_ranking`, `conversion_rate_ranking`), a nivel de anuncio. Valores: `ABOVE_AVERAGE`, `AVERAGE`, `BELOW_AVERAGE_35`, `BELOW_AVERAGE_20`, `BELOW_AVERAGE_10` (y `UNKNOWN` sin datos suficientes). ⚠️ `relevance_score` ya no aparece entre los campos de la referencia v27; solo se menciona en la guía de desgloses como campo que no se puede pedir con breakdowns. Los rankings son su sustituto vigente.

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Ranking de tasa de conversión | `conversion_rate_ranking` | Métrica · Calidad / rankings | texto | Tasa de conversión esperada frente a anuncios con la misma meta de optimización. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ranking de tasa de interacción | `engagement_rate_ranking` | Métrica · Calidad / rankings | texto | Tasa de interacción esperada frente a la competencia (mismos valores de ranking). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Puntuación de oportunidad (L4) | `opportunity_score_l4` | Métrica · Calidad / rankings | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ranking de calidad | `quality_ranking` | Métrica · Calidad / rankings | texto | Calidad percibida del anuncio frente a anuncios que compiten por la misma audiencia (ABOVE_AVERAGE, AVERAGE, BELOW_AVERAGE_35/20/10). Reemplaza a relevance_score. | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.11 Métrica · Marca (recuerdo) (7)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Costo por persona que recuerda el anuncio (estimado) | `cost_per_estimated_ad_recallers` | Métrica · Marca (recuerdo) | número (cadena) | Costo por persona que se estima recuerda el anuncio. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa estimada de recuerdo del anuncio | `estimated_ad_recall_rate` | Métrica · Marca (recuerdo) | número (cadena) | Tasa estimada de recuerdo del anuncio (personas que recuerdan / alcance). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa estimada de recuerdo (límite inferior) | `estimated_ad_recall_rate_lower_bound` | Métrica · Marca (recuerdo) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa estimada de recuerdo (límite superior) | `estimated_ad_recall_rate_upper_bound` | Métrica · Marca (recuerdo) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Personas que recuerdan el anuncio (estimado) | `estimated_ad_recallers` | Métrica · Marca (recuerdo) | número (cadena) | Personas que se estima recordarían el anuncio si se les pregunta en 2 días. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Personas que recuerdan el anuncio (límite inferior) | `estimated_ad_recallers_lower_bound` | Métrica · Marca (recuerdo) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Personas que recuerdan el anuncio (límite superior) | `estimated_ad_recallers_upper_bound` | Métrica · Marca (recuerdo) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.12 Métrica · Mensajería (WhatsApp / Messenger) (17)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Costo por mensaje entregado | `cost_per_message_delivered` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Costo medio por mensaje entregado. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Referencia de tasa de clics (mensajes de marketing) | `marketing_messages_click_rate_benchmark` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Costo por mensaje de marketing entregado | `marketing_messages_cost_per_delivered` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Gasto / mensajes de marketing entregados. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Costo por clic en botón de enlace (mensajes de marketing) | `marketing_messages_cost_per_link_btn_click` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Mensajes de marketing entregados | `marketing_messages_delivered` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Mensajes de marketing (WhatsApp) entregados. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar; Red: WhatsApp (Marketing Messages) |
| Tasa de entrega de mensajes de marketing | `marketing_messages_delivery_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Oficial (EN): The number of messages delivered divided by the number of messages sent. Some messages may not be delivered, such as when a customer's device is out of service. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Tasa de clics en botón de enlace (mensajes de marketing) | `marketing_messages_link_btn_click_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Clics en botón de enlace / mensajes entregados. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Tasa de visualización de medios (mensajes de marketing) | `marketing_messages_media_view_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Tasa de clics en botón de llamada (mensajes de marketing) | `marketing_messages_phone_call_btn_click_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Tasa de clics en respuesta rápida (mensajes de marketing) | `marketing_messages_quick_reply_btn_click_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Tasa de lectura de mensajes de marketing | `marketing_messages_read_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Mensajes de marketing leídos / entregados. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Referencia de tasa de lectura (mensajes de marketing) | `marketing_messages_read_rate_benchmark` | Métrica · Mensajería (WhatsApp / Messenger) | texto | Oficial (EN): We calculate this metric as the 75th percentile of read rates across similar businesses, representing the percentage of messages read out of total messages delivered. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar; Red: WhatsApp (Marketing Messages) |
| Gasto en mensajes de marketing | `marketing_messages_spend` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Gasto en mensajes de marketing. | GET/POST /{act\|campaign\|adset\|ad}/insights; Red: WhatsApp (Marketing Messages) |
| Mensajes entregados | `messages_delivered` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Mensajes entregados (anuncios/mensajes de marketing). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| CTR de mensajes entregados | `messages_delivered_ctr` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Oficial (EN): The percentage of marketing messages that received a link click out of the total number of marketing messages that were delivered. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Compras detectadas en mensajería (deduplicadas) | `onsite_conversion_messaging_detected_purchase_deduped` | Métrica · Mensajería (WhatsApp / Messenger) | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Tasa de lectura | `read_rate` | Métrica · Mensajería (WhatsApp / Messenger) | número (cadena) | Oficial (EN): The percentage of marketing messages that were read out of the total number of marketing messages that were delivered. | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.13 Métrica · Catálogo y productos (14)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Acciones de segmento de catálogo | `catalog_segment_actions` | Métrica · Catálogo y productos | lista<AdsActionStats> | Oficial (EN): The number of actions performed attributed to your ads promoting your catalog segment, broken down by action type. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: compras en app | `converted_product_app_custom_event_fb_mobile_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: compras offline | `converted_product_offline_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: compras omnicanal | `converted_product_omni_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: cantidad | `converted_product_quantity` | Métrica · Catálogo y productos | lista<AdsActionStats> | Oficial (EN): The number of products purchased which are recorded by your merchant partner's pixel or app SDK for a given product ID and driven by your ads. | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto convertido: compras web (píxel) | `converted_product_website_pixel_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: compras en app | `converted_promoted_product_app_custom_event_fb_mobile_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: compras offline | `converted_promoted_product_offline_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: compras omnicanal | `converted_promoted_product_omni_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: cantidad | `converted_promoted_product_quantity` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Producto promocionado convertido: compras web (píxel) | `converted_promoted_product_website_pixel_purchase` | Métrica · Catálogo y productos | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Visualizaciones de producto | `product_views` | Métrica · Catálogo y productos | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Resultado del conjunto de productos promocionado | `promoted_product_set_result` | Métrica · Catálogo y productos | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Compras asistidas por Shops | `shops_assisted_purchases` | Métrica · Catálogo y productos | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.14 Métrica · Creatividad (5)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Datos de diversidad creativa | `creative_diversity_data` | Métrica · Creatividad | lista<CreativeDiversityData> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Etiqueta de diversidad creativa | `creative_diversity_label` | Métrica · Creatividad | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Puntuación de diversidad creativa | `creative_diversity_score` | Métrica · Creatividad | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Resumen de fatiga creativa | `creative_fatigue_summary` | Métrica · Creatividad | lista<CreativeFatigueSummary> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Anuncios con fatiga creativa | `creative_fatigued_ads` | Métrica · Creatividad | lista<CreativeFatiguedAds> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.15 Métrica · Apps / SKAdNetwork (4)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Instalaciones acreditadas por MMP | `mmp_credited_install` | Métrica · Apps / SKAdNetwork | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Postbacks totales (SKAN) | `total_postbacks` | Métrica · Apps / SKAdNetwork | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Postbacks detallados (SKAN) | `total_postbacks_detailed` | Métrica · Apps / SKAdNetwork | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Postbacks detallados v4 (SKAN) | `total_postbacks_detailed_v4` | Métrica · Apps / SKAdNetwork | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |

### 4.16 Métrica · Atribución avanzada / configurables (31)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Configuración de atribución del evento ancla | `anchor_event_attribution_setting` | Métrica · Atribución avanzada / configurables | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Indicador de rendimiento del evento ancla | `anchor_events_performance_indicator` | Métrica · Atribución avanzada / configurables | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Acciones con atribución configurable | `configurable_attribution_action` | Métrica · Atribución avanzada / configurables | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance de superposición de audiencias | `configurable_audience_overlap_reach` | Métrica · Atribución avanzada / configurables | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Superposición de audiencias: acciones de conversión | `configurable_audience_overlap_with_conv_action` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Superposición de audiencias: convertidores | `configurable_audience_overlap_with_conv_converters` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Superposición de audiencias: costo de exposición | `configurable_audience_overlap_with_conv_exposure_cost` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Superposición de audiencias: impresiones de exposición | `configurable_audience_overlap_with_conv_exposure_impressions` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Superposición de audiencias: alcance de exposición | `configurable_audience_overlap_with_conv_exposure_reach` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Rendimiento por formato creativo: n.º de conjuntos | `configurable_creative_format_performance_adset_count` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Rendimiento por formato creativo: conversiones | `configurable_creative_format_performance_conversions` | Métrica · Atribución avanzada / configurables | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Rendimiento por formato creativo: convertidores | `configurable_creative_format_performance_converters` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Rendimiento por formato creativo: impresiones | `configurable_creative_format_performance_impressions` | Métrica · Atribución avanzada / configurables | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Rendimiento por formato creativo: gasto | `configurable_creative_format_performance_spend` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ubicación (PTC): conversiones | `configurable_placement_ptc_conversions` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ubicación (PTC): convertidores | `configurable_placement_ptc_converters` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Ubicación (PTC): alcance | `configurable_placement_ptc_reach` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance por frecuencia: acciones | `configurable_reachbyfrequency_action` | Métrica · Atribución avanzada / configurables | lista<AdsActionStats> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance por frecuencia: n.º de convertidores | `configurable_reachbyfrequency_converters_count` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Alcance por frecuencia: costo de impresiones | `configurable_reachbyfrequency_impressions_cost` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance por frecuencia: n.º de impresiones | `configurable_reachbyfrequency_impressions_count` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Alcance por frecuencia: alcance | `configurable_reachbyfrequency_reach` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Conversiones (atribución DDA) | `dda_countby_convs` | Métrica · Atribución avanzada / configurables | número (cadena) | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Resultados (atribución DDA) | `dda_results` | Métrica · Atribución avanzada / configurables | lista<AdsInsightsDdaResult> | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Proporción de deduplicación (1.ª fuente) | `deduping_1st_source_ratio` | Métrica · Atribución avanzada / configurables | número (cadena) | Oficial (EN): This is the auction removal rate for the ad set with the highest amount of audience overlap with the selected ad set. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Proporción de deduplicación (2.ª fuente) | `deduping_2nd_source_ratio` | Métrica · Atribución avanzada / configurables | número (cadena) | Oficial (EN): This is the auction removal rate for the ad set with the second highest amount of audience overlap with the selected ad set. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Proporción de deduplicación (3.ª fuente) | `deduping_3rd_source_ratio` | Métrica · Atribución avanzada / configurables | número (cadena) | Oficial (EN): This is the auction removal rate for the ad set with the third highest amount of audience overlap with the selected ad set. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Proporción de deduplicación | `deduping_ratio` | Métrica · Atribución avanzada / configurables | número (cadena) | Oficial (EN): The total auction removal rate is the percentage of auctions that an ad set did not compete in due to audience overlap with other ad sets. | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Configuración de atribución multievento | `multi_event_conversion_attribution_setting` | Métrica · Atribución avanzada / configurables | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights |
| Indicador de rendimiento | `performance_indicator` | Métrica · Atribución avanzada / configurables | texto | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |
| Conversiones de atribución privada | `private_attribution_conversions` | Métrica · Atribución avanzada / configurables | unsigned integer | Sin descripción en la referencia oficial (el nombre técnico es la definición). | GET/POST /{act\|campaign\|adset\|ad}/insights; ⚠️ solo en la referencia .md (ejemplos v25.0); no figura en la tabla v27 — validar antes de usar |

## 5. Desgloses (breakdowns) y combinaciones válidas

Valores de `breakdowns` aceptados en v27.0 (100) y de `action_breakdowns` (16). Se exportan como columnas de dimensión.

### 5.1 `breakdowns`

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Dominio de extensión del anuncio | `ad_extension_domain` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| URL de extensión del anuncio | `ad_extension_url` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de formato | `ad_format_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the ad format asset involved in impression, click, or action. | breakdowns= |
| Región del clic de afiliado | `affiliate_click_region` | Dimensión · Geografía | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| URL de enlace de afiliado | `affiliate_link_url` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Edad | `age` | Dimensión · Demografía | texto (valor de dimensión) | Rango de edad de las personas alcanzadas (p. ej. 25-34). | breakdowns=; ✅ ya existe en la app |
| ID de la app | `app_id` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Oficial (EN): The ID of the application associated with the ad account or campaign requested. The application information, including its ID, is viewable in the App Dashboard. | breakdowns= |
| Recurso de texto principal | `body_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the body asset involved in impression, click, or action. | breakdowns= |
| Objetivo del anuncio | `breakdown_ad_objective` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID de anuncio de reporte | `breakdown_reporting_ad_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de llamada a la acción | `call_to_action_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the call to action asset involved in impression, click, or action. | breakdowns= |
| Valor de conversión aproximado (SKAN) | `coarse_conversion_value` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Mercado comScore | `comscore_market` | Dimensión · Geografía | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns=; requiere habilitar en feature-settings |
| País | `country` | Dimensión · Geografía | texto (valor de dimensión) | País (código ISO de 2 letras). | breakdowns=; ✅ ya existe en la app |
| ID de recurso de automatización creativa | `creative_automation_asset_id` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the media asset used in your ad. Use this breakdown to group results by the image or video that was delivered. | breakdowns= |
| Tipo de recurso de relajación creativa | `creative_relaxation_asset_type` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Territorios del anunciante (CRM) | `crm_advertiser_l12_territory_ids` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Subvertical del anunciante (CRM) | `crm_advertiser_subvertical_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Vertical del anunciante (CRM) | `crm_advertiser_vertical_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Anunciante final (CRM) | `crm_ult_advertiser_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de descripción | `description_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the description asset involved in impression, click, or action. | breakdowns= |
| ID de publicación existente | `existing_post_id` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tipo de fidelidad (SKAN) | `fidelity_type` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tipo de recurso de formato flexible | `flexible_format_asset_type` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tipo de recurso de IA generativa | `gen_ai_asset_type` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Género | `gender` | Dimensión · Demografía | texto (valor de dimensión) | Género: male, female o unknown. | breakdowns=; ✅ ya existe en la app |
| HSID (SKAN) | `hsid` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de imagen | `image_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the image asset involved in impression, click, or action. | breakdowns= |
| Dispositivo de la impresión | `impression_device` | Dimensión · Plataforma / ubicación | texto (valor de dimensión) | Dispositivo concreto donde se vio la impresión (iphone, android_smartphone, desktop…). | breakdowns=; requiere habilitar en feature-settings |
| Tipo de seguidor (anuncios de Instagram) | `instagram_ads_follow_type` | Dimensión · Instagram | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns=; Red: Instagram |
| Tipo de producto de medio (anuncios de Instagram) | `instagram_ads_instagram_media_product_type` | Dimensión · Instagram | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns=; Red: Instagram |
| Antigüedad de la publicación (anuncios de Instagram) | `instagram_ads_time_since_creation_bucket` | Dimensión · Instagram | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns=; Red: Instagram |
| ID interno de campaña | `internal_campaign_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Avance automático | `is_auto_advance` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID de conversión modelado | `is_conversion_id_modeled` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Oficial (EN): A boolean flag that indicates whether the `conversion_bits` are modeled. A `0` indicates `conversion_bits` aren't modeled, and a `1` indicates that `conversion_bits` are modeled. | breakdowns= |
| Mostrado como anuncio omitible diferido | `is_rendered_as_delayed_skip_ad` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Destino de llegada | `landing_destination` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de URL | `link_url_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the URL asset involved in impression, click, or action. | breakdowns= |
| Destino de llegada (MDSA) | `mdsa_landing_destination` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| URL del recurso multimedia | `media_asset_url` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Creador del medio | `media_creator` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| URL de destino del medio | `media_destination_url` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Formato del medio | `media_format` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID del medio | `media_id` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| URL de origen del medio | `media_origin_url` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Texto del medio | `media_text_content` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tipo de medio | `media_type` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Nombre de vendedor (MSA) | `msa_seller_name` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Usuario IG del creador (anuncios de socio) | `pa_creator_ig_handle` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The Instagram handle of the creator or partner whose identity your partnership ad ran with, for example `@example_creator`. See Partnership ads creator breakdown. | breakdowns=; Red: Instagram |
| Índice de secuencia de postback (SKAN) | `postback_sequence_index` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Marca del producto | `product_brand_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Categoría del producto | `product_category_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Etiqueta personalizada 0 | `product_custom_label_0_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Etiqueta personalizada 1 | `product_custom_label_1_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Etiqueta personalizada 2 | `product_custom_label_2_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Etiqueta personalizada 3 | `product_custom_label_3_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Etiqueta personalizada 4 | `product_custom_label_4_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID de contenido del grupo de productos | `product_group_content_id_breakdown` | Dimensión · Catálogo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID de producto | `product_id` | Dimensión · Catálogo | texto (valor de dimensión) | Oficial (EN): The ID of the product involved in impression, click, or action. | breakdowns= |
| Redescarga (SKAN) | `redownload` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Región | `region` | Dimensión · Geografía | texto (valor de dimensión) | Región/estado/provincia. | breakdowns=; ✅ ya existe en la app; no devuelve acciones fuera de Meta (tipo 1) |
| Tema UGC (RTA) | `rta_ugc_topic` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Fuente de señal | `signal_source` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID de campaña SKAN | `skan_campaign_id` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Oficial (EN): The raw campaign ID received as a part of Skan postback from iOS 15+. Note: This breakdown is only supported by the `total_postbacks_detailed` field. | breakdowns= |
| ID de conversión SKAN | `skan_conversion_id` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Oficial (EN): The assigned Conversion ID (also referred to as Priority ID) of the event or event bundle configured in the application's SKAdNetwork configuration schema. | breakdowns= |
| Versión de SKAdNetwork | `skan_version` | Dimensión · Apps / SKAN | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Modelo de atribución (SOT) | `sot_attribution_model_type` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Ventana de atribución (SOT) | `sot_attribution_window` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Canal (SOT) | `sot_channel` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tipo de evento (SOT) | `sot_event_type` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Fuente (SOT) | `sot_source` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de título | `title_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the title asset involved in impression, click, or action. | breakdowns= |
| ID de persona de usuario | `user_persona_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Nombre de persona de usuario | `user_persona_name` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Recurso de video | `video_asset` | Dimensión · Creatividad | texto (valor de dimensión) | Oficial (EN): The ID of the video asset involved in impression, click, or action. | breakdowns= |
| Código postal | `zip` | Dimensión · Geografía | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID del conjunto de reglas | `rule_set_id` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Nombre del conjunto de reglas | `rule_set_name` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| DMA (área de mercado EE. UU.) | `dma` | Dimensión · Geografía | texto (valor de dimensión) | Área de mercado designada (EE. UU.). | breakdowns=; no devuelve acciones fuera de Meta (tipo 1) |
| Valor de frecuencia | `frequency_value` | Dimensión · Otros | texto (valor de dimensión) | Número de veces que se vio el anuncio (bucket de frecuencia). | breakdowns=; requiere habilitar en feature-settings |
| Segmento de superposición | `overlap_segment` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Marca comprada | `purchased_brand` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Categoría comprada | `purchased_category` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Ruta de ubicación | `placement_path` | Dimensión · Plataforma / ubicación | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Clasificación de formato creativo | `creative_format_classification` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Hora del día (zona del anunciante) | `hourly_stats_aggregated_by_advertiser_time_zone` | Dimensión · Tiempo | texto (valor de dimensión) | Franja horaria según la zona horaria del anunciante. | breakdowns=; no devuelve acciones fuera de Meta (tipo 1) |
| Hora del día (zona del público) | `hourly_stats_aggregated_by_audience_time_zone` | Dimensión · Tiempo | texto (valor de dimensión) | Franja horaria según la zona horaria del público. | breakdowns=; requiere habilitar en feature-settings; no devuelve acciones fuera de Meta (tipo 1) |
| Marketing Mix Modeling (MMM) | `mmm` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| ID de página de lugar | `place_page_id` | Dimensión · Geografía | texto (valor de dimensión) | Oficial (EN): The ID of the place page involved in impression or click. Note: Account-level insights and `page_place_id` are not compatible with each other, so they cannot be queried together. | breakdowns= |
| Plataforma (red de Meta) | `publisher_platform` | Dimensión · Plataforma / ubicación | texto (valor de dimensión) | Red de Meta donde se mostró: facebook, instagram, messenger, audience_network, threads. | breakdowns=; ✅ ya existe en la app |
| Ubicación en la plataforma | `platform_position` | Dimensión · Plataforma / ubicación | texto (valor de dimensión) | Ubicación dentro de la red (feed, story, reels, threads_feed…). | breakdowns= |
| Plataforma del dispositivo | `device_platform` | Dimensión · Plataforma / ubicación | texto (valor de dimensión) | Tipo de dispositivo: mobile_app, mobile_web, desktop. | breakdowns=; ✅ ya existe en la app |
| Tipo de contenido del evento estándar | `standard_event_content_type` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Destino de conversión | `conversion_destination` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Grupo de fuente de señal | `signal_source_bucket` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tema en tendencia de Reels | `reels_trending_topic` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Nombre del botón (mensajes de marketing) | `marketing_messages_btn_name` | Dimensión · Otros | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns=; Red: WhatsApp (Marketing Messages) |
| Detalles de huella creativa | `creative_fingerprint_details` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Tipo de medio de la creatividad | `creative_media_type_breakdown` | Dimensión · Creatividad | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |
| Hora de visualización de la impresión (zona del anunciante) | `impression_view_time_advertiser_hour_v2` | Dimensión · Tiempo | texto (valor de dimensión) | Valor de desglose listado en la referencia v27 (sin descripción ampliada). | breakdowns= |

### 5.2 `action_breakdowns`

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Dispositivo de la conversión | `action_device` | Dimensión · Acción | texto | Oficial (EN): The device on which the conversion event you're tracking occurred. For example, \"Desktop\" if someone converted on a desktop computer. | action_breakdowns= (requiere `actions`); acciones web fuera de Meta sin valor de desglose (tipo 2) |
| Destino de conversión | `conversion_destination` | Dimensión · Acción | texto | Valor de action_breakdowns listado en la referencia v27. | action_breakdowns= (requiere `actions`) |
| ID de persona coincidente | `matched_persona_id` | Dimensión · Acción | texto | Valor de action_breakdowns listado en la referencia v27. | action_breakdowns= (requiere `actions`) |
| Nombre de persona coincidente | `matched_persona_name` | Dimensión · Acción | texto | Valor de action_breakdowns listado en la referencia v27. | action_breakdowns= (requiere `actions`) |
| Grupo de fuente de señal | `signal_source_bucket` | Dimensión · Acción | texto | Valor de action_breakdowns listado en la referencia v27. | action_breakdowns= (requiere `actions`) |
| Tipo de contenido del evento estándar | `standard_event_content_type` | Dimensión · Acción | texto | Valor de action_breakdowns listado en la referencia v27. | action_breakdowns= (requiere `actions`) |
| Componente de experiencia instantánea | `action_canvas_component_name` | Dimensión · Acción | texto | Oficial (EN): Name of a component within a Canvas ad. | action_breakdowns= (requiere `actions`); acciones web fuera de Meta sin valor de desglose (tipo 2) |
| ID de tarjeta de carrusel | `action_carousel_card_id` | Dimensión · Acción | texto | Oficial (EN): The ID of the specific carousel card that people engaged with when they saw your ad. | action_breakdowns= (requiere `actions`); acciones web fuera de Meta sin valor de desglose (tipo 2) |
| Nombre de tarjeta de carrusel | `action_carousel_card_name` | Dimensión · Acción | texto | Oficial (EN): The specific carousel card that people engaged with when they saw your ad. The cards are identified by their headlines. | action_breakdowns= (requiere `actions`); acciones web fuera de Meta sin valor de desglose (tipo 2) |
| Destino de la acción | `action_destination` | Dimensión · Acción | texto | Oficial (EN): The destination where people go after clicking on your ad. The destination can be your Facebook Page, an external URL for your conversion pixel, or an app configured with the softw… | action_breakdowns= (requiere `actions`); acciones web fuera de Meta sin valor de desglose (tipo 2) |
| Reacción | `action_reaction` | Dimensión · Acción | texto | Oficial (EN): The number of reactions on your ads or boosted posts. The reactions button on an ad allows people to share different reactions on its content: Like, Love, Haha, Wow, Sad, or Angry. | action_breakdowns= (requiere `actions`) |
| ID del destino de la acción | `action_target_id` | Dimensión · Acción | texto | Oficial (EN): The ID of destination where people go after clicking on your ad. This could be your Facebook Page, an external URL for your conversion pixel or an app configured with the software… | action_breakdowns= (requiere `actions`); acciones web fuera de Meta sin valor de desglose (tipo 2) |
| Tipo de acción | `action_type` | Dimensión · Acción | texto | Oficial (EN): The kind of actions taken on your ad, Page, app, or event after your ad was served to someone, even if they didn't click on it. | action_breakdowns= (requiere `actions`) |
| Sonido del video (on/off) | `action_video_sound` | Dimensión · Acción | texto | Oficial (EN): The sound status (on/off) when someone plays your video ad. | action_breakdowns= (requiere `actions`) |
| Tipo de métrica de video | `action_video_type` | Dimensión · Acción | texto | Oficial (EN): Video metrics breakdown. | action_breakdowns= (requiere `actions`) |
| Asistido por IA de negocio | `is_business_ai_assisted` | Dimensión · Acción | texto | Valor de action_breakdowns listado en la referencia v27. | action_breakdowns= (requiere `actions`) |

### 5.3 Combinaciones permitidas (guía oficial "Combining breakdowns")

Solo algunas permutaciones están disponibles. Las marcadas con * se pueden unir con `action_type`, `action_target_id` y `action_destination`:

- `action_type` *
- `action_target_id` *
- `action_device` *
- `action_device, impression_device` *
- `action_device, publisher_platform` *
- `action_device, publisher_platform, impression_device` *
- `action_device, publisher_platform, platform_position` *
- `action_device, publisher_platform, platform_position, impression_device` *
- `action_reaction`
- `action_type, action_reaction`
- `age` *
- `gender` *
- `age, gender` *
- `app_id, skan_conversion_id`
- `country` *
- `region` *
- `publisher_platform` *
- `publisher_platform, impression_device` *
- `publisher_platform, platform_position` *
- `publisher_platform, platform_position, impression_device` *
- `product_id` *
- `hourly_stats_aggregated_by_advertiser_time_zone` *
- `hourly_stats_aggregated_by_audience_time_zone` *
- `action_carousel_card_id / action_carousel_card_name` (solo o con `impression_device`, `country`, `age`, `gender`, `age, gender`)
- `action_converted_product_id` y `action_type, action_converted_product_id` (disponibilidad limitada, anuncios colaborativos)

**Limitaciones:** los campos `video_*` no se pueden pedir con desgloses horarios; `video_avg_time_watched_actions` no se puede pedir con `region`; `pa_creator_ig_handle` no se combina con otros desgloses; `app_store_clicks`, `newsfeed_avg_position`, `newsfeed_clicks`, `newsfeed_impressions` y `relevance_score` no se pueden pedir con desgloses. Desde el 10 de junio de 2025, `reach` (y `frequency`, `cpp`) no se devuelve en consultas con desgloses y fechas de inicio de más de 13 meses (salvo con trabajos asíncronos, 10 por cuenta y día).

Valores de `publisher_platform` que aparecen en la documentación: `facebook`, `instagram`, `messenger`, `audience_network`, `threads` (con `platform_position = threads_feed`).

## 6. Tipos de acción (action_type) y ventanas de atribución

Valores de `action_type` documentados en **AdsActionStats** (aparecen dentro de `actions`, `unique_actions`, `action_values`, `cost_per_action_type`, `conversions`, etc.). El ETL debe aplanar cada uno como columna.

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Logros desbloqueados en app | `app_custom_event.fb_mobile_achievement_unlocked` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Feature Unlocks | dentro de actions / cost_per_action_type |
| Inicios de app | `app_custom_event.fb_mobile_activate_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Starts | dentro de actions / cost_per_action_type |
| Info de pago añadida en app | `app_custom_event.fb_mobile_add_payment_info` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Payment Details | dentro de actions / cost_per_action_type |
| Añadidos al carrito en app | `app_custom_event.fb_mobile_add_to_cart` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Adds To Cart | dentro de actions / cost_per_action_type |
| Añadidos a lista de deseos en app | `app_custom_event.fb_mobile_add_to_wishlist` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Adds to Wishlist | dentro de actions / cost_per_action_type |
| Registros en app | `app_custom_event.fb_mobile_complete_registration` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Registrations | dentro de actions / cost_per_action_type |
| Visualizaciones de contenido en app | `app_custom_event.fb_mobile_content_view` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Content Views | dentro de actions / cost_per_action_type |
| Pagos iniciados en app | `app_custom_event.fb_mobile_initiated_checkout` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Checkouts | dentro de actions / cost_per_action_type |
| Niveles alcanzados en app | `app_custom_event.fb_mobile_level_achieved` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Achievements | dentro de actions / cost_per_action_type |
| Compras en app | `app_custom_event.fb_mobile_purchase` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Purchases | dentro de actions / cost_per_action_type |
| Valoraciones en app | `app_custom_event.fb_mobile_rate` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Ratings | dentro de actions / cost_per_action_type |
| Búsquedas en app | `app_custom_event.fb_mobile_search` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Searchs | dentro de actions / cost_per_action_type |
| Créditos gastados en app | `app_custom_event.fb_mobile_spent_credits` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Credit Spends | dentro de actions / cost_per_action_type |
| Tutoriales completados en app | `app_custom_event.fb_mobile_tutorial_completion` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Tutorial Completions | dentro de actions / cost_per_action_type |
| Otras acciones en app | `app_custom_event.other` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Other Mobile App Actions | dentro de actions / cost_per_action_type |
| Instalaciones de app | `app_install` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): App Installs | dentro de actions / cost_per_action_type |
| Usos de app | `app_use` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): App Uses | dentro de actions / cost_per_action_type |
| Check-ins | `checkin` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Check-ins | dentro de actions / cost_per_action_type |
| Comentarios en publicación | `comment` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Post Comments | dentro de actions / cost_per_action_type |
| Créditos gastados | `credit_spent` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Credit Spends | dentro de actions / cost_per_action_type |
| Partidas jugadas | `games.plays` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Game Plays | dentro de actions / cost_per_action_type |
| Vistas de página de destino | `landing_page_view` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Landing Page Views | dentro de actions / cost_per_action_type |
| Me gusta de la página | `like` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Page Likes | dentro de actions / cost_per_action_type |
| Clics en el enlace | `link_click` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Link Clicks | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json) |
| Instalaciones de app móvil | `mobile_app_install` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Installs | dentro de actions / cost_per_action_type |
| Conversión personalizada | `offsite_conversion.custom.<custom_conv_id>` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Custom Conversions defined by the advertiser | dentro de actions / cost_per_action_type |
| Info de pago añadida (píxel) | `offsite_conversion.fb_pixel_add_payment_info` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Adds Payment Info | dentro de actions / cost_per_action_type |
| Añadidos al carrito (píxel) | `offsite_conversion.fb_pixel_add_to_cart` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Adds To Cart | dentro de actions / cost_per_action_type |
| Añadidos a lista de deseos (píxel) | `offsite_conversion.fb_pixel_add_to_wishlist` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Adds To Wishlist | dentro de actions / cost_per_action_type |
| Registros completados (píxel) | `offsite_conversion.fb_pixel_complete_registration` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Completed Registration | dentro de actions / cost_per_action_type |
| Eventos personalizados (píxel) | `offsite_conversion.fb_pixel_custom` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Custom pixel events defined by the advertiser | dentro de actions / cost_per_action_type |
| Pagos iniciados (píxel) | `offsite_conversion.fb_pixel_initiate_checkout` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Initiates Checkout | dentro de actions / cost_per_action_type |
| Leads (píxel) | `offsite_conversion.fb_pixel_lead` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Leads | dentro de actions / cost_per_action_type |
| Compras (píxel) | `offsite_conversion.fb_pixel_purchase` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Purchases | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json) |
| Búsquedas (píxel) | `offsite_conversion.fb_pixel_search` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Searchs | dentro de actions / cost_per_action_type |
| Visualizaciones de contenido (píxel) | `offsite_conversion.fb_pixel_view_content` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Views Content | dentro de actions / cost_per_action_type |
| Flujos completados en Facebook | `onsite_conversion.flow_complete` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): On-Facebook Workflow Completions | dentro de actions / cost_per_action_type |
| Conversaciones de mensajería bloqueadas | `onsite_conversion.messaging_block` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Blocked Messaging Conversations | dentro de actions / cost_per_action_type; Red: WhatsApp / Messenger / Instagram Direct (anuncios de mensajes) |
| Conversaciones de mensajería iniciadas | `onsite_conversion.messaging_conversation_started_7d` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Messaging Conversations Started | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json); Red: WhatsApp / Messenger / Instagram Direct (anuncios de mensajes) |
| Nuevas conversaciones de mensajería (primera respuesta) | `onsite_conversion.messaging_first_reply` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): New Messaging Conversations | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json); Red: WhatsApp / Messenger / Instagram Direct (anuncios de mensajes) |
| Suscripciones de mensajería | `onsite_conversion.messaging_user_subscribed` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Messaging Subscriptions | dentro de actions / cost_per_action_type; Red: WhatsApp / Messenger / Instagram Direct (anuncios de mensajes) |
| Publicaciones guardadas | `onsite_conversion.post_save` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Post Saves | dentro de actions / cost_per_action_type |
| Compras en Facebook | `onsite_conversion.purchase` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): On-Facebook Purchases | dentro de actions / cost_per_action_type |
| Clics salientes | `outbound_click` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Outbound Clicks | dentro de actions / cost_per_action_type |
| Visualizaciones de fotos de la página | `photo_view` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Page Photo Views | dentro de actions / cost_per_action_type |
| Publicaciones compartidas | `post` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Post Shares | dentro de actions / cost_per_action_type |
| Reacciones a la publicación | `post_reaction` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Post Reactions | dentro de actions / cost_per_action_type |
| Respuestas a eventos | `rsvp` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Event Responses | dentro de actions / cost_per_action_type |
| Reproducciones de video de 3 s | `video_view` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): 3-Second Video Views | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json) |
| Contactos | `contact_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Contacts | dentro de actions / cost_per_action_type |
| Contactos web | `contact_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Contacts | dentro de actions / cost_per_action_type |
| Contactos en app | `contact_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Contacts | dentro de actions / cost_per_action_type |
| Contactos offline | `contact_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Contacts | dentro de actions / cost_per_action_type |
| Productos personalizados | `customize_product_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Products Customized | dentro de actions / cost_per_action_type |
| Productos personalizados (web) | `customize_product_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Products Customized | dentro de actions / cost_per_action_type |
| Productos personalizados (app) | `customize_product_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Products Customized | dentro de actions / cost_per_action_type |
| Productos personalizados (offline) | `customize_product_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Products Customized | dentro de actions / cost_per_action_type |
| Donaciones | `donate_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Donations | dentro de actions / cost_per_action_type |
| Donaciones web | `donate_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Donations | dentro de actions / cost_per_action_type |
| Donaciones en Facebook | `donate_on_facebook` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): On Facebook Donations | dentro de actions / cost_per_action_type |
| Donaciones en app | `donate_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Donations | dentro de actions / cost_per_action_type |
| Donaciones offline | `donate_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Donations | dentro de actions / cost_per_action_type |
| Búsquedas de ubicación | `find_location_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Location Searches | dentro de actions / cost_per_action_type |
| Búsquedas de ubicación (web) | `find_location_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Location Searches | dentro de actions / cost_per_action_type |
| Búsquedas de ubicación (app) | `find_location_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Location Searches | dentro de actions / cost_per_action_type |
| Búsquedas de ubicación (offline) | `find_location_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline App Location Searches | dentro de actions / cost_per_action_type |
| Citas programadas | `schedule_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Appointments Scheduled | dentro de actions / cost_per_action_type |
| Citas programadas (web) | `schedule_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Appointments Scheduled | dentro de actions / cost_per_action_type |
| Citas programadas (app) | `schedule_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Appointments Scheduled | dentro de actions / cost_per_action_type |
| Citas programadas (offline) | `schedule_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline App Appointments Scheduled | dentro de actions / cost_per_action_type |
| Pruebas iniciadas | `start_trial_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Trials Started | dentro de actions / cost_per_action_type |
| Pruebas iniciadas (web) | `start_trial_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Trials Started | dentro de actions / cost_per_action_type |
| Pruebas iniciadas (app) | `start_trial_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Trials Started | dentro de actions / cost_per_action_type |
| Pruebas iniciadas (offline) | `start_trial_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Trials Started | dentro de actions / cost_per_action_type |
| Solicitudes enviadas | `submit_application_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Applications Submitted | dentro de actions / cost_per_action_type |
| Solicitudes enviadas (web) | `submit_application_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Applications Submitted | dentro de actions / cost_per_action_type |
| Solicitudes enviadas (app) | `submit_application_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Applications Submitted | dentro de actions / cost_per_action_type |
| Solicitudes enviadas (offline) | `submit_application_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Applications Submitted | dentro de actions / cost_per_action_type |
| Solicitudes enviadas en Facebook | `submit_application_on_facebook` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): On Facebook Applications Submitted | dentro de actions / cost_per_action_type |
| Suscripciones | `subscribe_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Subscriptions | dentro de actions / cost_per_action_type |
| Suscripciones (web) | `subscribe_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Subscriptions | dentro de actions / cost_per_action_type |
| Suscripciones (app) | `subscribe_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Subscriptions | dentro de actions / cost_per_action_type |
| Suscripciones (offline) | `subscribe_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Subscriptions | dentro de actions / cost_per_action_type |
| Pagos de suscripción recurrentes | `recurring_subscription_payment_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Recurring Subscription Payments | dentro de actions / cost_per_action_type |
| Pagos recurrentes (web) | `recurring_subscription_payment_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Recurring Subscription Payments | dentro de actions / cost_per_action_type |
| Pagos recurrentes (app) | `recurring_subscription_payment_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Recurring Subscription Payments | dentro de actions / cost_per_action_type |
| Pagos recurrentes (offline) | `recurring_subscription_payment_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Recurring Subscription Payments | dentro de actions / cost_per_action_type |
| Suscripciones canceladas | `cancel_subscription_total` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Canceled Subscriptions | dentro de actions / cost_per_action_type |
| Suscripciones canceladas (web) | `cancel_subscription_website` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Website Canceled Subscriptions | dentro de actions / cost_per_action_type |
| Suscripciones canceladas (app) | `cancel_subscription_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Mobile App Canceled Subscriptions | dentro de actions / cost_per_action_type |
| Suscripciones canceladas (offline) | `cancel_subscription_offline` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Offline Canceled Subscriptions | dentro de actions / cost_per_action_type |
| Clics en anuncios in-app | `ad_click_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): In-App Ad Clicks | dentro de actions / cost_per_action_type |
| Impresiones de anuncios in-app | `ad_impression_mobile_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): In-App Ad Impressions | dentro de actions / cost_per_action_type |
| Confirmaciones de llamada (estimadas) | `click_to_call_call_confirm` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Estimated Call Confirmation Clicks | dentro de actions / cost_per_action_type |
| Llamadas realizadas | `click_to_call_native_call_placed` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Calls Placed (Only available in select countries) | dentro de actions / cost_per_action_type |
| Llamadas de 20 s | `click_to_call_native_20s_call_connect` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): 20s Calls Placed (Only available in select countries) | dentro de actions / cost_per_action_type |
| Llamadas de 60 s | `click_to_call_native_60s_call_connect` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): 60s Calls Placed (Only available in select countries) | dentro de actions / cost_per_action_type |
| Interacción con la página (agrupada) | `page_engagement` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Page Engagement | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json); tipo agrupado |
| Interacción con la publicación (agrupada) | `post_engagement` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Post Engagement | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json); tipo agrupado |
| Todos los leads en Meta (agrupado) | `onsite_conversion.lead_grouped` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): All On-Facebook Leads | dentro de actions / cost_per_action_type; ✅ ya existe en la app (aplanado desde actions_json); tipo agrupado |
| Todos los leads (en Meta + fuera de Meta) | `lead` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): All offsite leads plus all On-Facebook leads | dentro de actions / cost_per_action_type; tipo agrupado |
| Leads de Messenger y formularios instantáneos | `leadgen_grouped` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): On-Facebook leads coming from Messenger and Instant Forms | dentro de actions / cost_per_action_type; tipo agrupado |
| Instalaciones de app (omnicanal) | `omni_app_install` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): App Installs | dentro de actions / cost_per_action_type; tipo agrupado |
| Compras (omnicanal) | `omni_purchase` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Purchases | dentro de actions / cost_per_action_type; tipo agrupado |
| Añadidos al carrito (omnicanal) | `omni_add_to_cart` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Adds to Cart | dentro de actions / cost_per_action_type; tipo agrupado |
| Registros completados (omnicanal) | `omni_complete_registration` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Registrations Completed | dentro de actions / cost_per_action_type; tipo agrupado |
| Visualizaciones de contenido (omnicanal) | `omni_view_content` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Content Views | dentro de actions / cost_per_action_type; tipo agrupado |
| Búsquedas (omnicanal) | `omni_search` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Searches | dentro de actions / cost_per_action_type; tipo agrupado |
| Pagos iniciados (omnicanal) | `omni_initiated_checkout` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Checkouts Initiated | dentro de actions / cost_per_action_type; tipo agrupado |
| Logros desbloqueados (omnicanal) | `omni_achievement_unlocked` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Achievements Unlocked | dentro de actions / cost_per_action_type; tipo agrupado |
| Activaciones de app (omnicanal) | `omni_activate_app` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): App Activations | dentro de actions / cost_per_action_type; tipo agrupado |
| Niveles alcanzados (omnicanal) | `omni_level_achieved` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Levels Achieved | dentro de actions / cost_per_action_type; tipo agrupado |
| Valoraciones (omnicanal) | `omni_rate` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Ratings Submitted | dentro de actions / cost_per_action_type; tipo agrupado |
| Créditos gastados (omnicanal) | `omni_spend_credits` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Credit Spends | dentro de actions / cost_per_action_type; tipo agrupado |
| Tutoriales completados (omnicanal) | `omni_tutorial_completion` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Tutorials Completed | dentro de actions / cost_per_action_type; tipo agrupado |
| Eventos personalizados (omnicanal) | `omni_custom` | Métrica · Conversiones (acción) | lista<AdsActionStats> → número | Oficial (EN): Custom Events | dentro de actions / cost_per_action_type; tipo agrupado |

> ⚠️ `onsite_conversion.messaging_conversation_replied_7d`, que la app usa para `conversations_replied`, **no aparece** en la lista oficial de AdsActionStats consultada. Tratarlo como valor dinámico (si llega en `actions`, se exporta), no como columna garantizada.

### 6.1 Ventanas de atribución (claves dentro de cada AdsActionStats)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| 1 día(s) tras clic | `1d_click` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after clicking the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras clic (todas las conversiones) | `1d_click_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after clicking the ad". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras clic (primera conversión) | `1d_click_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after clicking the ad". First conversion counts only the first conversion that happens after someone views or clicks y… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras visualización con interacción | `1d_ev` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after having an engaged view on the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras visualización con interacción (todas las conversiones) | `1d_ev_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after having an engaged view on the ad". | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras visualización con interacción (primera conversión) | `1d_ev_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after having an engaged view on the ad". | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) secuenciada | `1d_sequenced` | Parámetro · Atribución | número (string) | Oficial (EN): 1d_sequenced | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras ver | `1d_view` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after viewing the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras ver (todas las conversiones) | `1d_view_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after viewing the ad". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 1 día(s) tras ver (primera conversión) | `1d_view_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "1 day after viewing the ad". First conversion counts only the first conversion that happens after someone views or clicks yo… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) tras clic | `28d_click` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "28 days after clicking the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) tras clic (todas las conversiones) | `28d_click_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "28 days after clicking the ad". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) tras clic (primera conversión) | `28d_click_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "28 days after clicking the ad". First conversion counts only the first conversion that happens after someone views or clicks… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) secuenciada | `28d_sequenced` | Parámetro · Atribución | número (string) | Oficial (EN): 28d_sequenced | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) tras ver | `28d_view` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "28 days after viewing the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) tras ver (todas las conversiones) | `28d_view_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "28 days after viewing the ad". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 28 día(s) tras ver (primera conversión) | `28d_view_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "28 days after viewing the ad". First conversion counts only the first conversion that happens after someone views or clicks… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) tras clic | `7d_click` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "7 days after clicking the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) tras clic (todas las conversiones) | `7d_click_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "7 days after clicking the ad". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) tras clic (primera conversión) | `7d_click_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "7 days after clicking the ad". First conversion counts only the first conversion that happens after someone views or clicks… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) secuenciada | `7d_sequenced` | Parámetro · Atribución | número (string) | Oficial (EN): 7d_sequenced | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) tras ver | `7d_view` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "7 days after viewing the ad" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) tras ver (todas las conversiones) | `7d_view_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "7 days after viewing the ad". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| 7 día(s) tras ver (primera conversión) | `7d_view_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "7 days after viewing the ad". First conversion counts only the first conversion that happens after someone views or clicks y… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| Personalizada | `custom` | Parámetro · Atribución | número (string) | Oficial (EN): custom | clave en AdsActionStats; se pide con `action_attribution_windows` |
| Atribución basada en datos (DDA) | `dda` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window which is powered by data driven model | clave en AdsActionStats; se pide con `action_attribution_windows` |
| Atribución incremental | `incrementality` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "Incremental Attribution" | clave en AdsActionStats; se pide con `action_attribution_windows` |
| Atribución incremental (todas las conversiones) | `incrementality_all_conversions` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "Incremental Attribution". All conversions counts every conversion that happens after someone views or clicks your ad. | clave en AdsActionStats; se pide con `action_attribution_windows` |
| Atribución incremental (primera conversión) | `incrementality_first_conversion` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window "Incremental Attribution". First conversion counts only the first conversion that happens after someone views or clicks your… | clave en AdsActionStats; se pide con `action_attribution_windows` |
| En el anuncio (inline) | `inline` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of attribution window that can occurs on the ad itself | clave en AdsActionStats; se pide con `action_attribution_windows` |
| Valor (ventana predeterminada) | `value` | Parámetro · Atribución | número (string) | Oficial (EN): Metric value of default attribution window | clave en AdsActionStats; se pide con `action_attribution_windows` |

## 7. Objetos publicitarios: cuenta, campaña, conjunto, anuncio, creatividad y públicos

Campos de lectura de cada objeto (dimensiones de estructura para unir con Insights por ID). Descripciones: texto oficial resumido.

### 7.1 Cuenta publicitaria (69)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| ID | `id` | Dimensión · Cuenta | texto | Oficial (EN): The string `act_{ad_account_id}`. | GET /act_{ad_account_id} |
| ID de cuenta publicitaria | `account_id` | Dimensión · Cuenta | número (cadena) | Oficial (EN): The ID of the Ad Account. | GET /act_{ad_account_id} |
| Estado de la cuenta | `account_status` | Dimensión · Estado | entero | Oficial (EN): Status of the account: `1 = ACTIVE` `2 = DISABLED` `3 = UNSETTLED` `7 = PENDING_RISK_REVIEW` `8 = PENDING_SETTLEMENT` `9 = IN_GRACE_PERIOD` `100 = PENDING_CLOSURE` `101 =… | GET /act_{ad_account_id} |
| Anuncio cuenta promocionables objetos | `ad_account_promotable_objects` | Dimensión · Cuenta | AdAccountPromotableObjects | Oficial (EN): Ad Account creation request purchase order fields associated with this Ad Account. | GET /act_{ad_account_id} |
| Antigüedad de la cuenta (días) | `age` | Dimensión · Cuenta | decimal | Oficial (EN): Amount of time the ad account has been open, in days. | GET /act_{ad_account_id} |
| Agencia cliente declaración | `agency_client_declaration` | Dimensión · Cuenta | AgencyClientDeclaration | Oficial (EN): Details of the agency advertising on behalf of this client account, if applicable. Requires Business Manager Admin privileges. | GET /act_{ad_account_id} |
| Importe gastado (histórico) | `amount_spent` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Current amount spent by the account with respect to `spend_cap`. Or total amount in the absence of `spend_cap`. | GET /act_{ad_account_id} |
| Especificación de atribución | `attribution_spec` | Dimensión · Cuenta | lista<AttributionSpec> | Oficial (EN): Deprecated due to iOS 14 changes. Please visit the changelog for more information. | GET /act_{ad_account_id}; ⚠️ la referencia menciona obsolescencia |
| Saldo | `balance` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Bill amount due for this Ad Account. | GET /act_{ad_account_id} |
| Marca seguridad contenido filtro niveles | `brand_safety_content_filter_levels` | Dimensión · Cuenta | lista<texto> | Oficial (EN): Brand safety content filter levels set for in-content ads (Facebook in-stream videos and Ads on Facebook Reels) and Audience Network along with feed ads (Facebook Feed, I… | GET /act_{ad_account_id} |
| Empresa | `business` | Dimensión · Cuenta | Business | Oficial (EN): The Business Manager, if this ad account is owned by one | GET /act_{ad_account_id} |
| Empresa ciudad | `business_city` | Dimensión · Cuenta | texto | Oficial (EN): City for business address | GET /act_{ad_account_id} |
| Empresa país código | `business_country_code` | Dimensión · Cuenta | texto | Oficial (EN): Country code for the business address | GET /act_{ad_account_id} |
| Nombre de la empresa | `business_name` | Dimensión · Cuenta | texto | Oficial (EN): The business name for the account | GET /act_{ad_account_id} |
| Empresa estado | `business_state` | Dimensión · Cuenta | texto | Oficial (EN): State abbreviation for business address | GET /act_{ad_account_id} |
| Empresa calle | `business_street` | Dimensión · Cuenta | texto | Oficial (EN): First line of the business street address for the account | GET /act_{ad_account_id} |
| Empresa calle 2 | `business_street2` | Dimensión · Cuenta | texto | Oficial (EN): Second line of the business street address for the account | GET /act_{ad_account_id} |
| Empresa código postal | `business_zip` | Dimensión · Cuenta | texto | Oficial (EN): Zip code for business address | GET /act_{ad_account_id} |
| Puede crear marca lift estudio | `can_create_brand_lift_study` | Dimensión · Cuenta | bool | Oficial (EN): If we can create a new automated brand lift study under the Ad Account. | GET /act_{ad_account_id} |
| Capacidades | `capabilities` | Dimensión · Cuenta | lista<texto> | Oficial (EN): List of capabilities an Ad Account can have. See capabilities | GET /act_{ad_account_id} |
| Fecha de creación | `created_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): The time the account was created in ISO 8601 format. | GET /act_{ad_account_id} |
| Moneda | `currency` | Dimensión · Cuenta | texto | Oficial (EN): The currency used for the account, based on the corresponding value in the account settings. See supported currencies | GET /act_{ad_account_id} |
| Predeterminado DSA beneficiario | `default_dsa_beneficiary` | Dimensión · Cuenta | texto | Oficial (EN): This is the default value for creating L2 object of dsa_beneficiary | GET /act_{ad_account_id} |
| Predeterminado DSA pagador | `default_dsa_payor` | Dimensión · Cuenta | texto | Oficial (EN): This is the default value for creating L2 object of dsa_payor | GET /act_{ad_account_id} |
| Directo acuerdos condiciones aceptadas | `direct_deals_tos_accepted` | Dimensión · Cuenta | bool | Oficial (EN): Whether DirectDeals ToS are accepted. | GET /act_{ad_account_id} |
| Desactivación motivo | `disable_reason` | Dimensión · Cuenta | entero | Oficial (EN): The reason why the account was disabled. Possible reasons are: `0 = NONE` `1 = ADS_INTEGRITY_POLICY` `2 = ADS_IP_REVIEW` `3 = RISK_PAYMENT` `4 = GRAY_ACCOUNT_SHUT_DOWN` `… | GET /act_{ad_account_id} |
| Fin anunciante | `end_advertiser` | Dimensión · Cuenta | número (cadena) | Oficial (EN): The entity the ads will target. Must be a Facebook Page Alias, Facebook Page ID or an Facebook App ID. | GET /act_{ad_account_id} |
| Fin anunciante nombre | `end_advertiser_name` | Dimensión · Cuenta | texto | Oficial (EN): The name of the entity the ads will target. | GET /act_{ad_account_id} |
| Existentes clientes | `existing_customers` | Dimensión · Cuenta | lista<texto> | Oficial (EN): The custom audience ids that are used by advertisers to define their existing customers. This definition is primarily used by Automated Shopping Ads. | GET /act_{ad_account_id} |
| Vencida financiación fuente detalles | `expired_funding_source_details` | Dimensión · Cuenta | FundingSourceDetails | Oficial (EN): `ID` = ID of the payment method `COUPON` = Details of the Facebook Ads Coupon from the payment method `COUPONS` = List of active Facebook Ads Coupon from the ad account `… | GET /act_{ad_account_id} |
| Extendido crédito factura grupo | `extended_credit_invoice_group` | Dimensión · Cuenta | ExtendedCreditInvoiceGroup | Oficial (EN): The extended credit invoice group that the ad account belongs to | GET /act_{ad_account_id} |
| Fallidas entrega comprobaciones | `failed_delivery_checks` | Dimensión · Cuenta | lista<DeliveryCheck> | Oficial (EN): Failed delivery checks | GET /act_{ad_account_id} |
| FB entidad | `fb_entity` | Dimensión · Cuenta | entero | Oficial (EN): fb_entity | GET /act_{ad_account_id} |
| Financiación fuente | `funding_source` | Dimensión · Cuenta | número (cadena) | Oficial (EN): ID of the payment method. If the account does not have a payment method it will still be possible to create ads but these ads will get no delivery. | GET /act_{ad_account_id} |
| Financiación fuente detalles | `funding_source_details` | Dimensión · Cuenta | FundingSourceDetails | Oficial (EN): `ID` = ID of the payment method `COUPON` = Details of the Facebook Ads Coupon from the payment method `COUPONS` = List of active Facebook Ads Coupon from the ad account `… | GET /act_{ad_account_id} |
| Tiene migrados permisos | `has_migrated_permissions` | Dimensión · Cuenta | bool | Oficial (EN): Whether this account has migrated permissions | GET /act_{ad_account_id} |
| Tiene página autorizado cuenta publicitaria | `has_page_authorized_adaccount` | Dimensión · Cuenta | bool | Oficial (EN): Indicates whether a Facebook page has authorized this ad account to place ads with political content. | GET /act_{ad_account_id} |
| IO número | `io_number` | Dimensión · Cuenta | número (cadena) | Oficial (EN): The Insertion Order (IO) number. | GET /act_{ad_account_id} |
| Es atribución especificación sistema predeterminado | `is_attribution_spec_system_default` | Dimensión · Cuenta | bool | Oficial (EN): If the attribution specification of ad account is generated from system default values | GET /act_{ad_account_id} |
| Es directo acuerdos habilitado | `is_direct_deals_enabled` | Dimensión · Cuenta | bool | Oficial (EN): Whether the account is enabled to run Direct Deals | GET /act_{ad_account_id} |
| Es en 3DS autorización habilitado mercado | `is_in_3ds_authorization_enabled_market` | Dimensión · Cuenta | bool | Oficial (EN): If the account is in a market requiring to go through payment process going through 3DS authorization | GET /act_{ad_account_id} |
| Es notificaciones habilitado | `is_notifications_enabled` | Dimensión · Cuenta | bool | Oficial (EN): Get the notifications status of the user for this ad account. This will return true or false depending if notifications are enabled or not | GET /act_{ad_account_id} |
| Es personal | `is_personal` | Dimensión · Cuenta | entero | Oficial (EN): Indicates if this ad account is being used for private, non-business purposes. This affects how value-added tax (VAT) is assessed. | GET /act_{ad_account_id} |
| Es prepago cuenta | `is_prepay_account` | Dimensión · Cuenta | bool | Oficial (EN): If this ad account is a prepay. Other option would be a postpay account. To access this field, the user making the API call must have a `ADVERTISE` or `MANAGE` task permi… | GET /act_{ad_account_id} |
| Es impuesto ID requerido | `is_tax_id_required` | Dimensión · Cuenta | bool | Oficial (EN): If tax id for this ad account is required or not. To access this field, the user making the API call must have a `ADVERTISE` or `MANAGE` task permission for that specific… | GET /act_{ad_account_id} |
| Línea números | `line_numbers` | Dimensión · Cuenta | lista<integer> | Oficial (EN): The line numbers | GET /act_{ad_account_id} |
| Marketing mensajes configuración | `marketing_messages_settings` | Dimensión · Cuenta | AdAccountMarketingMessagesSettings | Oficial (EN): Marketing messages configuration for the ad account. | GET /act_{ad_account_id} |
| Medio agencia | `media_agency` | Dimensión · Cuenta | número (cadena) | Oficial (EN): The agency, this could be your own business. Must be a Facebook Page Alias, Facebook Page ID or an Facebook App ID. In absence of one, you can use `NONE` or `UNFOUND`. | GET /act_{ad_account_id} |
| Mínimo campaña grupo gasto límite | `min_campaign_group_spend_cap` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): The minimum required spend cap of Ad Campaign. | GET /act_{ad_account_id} |
| Presupuesto diario mínimo | `min_daily_budget` | Dimensión · Presupuesto y puja | entero | Oficial (EN): The minimum daily budget for this Ad Account | GET /act_{ad_account_id} |
| Nombre | `name` | Dimensión · Cuenta | texto | Oficial (EN): Name of the account. If not set, the name of the first admin visible to the user will be returned. | GET /act_{ad_account_id} |
| Fuera de Meta CLO señal estado | `offsite_clo_signal_status` | Dimensión · Estado | entero | Oficial (EN): offsite_clo_signal_status | GET /act_{ad_account_id} |
| Fuera de Meta píxeles condiciones aceptadas | `offsite_pixels_tos_accepted` | Dimensión · Cuenta | bool | Oficial (EN): Indicates whether the offsite pixel Terms Of Service contract was signed. This feature can be accessible before v2.9 | GET /act_{ad_account_id} |
| Oportunidad puntuación | `opportunity_score` | Dimensión · Cuenta | decimal | Oficial (EN): On a 0-100 point scale, this score represents how optimized the ad account's campaigns, ad sets and ads are overall. See Opportunity Score to learn more. | GET /act_{ad_account_id} |
| Oportunidad puntuación peso | `opportunity_score_weight` | Dimensión · Cuenta | integer | Oficial (EN): This opportunity score weight represent the remaining budget for the ad account in cents, computed daily. | GET /act_{ad_account_id} |
| Propietario | `owner` | Dimensión · Cuenta | número (cadena) | Oficial (EN): The ID of the account owner | GET /act_{ad_account_id} |
| Socio | `partner` | Dimensión · Cuenta | número (cadena) | Oficial (EN): This could be Facebook Marketing Partner, if there is one. Must be a Facebook Page Alias, Facebook Page ID or an Facebook App ID. | GET /act_{ad_account_id} |
| RyF especificación | `rf_spec` | Dimensión · Cuenta | ReachFrequencySpec | Oficial (EN): Reach and Frequency limits configuration. See Reach and Frequency | GET /act_{ad_account_id} |
| Mostrar pago experiencia | `show_checkout_experience` | Dimensión · Cuenta | bool | Oficial (EN): Whether or not to show the pre-paid checkout experience to an advertiser. If `true`, the advertiser is eligible for checkout, or they are already locked in to checkout an… | GET /act_{ad_account_id} |
| Límite de gasto | `spend_cap` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): The maximum amount that can be spent by this Ad Account. When the amount is reached, all delivery stops. A value of `0` means no spending-cap. | GET /act_{ad_account_id} |
| Impuesto ID | `tax_id` | Dimensión · Cuenta | texto | Oficial (EN): Tax ID | GET /act_{ad_account_id} |
| Impuesto ID estado | `tax_id_status` | Dimensión · Estado | entero | Oficial (EN): VAT status code for the account. `0`: Unknown `1`: VAT not required- US/CA `2`: VAT information required `3`: VAT information submitted `4`: Offline VAT validation failed… | GET /act_{ad_account_id} |
| Impuesto ID tipo | `tax_id_type` | Dimensión · Cuenta | texto | Oficial (EN): Type of Tax ID | GET /act_{ad_account_id} |
| Zona horaria ID | `timezone_id` | Dimensión · Cuenta | entero | Oficial (EN): The timezone ID of this ad account | GET /act_{ad_account_id} |
| Zona horaria | `timezone_name` | Dimensión · Cuenta | texto | Oficial (EN): Name for the time zone | GET /act_{ad_account_id} |
| Desfase horario (UTC) | `timezone_offset_hours_utc` | Dimensión · Cuenta | decimal | Oficial (EN): Time zone difference from UTC (Coordinated Universal Time). | GET /act_{ad_account_id} |
| Condiciones aceptadas | `tos_accepted` | Dimensión · Cuenta | map<texto, entero> | Oficial (EN): Checks if this specific ad account has signed the Terms of Service contracts. Returns `1`, if terms were accepted. | GET /act_{ad_account_id} |
| Usuario tareas | `user_tasks` | Dimensión · Cuenta | lista<texto> | Oficial (EN): user_tasks | GET /act_{ad_account_id} |
| Usuario condiciones aceptadas | `user_tos_accepted` | Dimensión · Cuenta | map<texto, entero> | Oficial (EN): Checks if a user has signed the Terms of Service contracts related to the Business that contains a specific ad account. | GET /act_{ad_account_id} |

### 7.2 Campaña (41)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| ID | `id` | Dimensión · Campaña | número (cadena) | Oficial (EN): Campaign's ID | GET /{campaign_id} · /act_{id}/campaigns; ✅ ya existe en la app |
| ID de cuenta publicitaria | `account_id` | Dimensión · Campaña | número (cadena) | Oficial (EN): ID of the ad account that owns this campaign | GET /{campaign_id} · /act_{id}/campaigns |
| Etiquetas de anuncio | `adlabels` | Dimensión · Campaña | lista<AdLabel> | Oficial (EN): Ad Labels associated with this campaign | GET /{campaign_id} · /act_{id}/campaigns |
| Estrategia de puja | `bid_strategy` | Dimensión · Presupuesto y puja | enum {LOWEST_COST_WITHOUT_CAP, LOWEST_COST_WITH_BID_CAP, COST_CAP, LOWEST_COST_WITH_MIN_RO | Oficial (EN): Bid strategy for this campaign when you enable campaign budget optimization and when you use `AUCTION` as your buying type: `LOWEST_COST_WITHOUT_CAP`: Designed to get the… | GET /{campaign_id} · /act_{id}/campaigns; ⚠️ la referencia menciona obsolescencia |
| Promocionado objeto ID | `boosted_object_id` | Dimensión · Campaña | número (cadena) | Oficial (EN): The Boosted Object this campaign has associated, if any | GET /{campaign_id} · /act_{id}/campaigns |
| Marca lift estudios | `brand_lift_studies` | Dimensión · Campaña | lista<AdStudy> | Oficial (EN): Automated Brand Lift V2 studies for this ad set. | GET /{campaign_id} · /act_{id}/campaigns |
| Presupuesto reequilibrio indicador | `budget_rebalance_flag` | Dimensión · Presupuesto y puja | bool | Oficial (EN): Whether to automatically rebalance budgets daily for all the adsets under this campaign. This has been deprecated on Marketing API V7.0. | GET /{campaign_id} · /act_{id}/campaigns; ⚠️ la referencia menciona obsolescencia |
| Presupuesto restante | `budget_remaining` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Remaining budget | GET /{campaign_id} · /act_{id}/campaigns |
| Tipo de compra | `buying_type` | Dimensión · Campaña | texto | Oficial (EN): Buying type, possible values are: `AUCTION`: default `RESERVED`: for reach and frequency ads Reach and Frequency is disabled for housing, employment and credit ads. | GET /{campaign_id} · /act_{id}/campaigns |
| Campaña grupo activo tiempo | `campaign_group_active_time` | Dimensión · Fechas | número (cadena) | Oficial (EN): campaign_group_active_time this is only for Internal, This will have the active running length of Campaign Groups | GET /{campaign_id} · /act_{id}/campaigns |
| Puede crear marca lift estudio | `can_create_brand_lift_study` | Dimensión · Campaña | bool | Oficial (EN): If we can create a new automated brand lift study for the ad set. | GET /{campaign_id} · /act_{id}/campaigns |
| Puede usar gasto límite | `can_use_spend_cap` | Dimensión · Presupuesto y puja | bool | Oficial (EN): Whether the campaign can set the spend cap | GET /{campaign_id} · /act_{id}/campaigns |
| Estado configurado | `configured_status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED} | Oficial (EN): If this status is `PAUSED`, all its active ad sets and ads will be paused and have an effective status `CAMPAIGN_PAUSED`. Prefer using 'status' instead of this. | GET /{campaign_id} · /act_{id}/campaigns |
| Fecha de creación | `created_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Created Time | GET /{campaign_id} · /act_{id}/campaigns |
| Presupuesto diario | `daily_budget` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): The daily budget of the campaign | GET /{campaign_id} · /act_{id}/campaigns |
| Estado efectivo | `effective_status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED, IN_PROCESS, WITH_ISSUES} | Oficial (EN): IN_PROCESS is available for version 4.0 or higher | GET /{campaign_id} · /act_{id}/campaigns |
| Tiene secundario SKAdNetwork informes | `has_secondary_skadnetwork_reporting` | Dimensión · Campaña | bool | Oficial (EN): has_secondary_skadnetwork_reporting | GET /{campaign_id} · /act_{id}/campaigns |
| Es conjunto de anuncios presupuesto uso compartido habilitado | `is_adset_budget_sharing_enabled` | Dimensión · Presupuesto y puja | bool | Oficial (EN): Whether the child ad sets are managed under ad set budget sharing | GET /{campaign_id} · /act_{id}/campaigns |
| Es presupuesto citas programadas habilitado | `is_budget_schedule_enabled` | Dimensión · Presupuesto y puja | bool | Oficial (EN): Whether budget scheduling is enabled for the campaign group | GET /{campaign_id} · /act_{id}/campaigns |
| Es Reels tendencia anuncios habilitado | `is_reels_trending_ads_enabled` | Dimensión · Campaña | bool | Oficial (EN): is_reels_trending_ads_enabled | GET /{campaign_id} · /act_{id}/campaigns |
| Es SKAdNetwork atribución | `is_skadnetwork_attribution` | Dimensión · Campaña | bool | Oficial (EN): When set to `true` Indicates that the campaign will include SKAdNetwork, iOS 14+. | GET /{campaign_id} · /act_{id}/campaigns |
| Problemas de entrega | `issues_info` | Dimensión · Campaña | lista<AdCampaignIssuesInfo> | Oficial (EN): Issues for this campaign that prevented it from deliverying | GET /{campaign_id} · /act_{id}/campaigns |
| Último presupuesto alternancia tiempo | `last_budget_toggling_time` | Dimensión · Presupuesto y puja | fecha-hora | Oficial (EN): Last budget toggling time | GET /{campaign_id} · /act_{id}/campaigns |
| Presupuesto total | `lifetime_budget` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): The lifetime budget of the campaign | GET /{campaign_id} · /act_{id}/campaigns |
| Nombre | `name` | Dimensión · Campaña | texto | Oficial (EN): Campaign's name | GET /{campaign_id} · /act_{id}/campaigns; ✅ ya existe en la app |
| Objetivo | `objective` | Dimensión · Campaña | texto | Oficial (EN): Campaign's objective See the Outcome Ad-Driven Experience Objective Validation section below for more information. | GET /{campaign_id} · /act_{id}/campaigns |
| Ritmo tipo | `pacing_type` | Dimensión · Campaña | lista<texto> | Oficial (EN): Defines pacing type of the campaign. The value is an array of options: "standard". | GET /{campaign_id} · /act_{id}/campaigns |
| Primaria atribución | `primary_attribution` | Dimensión · Campaña | enum | Oficial (EN): primary_attribution | GET /{campaign_id} · /act_{id}/campaigns |
| Objeto promocionado | `promoted_object` | Dimensión · Campaña | AdPromotedObject | Oficial (EN): The object this campaign is promoting across all its ads | GET /{campaign_id} · /act_{id}/campaigns |
| Inteligente promoción tipo | `smart_promotion_type` | Dimensión · Campaña | enum | Oficial (EN): Smart Promotion Type. guided_creation or smart_app_promotion(the choice under APP_INSTALLS objective). | GET /{campaign_id} · /act_{id}/campaigns |
| Fuente campaña | `source_campaign` | Dimensión · Campaña | Campaign | Oficial (EN): The source campaign that this campaign is copied from | GET /{campaign_id} · /act_{id}/campaigns |
| Fuente campaña ID | `source_campaign_id` | Dimensión · Campaña | número (cadena) | Oficial (EN): The source campaign id that this campaign is copied from | GET /{campaign_id} · /act_{id}/campaigns |
| Categorías especiales de anuncio | `special_ad_categories` | Dimensión · Campaña | lista<enum> | Oficial (EN): special ad categories | GET /{campaign_id} · /act_{id}/campaigns |
| Especial anuncio categoría | `special_ad_category` | Dimensión · Campaña | enum | Oficial (EN): The campaign's Special Ad Category. One of `HOUSING`, `EMPLOYMENT`, `CREDIT`, or `NONE`. | GET /{campaign_id} · /act_{id}/campaigns |
| Especial anuncio categoría país | `special_ad_category_country` | Dimensión · Campaña | lista<enum> | Oficial (EN): Country field for Special Ad Category. | GET /{campaign_id} · /act_{id}/campaigns |
| Límite de gasto | `spend_cap` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): A spend cap for the campaign, such that it will not spend more than this cap. Expressed as integer value of the subunit in your currency. | GET /{campaign_id} · /act_{id}/campaigns |
| Fecha/hora de inicio | `start_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Merging of `start_time`s for the ad sets belonging to this campaign. At the campaign level, `start_time` is a read only field. | GET /{campaign_id} · /act_{id}/campaigns |
| Estado | `status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED} | Oficial (EN): If this status is `PAUSED`, all its active ad sets and ads will be paused and have an effective status `CAMPAIGN_PAUSED`. | GET /{campaign_id} · /act_{id}/campaigns |
| Fecha/hora de fin | `stop_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Merging of `stop_time`s for the ad sets belonging to this campaign, if available. At the campaign level, `stop_time` is a read only field. | GET /{campaign_id} · /act_{id}/campaigns |
| Topline ID | `topline_id` | Dimensión · Campaña | número (cadena) | Oficial (EN): Topline ID | GET /{campaign_id} · /act_{id}/campaigns |
| Fecha de actualización | `updated_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Updated Time. If you update `spend_cap` or daily budget or lifetime budget, this will not automatically update this field. | GET /{campaign_id} · /act_{id}/campaigns |

### 7.3 Conjunto de anuncios (65)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| ID | `id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): ID for the Ad Set | GET /{adset_id} · /act_{id}/adsets; ✅ ya existe en la app |
| ID de cuenta publicitaria | `account_id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): ID for the Ad Account associated with this Ad Set | GET /{adset_id} · /act_{id}/adsets |
| Etiquetas de anuncio | `adlabels` | Dimensión · Conjunto de anuncios | lista<AdLabel> | Oficial (EN): Ad Labels associated with this ad set | GET /{adset_id} · /act_{id}/adsets |
| Meta del conjunto de anuncios | `ad_set_goal` | Dimensión · Conjunto de anuncios | AdCampaignGoal | Oficial (EN): The ad set's customer lifecycle strategy. Present only when the ad set has a goal; otherwise absent. | GET /{adset_id} · /act_{id}/adsets |
| Conjunto de anuncios citas programadas | `adset_schedule` | Dimensión · Conjunto de anuncios | lista<DayPart> | Oficial (EN): Ad set schedule, representing a delivery schedule for a single day | GET /{adset_id} · /act_{id}/adsets |
| Recurso feed ID | `asset_feed_id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): The ID of the asset feed that constains a content to create ads | GET /{adset_id} · /act_{id}/adsets |
| Especificación de atribución | `attribution_spec` | Dimensión · Conjunto de anuncios | lista<AttributionSpec> | Oficial (EN): Conversion attribution spec used for attributing conversions for optimization. Supported window lengths differ by optimization goal and campaign objective. | GET /{adset_id} · /act_{id}/adsets; ✅ ya existe en la app (meta_adsets) |
| Puja ajustes | `bid_adjustments` | Dimensión · Presupuesto y puja | AdBidAdjustments | Oficial (EN): Map of bid adjustment types to values | GET /{adset_id} · /act_{id}/adsets |
| Importe de puja | `bid_amount` | Dimensión · Presupuesto y puja | entero | Oficial (EN): Bid cap or target cost for this ad set. The bid cap used in a *lowest cost bid strategy* is defined as the maximum bid you want to pay for a result based on your `optimiz… | GET /{adset_id} · /act_{id}/adsets |
| Puja restricciones | `bid_constraints` | Dimensión · Presupuesto y puja | AdCampaignBidConstraint | Oficial (EN): Choose bid constraints for ad set to suit your specific business goals. It usually works together with `bid_strategy` field. | GET /{adset_id} · /act_{id}/adsets |
| Puja información | `bid_info` | Dimensión · Presupuesto y puja | map<texto, entero> | Oficial (EN): Map of bid objective to bid value. | GET /{adset_id} · /act_{id}/adsets |
| Estrategia de puja | `bid_strategy` | Dimensión · Presupuesto y puja | enum {LOWEST_COST_WITHOUT_CAP, LOWEST_COST_WITH_BID_CAP, COST_CAP, LOWEST_COST_WITH_MIN_RO | Oficial (EN): Bid strategy for this ad set when you use `AUCTION` as your buying type: `LOWEST_COST_WITHOUT_CAP`: Designed to get the most results for your budget based on your ad set… | GET /{adset_id} · /act_{id}/adsets; ⚠️ la referencia menciona obsolescencia |
| Evento de facturación | `billing_event` | Dimensión · Conjunto de anuncios | enum {APP_INSTALLS, CLICKS, IMPRESSIONS, LINK_CLICKS, NONE, OFFER_CLAIMS, PAGE_LIKES, POST | Oficial (EN): The billing event for this ad set: `APP_INSTALLS`: Pay when people install your app. `CLICKS`: Pay when people click anywhere in the ad. | GET /{adset_id} · /act_{id}/adsets; ✅ ya existe en la app (meta_adsets) |
| Marca seguridad configuración | `brand_safety_config` | Dimensión · Conjunto de anuncios | BrandSafetyCampaignConfig | Oficial (EN): Brand safety and suitability campaign configuration options. | GET /{adset_id} · /act_{id}/adsets |
| Presupuesto restante | `budget_remaining` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Remaining budget of this Ad Set | GET /{adset_id} · /act_{id}/adsets |
| Campaña | `campaign` | Dimensión · Conjunto de anuncios | Campaign | Oficial (EN): The campaign that contains this ad set | GET /{adset_id} · /act_{id}/adsets |
| Campaña activo tiempo | `campaign_active_time` | Dimensión · Fechas | número (cadena) | Oficial (EN): Campaign running length | GET /{adset_id} · /act_{id}/adsets |
| Campaña atribución | `campaign_attribution` | Dimensión · Conjunto de anuncios | enum | Oficial (EN): campaign_attribution, a new field for app ads campaign, used to indicate a campaign's attribution type, eg: SKAN or AEM | GET /{adset_id} · /act_{id}/adsets |
| ID de campaña | `campaign_id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): The ID of the campaign that contains this ad set | GET /{adset_id} · /act_{id}/adsets |
| Estado configurado | `configured_status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED} | Oficial (EN): The status set at the ad set level. It can be different from the effective status due to its parent campaign. Prefer using 'status' instead of this. | GET /{adset_id} · /act_{id}/adsets |
| Contextual agrupación especificación | `contextual_bundling_spec` | Dimensión · Conjunto de anuncios | ContextualBundlingSpec | Oficial (EN): specs of contextual bundling Ad Set setup, including signal of opt-in/out the feature | GET /{adset_id} · /act_{id}/adsets |
| Fecha de creación | `created_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Time when this Ad Set was created | GET /{adset_id} · /act_{id}/adsets |
| Creatividad secuencia | `creative_sequence` | Dimensión · Conjunto de anuncios | lista<número (cadena)> | Oficial (EN): Order of the adgroup sequence to be shown to users | GET /{adset_id} · /act_{id}/adsets |
| Presupuesto diario | `daily_budget` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): The daily budget of the set defined in your account currency. | GET /{adset_id} · /act_{id}/adsets |
| Diario mínimo gasto objetivo | `daily_min_spend_target` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Daily minimum spend target of the ad set defined in your account currency. To use this field, daily budget must be specified in the Campaign. | GET /{adset_id} · /act_{id}/adsets |
| Diario gasto límite | `daily_spend_cap` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Daily spend cap of the ad set defined in your account currency. To use this field, daily budget must be specified in the Campaign. | GET /{adset_id} · /act_{id}/adsets |
| Tipo de destino | `destination_type` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): Destination of ads in this Ad Set. Options include: `WEBSITE`, `APP`, `MESSENGER`, `INSTAGRAM_DIRECT`. | GET /{adset_id} · /act_{id}/adsets |
| DSA beneficiario | `dsa_beneficiary` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): The beneficiary of all ads in this ad set. | GET /{adset_id} · /act_{id}/adsets |
| DSA pagador | `dsa_payor` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): The payor of all ads in this ad set. | GET /{adset_id} · /act_{id}/adsets |
| Estado efectivo | `effective_status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, CAMPAIGN_PAUSED, ARCHIVED, IN_PROCESS, WITH_ISSUES} | Oficial (EN): The effective status of the adset. The status could be effective either because of its own status, or the status of its parent campaign. | GET /{adset_id} · /act_{id}/adsets |
| Fecha/hora de fin | `end_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): End time, in UTC UNIX timestamp | GET /{adset_id} · /act_{id}/adsets |
| Control de frecuencia | `frequency_control_specs` | Dimensión · Conjunto de anuncios | lista<AdCampaignFrequencyControlSpecs> | Oficial (EN): An array of frequency control specs for this ad set. Writes to this field are only available in ad sets where `REACH` and `THRUPLAY` are the performance goal. | GET /{adset_id} · /act_{id}/adsets |
| ID de usuario de Instagram | `instagram_user_id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): Represents your Instagram account id, used for ads, including dynamic creative ads on Instagram. | GET /{adset_id} · /act_{id}/adsets |
| Es dinámico creatividad | `is_dynamic_creative` | Dimensión · Conjunto de anuncios | bool | Oficial (EN): Whether this ad set is a dynamic creative ad set. dynamic creative ad can be created only under ad set with this field set to be true. | GET /{adset_id} · /act_{id}/adsets |
| Es incremental atribución habilitado | `is_incremental_attribution_enabled` | Dimensión · Conjunto de anuncios | bool | Oficial (EN): Whether the campaign should use incremental attribution optimization. | GET /{adset_id} · /act_{id}/adsets |
| Problemas de entrega | `issues_info` | Dimensión · Conjunto de anuncios | lista<AdCampaignIssuesInfo> | Oficial (EN): Issues for this ad set that prevented it from deliverying | GET /{adset_id} · /act_{id}/adsets |
| Fase de aprendizaje | `learning_stage_info` | Dimensión · Conjunto de anuncios | AdCampaignLearningStageInfo | Oficial (EN): Info about whether the ranking or delivery system is still learning for this ad set. While the ad set is still in learning , we might unstablized delivery performances. | GET /{adset_id} · /act_{id}/adsets |
| Presupuesto total | `lifetime_budget` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): The lifetime budget of the set defined in your account currency. | GET /{adset_id} · /act_{id}/adsets |
| Total impresiones | `lifetime_imps` | Dimensión · Conjunto de anuncios | entero | Oficial (EN): Lifetime impressions. Available only for campaigns with `buying_type=FIXED_CPM` | GET /{adset_id} · /act_{id}/adsets |
| Total mínimo gasto objetivo | `lifetime_min_spend_target` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Lifetime minimum spend target of the ad set defined in your account currency. To use this field, lifetime budget must be specified in the Campaign. | GET /{adset_id} · /act_{id}/adsets |
| Total gasto límite | `lifetime_spend_cap` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): Lifetime spend cap of the ad set defined in your account currency. To use this field, lifetime budget must be specified in the Campaign. | GET /{adset_id} · /act_{id}/adsets |
| Mínimo presupuesto gasto porcentaje | `min_budget_spend_percentage` | Dimensión · Presupuesto y puja | número (cadena) | Oficial (EN): min_budget_spend_percentage | GET /{adset_id} · /act_{id}/adsets |
| Multi optimización meta peso | `multi_optimization_goal_weight` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): multi_optimization_goal_weight | GET /{adset_id} · /act_{id}/adsets |
| Nombre | `name` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): Name of the ad set | GET /{adset_id} · /act_{id}/adsets; ✅ ya existe en la app |
| Meta de optimización | `optimization_goal` | Dimensión · Conjunto de anuncios | enum {NONE, APP_INSTALLS, AD_RECALL_LIFT, ENGAGED_USERS, EVENT_RESPONSES, IMPRESSIONS, LEA | Oficial (EN): The optimization goal this ad set is using. `NONE`: Only available in read mode for campaigns created pre-v2.4. | GET /{adset_id} · /act_{id}/adsets; ⚠️ la referencia menciona obsolescencia; ✅ ya existe en la app (meta_adsets) |
| Optimización sub evento | `optimization_sub_event` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): Optimization sub event for a specific optimization goal. For example: Sound-On event for Video-View-2s optimization goal. | GET /{adset_id} · /act_{id}/adsets |
| Ritmo tipo | `pacing_type` | Dimensión · Conjunto de anuncios | lista<texto> | Oficial (EN): Defines the pacing type, standard or using ad scheduling | GET /{adset_id} · /act_{id}/adsets |
| Objeto promocionado | `promoted_object` | Dimensión · Conjunto de anuncios | AdPromotedObject | Oficial (EN): The object this ad set is promoting across all its ads. | GET /{adset_id} · /act_{id}/adsets |
| Recomendaciones | `recommendations` | Dimensión · Conjunto de anuncios | lista<AdRecommendation> | Oficial (EN): If there are recommendations for this ad set, this field includes them. Otherwise, will not be included in the response. This field is not included in redownload mode. | GET /{adset_id} · /act_{id}/adsets |
| Recurrente presupuesto semántica | `recurring_budget_semantics` | Dimensión · Presupuesto y puja | bool | Oficial (EN): If this field is `true`, your daily spend may be more than your daily budget while your weekly spend will not exceed 7 times your daily budget. | GET /{adset_id} · /act_{id}/adsets |
| Regional regulado categorías | `regional_regulated_categories` | Dimensión · Conjunto de anuncios | lista<enum> | Oficial (EN): This param is used to specify `regional_regulated_categories`. Currently it supports `null` and the following values: • TAIWAN_FINSERV: Use this value to declare a Financ… | GET /{adset_id} · /act_{id}/adsets |
| Regional regulación identidades | `regional_regulation_identities` | Dimensión · Conjunto de anuncios | RegionalRegulationIdentities | Oficial (EN): This param is used to specify regional_regulation_identities used to represent the ad set. | GET /{adset_id} · /act_{id}/adsets |
| Revisión comentarios | `review_feedback` | Dimensión · Conjunto de anuncios | texto | Oficial (EN): Reviews for dynamic creative ad | GET /{adset_id} · /act_{id}/adsets |
| RyF predicción ID | `rf_prediction_id` | Dimensión · Conjunto de anuncios | id | Oficial (EN): Reach and frequency prediction ID | GET /{adset_id} · /act_{id}/adsets |
| Fuente conjunto de anuncios | `source_adset` | Dimensión · Conjunto de anuncios | AdSet | Oficial (EN): The source ad set that this ad set was copied from | GET /{adset_id} · /act_{id}/adsets |
| Fuente conjunto de anuncios ID | `source_adset_id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): The source ad set id that this ad set was copied from | GET /{adset_id} · /act_{id}/adsets |
| Fecha/hora de inicio | `start_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Start time, in UTC UNIX timestamp | GET /{adset_id} · /act_{id}/adsets |
| Estado | `status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED} | Oficial (EN): The status set at the ad set level. It can be different from the effective status due to its parent campaign. | GET /{adset_id} · /act_{id}/adsets |
| Segmentación (público configurado) | `targeting` | Dimensión · Audiencia / segmentación | Targeting | Oficial (EN): Targeting | GET /{adset_id} · /act_{id}/adsets; ✅ ya existe en la app (meta_adsets) |
| Segmentación optimización tipos | `targeting_optimization_types` | Dimensión · Conjunto de anuncios | lista<KeyValue:texto,entero> | Oficial (EN): Targeting options that are relaxed and used as a signal for optimization | GET /{adset_id} · /act_{id}/adsets |
| Tiempo basado anuncio rotación ID bloques | `time_based_ad_rotation_id_blocks` | Dimensión · Fechas | lista<lista<integer>> | Oficial (EN): Specify ad creative that displays at custom date ranges in a campaign as an array. A list of Adgroup IDs. | GET /{adset_id} · /act_{id}/adsets |
| Tiempo basado anuncio rotación intervalos | `time_based_ad_rotation_intervals` | Dimensión · Fechas | lista<entero> | Oficial (EN): Date range when specific ad creative displays during a campaign. Provide date ranges in an array of UNIX timestamps where each timestamp represents the start time for eac… | GET /{adset_id} · /act_{id}/adsets |
| Fecha de actualización | `updated_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): Time when the Ad Set was updated | GET /{adset_id} · /act_{id}/adsets |
| Usar nuevo clic de app | `use_new_app_click` | Dimensión · Conjunto de anuncios | bool | Oficial (EN): If set, allows Mobile App Engagement ads to optimize for LINK_CLICKS | GET /{adset_id} · /act_{id}/adsets |
| Valor regla conjunto ID | `value_rule_set_id` | Dimensión · Conjunto de anuncios | número (cadena) | Oficial (EN): value_rule_set_id | GET /{adset_id} · /act_{id}/adsets |

### 7.4 Anuncio (40)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| ID | `id` | Dimensión · Anuncio | número (cadena) | Oficial (EN): id | GET /{ad_id} · /act_{id}/ads; ✅ ya existe en la app |
| ID de cuenta publicitaria | `account_id` | Dimensión · Anuncio | número (cadena) | Oficial (EN): account_id | GET /{ad_id} · /act_{id}/ads |
| Anuncio activo tiempo | `ad_active_time` | Dimensión · Fechas | número (cadena) | Oficial (EN): ad_active_time | GET /{ad_id} · /act_{id}/ads |
| Anuncio revisión comentarios | `ad_review_feedback` | Dimensión · Anuncio | AdgroupReviewFeedback | Oficial (EN): ad_review_feedback | GET /{ad_id} · /act_{id}/ads |
| Anuncio citas programadas fin tiempo | `ad_schedule_end_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): ad_schedule_end_time | GET /{ad_id} · /act_{id}/ads |
| Anuncio citas programadas inicio tiempo | `ad_schedule_start_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): ad_schedule_start_time | GET /{ad_id} · /act_{id}/ads |
| Etiquetas de anuncio | `adlabels` | Dimensión · Anuncio | lista<AdLabel> | Oficial (EN): adlabels | GET /{ad_id} · /act_{id}/ads |
| Conjunto de anuncios | `adset` | Dimensión · Anuncio | AdSet | Oficial (EN): adset | GET /{ad_id} · /act_{id}/ads |
| ID del conjunto de anuncios | `adset_id` | Dimensión · Anuncio | número (cadena) | Oficial (EN): adset_id | GET /{ad_id} · /act_{id}/ads |
| Importe de puja | `bid_amount` | Dimensión · Presupuesto y puja | entero | Oficial (EN): bid_amount | GET /{ad_id} · /act_{id}/ads |
| Puja información | `bid_info` | Dimensión · Presupuesto y puja | map<texto, entero> | Oficial (EN): bid_info | GET /{ad_id} · /act_{id}/ads |
| Puja tipo | `bid_type` | Dimensión · Presupuesto y puja | enum {CPC, CPM, MULTI_PREMIUM, ABSOLUTE_OCPM, CPA} | Oficial (EN): bid_type | GET /{ad_id} · /act_{id}/ads |
| Campaña | `campaign` | Dimensión · Anuncio | Campaign | Oficial (EN): campaign | GET /{ad_id} · /act_{id}/ads |
| ID de campaña | `campaign_id` | Dimensión · Anuncio | número (cadena) | Oficial (EN): campaign_id | GET /{ad_id} · /act_{id}/ads |
| Estado configurado | `configured_status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED} | Oficial (EN): configured_status | GET /{ad_id} · /act_{id}/ads |
| Conversión dominio | `conversion_domain` | Dimensión · Anuncio | texto | Oficial (EN): conversion_domain | GET /{ad_id} · /act_{id}/ads |
| Conversión especificaciones | `conversion_specs` | Dimensión · Anuncio | lista<ConversionActionQuery> | Oficial (EN): conversion_specs | GET /{ad_id} · /act_{id}/ads |
| Fecha de creación | `created_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): created_time | GET /{ad_id} · /act_{id}/ads |
| Creatividad | `creative` | Dimensión · Anuncio | AdCreative | Oficial (EN): creative | GET /{ad_id} · /act_{id}/ads |
| Creatividad recurso grupos especificación | `creative_asset_groups_spec` | Dimensión · Anuncio | AdCreativeAssetGroupsSpec | Oficial (EN): creative_asset_groups_spec | GET /{ad_id} · /act_{id}/ads |
| Enlace demo hash | `demolink_hash` | Dimensión · Anuncio | texto | Oficial (EN): demolink_hash | GET /{ad_id} · /act_{id}/ads |
| Visualización secuencia | `display_sequence` | Dimensión · Anuncio | entero | Oficial (EN): display_sequence | GET /{ad_id} · /act_{id}/ads |
| Estado efectivo | `effective_status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, PENDING_REVIEW, DISAPPROVED, PREAPPROVED, PENDING_BILLING_I | Oficial (EN): effective_status | GET /{ad_id} · /act_{id}/ads |
| Interacción audiencia | `engagement_audience` | Dimensión · Audiencia / segmentación | bool | Oficial (EN): engagement_audience | GET /{ad_id} · /act_{id}/ads |
| Fallidas entrega comprobaciones | `failed_delivery_checks` | Dimensión · Anuncio | lista<DeliveryCheck> | Oficial (EN): failed_delivery_checks | GET /{ad_id} · /act_{id}/ads |
| Es puja automática | `is_autobid` | Dimensión · Presupuesto y puja | bool | Oficial (EN): is_autobid | GET /{ad_id} · /act_{id}/ads |
| Problemas de entrega | `issues_info` | Dimensión · Anuncio | lista<AdgroupIssuesInfo> | Oficial (EN): issues_info | GET /{ad_id} · /act_{id}/ads |
| Último actualización por app ID | `last_updated_by_app_id` | Dimensión · Anuncio | id | Oficial (EN): last_updated_by_app_id | GET /{ad_id} · /act_{id}/ads |
| Nombre | `name` | Dimensión · Anuncio | texto | Oficial (EN): name | GET /{ad_id} · /act_{id}/ads; ✅ ya existe en la app |
| Vista previa compartible enlace | `preview_shareable_link` | Dimensión · Anuncio | texto | Oficial (EN): preview_shareable_link | GET /{ad_id} · /act_{id}/ads |
| Prioridad | `priority` | Dimensión · Anuncio | entero | Oficial (EN): priority | GET /{ad_id} · /act_{id}/ads |
| Recomendaciones | `recommendations` | Dimensión · Anuncio | lista<AdRecommendation> | Oficial (EN): recommendations | GET /{ad_id} · /act_{id}/ads |
| Fuente anuncio | `source_ad` | Dimensión · Anuncio | Ad | Oficial (EN): source_ad | GET /{ad_id} · /act_{id}/ads |
| Fuente anuncio ID | `source_ad_id` | Dimensión · Anuncio | número (cadena) | Oficial (EN): source_ad_id | GET /{ad_id} · /act_{id}/ads |
| Categorías especiales de anuncio | `special_ad_categories` | Dimensión · Anuncio | lista<enum> | Oficial (EN): special_ad_categories | GET /{ad_id} · /act_{id}/ads |
| Estado | `status` | Dimensión · Estado | enum {ACTIVE, PAUSED, DELETED, ARCHIVED} | Oficial (EN): status | GET /{ad_id} · /act_{id}/ads |
| Segmentación (público configurado) | `targeting` | Dimensión · Audiencia / segmentación | Targeting | Oficial (EN): targeting | GET /{ad_id} · /act_{id}/ads |
| Seguimiento y conversión con predeterminados | `tracking_and_conversion_with_defaults` | Dimensión · Anuncio | TrackingAndConversionWithDefaults | Oficial (EN): tracking_and_conversion_with_defaults | GET /{ad_id} · /act_{id}/ads |
| Seguimiento especificaciones | `tracking_specs` | Dimensión · Anuncio | lista<ConversionActionQuery> | Oficial (EN): tracking_specs | GET /{ad_id} · /act_{id}/ads |
| Fecha de actualización | `updated_time` | Dimensión · Fechas | fecha-hora | Oficial (EN): updated_time | GET /{ad_id} · /act_{id}/ads |

### 7.5 Creatividad (76)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| ID | `id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): Unique ID for an ad creative, numeric string. | GET /{creative_id} · /act_{id}/adcreatives |
| ID de cuenta publicitaria | `account_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): Ad account ID for the account this ad creative belongs to. | GET /{creative_id} · /act_{id}/adcreatives |
| ID del actor (página/perfil) | `actor_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The actor ID (Page ID) of this creative | GET /{creative_id} · /act_{id}/adcreatives |
| Anuncio aviso especificación | `ad_disclaimer_spec` | Dimensión · Creatividad | AdCreativeAdDisclaimer | Oficial (EN): Ad disclaimer data on creative for additional information on ads. | GET /{creative_id} · /act_{id}/adcreatives |
| Etiquetas de anuncio | `adlabels` | Dimensión · Creatividad | lista<AdLabel> | Oficial (EN): Ad Labels associated with this creative. Used to group it with related ad objects. | GET /{creative_id} · /act_{id}/adcreatives |
| Applink tratamiento | `applink_treatment` | Dimensión · Creatividad | enum | Oficial (EN): Used for Dynamic Ads. Specify what action should occur if a person clicks a link in the ad, but the business' app is not installed on their device. | GET /{creative_id} · /act_{id}/adcreatives |
| Recurso feed especificación | `asset_feed_spec` | Dimensión · Creatividad | AdAssetFeedSpec | Oficial (EN): Used for Dynamic Creative to automatically experiment and deliver different variations of an ad's creative. | GET /{creative_id} · /act_{id}/adcreatives |
| Autorización categoría | `authorization_category` | Dimensión · Creatividad | enum | Oficial (EN): Specifies whether ad was configured to be labeled as a political ad or not. See Facebook Advertising Policies. This field cannot be used for Dynamic Ads. | GET /{creative_id} · /act_{id}/adcreatives |
| Texto principal | `body` | Dimensión · Creatividad | texto | Oficial (EN): The body of the ad. Not supported for video post creatives | GET /{creative_id} · /act_{id}/adcreatives |
| De marca contenido | `branded_content` | Dimensión · Creatividad | AdCreativeBrandedContentAds | Oficial (EN): branded_content | GET /{creative_id} · /act_{id}/adcreatives |
| De marca contenido patrocinador página ID | `branded_content_sponsor_page_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): ID for page representing business which runs Branded Content ads. See Creating Branded Content Ads. | GET /{creative_id} · /act_{id}/adcreatives |
| Paquete carpeta ID | `bundle_folder_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The Dynamic Ad's bundle folder ID | GET /{creative_id} · /act_{id}/adcreatives |
| Llamada a la acción | `call_to_action` | Dimensión · Creatividad | AdCreativeLinkDataCallToAction | Oficial (EN): Call to action for an ad created from existing Instagram post | GET /{creative_id} · /act_{id}/adcreatives |
| Tipo de llamada a la acción | `call_to_action_type` | Dimensión · Creatividad | enum {OPEN_LINK, LIKE_PAGE, SHOP_NOW, PLAY_GAME, INSTALL_APP, USE_APP, CALL, CALL_ME, VIDE | Oficial (EN): Type of call to action button in your ad. This determines the button text and header text for your ad. | GET /{creative_id} · /act_{id}/adcreatives |
| Categorización criterios | `categorization_criteria` | Dimensión · Creatividad | enum | Oficial (EN): The Dynamic Category Ad's categorization field, e.g. brand | GET /{creative_id} · /act_{id}/adcreatives |
| Categoría medio fuente | `category_media_source` | Dimensión · Creatividad | enum | Oficial (EN): The Dynamic Ad's rendering mode for category ads | GET /{creative_id} · /act_{id}/adcreatives |
| Colaborativos anuncios LSB imagen banco ID | `collaborative_ads_lsb_image_bank_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): Used for CPAS local delivery image bank | GET /{creative_id} · /act_{id}/adcreatives |
| Contextual multi anuncios | `contextual_multi_ads` | Dimensión · Creatividad | AdCreativeContextualMultiAds | Oficial (EN): contextual_multi_ads | GET /{creative_id} · /act_{id}/adcreatives |
| Creatividad abastecimiento especificación | `creative_sourcing_spec` | Dimensión · Creatividad | AdCreativeSourcingSpec | Oficial (EN): creative_sourcing_spec | GET /{creative_id} · /act_{id}/adcreatives |
| Grados de libertad especificación | `degrees_of_freedom_spec` | Dimensión · Creatividad | AdCreativeDegreesOfFreedomSpec | Oficial (EN): Specifies the types of transformations that are enabled for the given creative | GET /{creative_id} · /act_{id}/adcreatives |
| Destino conjunto ID | `destination_set_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The ID of the Product Set for a Destination Catalog that will be used to link with Travel Catalogs | GET /{creative_id} · /act_{id}/adcreatives |
| Dinámico anuncio voz | `dynamic_ad_voice` | Dimensión · Creatividad | texto | Oficial (EN): Used for Store Traffic Objective inside Dynamic Ads. Allows you to control the voice of your ad. | GET /{creative_id} · /act_{id}/adcreatives |
| Efectivo autorización categoría | `effective_authorization_category` | Dimensión · Creatividad | enum | Oficial (EN): Specifies whether ad is a political ad or not. See Facebook Advertising Policies. This field cannot be used for Dynamic Ads. | GET /{creative_id} · /act_{id}/adcreatives |
| ID efectivo del medio de Instagram | `effective_instagram_media_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The ID of an Instagram post to use in an ad | GET /{creative_id} · /act_{id}/adcreatives |
| ID efectivo de la publicación | `effective_object_story_id` | Dimensión · Creatividad | token with structure: Post ID | Oficial (EN): The ID of a page post to use in an ad, regardless of whether it's an organic or unpublished page post | GET /{creative_id} · /act_{id}/adcreatives |
| Habilitar directo instalación | `enable_direct_install` | Dimensión · Creatividad | bool | Oficial (EN): Whether Direct Install should be enabled on supported devices | GET /{creative_id} · /act_{id}/adcreatives |
| Habilitar lanzar instantánea app | `enable_launch_instant_app` | Dimensión · Creatividad | bool | Oficial (EN): Whether Instant App should be enabled on supported devices | GET /{creative_id} · /act_{id}/adcreatives |
| Existentes publicación título | `existing_post_title` | Dimensión · Creatividad | texto | Oficial (EN): existing_post_title | GET /{creative_id} · /act_{id}/adcreatives |
| Facebook de marca contenido | `facebook_branded_content` | Dimensión · Creatividad | AdCreativeFacebookBrandedContent | Oficial (EN): Stores fields for Facebook Branded Content | GET /{creative_id} · /act_{id}/adcreatives |
| Formato transformación especificación | `format_transformation_spec` | Dimensión · Creatividad | lista<AdCreativeFormatTransformationSpec> | Oficial (EN): format_transformation_spec | GET /{creative_id} · /act_{id}/adcreatives |
| Generativo recurso especificación | `generative_asset_spec` | Dimensión · Creatividad | AdCreativeGenerativeAssetSpec | Oficial (EN): generative_asset_spec | GET /{creative_id} · /act_{id}/adcreatives |
| Imagen recortes | `image_crops` | Dimensión · Creatividad | AdsImageCrops | Oficial (EN): A JSON object defining crop dimensions for the image specified. See image crop reference for more details | GET /{creative_id} · /act_{id}/adcreatives |
| Hash de imagen | `image_hash` | Dimensión · Creatividad | texto | Oficial (EN): Image hash for ad creative. If provided, do not add `image_url`. See image library for more details. | GET /{creative_id} · /act_{id}/adcreatives |
| URL de la imagen | `image_url` | Dimensión · Creatividad | texto | Oficial (EN): A URL for the image for this creative. We save the image at this URL to the ad account's image library. If provided, do not include `image_hash`. | GET /{creative_id} · /act_{id}/adcreatives |
| Enlace permanente de Instagram | `instagram_permalink_url` | Dimensión · Creatividad | texto | Oficial (EN): URL for a post on Instagram you want to run as an ad. Also known as Instagram media. | GET /{creative_id} · /act_{id}/adcreatives |
| ID de usuario de Instagram | `instagram_user_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): Instagram actor ID | GET /{creative_id} · /act_{id}/adcreatives |
| Interactivo componentes especificación | `interactive_components_spec` | Dimensión · Creatividad | AdCreativeInteractiveComponentsSpec | Oficial (EN): Specification for all the interactive components that would show up on the ad | GET /{creative_id} · /act_{id}/adcreatives |
| Enlace destino visualización URL | `link_destination_display_url` | Dimensión · Creatividad | texto | Oficial (EN): Overwrites the display URL for link ads when `object_url` is set to a click tag | GET /{creative_id} · /act_{id}/adcreatives |
| Enlace OG ID | `link_og_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The Open Graph (OG) ID for the link in this creative if the landing page has OG tags | GET /{creative_id} · /act_{id}/adcreatives |
| URL de destino | `link_url` | Dimensión · Creatividad | texto | Oficial (EN): Identify a specific landing tab on your Facebook page by the Page tab's URL. See connection objects for retrieving Page tab URLs. | GET /{creative_id} · /act_{id}/adcreatives |
| Marketing mensaje estructurada especificación | `marketing_message_structured_spec` | Dimensión · Creatividad | AdCreativeMarketingMessageStructuredSpec | Oficial (EN): Optional customizations for the WhatsApp marketing message delivered with this ad, returned when the ad set includes the WhatsApp `marketing_messages` position. | GET /{creative_id} · /act_{id}/adcreatives |
| Medio abastecimiento especificación | `media_sourcing_spec` | Dimensión · Creatividad | AdCreativeMediaSourcingSpec | Oficial (EN): media_sourcing_spec | GET /{creative_id} · /act_{id}/adcreatives |
| Messenger patrocinado mensaje | `messenger_sponsored_message` | Dimensión · Creatividad | texto | Oficial (EN): Used for Messenger sponsored message. JSON string with message for this ad creative. See Messenger Platform, Send API Reference. | GET /{creative_id} · /act_{id}/adcreatives |
| Nombre | `name` | Dimensión · Creatividad | texto | Oficial (EN): Name of this ad creative as seen in the ad account's library. This field has a limit of 100 characters. | GET /{creative_id} · /act_{id}/adcreatives |
| ID del objeto promocionado | `object_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): ID for Facebook object being promoted with ads or relevant to the ad or ad type. For example a page ID if you are running ads to generate Page Likes. See promoted_object. | GET /{creative_id} · /act_{id}/adcreatives |
| Objeto tienda URL | `object_store_url` | Dimensión · Creatividad | texto | Oficial (EN): iTunes or Google Play of the destination of an app ad | GET /{creative_id} · /act_{id}/adcreatives |
| Objeto historia ID | `object_story_id` | Dimensión · Creatividad | token with structure: Post ID | Oficial (EN): ID of a Facebook Page post to use in an ad. You can get this ID by querying the posts of the page. If this post includes an image, it should not exceed 8 MB. | GET /{creative_id} · /act_{id}/adcreatives |
| Especificación de la historia | `object_story_spec` | Dimensión · Creatividad | AdCreativeObjectStorySpec | Oficial (EN): Use if you want to create a new unpublished page post and turn the post into an ad. The Page ID and the content to create a new unpublished page post. | GET /{creative_id} · /act_{id}/adcreatives |
| Número de WhatsApp Business de la historia | `object_story_spec{whats_app_business_phone_number}` | Dimensión · Creatividad | texto | Oficial (EN): The WhatsApp business phone number that marketing messages are sent from, in human-readable form, for example `+1-650-555-1234`. | GET /{creative_id} · /act_{id}/adcreatives |
| Objeto tipo | `object_type` | Dimensión · Creatividad | enum {APPLICATION, DOMAIN, EVENT, OFFER, PAGE, PHOTO, SHARE, STATUS, STORE_ITEM, VIDEO, IN | Oficial (EN): The type of Facebook object you want to advertise. Allowed values are: `PAGE` `DOMAIN` `EVENT` `STORE_ITEM`: refers to an iTunes or Google Play store destination `SHARE`:… | GET /{creative_id} · /act_{id}/adcreatives |
| Objeto URL | `object_url` | Dimensión · Creatividad | texto | Oficial (EN): URL that opens if someone clicks your link on a link ad. This URL is not connected to a Facebook page. | GET /{creative_id} · /act_{id}/adcreatives |
| Página bienvenida mensaje | `page_welcome_message` | Dimensión · Creatividad | texto | Oficial (EN): Page welcome message for CTM ads | GET /{creative_id} · /act_{id}/adcreatives |
| Foto álbum fuente objeto historia ID | `photo_album_source_object_story_id` | Dimensión · Creatividad | texto | Oficial (EN): photo_album_source_object_story_id | GET /{creative_id} · /act_{id}/adcreatives |
| Lugar página conjunto ID | `place_page_set_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The ID of the page set for this creative. See theLocal Awareness guide | GET /{creative_id} · /act_{id}/adcreatives |
| Plataforma personalizaciones | `platform_customizations` | Dimensión · Creatividad | AdCreativePlatformCustomization | Oficial (EN): Use this field to specify the exact media to use on different Facebook placements. You can currently use this setting for images and videos. | GET /{creative_id} · /act_{id}/adcreatives |
| Jugable recurso ID | `playable_asset_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The ID of the playable asset in this creative | GET /{creative_id} · /act_{id}/adcreatives |
| Vertical personalizaciones | `portrait_customizations` | Dimensión · Creatividad | AdCreativePortraitCustomizations | Oficial (EN): This field describes the rendering customizations selected for portrait mode ads like IG Stories, FB Stories, IGTV, etc | GET /{creative_id} · /act_{id}/adcreatives |
| Producto datos | `product_data` | Dimensión · Creatividad | lista<AdCreativeProductData> | Oficial (EN): product_data | GET /{creative_id} · /act_{id}/adcreatives |
| ID del conjunto de productos | `product_set_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): Used for Dynamic Ad. An ID for a product set, which groups related products or other items being advertised. | GET /{creative_id} · /act_{id}/adcreatives |
| Producto sugerencia configuración | `product_suggestion_settings` | Dimensión · Creatividad | AdCreativeProductSuggestionSettings | Oficial (EN): product_suggestion_settings | GET /{creative_id} · /act_{id}/adcreatives |
| Recomendador configuración | `recommender_settings` | Dimensión · Creatividad | AdCreativeRecommenderSettings | Oficial (EN): Used for Dynamic Ads. Settings to display Dynamic ads based on product recommendations. | GET /{creative_id} · /act_{id}/adcreatives |
| Referencia ID | `referral_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The ID of Referral Ad Configuration in this creative | GET /{creative_id} · /act_{id}/adcreatives |
| Fuente Facebook publicación ID | `source_facebook_post_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): source_facebook_post_id | GET /{creative_id} · /act_{id}/adcreatives |
| Fuente Instagram medio ID | `source_instagram_media_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): The ID of an Instagram post for creating ads | GET /{creative_id} · /act_{id}/adcreatives |
| Estado | `status` | Dimensión · Estado | enum {ACTIVE, IN_PROCESS, WITH_ISSUES, DELETED} | Oficial (EN): The status of the creative. `WITH_ISSUES` and `IN_PROCESS` are available for 4.0 or higher | GET /{creative_id} · /act_{id}/adcreatives |
| Plantilla URL | `template_url` | Dimensión · Creatividad | texto | Oficial (EN): Used for Dynamic Ads when you want to use third-party click tracking. See Dynamic Ads, Click Tracking and Templates. | GET /{creative_id} · /act_{id}/adcreatives |
| Plantilla URL especificación | `template_url_spec` | Dimensión · Creatividad | AdCreativeTemplateURLSpec | Oficial (EN): Used for Dynamic Ads when you want to use third-party click tracking. See Dynamic Ads, Click Tracking and Templates. | GET /{creative_id} · /act_{id}/adcreatives |
| ID de medio de Threads | `threads_media_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): threads_media_id | GET /{creative_id} · /act_{id}/adcreatives |
| ID de usuario de Threads | `threads_user_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): threads_user_id | GET /{creative_id} · /act_{id}/adcreatives |
| Miniatura ID | `thumbnail_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): thumbnail_id | GET /{creative_id} · /act_{id}/adcreatives |
| URL de la miniatura | `thumbnail_url` | Dimensión · Creatividad | texto | Oficial (EN): URL for a thumbnail image for this ad creative. You can provide dimensions for this with `thumbnail_width` and `thumbnail_height`. See example. | GET /{creative_id} · /act_{id}/adcreatives |
| Título | `title` | Dimensión · Creatividad | texto | Oficial (EN): Title for link ad, which does not belong to a page. | GET /{creative_id} · /act_{id}/adcreatives |
| Parámetros UTM (url_tags) | `url_tags` | Dimensión · Creatividad | texto | Oficial (EN): A set of query string parameters which will replace or be appended to urls clicked from page post ads, message of the post, and canvas app install creatives only | GET /{creative_id} · /act_{id}/adcreatives |
| Usar página actor sustitución | `use_page_actor_override` | Dimensión · Creatividad | bool | Oficial (EN): Used for App Ads. If `true`, we display the Facebook page associated with the app ads. | GET /{creative_id} · /act_{id}/adcreatives |
| ID del video | `video_id` | Dimensión · Creatividad | número (cadena) | Oficial (EN): Facebook object ID for video in this ad creative. | GET /{creative_id} · /act_{id}/adcreatives |
| WAMO WhatsApp identidad especificación | `wamo_whatsapp_identity_spec` | Dimensión · Creatividad | AdCreativeWAMOWhatsAppIdentitySpec | Oficial (EN): wamo_whatsapp_identity_spec | GET /{creative_id} · /act_{id}/adcreatives |

### 7.6 Público personalizado (26)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| ID | `id` | Dimensión · Audiencia | número (cadena) | Oficial (EN): Custom audience ID | GET /{custom_audience_id} · /act_{id}/customaudiences |
| ID de cuenta publicitaria | `account_id` | Dimensión · Audiencia | número (cadena) | Oficial (EN): Ad Account ID | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Tamaño aproximado (mínimo) | `approximate_count_lower_bound` | Dimensión · Audiencia | integer | Oficial (EN): Lower bound of the approximate number of people in this audience. A call for this field returns `-1` for inactive lookalikes. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Tamaño aproximado (máximo) | `approximate_count_upper_bound` | Dimensión · Audiencia | integer | Oficial (EN): Upper bound of the approximate number of people in this audience. A call for this field returns `-1` for inactive lookalikes. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Cliente archivo fuente | `customer_file_source` | Dimensión · Audiencia | texto | Oficial (EN): Source of customer information in the uploaded file | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Fuente de datos | `data_source` | Dimensión · Audiencia | CustomAudienceDataSource | Oficial (EN): JSON dictionary of `type`, `sub_type` to indicate by which method the custom audience was created. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Estado de entrega | `delivery_status` | Dimensión · Estado | CustomAudienceStatus | Oficial (EN): JSON dictionary of `code` and `description`. It indicates whether or not an audience can be used in ads. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Descripción | `description` | Dimensión · Audiencia | texto | Oficial (EN): Custom audience description | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Externa evento fuente | `external_event_source` | Dimensión · Audiencia | AdsPixel | Oficial (EN): Read-only JSON dictionary with `id` keys containing the Pixel ID whose traffic generated this custom audience. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Campos que infringen integridad política | `fields_violating_integrity_policy` | Dimensión · Audiencia | lista<texto> | Oficial (EN): A list of custom audience fields (either name, description or rule) that are flagged for a custom audience that may suggest information not permitted under our terms. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Es valor basado | `is_value_based` | Dimensión · Audiencia | bool | Oficial (EN): Whether the audience is used to seed value based lookalike | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Similar audiencia IDs | `lookalike_audience_ids` | Dimensión · Audiencia / segmentación | lista<número (cadena)> | Oficial (EN): The IDs of the lookalike audiences generated from this audience | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Especificación de público similar | `lookalike_spec` | Dimensión · Audiencia / segmentación | LookalikeSpec | Oficial (EN): Generated only when the subtype is `LOOKALIKE`. More info at Lookalike Audience | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Nombre | `name` | Dimensión · Audiencia | texto | Oficial (EN): Custom audience name | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Estado de operación | `operation_status` | Dimensión · Estado | CustomAudienceStatus | Oficial (EN): JSON dictionary of `code` to int value and `description` to a description string. The operation status represents the status of the last operation performed on an audienc… | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Exclusión voluntaria enlace | `opt_out_link` | Dimensión · Audiencia | texto | Oficial (EN): Your opt-out URL so people can choose not to be targeted | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Permiso para acciones | `permission_for_actions` | Dimensión · Audiencia | AudiencePermissionForActions | Oficial (EN): JSON dictionary of permissions (string) to boolean value if the custom audience has that permission | GET /{custom_audience_id} · /act_{id}/customaudiences |
| ID del píxel | `pixel_id` | Dimensión · Audiencia | número (cadena) | Oficial (EN): ID of the pixel which is collecting events for this Website Custom audience | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Días de retención | `retention_days` | Dimensión · Audiencia | entero | Oficial (EN): Number of days to keep the user in this cluster. You can use any value between 1 and 180 days. Defaults to forever, if not specified. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Regla del público | `rule` | Dimensión · Audiencia / segmentación | texto | Oficial (EN): Audience rules to be applied on the referrer URL | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Regla agregación | `rule_aggregation` | Dimensión · Audiencia | texto | Oficial (EN): Aggregation on top of the rule, examples of aggregations include: count, sum etc | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Uso compartido estado | `sharing_status` | Dimensión · Estado | CustomAudienceSharingStatus | Oficial (EN): Sharing status of this custom audience for the ad account | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Subtipo de público | `subtype` | Dimensión · Audiencia | texto | Oficial (EN): Type of custom audience, derived from original data source. Note: Subtypes `IG_BUSINESS`, `FB_EVENT`, `EXPERIMENTAL` and `MULTI_DATA` can only be created through Ads Mana… | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Tiempo contenido actualización | `time_content_updated` | Dimensión · Fechas | entero | Oficial (EN): Last update of people in this custom audience, this field is only supported for Customer List Custom Audiences. | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Fecha de creación | `time_created` | Dimensión · Fechas | entero | Oficial (EN): Creation time | GET /{custom_audience_id} · /act_{id}/customaudiences |
| Fecha de actualización | `time_updated` | Dimensión · Fechas | entero | Oficial (EN): Last time this audience metadata was updated | GET /{custom_audience_id} · /act_{id}/customaudiences |

**Segmentación (`targeting`) → audiencia configurada:** el objeto incluye, entre otros, `age_min`, `age_max`, `genders`, `geo_locations` (countries, regions, cities), `interests`, `custom_audiences`, `excluded_custom_audiences`, `publisher_platforms`, `facebook_positions`, `instagram_positions`, `messenger_positions`, `audience_network_positions`, `device_platforms`. No cambia con el rango de fechas.

## 8. Campos por red

Cada red hereda **todos** los campos comunes de §4 (filtrados por `publisher_platform` cuando aplica), los desgloses de §5, los tipos de acción de §6 y los objetos de §7. Aquí se listan los campos **propios** de cada red y qué campos comunes no aplican.

### 8.1 Facebook (Ads + Insights de Página)

**Ads:** filtro `publisher_platform = facebook`; las ubicaciones (`platform_position`) dependen del objetivo (tabla "Objective and Placements" de la referencia de Campaña: `feed`, `video_feeds`, `instream_video`, `story`, `right_hand_column`, etc.). Campos específicos: `newsfeed_clicks`, `newsfeed_impressions`, `newsfeed_avg_position` (no combinables con desgloses). No aplican: `instagram_profile_*`, desgloses `instagram_ads_*`, `marketing_messages_*`.

**Insights de Página:** `GET /{page-id}/insights?metric=…&period=…` y `GET /{page-post-id}/insights`. Permisos: `pages_read_engagement`, `read_insights`. Datos de páginas públicas: 2 años. Las métricas con `*` en la referencia se actualizan varias veces al día.

Parámetros: `metric` (Métricas), `period` (Periodo: `day`, `week`, `days_28`, `month`, `lifetime`, `total_over_range`), `since`/`until` (Desde/Hasta), `date_preset` (Rango predefinido, mismos valores que Ads), `breakdown` (Desglose: `is_from_ads`, `is_from_followers`, `earning_source`, `monetization_tool`), `show_description_from_api_doc` (Mostrar descripción).

#### Métricas de Página y publicación (152)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Página pestaña visualizaciones con sesión principal únicos | `page_tab_views_login_top_unique` | Métrica · Visitas | número / objeto (por periodo) | Número de usuarios que iniciaron sesión en Facebook y vieron las pestañas de tu página. | /{page-id}/insights; period: day, week |
| Página pestaña visualizaciones con sesión principal | `page_tab_views_login_top` | Métrica · Visitas | número / objeto (por periodo) | Número de veces que los usuarios que iniciaron sesión en Facebook vieron las pestañas de tu página. | /{page-id}/insights; period: day, week |
| Página pestaña visualizaciones sin sesión principal | `page_tab_views_logout_top` | Métrica · Visitas | número / objeto (por periodo) | Número de veces que usuarios que no iniciaron sesión en Facebook vieron pestañas de tu página. Tab Types Tab types for Page content metrics. | /{page-id}/insights; period: day |
| Clics en contacto y botón de acción | `page_total_actions` | Métrica · Engagement | número / objeto (por periodo) | Número de clics en la información de contacto de tu página y el botón de llamada a la acción. Page Engagement The "like" reaction counts include both "like" and "care" reactions. | /{page-id}/insights; period: day, week, days_28 |
| Interacciones con publicaciones | `page_post_engagements` | Métrica · Engagement | número / objeto (por periodo) | Número de veces que las personas interactuaron con tus publicaciones por medio de reacciones, comentarios, contenido compartido, etc. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página fan altas por pagado no pagado únicos | `page_fan_adds_by_paid_non_paid_unique` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de cuentas del centro de cuentas que indicaron que les gusta tu página por primera vez, desglosadas en función de si el Me gusta fue resultado del contenido pagado o del contenido orgánico. | /{page-id}/insights; period: day |
| Página total con interacción seguidores únicos | `page_lifetime_engaged_followers_unique` | Métrica · Engagement | número / objeto (por periodo) | Alguien que sigue tu página y que, en los últimos 14 días, haya visto uno o más de tus videos en vivo o grabados anteriormente durante al menos un minuto o haya interactuado con su contenido como míni… | /{page-id}/insights; se actualiza varias veces al día (*) |
| Nuevos seguimientos diarios | `page_daily_follows` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Sin definición | /{page-id}/insights; period: day; se actualiza varias veces al día (*) |
| Nuevos seguidores (únicos) | `page_daily_follows_unique` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Sin definición Esta métrica es una estimación . | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Dejaron de seguir (únicos) | `page_daily_unfollows_unique` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de cuentas de Meta que dejaron de seguir tu página en el período seleccionado. Esta métrica es una estimación . | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Seguidores de la página | `page_follows` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de seguidores de tu página o perfil de Facebook. Se calcula como el número de seguidores menos el número de personas que dejaron de seguirte desde que se creó la página o el perfil de Facebook.… | /{page-id}/insights; period: day; se actualiza varias veces al día (*) |
| Impresiones de la página | `page_impressions` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostró en la pantalla de una persona contenido de tu página o relacionado con esta. Incluye publicaciones, historias, anuncios y otros contenidos o información de tu página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 → usar page_media_view |
| Alcance de la página | `page_impressions_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: número de personas a las que se mostró en pantalla contenido de tu página o relacionado con ella. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 → usar page_total_media_view_unique |
| Impresiones pagadas de la página | `page_impressions_paid` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostró en la pantalla de una persona contenido de publicaciones o historias de tu página o relacionado con ella a través de distribución pagada, como un anuncio. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 → usar page_media_view with is_from_ads breakdown |
| Alcance pagado de la página | `page_impressions_paid_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de cuentas del centro de cuentas que vieron tus anuncios al menos una vez. El alcance es diferente de las impresiones, que pueden incluir varias visualizaciones de tus anuncios por parte de las… | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Impresiones virales | `page_impressions_viral` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostró en la pantalla de una persona contenido de tu página o relacionado con ella con información social asociada. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 |
| Alcance viral | `page_impressions_viral_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Esta métrica calcula el alcance de la distribución orgánica o pagada de tu página de Facebook y su contenido cuando se mostraron con información social asociada. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Impresiones no virales | `page_impressions_nonviral` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostró en la pantalla de una persona contenido de tu página. No incluye contenido creado sobre tu página con información social asociada. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 |
| Alcance no viral | `page_impressions_nonviral_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Esta métrica calcula el alcance de la distribución orgánica o pagada de tu página de Facebook y su contenido, sin incluir las veces que se mostraron con información social asociada. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Visualizaciones de contenido de la página | `page_media_view` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | The number of times your content was played or displayed. Content includes videos, posts, stories and ads. is_from_ads, is_from_followers | /{page-id}/insights; period: day, week, days_28 |
| Espectadores únicos de contenido de la página | `page_total_media_view_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | The number of total unique media viewers for FB page Page View | /{page-id}/insights; period: day, week, days_28 |
| Página publicaciones impresiones | `page_posts_impressions` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostraron en la pantalla de una persona las publicaciones de tu página, incluidos estados, fotos, enlaces, videos y más. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones únicos | `page_posts_impressions_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de personas a las que se mostró en pantalla alguna publicación de tu página, incluidos estados, fotos, enlaces, videos y más. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones pagado | `page_posts_impressions_paid` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que tu página de Facebook y su contenido se mostraron en pantalla como resultado de tus anuncios. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones pagado únicos | `page_posts_impressions_paid_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de cuentas del centro de cuentas que vieron alguna de las publicaciones de tu página al menos una vez, como resultado de tus anuncios. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones orgánico únicos | `page_posts_impressions_organic_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de personas a las que se mostró en pantalla alguna publicación de tu página a través de distribución no pagada. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones servidas impresiones orgánico únicos | `page_posts_served_impressions_organic_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de personas a las que se entregaron las publicaciones de tu página en el feed, independientemente de si se mostraron en pantalla o no. | /{page-id}/insights; period: day, week, days_28; ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones viral | `page_posts_impressions_viral` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostraron en la pantalla de una persona las publicaciones de tu página con información social asociada. | /{page-id}/insights; period: day, week, days_28; ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones viral únicos | `page_posts_impressions_viral_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de personas a las que se mostró en pantalla alguna publicación de tu página con información social asociada. | /{page-id}/insights; period: day, week, days_28; ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones no viral | `page_posts_impressions_nonviral` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que se mostraron en la pantalla de una persona las publicaciones de tu página. No incluye contenido creado sobre tu página con información social asociada. | /{page-id}/insights; period: day, week, days_28; ⚠️ OBSOLETA desde 15 jun 2025 |
| Página publicaciones impresiones no viral únicos | `page_posts_impressions_nonviral_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de personas a las que se mostró en pantalla alguna publicación de tu página. No incluye contenido creado sobre tu página con información social asociada. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Clics en la publicación | `post_clicks` | Métrica · Engagement | número / objeto (por periodo) | Número de personas que hicieron clic en cualquier lugar de tus publicaciones sin generar una historia. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Publicación clics por tipo | `post_clicks_by_type` | Métrica · Engagement | número / objeto (por periodo) | Número de veces que las personas hicieron clic en cualquier lugar de tus publicaciones sin generar una historia, por tipo de consumo. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Impresiones de la publicación | `post_impressions` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: número de veces que la publicación de tu página se mostró en la pantalla de una persona. Las publicaciones incluyen estados, fotos, enlaces, videos y más. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 → usar post_media_view |
| Alcance de la publicación | `post_impressions_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: número de personas a las que se mostró en pantalla la publicación de tu página. Las publicaciones incluyen estados, fotos, enlaces, videos y más. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 → usar post_total_media_view_unique |
| Impresiones pagadas de la publicación | `post_impressions_paid` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que el contenido de tu página se mostró en pantalla como resultado de tus anuncios. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 → usar post_media_view with is_from_ads breakdown |
| Publicación impresiones pagado únicos | `post_impressions_paid_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de personas a las que se mostró en pantalla la publicación de tu página a través de distribución pagada, como un anuncio. Esta métrica es una estimación . | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Publicación impresiones fan | `post_impressions_fan` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de veces que el contenido de tu página se mostró en pantalla para cuentas que empezaron a seguir tu página o indicaron que les gusta. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 → usar post_media_view with is_from_followers breakdown |
| Publicación impresiones fan únicos | `post_impressions_fan_unique` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: número de cuentas de Meta que empezaron a seguir tu página o indicaron que les gusta. Esta métrica es una estimación . | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Impresiones orgánicas de la publicación | `post_impressions_organic` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que el contenido de tu página se mostró en pantalla a través de distribución orgánica. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 → usar post_media_view with is_from_ads breakdown |
| Publicación impresiones orgánico únicos | `post_impressions_organic_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: con esta métrica, se calcula el alcance de la distribución orgánica de tu contenido de Facebook, lo que incluye publicaciones, historias y anuncios. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Publicación impresiones viral | `post_impressions_viral` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que el contenido de tu página se mostró en pantalla con información social asociada. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 |
| Publicación impresiones viral únicos | `post_impressions_viral_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Esta métrica calcula el alcance cuando tu contenido de Facebook se compartió como un repost o una historia. El alcance del contenido compartido se contabiliza solo para la distribución orgánica. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Publicación impresiones no viral | `post_impressions_nonviral` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Número de veces que el contenido de tu página se mostró en pantalla. No se incluyen las veces que tu contenido se mostró con información social asociada. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 |
| Publicación impresiones no viral únicos | `post_impressions_nonviral_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: esta métrica calcula el alcance de la distribución orgánica o pagada del contenido de tu página. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 jun 2025 |
| Visualizaciones de la publicación | `post_media_view` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | The number of times your content was played or displayed. Content includes videos, posts, stories and ads. is_from_ads, is_from_followers | /{page-post-id}/insights; period: lifetime |
| Espectadores únicos de la publicación | `post_total_media_view_unique` | Métrica · Rendimiento / alcance | número / objeto (por periodo) | The number of total unique media viewers for FB post Page Post Reactions The "like" reaction counts include both "like" and "care" reactions. | /{page-post-id}/insights; period: lifetime |
| Reacciones "Me gusta" | `post_reactions_like_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones "Me gusta" de una publicación. | /{page-post-id}/insights; period: lifetime |
| Reacciones "Me encanta" | `post_reactions_love_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones "Me encanta" de una publicación. | /{page-post-id}/insights; period: lifetime |
| Reacciones "Me asombra" | `post_reactions_wow_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones "Me asombra" de una publicación. | /{page-post-id}/insights; period: lifetime |
| Reacciones "Me divierte" | `post_reactions_haha_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones "Me divierte" de una publicación. | /{page-post-id}/insights; period: lifetime |
| Reacciones "Me entristece" | `post_reactions_sorry_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones "Me entristece" de una publicación. | /{page-post-id}/insights; period: lifetime |
| Reacciones "Me enoja" | `post_reactions_anger_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones "Me enoja" de una publicación. | /{page-post-id}/insights; period: lifetime |
| Reacciones por tipo | `post_reactions_by_type_total` | Métrica · Engagement | número / objeto (por periodo) | Número total de reacciones a la publicación por tipo. Page Reactions The "like" reaction counts include both "like" and "care" reactions. | /{page-post-id}/insights; period: lifetime |
| Página acciones publicación reacciones "Me gusta" total | `page_actions_post_reactions_like_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones "Me gusta" diarias en las publicaciones de una página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página acciones publicación reacciones "Me encanta" total | `page_actions_post_reactions_love_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones "Me encanta" diarias en las publicaciones de una página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página acciones publicación reacciones "Me asombra" total | `page_actions_post_reactions_wow_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones "Me asombra" diarias en las publicaciones de una página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página acciones publicación reacciones "Me divierte" total | `page_actions_post_reactions_haha_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones "Me divierte" diarias en las publicaciones de una página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página acciones publicación reacciones "Me entristece" total | `page_actions_post_reactions_sorry_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones "Me entristece" diarias en las publicaciones de una página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página acciones publicación reacciones "Me enoja" total | `page_actions_post_reactions_anger_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones "Me enoja" diarias en las publicaciones de una página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página acciones publicación reacciones total | `page_actions_post_reactions_total` | Métrica · Engagement | número / objeto (por periodo) | Total de reacciones diarias a las publicaciones de una página por tipo. Page User Demographics | /{page-id}/insights; period: day |
| Me gusta de la página (fans) | `page_fans` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número total de personas que indicaron que les gusta tu página. | /{page-id}/insights; period: day; ⚠️ OBSOLETA desde 15 nov 2025 → usar page_follows |
| Página fans idioma | `page_fans_locale` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Datos de idioma totales de las personas a las que les gusta tu página según la configuración de idioma predeterminado que seleccionaron al acceder a Facebook. | /{page-id}/insights; period: day; ⚠️ OBSOLETA desde 15 nov 2025 |
| Página fans ciudad | `page_fans_city` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Datos de ubicación de Facebook totales, clasificados por ciudad, sobre las personas a las que les gusta tu página. | /{page-id}/insights; period: day; ⚠️ OBSOLETA desde 15 nov 2025 → usar page_follows_city |
| Página fans país | `page_fans_country` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de personas, por países, a las que les gusta tu página. Solo se incluyen los 45 países en los que haya más personas a las que les guste tu página. | /{page-id}/insights; period: day; ⚠️ OBSOLETA desde 15 nov 2025 → usar page_follows_country |
| Nuevos fans | `page_fan_adds` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de personas nuevas que indicaron que les gusta tu página. | /{page-id}/insights; period: day; ⚠️ OBSOLETA desde 15 nov 2025 |
| Página fan altas únicos | `page_fan_adds_unique` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | Número de personas nuevas que indicaron que les gusta tu página. Esta métrica es una estimación . | /{page-id}/insights; period: day, week, days_28; ⚠️ OBSOLETA desde 15 nov 2025 |
| Fans perdidos | `page_fan_removes` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | "Ya no me gusta" de tu página. | /{page-id}/insights; period: day; ⚠️ OBSOLETA desde 15 nov 2025 |
| Página fan bajas únicos | `page_fan_removes_unique` | Métrica · Audiencia (seguidores) | número / objeto (por periodo) | "Ya no me gusta" de tu página. Page Like Sources Source types for page_fans_by_like_source and page_fans_by_like_source_unique metrics. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*); ⚠️ OBSOLETA desde 15 nov 2025 |
| Reproducciones de video de la página | `page_video_views` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video visualizaciones por subidos alojados | `page_video_views_by_uploaded_hosted` | Métrica · Video | número / objeto (por periodo) | Reproducciones de videos diarias en el nivel de la página, desglosadas por todas las variantes de videos subidos a la página y videos alojados en la página. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página video visualizaciones pagado | `page_video_views_paid` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos promocionados de tu página durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video visualizaciones orgánico | `page_video_views_organic` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos, mediante alcance orgánico. | /{page-id}/insights; period: day, week, days_28 |
| Página video visualizaciones por pagado no pagado | `page_video_views_by_paid_non_paid` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos, desglosado por totales, pagadas y no pagadas. | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Página video visualizaciones reproducción automática | `page_video_views_autoplayed` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página automáticamente durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video visualizaciones clic para reproducción | `page_video_views_click_to_play` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos, después de que las personas hicieron clic para reproducirl… | /{page-id}/insights; period: day, week, days_28 |
| Página video visualizaciones únicos | `page_video_views_unique` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: número de personas que vieron los videos de tu página durante al menos 3 segundos (o casi en su totalidad si duran menos de 3 segundos). | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video repetidas visualizaciones | `page_video_repeat_views` | Métrica · Video | número / objeto (por periodo) | Número de veces que se volvieron a reproducir los videos de tu página durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s | `page_video_complete_views_30s` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s pagado | `page_video_complete_views_30s_paid` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos promocionados de tu página durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s orgánico | `page_video_complete_views_30s_organic` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos, mediante alcance orgánico. | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s reproducción automática | `page_video_complete_views_30s_autoplayed` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página automáticamente durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s clic para reproducción | `page_video_complete_views_30s_click_to_play` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron los videos de tu página durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos, después de que las personas hicieron clic para reproduci… | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s únicos | `page_video_complete_views_30s_unique` | Métrica · Video | número / objeto (por periodo) | Número de personas que reprodujeron los videos de tu página durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Página video completas visualizaciones 30 s repetidas visualizaciones | `page_video_complete_views_30s_repeat_views` | Métrica · Video | número / objeto (por periodo) | Número de veces que se volvieron a reproducir los videos de tu página durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-id}/insights; period: day, week, days_28 |
| Publicación video completas visualizaciones 30 s reproducción automática | `post_video_complete_views_30s_autoplayed` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos automáticamente durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones 30 s clic para reproducción | `post_video_complete_views_30s_clicked_to_play` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos, después de que las personas hicieron clic para reproducirlos. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones 30 s orgánico | `post_video_complete_views_30s_organic` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos, mediante alcance orgánico. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones 30 s pagado | `post_video_complete_views_30s_paid` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos promocionados durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones 30 s únicos | `post_video_complete_views_30s_unique` | Métrica · Video | número / objeto (por periodo) | Número de personas que vieron tus videos durante al menos 30 segundos, o casi en su totalidad si duran menos de 30 segundos. | /{page-post-id}/insights; period: lifetime |
| Página video visualizaciones 10 s | `page_video_views_10s` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron los videos de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video visualizaciones 10 s pagado | `page_video_views_10s_paid` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron los videos promocionados de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video visualizaciones 10 s orgánico | `page_video_views_10s_organic` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron los videos de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos, por alcance orgánico… | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video visualizaciones 10 s reproducción automática | `page_video_views_10s_autoplayed` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron automáticamente los videos de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video visualizaciones 10 s clic para reproducción | `page_video_views_10s_click_to_play` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron los videos de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos, después de que las p… | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video visualizaciones 10 s únicos | `page_video_views_10s_unique` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de personas que vieron los videos de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Página video visualizaciones 10 s repetidas | `page_video_views_10s_repeat` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se volvieron a reproducir los videos de tu página durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-id}/insights; period: day, week, days_28; ⚠️ marcada obsoleta en la referencia |
| Tiempo de reproducción de videos de la página | `page_video_view_time` | Métrica · Video | número / objeto (por periodo) | Tiempo total, en milisegundos, que las personas vieron el video de tu página. | /{page-id}/insights; period: day |
| Página subidos 3 s para 15 s visualizaciones tasa | `page_uploaded_3s_to_15s_views_rate` | Métrica · Visitas | número / objeto (por periodo) | Porcentaje de reproducciones de 3 a 15 segundos. Se mide en todos los activos de video subidos, incluida la actividad en publicaciones y publicaciones cruzadas o en su contenido compartido. | /{page-id}/insights; se actualiza varias veces al día (*) |
| Página subidos visualizaciones 15 s conteo | `page_uploaded_views_15s_count` | Métrica · Visitas | número / objeto (por periodo) | Número total de reproducciones de al menos 15 segundos del video de tu página. | /{page-id}/insights; se actualiza varias veces al día (*) |
| Página subidos visualizaciones 60 s excluye más corto únicos conteo por es 60 s recurrentes espectador | `page_uploaded_views_60s_excludes_shorter_unique_count_by_is_60s_returning_viewer` | Métrica · Visitas | número / objeto (por periodo) | Daily video 60-second unique views on a page for uploaded videos by 60-second returning viewers. This metric counts only for videos that are 60 seconds or longer. | /{page-id}/insights; se actualiza varias veces al día (*) |
| Visitas a la página | `page_views_total` | Métrica · Visitas | número / objeto (por periodo) | Número de veces que personas que iniciaron sesión y no iniciaron sesión vieron el perfil de una página. Page Video Posts | /{page-id}/insights; period: day, week, days_28; se actualiza varias veces al día (*) |
| Tiempo medio de reproducción del video | `post_video_avg_time_watched` | Métrica · Video | número / objeto (por periodo) | Tiempo promedio, en milisegundos, que las personas reprodujeron tus videos. Solo disponible para los videos creados después del 25 de agosto de 2016. Devuelve 0 para los videos compartidos. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones orgánico | `post_video_complete_views_organic` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos desde el principio hasta el 97% o más de su duración mediante alcance orgánico. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones orgánico únicos | `post_video_complete_views_organic_unique` | Métrica · Video | número / objeto (por periodo) | Número de personas que reprodujeron tus videos desde el principio hasta el 97% o más de su duración mediante alcance orgánico. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones pagado | `post_video_complete_views_paid` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos promocionados desde el principio hasta el 97% o más de su duración. | /{page-post-id}/insights; period: lifetime |
| Publicación video completas visualizaciones pagado únicos | `post_video_complete_views_paid_unique` | Métrica · Video | número / objeto (por periodo) | Número de personas que vieron tus videos promocionados desde el principio hasta el 97% o más de su duración. | /{page-post-id}/insights; period: lifetime |
| Publicación video retención gráfico | `post_video_retention_graph` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos en cada intervalo como porcentaje del total de reproducciones. Los videos se dividen en 40 intervalos iguales. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Publicación video retención gráfico clic para reproducción | `post_video_retention_graph_clicked_to_play` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos en cada intervalo como porcentaje del total de reproducciones después de que las personas hicieron clic para reproducirlos. | /{page-post-id}/insights; period: lifetime |
| Publicación video retención gráfico reproducción automática | `post_video_retention_graph_autoplayed` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos automáticamente en cada intervalo como porcentaje del total de reproducciones automáticas. Los videos se dividen en 40 intervalos iguales. | /{page-post-id}/insights; period: lifetime |
| Publicación video visualizaciones orgánico | `post_video_views_organic` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos, mediante alcance orgánico. | /{page-post-id}/insights; period: lifetime, day |
| Publicación video visualizaciones orgánico únicos | `post_video_views_organic_unique` | Métrica · Video | número / objeto (por periodo) | Número de personas que vieron tus videos durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos, mediante alcance orgánico. | /{page-post-id}/insights; period: lifetime |
| Publicación video visualizaciones pagado | `post_video_views_paid` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos promocionados durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-post-id}/insights; period: lifetime, day |
| Publicación video visualizaciones pagado únicos | `post_video_views_paid_unique` | Métrica · Video | número / objeto (por periodo) | Número de personas que vieron tus videos promocionados durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-post-id}/insights; period: lifetime |
| Publicación video duración | `post_video_length` | Métrica · Video | número / objeto (por periodo) | Duración, en milisegundos, de una publicación con video. | /{page-post-id}/insights; period: lifetime |
| Reproducciones de video de la publicación | `post_video_views` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-post-id}/insights; period: lifetime, day |
| Publicación video visualizaciones únicos | `post_video_views_unique` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v25: número de personas que vieron tus videos durante al menos 3 segundos (o casi en su totalidad si duran menos de 3 segundos). | /{page-post-id}/insights; period: day, lifetime; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones reproducción automática | `post_video_views_autoplayed` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos automáticamente durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-post-id}/insights; period: lifetime |
| Publicación video visualizaciones clic para reproducción | `post_video_views_clicked_to_play` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos, después de que las personas hicieron clic para reproducirlos. | /{page-post-id}/insights; period: lifetime |
| Publicación video visualizaciones 15 s | `post_video_views_15s` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 15 segundos, o casi en su totalidad si duran menos de 15 segundos. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Publicación video visualizaciones 60 s excluye más corto | `post_video_views_60s_excludes_shorter` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos durante al menos 60 segundos. Esta métrica solo se contabiliza para los videos que duran 60 segundos o más. | /{page-post-id}/insights; period: lifetime, day; se actualiza varias veces al día (*) |
| Publicación video visualizaciones 10 s | `post_video_views_10s` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron tus videos durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-post-id}/insights; period: lifetime, day; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones 10 s únicos | `post_video_views_10s_unique` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de personas que vieron tus videos durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-post-id}/insights; period: lifetime; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones 10 s reproducción automática | `post_video_views_10s_autoplayed` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron automáticamente tus videos durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-post-id}/insights; period: lifetime; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones 10 s clic para reproducción | `post_video_views_10s_clicked_to_play` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron tus videos durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos, después de que las personas hicie… | /{page-post-id}/insights; period: lifetime; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones 10 s orgánico | `post_video_views_10s_organic` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron tus videos durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos, por alcance orgánico. | /{page-post-id}/insights; period: lifetime; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones 10 s pagado | `post_video_views_10s_paid` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron tus videos promocionados durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-post-id}/insights; period: lifetime, day; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones 10 s sonido en | `post_video_views_10s_sound_on` | Métrica · Video | número / objeto (por periodo) | Obsoleto a partir de Graph API v18: número de veces que se reprodujeron tus videos con el sonido activado durante al menos 10 segundos, o casi en su totalidad si duran menos de 10 segundos. | /{page-post-id}/insights; period: lifetime; ⚠️ marcada obsoleta en la referencia |
| Publicación video visualizaciones sonido en | `post_video_views_sound_on` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos con sonido activado durante al menos 3 segundos, o casi en su totalidad si duran menos de 3 segundos. | /{page-post-id}/insights; period: lifetime |
| Publicación video visualización tiempo | `post_video_view_time` | Métrica · Video | número / objeto (por periodo) | Tiempo total, en milisegundos, que se reprodujeron tus videos, incluidas las reproducciones repetidas y las de menos de 3 segundos. Devuelve 0 para los videos compartidos. | /{page-post-id}/insights; period: lifetime, day |
| Publicación video visualización tiempo orgánico | `post_video_view_time_organic` | Métrica · Video | número / objeto (por periodo) | Tiempo total, en milisegundos, que se reprodujeron tus videos mediante alcance orgánico. Devuelve 0 para los videos compartidos. | /{page-post-id}/insights; period: lifetime, day |
| Publicación video visualización tiempo por edad tramo y género | `post_video_view_time_by_age_bucket_and_gender` | Métrica · Video | número / objeto (por periodo) | Tiempo total, en milisegundos, que se reprodujeron tus videos por públicos principales (edad y sexo). | /{page-post-id}/insights; period: lifetime |
| Publicación video visualización tiempo por región ID | `post_video_view_time_by_region_id` | Métrica · Video | número / objeto (por periodo) | Tiempo total, en milisegundos, que se reprodujeron tus videos en los 45 lugares más populares (región y país). | /{page-post-id}/insights; period: lifetime, day |
| Publicación video visualizaciones por distribución tipo | `post_video_views_by_distribution_type` | Métrica · Video | número / objeto (por periodo) | Número de veces que se reprodujeron tus videos por tipo de distribución (propiedad de la página o compartida). | /{page-post-id}/insights; period: lifetime |
| Publicación video visualización tiempo por distribución tipo | `post_video_view_time_by_distribution_type` | Métrica · Video | número / objeto (por periodo) | Tiempo total, en milisegundos, que se reprodujeron tus videos por tipo de distribución (propiedad de la página o compartida). | /{page-post-id}/insights; period: lifetime |
| Publicación video visualización tiempo por país ID | `post_video_view_time_by_country_id` | Métrica · Video | número / objeto (por periodo) | Número total de minutos que se reprodujeron tus videos en los 45 lugares más populares (país). | /{page-post-id}/insights; period: lifetime |
| Publicación video visualizaciones en vivo | `post_video_views_live` | Métrica · Video | número / objeto (por periodo) | Número total de personas que reprodujeron tu video durante más de 3 segundos durante el streaming en vivo. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Publicación video social acciones conteo únicos | `post_video_social_actions_count_unique` | Métrica · Video | número / objeto (por periodo) | Recuento único de acciones sociales (reacciones, comentarios y contenido compartido) en una publicación con video. | /{page-post-id}/insights; period: lifetime, day; se actualiza varias veces al día (*) |
| Publicación video en vivo actuales espectadores | `post_video_live_current_viewers` | Métrica · Video | número / objeto (por periodo) | Número de espectadores que están viendo un video en vivo. La métrica solo se muestra para las publicaciones que se están transmitiendo en vivo en el momento. Devuelve 0 para las que ya finalizaron. | /{page-post-id}/insights; se actualiza varias veces al día (*) |
| Publicación video 15 s para 60 s excluye más corto visualizaciones tasa | `post_video_15s_to_60s_excludes_shorter_views_rate` | Métrica · Video | número / objeto (por periodo) | Porcentaje de reproducciones de 3 a 15 segundos para un video. Esta métrica de 60 segundos solo se calcula para los videos de más de 60 segundos de duración. | /{page-post-id}/insights; se actualiza varias veces al día (*) |
| Publicación video visualizaciones por en vivo estado | `post_video_views_by_live_status` | Métrica · Video | número / objeto (por periodo) | Lifetime 3S Video Views broken down by live status: live or VOD Stories Page and Post Stories and "People talking about this". | /{page-post-id}/insights; se actualiza varias veces al día (*) |
| Publicación actividad por acción tipo | `post_activity_by_action_type` | Métrica · Engagement | número / objeto (por periodo) | Número de historias creadas acerca de la publicación de tu página, por tipo de acción. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Publicación actividad por acción tipo únicos | `post_activity_by_action_type_unique` | Métrica · Engagement | número / objeto (por periodo) | Número de personas que crearon una historia sobre la publicación de tu página, por tipo de acción. | /{page-post-id}/insights; period: lifetime; se actualiza varias veces al día (*) |
| Página diario video anuncio pausa anuncio impresiones por publicación cruzada estado | `page_daily_video_ad_break_ad_impressions_by_crosspost_status` | Métrica · Monetización | número / objeto (por periodo) | The total number of times an ad was shown during ad breaks in crossposted videos. | /{page-id}/insights; period: day |
| Página diario video anuncio pausa CPM por publicación cruzada estado | `page_daily_video_ad_break_cpm_by_crosspost_status` | Métrica · Monetización | número / objeto (por periodo) | The average amount paid by advertisers for 1,000 of impressions of their ads in a crossposted videos. This is a gross number and includes the amount paid to Facebook. | /{page-id}/insights; period: day |
| Página diario video anuncio pausa ganancias por publicación cruzada estado | `page_daily_video_ad_break_earnings_by_crosspost_status` | Métrica · Monetización | número / objeto (por periodo) | An estimate of the amount you earned from ad breaks in a crossposted videos, based on the number of impressions and CPM of ads shown. | /{page-id}/insights; period: day |
| Publicación video anuncio pausa anuncio impresiones | `post_video_ad_break_ad_impressions` | Métrica · Monetización | número / objeto (por periodo) | The total number of times an ad was shown during ad breaks in your videos. | /{page-post-id}/insights; period: day, lifetime |
| Publicación video anuncio pausa ganancias | `post_video_ad_break_earnings` | Métrica · Monetización | número / objeto (por periodo) | An estimate of the amount you earned from ad breaks in your videos, based on the number of impressions and CPM of ads shown. | /{page-post-id}/insights; period: day, lifetime |
| Publicación video anuncio pausa anuncio CPM | `post_video_ad_break_ad_cpm` | Métrica · Monetización | número / objeto (por periodo) | The average amount paid by advertisers for 1,000 impressions of their ads in your videos. This number also includes the amount paid to Facebook. | /{page-post-id}/insights; period: day, lifetime |
| Visualizaciones que califican para pago | `creator_monetization_qualified_views` | Métrica · Monetización | número / objeto (por periodo) | The number of views of your videos that will receive a payout. To qualify for payout, your Page or profile must generate ad revenue in the current earning period. | /{page-id} o /{post-id}/insights; period: day,lifetime |
| Ganancias por monetización de contenido | `content_monetization_earnings` | Métrica · Monetización | número / objeto (por periodo) | The amount of money you may have earned from content monetization. The final amount may differ, depending on content reviews, reporting data and copyright claims. | /{page-id} o /{post-id}/insights; period: This metric is in development. page: day, week, days_28; post: lifetime, day |
| Ganancias aproximadas | `monetization_approximate_earnings` | Métrica · Monetización | número / objeto (por periodo) | Your approximate earnings from these revenue sources except bonuses. Your actual payout may be higher or lower due to pending reviews, content ownership claims or other adjustments | /{page-id} o /{post-id}/insights; period: page: day, week, days_28, month; post: day,lifetime |

Métricas de Página **retiradas** (devuelven "invalid metric") que ya no figuran en la tabla anterior: `page_call_phone_clicks_by_age_gender_logged_in_unique`, `page_call_phone_clicks_by_site_logged_in_unique`, `page_call_phone_clicks_logged_in_by_city_unique`, `page_call_phone_clicks_logged_in_by_country_unique`, `page_call_phone_clicks_logged_in_by_locale_unique`, `page_consumptions`, `page_content_activity`, `page_content_activity_by_action_type`, `page_content_activity_by_action_type_unique`, `page_content_activity_by_age_gender_unique`, `page_content_activity_by_city_unique`, `page_content_activity_by_country_unique`, `page_content_activity_by_locale_unique`, `page_content_activity_unique`, `page_cta_clicks_by_age_gender_logged_in_unique`, `page_cta_clicks_by_site_logged_in_unique`, `page_cta_clicks_logged_in_by_city_unique`, `page_cta_clicks_logged_in_by_country_unique`, `page_cta_clicks_logged_in_by_locale_unique`, `page_daily_follows_by_source_unique`, `page_daily_unfollows_by_source_unique`, `page_engaged_users`, `page_fans_by_like_source`, `page_fans_by_like_source_unique`, `page_fans_by_unlike_source`, `page_fans_by_unlike_source_unique`, `page_fans_gender_age`, `page_follows_gender_age`, `page_follows_locale`, `page_get_directions_clicks_by_age_gender_logged_in_unique`, `page_get_directions_clicks_by_site_logged_in_unique`, `page_get_directions_clicks_logged_in_by_city_unique`, `page_get_directions_clicks_logged_in_by_country_unique`, `page_impressions_frequency_distribution`, `page_places_checkin_mobile`, `page_places_checkin_mobile_unique`, `page_places_checkins_by_age_gender`, `page_places_checkins_by_city`, `page_places_checkins_by_country`, `page_places_checkins_by_locale`, `page_positive_feedback`, `page_positive_feedback_by_type`, `page_positive_feedback_by_type_unique`, `page_positive_feedback_unique`, `page_posts_impressions_frequency_distribution`, `page_views_by_age_gender_logged_in_unique`, `page_views_by_city_logged_in_unique`, `page_views_by_country_logged_in_unique`, `page_views_by_internal_referer_logged_in_unique`, `page_views_by_locale_logged_in_unique`, `page_views_by_profile_tab_logged_in_unique`, `page_views_by_profile_tab_total`, `page_views_by_referers_logged_in_unique`, `page_views_by_site_logged_in_unique`, `page_views_external_referrals`, `page_views_logged_in_total`, `page_views_logged_in_unique`, `page_views_login`, `page_views_login_unique`, `page_views_logout`, `page_website_clicks_by_age_gender_logged_in_unique`, `page_website_clicks_by_site_logged_in_unique`, `page_website_clicks_logged_in_by_city_unique`, `page_website_clicks_logged_in_by_country_unique`, `page_website_clicks_logged_in_by_locale_unique`, `post_activity`, `post_activity_unique`, `post_impressions_fan_paid`, `post_impressions_fan_paid_unique`.

### 8.2 Instagram (Ads + Instagram Graph API)

**Ads:** filtro `publisher_platform = instagram` (ubicaciones según objetivo: feed, story, reels, explore…). Campos específicos de Insights: `instagram_profile_visits`, `instagram_profile_follow`, `instagram_upcoming_event_reminders_set`; desgloses `instagram_ads_follow_type`, `instagram_ads_instagram_media_product_type`, `instagram_ads_time_since_creation_bucket`, `pa_creator_ig_handle`. No aplican: `newsfeed_*`, `marketing_messages_*`.

#### Insights de cuenta — `GET /{ig-user-id}/insights`

Parámetros: `metric` (Métricas, obligatorio), `period` (Periodo, obligatorio), `metric_type` (Tipo de métrica: `time_series` o `total_value`), `breakdown` (Desglose), `timeframe` (Ventana demográfica, obligatoria para demografía), `since`/`until` (Desde/Hasta, UNIX; por defecto últimas 24 h). Desgloses: `contact_button_type` (BOOK_NOW, CALL, DIRECTION, EMAIL, INSTANT_EXPERIENCE, TEXT, UNDEFINED), `follow_type` (FOLLOWER, NON_FOLLOWER, UNKNOWN), `media_product_type` (AD, STORY, REEL, POST, CAROUSEL_CONTAINER), `follower_type`; demografía: `age`, `gender`, `country`, `city`.

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Interacciones de cuentas | `accounts_engaged` | Métrica · Engagement | entero / objeto | Cuentas que interactuaron con tu contenido (incluye anuncios). | /{ig-user-id}/insights · day · total_value; ✅ ya existe en la app |
| Comentarios | `comments` | Métrica · Engagement | entero / objeto | Comentarios en publicaciones, reels, videos y lives. | /{ig-user-id}/insights · day · total_value · breakdown media_product_type; ✅ ya existe en la app |
| Demografía de la audiencia que interactúa | `engaged_audience_demographics` | Métrica · Audiencia (demografía) | entero / objeto | Características demográficas de la audiencia que interactúa. | /{ig-user-id}/insights · lifetime · timeframe · breakdown age, city, country, gender; timeframes last_14/30/90_days y prev_month dejaron de admitirse para esta métrica (v20, 2024) |
| Seguimientos y dejar de seguir | `follows_and_unfollows` | Métrica · Audiencia (seguidores) | entero / objeto | Cuentas que te siguieron y que dejaron de seguirte. | /{ig-user-id}/insights · day · total_value · breakdown follow_type; no se devuelve con <100 seguidores |
| Demografía de seguidores | `follower_demographics` | Métrica · Audiencia (demografía) | entero / objeto | Distribución de seguidores por país, ciudad, edad y género. | /{ig-user-id}/insights · lifetime · timeframe · breakdown age, city, country, gender |
| Impresiones | `impressions` | Métrica · Rendimiento / alcance | entero / objeto | Veces que tu contenido estuvo en pantalla. | /{ig-user-id}/insights · day · total_value/time_series; ⚠️ OBSOLETA en v22.0+ y en todas las versiones desde 21 abr 2025 → usar `views`; la app la usa |
| Me gusta | `likes` | Métrica · Engagement | entero / objeto | Me gusta en publicaciones, reels y videos. | /{ig-user-id}/insights · day · total_value · media_product_type; ✅ ya existe en la app |
| Toques en enlaces del perfil | `profile_links_taps` | Métrica · Engagement | entero / objeto | Toques en dirección, llamar, email y mensaje de texto. | /{ig-user-id}/insights · day · total_value · contact_button_type |
| Alcance | `reach` | Métrica · Rendimiento / alcance | entero / objeto | Cuentas únicas que vieron tu contenido al menos una vez (incluye anuncios). | /{ig-user-id}/insights · day · total_value/time_series · media_product_type, follow_type; ✅ ya existe en la app |
| Respuestas (historias) | `replies` | Métrica · Engagement | entero / objeto | Respuestas recibidas a tus historias. | /{ig-user-id}/insights · day · total_value |
| Reposts | `reposts` | Métrica · Engagement | entero / objeto | Reposts de publicaciones, historias, reels y videos. | /{ig-user-id}/insights · day · total_value |
| Guardados | `saves` | Métrica · Engagement | entero / objeto | Veces que se guardó tu contenido. | /{ig-user-id}/insights · day · total_value · media_product_type; ✅ ya existe en la app |
| Compartidos | `shares` | Métrica · Engagement | entero / objeto | Veces que se compartió tu contenido. | /{ig-user-id}/insights · day · total_value · media_product_type; ✅ ya existe en la app |
| Interacciones totales | `total_interactions` | Métrica · Engagement | entero / objeto | Total de interacciones con publicaciones, historias, reels, videos y lives. | /{ig-user-id}/insights · day · total_value · media_product_type |
| Visualizaciones | `views` | Métrica · Rendimiento / alcance | entero / objeto | Veces que tu contenido se reprodujo o mostró. Sustituye a impressions. | /{ig-user-id}/insights · day · total_value · follower_type, media_product_type |
| Número de seguidores (métrica) | `follower_count` | Métrica · Audiencia (seguidores) | entero / objeto | Mencionada en "Limitaciones" de la referencia (no disponible con <100 seguidores). | /{ig-user-id}/insights · —; ⚠️ no aparece en la tabla de métricas vigente — validar; la app la usa |
| Seguidores en línea | `online_followers` | Métrica · Audiencia (seguidores) | entero / objeto | Mencionada en "Limitaciones" (solo últimos 30 días). | /{ig-user-id}/insights · —; ⚠️ no aparece en la tabla de métricas vigente — validar |

#### Insights de medios (posts, carruseles, historias, reels) — `GET /{ig-media-id}/insights`

Parámetros: `metric` (Métricas, obligatorio), `period` (Periodo: `day`, `week`, `days_28`, `month`, `lifetime`, `total_over_range`), `breakdown` (Desglose: `action_type`, `story_navigation_action_type`). La columna "Tipo de dato" incluye las superficies compatibles.

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Comentarios | `comments` | Métrica · Engagement | entero · FEED, REELS | Comentarios en el medio. | /{ig-media-id}/insights; ✅ ya existe en la app |
| Visualizaciones cruzadas | `crossposted_views` | Métrica · Video | entero · REELS | Reproducciones agregadas en Instagram y Facebook (error si no se compartió en Facebook). | /{ig-media-id}/insights |
| Visualizaciones en Facebook | `facebook_views` | Métrica · Video | entero · FEED, REELS, STORY | Reproducciones en Facebook del medio de IG. | /{ig-media-id}/insights |
| Seguimientos generados | `follows` | Métrica · Audiencia (seguidores) | entero · FEED, STORY | Seguimientos de la cuenta generados por el medio. | /{ig-media-id}/insights |
| Tiempo medio de reproducción (Reels) | `ig_reels_avg_watch_time` | Métrica · Video | entero · REELS | Tiempo medio de reproducción del reel. | /{ig-media-id}/insights |
| Tiempo total de reproducción (Reels) | `ig_reels_video_view_total_time` | Métrica · Video | entero · REELS | Tiempo total de reproducción, incluidas repeticiones (en desarrollo). | /{ig-media-id}/insights |
| Impresiones | `impressions` | Métrica · Rendimiento / alcance | entero · FEED, STORY | Veces que se vio el medio. | /{ig-media-id}/insights; ⚠️ OBSOLETA para medios creados después del 2 jul 2024 → usar `views`; la app la usa |
| Me gusta | `likes` | Métrica · Engagement | entero · FEED, REELS | Me gusta en el medio. | /{ig-media-id}/insights; ✅ ya existe en la app |
| Clics en enlaces (historia) | `link_clicks` | Métrica · Clics y tráfico | entero · STORY | Toques en enlaces de la historia. | /{ig-media-id}/insights |
| Navegación (historia) | `navigation` | Métrica · Engagement | entero · STORY | Acciones de navegación. Desglose story_navigation_action_type (SWIPE_FORWARD, TAP_BACK, TAP_EXIT, TAP_FORWARD). | /{ig-media-id}/insights |
| Actividad en el perfil | `profile_activity` | Métrica · Engagement | entero · FEED, STORY | Acciones en el perfil tras interactuar con la publicación. Desglose action_type (BIO_LINK_CLICKED, CALL, DIRECTION, EMAIL, OTHER, TEXT). | /{ig-media-id}/insights |
| Visitas al perfil | `profile_visits` | Métrica · Engagement | entero · FEED, STORY | Veces que se visitó el perfil. | /{ig-media-id}/insights |
| Alcance | `reach` | Métrica · Rendimiento / alcance | entero · FEED, REELS, STORY | Cuentas únicas que vieron el medio (estimado). | /{ig-media-id}/insights; ✅ ya existe en la app |
| Tasa de salto (Reels) | `reels_skip_rate` | Métrica · Video | entero · REELS | % de visualizaciones que saltaron el reel en los primeros 3 s. | /{ig-media-id}/insights |
| Respuestas (historia) | `replies` | Métrica · Engagement | entero · STORY | Respuestas a la historia (0 en Europa/Japón). | /{ig-media-id}/insights |
| Reposts | `reposts` | Métrica · Engagement | entero · FEED, REELS, STORY | Reposts menos reposts eliminados. | /{ig-media-id}/insights |
| Guardados | `saved` | Métrica · Engagement | entero · FEED, REELS | Veces que se guardó el medio. | /{ig-media-id}/insights; ✅ la app lo llama `saves` |
| Compartidos | `shares` | Métrica · Engagement | entero · FEED, REELS, STORY | Veces que se compartió. | /{ig-media-id}/insights; ✅ ya existe en la app |
| Interacciones totales | `total_interactions` | Métrica · Engagement | entero · FEED, REELS, STORY | Me gusta + guardados + comentarios + compartidos, menos deshechos. | /{ig-media-id}/insights |
| Visualizaciones | `views` | Métrica · Rendimiento / alcance | entero · FEED, REELS, STORY | Reproducciones o visualizaciones en Instagram (en desarrollo). | /{ig-media-id}/insights |
| Comentarios totales (todas las superficies) | `total_comments` | Métrica · Engagement | entero · FEED, REELS | Incluye comentarios en medios promocionados/anuncios. Solo Instagram API con Facebook Login. | /{ig-media-id}/insights |
| Me gusta totales (todas las superficies) | `total_likes` | Métrica · Engagement | entero · FEED, REELS | Incluye me gusta en medios promocionados/anuncios. | /{ig-media-id}/insights |
| Visualizaciones totales (todas las superficies) | `total_views` | Métrica · Rendimiento / alcance | entero · FEED, REELS, STORY | Incluye anuncios y Facebook. | /{ig-media-id}/insights |
| Reproducciones | `plays` | Métrica · Video | entero · REELS | Métrica antigua de reproducciones. | /{ig-media-id}/insights; ⚠️ OBSOLETA (v22.0+, todas las versiones desde 21 abr 2025) → usar `views`; la app la usa |
| Reproducciones totales de Reels | `ig_reels_aggregated_all_plays_count` | Métrica · Video | entero · REELS | Métrica antigua. | /{ig-media-id}/insights; ⚠️ OBSOLETA (21 abr 2025) → usar `views` |
| Repeticiones de clips | `clips_replays_count` | Métrica · Video | entero · REELS | Métrica antigua. | /{ig-media-id}/insights; ⚠️ OBSOLETA (21 abr 2025) |

Retiradas en 2023 (v18): `carousel_album_impressions`, `carousel_album_reach`, `carousel_album_engagement`, `carousel_album_saved`, `carousel_album_video_views`, `taps_forward`, `taps_back`, `exits`, `engagement` (medios) y `audience_gender_age`, `audience_locale`, `audience_country`, `audience_city` (usuario).

#### Campos de la cuenta (IG User) — `GET /{ig-user-id}?fields=…`

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Texto alternativo | `alt_text` | Dimensión · Perfil | texto / objeto | Descriptive text for images, for accessibility. | /{ig-user-id} |
| Biografía | `biography` | Dimensión · Perfil | texto / objeto | Profile bio text. | /{ig-user-id}; público vía Business Discovery |
| Número de seguidores | `followers_count` | Dimensión · Perfil | número | Total number of Instagram users following the user. | /{ig-user-id}; público vía Business Discovery |
| Cuentas seguidas | `follows_count` | Dimensión · Perfil | número | Total number of Instagram users the user follows. | /{ig-user-id}; público vía Business Discovery |
| Tiene foto de perfil | `has_profile_pic` | Dimensión · Perfil | texto / objeto | Indicates whether your app user's Instagram professional account has a profile picture. | /{ig-user-id} |
| ID de cuenta de Instagram | `id` | Dimensión · Perfil | texto / objeto | App-scoped User ID. Available for Page-backed Instagram accounts. | /{ig-user-id} |
| Publicada | `is_published` | Dimensión · Perfil | texto / objeto | Indicates whether your app user's Instagram account is published. Available for Page-backed Instagram accounts. | /{ig-user-id} |
| ID heredado de usuario | `legacy_instagram_user_id` | Dimensión · Perfil | texto / objeto | Your app user's Instagram ID that was created for Marketing API endpoints for v21.0 and older. Available for Page-backed Instagram accounts. | /{ig-user-id} |
| Número de publicaciones | `media_count` | Dimensión · Perfil | número | Total number of IG Media published on your app user's account. | /{ig-user-id}; público vía Business Discovery |
| Nombre del perfil | `name` | Dimensión · Perfil | texto / objeto | Your app user's Instagram profile name. | /{ig-user-id}; público vía Business Discovery |
| URL de foto de perfil | `profile_picture_url` | Dimensión · Perfil | texto / objeto | Your app user's Instagram profile picture URL. | /{ig-user-id}; público vía Business Discovery |
| Búsqueda de medios colaborativos | `collaborative_media_search` | Dimensión · Perfil | texto / objeto | Look up a specific collaborative media by ID. Access via field expansion. Available for Instagram API with Facebook Login only. | /{ig-user-id} |
| Elegible para etiquetas de producto | `shopping_product_tag_eligibility` | Dimensión · Perfil | texto / objeto | Returns `true` if your app user has set up an Instagram Shop and is therefore eligible for product tagging, otherwise returns `false`. | /{ig-user-id} |
| Nombre de usuario | `username` | Dimensión · Perfil | texto / objeto | Your app user's Instagram profile username. | /{ig-user-id}; público vía Business Discovery |
| Sitio web | `website` | Dimensión · Perfil | texto / objeto | Your app user's website URL. | /{ig-user-id}; público vía Business Discovery |

#### Campos del medio (IG Media) — `GET /{ig-media-id}?fields=…`, `/{ig-user-id}/media`, `/{ig-user-id}/stories`

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Texto alternativo | `alt_text` | Dimensión · Medio | texto / objeto | Descriptive text for images, for accessibility. | /{ig-media-id} |
| Anuncios de promoción asociados | `boost_ads_list` | Dimensión · Medio | texto / objeto | Offers an overview of all Instagram ad information associated with the organic media for ads with `ACTIVE` status. It includes relative ad ID and ad delivery status. | /{ig-media-id} |
| Elegibilidad para promocionar | `boost_eligibility_info` | Dimensión · Medio | texto / objeto | The field provides information about boosting eligibility of a Instagram instagram media as an ad and additional details if not eligible. | /{ig-media-id} |
| Texto de la publicación | `caption` | Dimensión · Medio | texto / objeto | Caption. Excludes album children. The `@` symbol is excluded, unless the app user can perform admin-equivalent tasks on the Facebook Page connected to the Instagram accou… | /{ig-media-id}; ✅ ya existe en la app |
| Número de comentarios | `comments_count` | Métrica · Engagement | número | Count of comments on the media. Excludes comments on album child media and the media's caption. Includes replies on comments. | /{ig-media-id} |
| Estado de verificación de copyright | `copyright_check_information.status` | Dimensión · Medio | texto / objeto | Returns `status` and `matches_found` objects \\| status objects \\| Description \\| \\| --- \\| --- \\| \\| `status` \\| * `completed` – the detection process has finished * `err… | /{ig-media-id} |
| ID del medio | `id` | Dimensión · Medio | texto / objeto | Media ID. | /{ig-media-id}; ✅ ya existe en la app |
| Generado con IA | `is_ai_generated` | Dimensión · Medio | texto / objeto | Indicates if the media has an AI label. Excludes album children. | /{ig-media-id} |
| Comentarios habilitados | `is_comment_enabled` | Dimensión · Medio | texto / objeto | Indicates if comments are enabled or disabled. Excludes album children. | /{ig-media-id} |
| Compartido en el feed | `is_shared_to_feed` | Dimensión · Medio | texto / objeto | For Reels only. When `true`, indicates that the reel can appear in both the Feed and Reels tabs. When `false`, indicates that the reel can only appear in the Reels tab. | /{ig-media-id} |
| ID heredado del medio | `legacy_instagram_media_id` | Dimensión · Medio | texto / objeto | The ID for Instagram media that was created for Marketing API endpoints for v21.0 and older. | /{ig-media-id} |
| Número de me gusta | `like_count` | Métrica · Engagement | número | Count of likes on the media, including replies on comments. Excludes likes on album child media and likes on promoted posts created from the media. | /{ig-media-id} |
| Tipo de audio | `media_audio_type` | Dimensión · Medio | texto / objeto | The type of audio used in the media. Can be `MUSIC` or `ORIGINAL_SOUND`. Returned only for video media such as Reels; not returned for other media types (for example, pho… | /{ig-media-id} |
| Superficie (FEED, STORY, REELS, AD) | `media_product_type` | Dimensión · Medio | texto / objeto | Surface where the media is published. Can be `AD`, `FEED`, `STORY` or `REELS`. Available for Instagram API with Facebook Login only. | /{ig-media-id} |
| Tipo de medio (IMAGE, VIDEO, CAROUSEL_ALBUM) | `media_type` | Dimensión · Medio | texto / objeto | Media type. Can be `CAROUSEL_ALBUM`, `IMAGE`, or `VIDEO`. | /{ig-media-id}; ✅ ya existe en la app |
| URL del medio | `media_url` | Dimensión · Medio | texto / objeto | The URL for the media. Warning: The `media_url` field is omitted from responses in either of these cases: * The video contains copyrighted or licensed audio, including au… | /{ig-media-id} |
| Propietario | `owner` | Dimensión · Medio | texto / objeto | Instagram user ID who created the media. Only returned if the app user making the query also created the media; otherwise, `username` field is returned instead. | /{ig-media-id} |
| Enlace permanente | `permalink` | Dimensión · Medio | texto / objeto | Permanent URL to the media. | /{ig-media-id} |
| Código corto | `shortcode` | Dimensión · Medio | texto / objeto | Shortcode to the media. | /{ig-media-id} |
| URL de miniatura | `thumbnail_url` | Dimensión · Medio | texto / objeto | Media thumbnail URL. Only available on `VIDEO` media. | /{ig-media-id} |
| Fecha de publicación | `timestamp` | Dimensión · Medio | texto / objeto | ISO 8601-formatted creation date in UTC (default is UTC ±00:00). | /{ig-media-id}; ✅ ya existe en la app |
| Usuario | `username` | Dimensión · Medio | texto / objeto | Username of user who created the media. | /{ig-media-id} |
| Número de visualizaciones | `view_count` | Métrica · Engagement | número | View count for Instagram Reels, which includes both paid and organic metrics. For content crossposted to Facebook, this returns combined Instagram and Facebook view count… | /{ig-media-id} |
| Número de reposts | `reposts_count` | Métrica · Engagement | número | Number of times the media has been reposted. Available for FEED and REELS media. Not accessible through hashtag API endpoints. | /{ig-media-id} |
| Número de guardados | `saved_count` | Métrica · Engagement | número | Number of times the media has been saved. Available for FEED and REELS media. Only accessible by the media owner or an accepted collaborator. | /{ig-media-id} |
| Número de compartidos | `shares_count` | Métrica · Engagement | número | Number of times the media has been shared. Available for FEED and REELS media. Not accessible through Business Discovery or hashtag API endpoints. | /{ig-media-id} |
| Comentarios totales (todas las superficies) | `total_comments_count` | Métrica · Engagement | número | Total number of comments on the media across all surfaces, including comments on associated promoted/boosted media. Not accessible through hashtag API endpoints. | /{ig-media-id} |
| Me gusta totales (todas las superficies) | `total_like_count` | Métrica · Engagement | número | Total number of likes on the media across all surfaces, including likes on associated promoted/boosted media. Not accessible through hashtag API endpoints. | /{ig-media-id} |
| Visualizaciones totales (todas las superficies) | `total_views_count` | Métrica · Engagement | número | Total view count of video content across all surfaces, including views from promoted/boosted media and replays. Only available for video media. | /{ig-media-id} |

**Business Discovery:** `GET /{ig-user-id}?fields=business_discovery.username(<USERNAME>){followers_count,media_count,media{…}}` devuelve datos públicos de otras cuentas Business/Creator (campos públicos de IG User y, vía la arista `/media`, campos públicos de IG Media). Permisos: `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement` (+ `ads_management`/`ads_read` si el rol se concedió en Business Manager). Sirve para comparar con competidores; no incluye insights privados.

### 8.3 WhatsApp (Click-to-WhatsApp + WhatsApp Business Platform)

**Anuncios Click-to-WhatsApp (Ads Insights):** usan los campos comunes de §4 con las acciones de mensajería de §6 (`onsite_conversion.messaging_conversation_started_7d`, `onsite_conversion.messaging_first_reply`, `onsite_conversion.messaging_block`, `onsite_conversion.messaging_user_subscribed`) y su costo vía `cost_per_action_type`. Para **Marketing Messages API for WhatsApp** existen además los campos `marketing_messages_*` y `messages_delivered*` (§4, categoría Mensajería) y el desglose `marketing_messages_btn_name`. ⚠️ Meta anunció que las métricas de **conversión** de Marketing Messages dejan de verse en el Administrador de anuncios (8 sep 2025) y en Ads Insights API (**T1 2026**); siguen en WhatsApp Manager y en la WhatsApp Business Management API (`template_analytics`).

**WhatsApp Business Management API:** `GET /{waba-id}?fields=<FIELD>.<filtros>` con `<FIELD>` = `analytics`, `pricing_analytics`, `template_analytics`, `template_group_analytics`, `call_analytics`, `group_analytics` (y `conversation_analytics`, ⚠️ obsoleto: deja de estar disponible el 1 nov 2026, así que ya no debe usarse).

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Mensajes enviados | `sent` | Métrica · Mensajería | entero | Mensajes enviados en el intervalo. | /{waba-id}?fields=… · analytics, template_analytics, template_group_analytics, group_analytics |
| Mensajes entregados | `delivered` | Métrica · Mensajería | entero | Mensajes entregados. | /{waba-id}?fields=… · analytics, template_analytics, template_group_analytics, group_analytics |
| Mensajes leídos | `read` | Métrica · Mensajería | entero | Mensajes leídos. | /{waba-id}?fields=… · template_analytics, template_group_analytics, group_analytics |
| Clics en botones | `clicked` | Métrica · Clics y tráfico | lista {type, button_content, count} | Clics en botones de la plantilla. | /{waba-id}?fields=… · template_analytics (CLICKED) |
| Costo | `cost` | Métrica · Costo | lista / decimal | Cargo aproximado en la moneda de la WABA (no se devuelve si se factura vía Solution Partner). | /{waba-id}?fields=… · pricing_analytics, template_analytics, call_analytics (COST) |
| Volumen de mensajes | `volume` | Métrica · Mensajería | entero | Mensajes entregados en el intervalo (precio por mensaje). | /{waba-id}?fields=… · pricing_analytics (VOLUME) |
| Conversaciones | `conversation` | Métrica · Mensajería | entero | Número de conversaciones. | /{waba-id}?fields=… · ⚠️ conversation_analytics (obsoleto desde 1 nov 2026) |
| Número de llamadas | `count` | Métrica · Llamadas | entero | Llamadas en el intervalo. | /{waba-id}?fields=… · call_analytics (COUNT) |
| Duración media de llamada | `average_duration` | Métrica · Llamadas | entero (s) | Duración media. | /{waba-id}?fields=… · call_analytics (AVERAGE_DURATION) |
| Participantes que se unieron | `joined` | Métrica · Grupos | entero | Participantes que se unieron al grupo (PARTICIPANTS_JOINED). | /{waba-id}?fields=… · group_analytics |
| Participantes que salieron | `left` | Métrica · Grupos | entero | Participantes que salieron (PARTICIPANTS_LEFT). | /{waba-id}?fields=… · group_analytics |
| Inicio del intervalo | `start` | Dimensión · Tiempo | UNIX timestamp | Inicio de cada data_point (también parámetro obligatorio). | /{waba-id}?fields=… · todas |
| Fin del intervalo | `end` | Dimensión · Tiempo | UNIX timestamp | Fin de cada data_point (también parámetro obligatorio). | /{waba-id}?fields=… · todas |
| Granularidad | `granularity` | Parámetro | enum HALF_HOUR, DAY/DAILY, MONTH/MONTHLY | Granularidad (template_analytics solo DAILY). | /{waba-id}?fields=… · todas |
| Números de teléfono | `phone_numbers` | Parámetro · Filtro | array | Filtra por números de la WABA. | /{waba-id}?fields=… · analytics, pricing_analytics, call_analytics |
| Número de teléfono | `phone_number` | Dimensión | texto | Número del data_point (dimensión PHONE). | /{waba-id}?fields=… · pricing_analytics |
| Códigos de país | `country_codes` | Parámetro · Filtro | array ISO-2 | Filtra por país. | /{waba-id}?fields=… · analytics, pricing_analytics, call_analytics |
| País | `country` | Dimensión · Geografía | texto | País del data_point (dimensión COUNTRY). | /{waba-id}?fields=… · pricing_analytics, call_analytics |
| Tipos de mensaje | `product_types` | Parámetro · Filtro | array {0 = plantillas, 2 = no plantillas, 100 = entrantes} | Tipo de mensaje. | /{waba-id}?fields=… · analytics |
| Categoría de precio | `pricing_category` | Dimensión | enum AUTHENTICATION, AUTHENTICATION_INTERNATIONAL, MARKETING, MARKETING_LITE, SERVICE, UTILITY, REFERRAL_CONVERSION | Categoría de tarifa (también filtro pricing_categories). | /{waba-id}?fields=… · pricing_analytics |
| Tipo de precio | `pricing_type` | Dimensión | enum FREE_CUSTOMER_SERVICE, FREE_ENTRY_POINT, REGULAR | Gratuito o facturable (también filtro pricing_types). | /{waba-id}?fields=… · pricing_analytics |
| Nivel de tarifa | `tier` | Dimensión | texto | Tramo de volumen (dimensión TIER). | /{waba-id}?fields=… · pricing_analytics |
| Dimensiones | `dimensions` | Parámetro | array | pricing: COUNTRY, PHONE, PRICING_CATEGORY, PRICING_TYPE, TIER · call: phone, direction, country. | /{waba-id}?fields=… · pricing_analytics, call_analytics |
| Tipos de métrica | `metric_types` | Parámetro | array | pricing: COST, VOLUME · call: COUNT, COST, AVERAGE_DURATION · group: SENT, DELIVERED, READ, PARTICIPANTS_JOINED, PARTICIPANTS_LEFT · template: ver tabla siguiente. | /{waba-id}?fields=… · pricing, call, template, group |
| IDs de plantilla | `template_ids` | Parámetro · Filtro | array (máx. 10) | Plantillas a consultar. | /{waba-id}?fields=… · template_analytics |
| ID de plantilla | `template_id` | Dimensión | texto | Plantilla del data_point. | /{waba-id}?fields=… · template_analytics |
| Tipo de producto | `product_type` | Parámetro / Dimensión | enum CLOUD_API, MARKETING_MESSAGES_LITE_API | Producto por el que se envió. | /{waba-id}?fields=… · template_analytics |
| Usar zona horaria de la WABA | `use_waba_timezone` | Parámetro | booleano | Si es true, métricas en la zona horaria de la cuenta (si no, UTC). | /{waba-id}?fields=… · template_analytics, template_group_analytics |
| IDs de grupo de plantillas | `template_group_ids` | Parámetro · Filtro | array (máx. 10) | Grupos de plantillas. | /{waba-id}?fields=… · template_group_analytics |
| ID de grupo de plantillas | `template_group_id` | Dimensión | texto | Grupo del data_point. | /{waba-id}?fields=… · template_group_analytics |
| Dirección de llamada | `directions` | Parámetro / Dimensión | enum USER_INITIATED, BUSINESS_INITIATED | Dirección de la llamada. | /{waba-id}?fields=… · call_analytics |
| IDs de grupo | `group_ids` | Parámetro · Filtro | array (1 ID) | Grupo de WhatsApp (máx. 90 días atrás). | /{waba-id}?fields=… · group_analytics |
| Categoría de conversación | `conversation_category` | Dimensión | enum AUTHENTICATION, MARKETING, SERVICE, UTILITY | Categoría. | /{waba-id}?fields=… · ⚠️ conversation_analytics (obsoleto) |
| Tipo de conversación | `conversation_type` | Dimensión | enum FREE_ENTRY_POINT, FREE_TIER, REGULAR | Tipo. | /{waba-id}?fields=… · ⚠️ conversation_analytics (obsoleto) |
| Dirección de conversación | `conversation_direction` | Dimensión | enum BUSINESS_INITIATED, USER_INITIATED, UNKNOWN | Dirección. | /{waba-id}?fields=… · ⚠️ conversation_analytics (obsoleto) |

#### Métricas de `template_analytics` (`metric_types`)

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Costo | `COST` | Métrica · Costo | entero / decimal | Métrica de plantilla | /{waba-id}?fields=template_analytics… |
| Clics | `CLICKED` | Métrica · Mensajería | entero / decimal | Métrica de plantilla | /{waba-id}?fields=template_analytics… |
| Entregados | `DELIVERED` | Métrica · Mensajería | entero / decimal | Métrica de plantilla | /{waba-id}?fields=template_analytics… |
| Leídos | `READ` | Métrica · Mensajería | entero / decimal | Métrica de plantilla | /{waba-id}?fields=template_analytics… |
| Enviados | `SENT` | Métrica · Mensajería | entero / decimal | Métrica de plantilla | /{waba-id}?fields=template_analytics… |
| Activaciones de app | `APP_ACTIVATIONS` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Añadidos al carrito (app) | `APP_ADD_TO_CART` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Pagos iniciados (app) | `APP_CHECKOUTS_INITIATED` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Compras (app) | `APP_PURCHASES` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Valor de compras (app) | `APP_PURCHASES_CONVERSION_VALUE` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Añadidos al carrito (web) | `WEBSITE_ADD_TO_CART` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Pagos iniciados (web) | `WEBSITE_CHECKOUTS_INITIATED` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Compras (web) | `WEBSITE_PURCHASES` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Valor de compras (web) | `WEBSITE_PURCHASES_CONVERSION_VALUE` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Info de pago añadida (app) | `APP_ADD_PAYMENT_INFO` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Añadidos a lista de deseos (app) | `APP_ADD_TO_WISHLIST` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Registros completados (app) | `APP_COMPLETE_REGISTRATION` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Niveles alcanzados (app) | `APP_LEVEL_ACHIEVED` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Otros eventos (app) | `APP_OTHER` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Valoraciones (app) | `APP_RATE` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Búsquedas (app) | `APP_SEARCH` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Tutoriales completados (app) | `APP_TUTORIAL_COMPLETION` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Visualizaciones de contenido (app) | `APP_VIEW_CONTENT` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Info de pago añadida (web) | `WEBSITE_ADD_PAYMENT_INFO` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Añadidos a lista de deseos (web) | `WEBSITE_ADD_TO_WISHLIST` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Registros completados (web) | `WEBSITE_COMPLETE_REGISTRATION` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Eventos personalizados (web) | `WEBSITE_CUSTOM` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Leads (web) | `WEBSITE_LEAD` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Búsquedas (web) | `WEBSITE_SEARCH` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |
| Visualizaciones de contenido (web) | `WEBSITE_VIEW_CONTENT` | Métrica · Conversiones | entero / decimal | Métrica de plantilla (solo Marketing Messages API for WhatsApp) | /{waba-id}?fields=template_analytics… |

### 8.4 Messenger (Ads + Messaging Insights)

**Ads:** filtro `publisher_platform = messenger` (p. ej. `messenger_home`, `story`) y acciones de mensajería de §6. No aplican `instagram_profile_*` ni `newsfeed_*`.

**Messaging Insights API:** `GET /{page-id}/insights?metric=…`. Parámetros: `metric` (obligatorio), `period` (Periodo; `total_over_range` da un único valor), `since`/`until`, `date_preset` (`last_week`, `last_month`, `last_quarter`…), `breakdown` (Desglose, p. ej. `campaign_id` para `page_messages_sent`).

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Conversaciones bloqueadas | `page_messages_blocked_conversations_unique` | Métrica · Mensajería | entero | Conversaciones con la página que fueron bloqueadas. | /{page-id}/insights |
| Interacciones con mensajes de marketing | `page_messages_engagement` | Métrica · Engagement | entero | Toques en llamadas a la acción de mensajes de marketing. | /{page-id}/insights |
| Conversaciones nuevas | `page_messages_new_conversations_unique` | Métrica · Mensajería | entero | Conversaciones iniciadas por personas que nunca habían escrito al negocio. | /{page-id}/insights |
| Pedidos creados en mensajería | `page_messages_order_count` | Métrica · Conversiones | entero | Pedidos creados en conversaciones o apps de terceros. | /{page-id}/insights |
| Ingresos por pedidos en mensajería | `page_messages_paid_order_earnings` | Métrica · Valor | entero | Importe aproximado ganado con pedidos creados en mensajería. | /{page-id}/insights |
| Tasa de lectura de mensajes de marketing | `page_messages_read_ratio` | Métrica · Mensajería | entero | Mensajes de marketing leídos / enviados. | /{page-id}/insights |
| Conversaciones reportadas | `page_messages_reported_conversations_unique` | Métrica · Calidad | entero | Conversaciones reportadas (spam, contenido inapropiado…). | /{page-id}/insights |
| Mensajes de marketing enviados | `page_messages_sent` | Métrica · Mensajería | entero | Mensajes de marketing enviados (breakdown campaign_id, entre otros). | /{page-id}/insights |
| Conexiones de mensajería totales | `page_messages_total_messaging_connections` | Métrica · Audiencia | entero | Personas a las que el negocio puede enviar mensajes. | /{page-id}/insights |
| Conexiones con resultado de negocio | `page_messages_with_business_outcomes` | Métrica · Conversiones | entero | Conexiones con al menos un pedido (en desarrollo). | /{page-id}/insights |
| Suscripciones a mensajes de marketing | `recurring_notifications_tokens` | Métrica · Audiencia | entero | Veces que una cuenta se suscribió a mensajes de marketing. | /{page-id}/insights |

### 8.5 Audience Network

Solo datos pagados: filtro `publisher_platform = audience_network`; aplican todos los campos comunes de §4, los desgloses de §5 y las acciones de §6 (incluidas las in-app `ad_impression_mobile_app` / `ad_click_mobile_app` y `cost_per_one_thousand_ad_impression`). No aplican `instagram_profile_*`, `newsfeed_*` ni `marketing_messages_*`. La referencia de Campaña documenta Audience Network en objetivos como APP_INSTALLS, BRAND_AWARENESS y VIDEO_VIEWS. No hay API de insights orgánicos.

### 8.6 Threads (Ads + Threads Insights API)

**Ads:** las estadísticas de anuncios de Threads salen de la misma Insights API (`/{campaign|adset|ad}/insights`) con `breakdowns=publisher_platform,platform_position`: `publisher_platform = threads` y única posición `threads_feed`. La entrega en Threads es baja (fase de prueba). Para seguimiento externo, `url_tags` con `utm_source=threads` o la macro `SITE_SOURCE_NAME`. Creatividad: `threads_user_id`, `threads_media_id` (§7.5).

**Threads Insights API** (developers.facebook.com/documentation/threads): medios `GET /{threads-media-id}/insights?metric=…`; usuario `GET /{threads-user-id}/threads_insights?metric=…&since=…&until=…`.

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| Visualizaciones de la publicación | `views` | Métrica · Rendimiento / alcance | entero / objeto | Veces que se reprodujo o mostró la publicación (en desarrollo). | /{threads-media-id}/insights |
| Me gusta | `likes` | Métrica · Engagement | entero / objeto | Me gusta en la publicación. | /{threads-media-id}/insights |
| Respuestas | `replies` | Métrica · Engagement | entero / objeto | Respuestas (en publicaciones raíz incluye el total). | /{threads-media-id}/insights |
| Reposts | `reposts` | Métrica · Engagement | entero / objeto | Veces que se reposteó. | /{threads-media-id}/insights |
| Citas | `quotes` | Métrica · Engagement | entero / objeto | Veces que se citó. | /{threads-media-id}/insights |
| Compartidos | `shares` | Métrica · Engagement | entero / objeto | Veces que se compartió (en desarrollo). | /{threads-media-id}/insights |
| Visualizaciones del perfil | `views` | Métrica · Rendimiento / alcance | entero / objeto | Serie temporal de vistas del perfil. | /{threads-user-id}/threads_insights |
| Me gusta (cuenta) | `likes` | Métrica · Engagement | entero / objeto | Me gusta en tus publicaciones (total). | /{threads-user-id}/threads_insights |
| Respuestas (cuenta) | `replies` | Métrica · Engagement | entero / objeto | Respuestas de primer nivel (total). | /{threads-user-id}/threads_insights |
| Reposts (cuenta) | `reposts` | Métrica · Engagement | entero / objeto | Reposts de tus publicaciones. | /{threads-user-id}/threads_insights |
| Citas (cuenta) | `quotes` | Métrica · Engagement | entero / objeto | Citas de tus publicaciones. | /{threads-user-id}/threads_insights |
| Clics en enlaces | `clicks` | Métrica · Clics y tráfico | entero / objeto | Clics en URL compartidas (link total values). | /{threads-user-id}/threads_insights |
| Seguidores | `followers_count` | Métrica · Audiencia | entero / objeto | Total de seguidores (no admite since/until). | /{threads-user-id}/threads_insights |
| Demografía de seguidores | `follower_demographics` | Métrica · Audiencia | entero / objeto | País, ciudad, edad y género de los seguidores. | /{threads-user-id}/threads_insights |

Parámetros: `metric` (Métricas, obligatorio), `since`/`until` (Desde/Hasta, opcionales; usuario).

## 9. Obsolescencias relevantes

| Elemento | Red | Estado | Reemplazo |
|---|---|---|---|
| `relevance_score` | Ads | No figura entre los campos de la referencia v27 de AdsInsights | `quality_ranking`, `engagement_rate_ranking`, `conversion_rate_ranking` |
| `impressions` (cuenta y medios) | Instagram | Obsoleta en v22.0+ y en todas las versiones desde 21 abr 2025 (medios creados desde 2 jul 2024 dan error) | `views` |
| `plays`, `ig_reels_aggregated_all_plays_count`, `clips_replays_count` | Instagram | Obsoletas desde 21 abr 2025 | `views` |
| `reached_audience_demographics` | Instagram | Ya no aparece en la tabla de métricas vigente; desde 2024 solo admitía timeframes this_week/this_month | `follower_demographics`, `engaged_audience_demographics` |
| `profile_views`, `website_clicks`, `email_contacts` | Instagram | No aparecen en la tabla de métricas vigente de `/{ig-user-id}/insights` | `profile_links_taps`, `views` |
| `page_impressions*`, `post_impressions*`, `page_fans*` | Facebook Pages | Retiradas el 15 jun 2025 y el 15 nov 2025 | `page_media_view`, `page_total_media_view_unique`, `post_media_view`, `page_follows` |
| `conversation_analytics` | WhatsApp | No disponible desde el 1 nov 2026 | `pricing_analytics` |
| Métricas de conversión de Marketing Messages en Ads Insights | WhatsApp | Retiradas en T1 2026 | `template_analytics` (WhatsApp Business Management API) |
| `reach` con desgloses y fechas de más de 13 meses | Ads | No se devuelve desde 10 jun 2025 (salvo async, 10 por cuenta y día) | Trabajos asíncronos |
| Marketing API v24.0 | Ads | Disponible hasta el 6 oct 2026 (ya vencida) | v25.0+ (recomendado v27.0) |

## 10. Diferencias con la app actual

> Actualización 2026-11-22: las diferencias de Instagram de esta sección ya están resueltas en el mock (ver `docs/api-contracts/instagram.md`). Quedan abiertas las de Meta Ads.

- `instagram_account_insights.impressions`, `instagram_media_insights.impressions` y `plays` dependen de métricas obsoletas: migrar a `views`.
- `instagram_account_insights.profile_views` y `follower_count`: no figuran en la tabla vigente de métricas de cuenta; usar `profile_links_taps`/`views` y el campo `followers_count` de IG User.
- `instagram_audience_demographics.reached_audience`: basado en `reached_audience_demographics`, que ya no aparece en la referencia; usar `follower_demographics` o `engaged_audience_demographics`.
- `instagram_media_insights.saves`: el nombre oficial es `saved` en medios y `saves` en cuenta.
- `meta_geo_breakdown.city`: `city` no es un valor válido de `breakdowns` en Ads Insights v27 (sí existen `country`, `region`, `dma`, `zip`); es un dato sintético de la demo.
- `meta_audience_breakdown.leads` se prorratea; con `breakdowns=age,gender` Ads Insights devuelve `actions` por segmento, así que un ETL real debería leerlo directamente.
- `conversations_replied` (`onsite_conversion.messaging_conversation_replied_7d`) no está en la lista oficial de action types.
- `docs/meta-ads-insights-catalog.md` cita Marketing API v26.0; la versión vigente es v27.0.

## 11. Métricas derivadas para el ETL

| Nombre visible (español) | Nombre técnico API | Categoría | Tipo de dato | Descripción breve | Endpoint(s) / notas |
|---|---|---|---|---|---|
| CPL (costo por lead) | `cpl` | Métrica derivada · Costo | decimal | `spend / actions[lead]` (o `onsite_conversion.lead_grouped` para leads en Meta; `offsite_conversion.fb_pixel_lead` para píxel). Nativo: `cost_per_action_type[lead]`. | Campos fuente: spend, actions, cost_per_action_type |
| CPA (costo por compra) | `cpa` | Métrica derivada · Costo | decimal | `spend / actions[omni_purchase]` (o `offsite_conversion.fb_pixel_purchase`). Nativo: `cost_per_action_type[omni_purchase]`. | Campos fuente: spend, actions |
| Costo por conversación iniciada | `cost_per_conversation` | Métrica derivada · Costo | decimal | `spend / actions[onsite_conversion.messaging_conversation_started_7d]`. | Campos fuente: spend, actions |
| ROAS | `roas` | Métrica derivada · Valor | decimal | `action_values[omni_purchase] / spend`. Nativo: `purchase_roas`, `website_purchase_roas`, `mobile_app_purchase_roas`. | Campos fuente: action_values, spend |
| Tasa de conversión (clic → lead) | `lead_conversion_rate` | Métrica derivada · Conversiones | porcentaje | `actions[lead] / inline_link_clicks × 100`. | Campos fuente: actions, inline_link_clicks |
| Tasa de conversión (clic → compra) | `purchase_conversion_rate` | Métrica derivada · Conversiones | porcentaje | `actions[omni_purchase] / inline_link_clicks × 100`. | Campos fuente: actions, inline_link_clicks |
| CTR de enlace | `link_ctr` | Métrica derivada · Clics | porcentaje | `inline_link_clicks / impressions × 100` (nativo: `inline_link_click_ctr`). | Campos fuente: inline_link_clicks, impressions |
| CPC de enlace | `link_cpc` | Métrica derivada · Costo | decimal | `spend / inline_link_clicks` (nativo: `cost_per_inline_link_click`). | Campos fuente: spend, inline_link_clicks |
| Frecuencia recalculada | `frequency_calc` | Métrica derivada · Rendimiento | decimal | `impressions / reach` (nativo: `frequency`; no sumar entre filas). | Campos fuente: impressions, reach |
| Hook rate (video) | `hook_rate` | Métrica derivada · Video | porcentaje | `actions[video_view] / impressions × 100` (reproducciones de 3 s / impresiones). | Campos fuente: actions, impressions |
| Hold rate (video) | `hold_rate` | Métrica derivada · Video | porcentaje | `video_thruplay_watched_actions / actions[video_view] × 100`. | Campos fuente: video_thruplay_watched_actions, actions |
| Tasa de engagement (Instagram orgánico) | `ig_engagement_rate` | Métrica derivada · Engagement | porcentaje | `total_interactions / reach × 100` (por medio o por cuenta). | Campos fuente: total_interactions, reach |
| Desviación frente al CPL objetivo | `cpl_vs_target` | Métrica derivada · Costo | porcentaje | `(CPL − target_cpl) / target_cpl × 100` (`target_cpl` es interno de la app, no de Meta). | Campos fuente: cpl, target_cpl |
| Tasa de lectura WhatsApp | `wa_read_rate` | Métrica derivada · Mensajería | porcentaje | `read / delivered × 100` (template_analytics). | Campos fuente: read, delivered |
| Costo por mensaje entregado (WhatsApp) | `wa_cost_per_delivered` | Métrica derivada · Costo | decimal | `cost / delivered` (template_analytics) o `cost / volume` (pricing_analytics). | Campos fuente: cost, delivered, volume |

> Al agregar filas (por ejemplo, de diario a mensual), recalcular las razones a partir de los totales (Σspend / Σleads), nunca promediarlas. `reach` y los campos únicos no se pueden sumar entre días ni entre segmentos.

## 12. Notas de ETL: límites, atribución y enlaces oficiales

- **Límites de llamadas:** Ads Insights aplica límites de carga por app y por cuenta; revisar las cabeceras `x-fb-ads-insights-throttle` (`app_id_util_pct`, `acc_id_util_pct`, `ads_api_access_tier`) y `x-ad-account-usage`. Al superarlos se recibe `error_code = 4`. Los niveles de acceso se renombraron a Limited Access y Full Access (Full: 500 llamadas en 15 días).
- **Buenas prácticas oficiales:** preferir `date_preset` a rangos personalizados; usar batch para varias llamadas síncronas y trabajos asíncronos para volúmenes grandes; evitar consultas de cuenta con desgloses de alta cardinalidad (`action_target_id`, `product_id`) y rangos lifetime; filtrar con `filtering` (operador `IN` si se necesita que cambie el summary).
- **Frescura de datos:** los insights se refrescan cada 15 minutos y no cambian después de 28 días; pueden seguir actualizándose unos días después de que termina el anuncio. Re-extraer al menos los últimos 28 días en cada carga incremental.
- **Histórico:** `time_range` admite como máximo 37 meses hacia atrás (error 3018). `reach` con desgloses y más de 13 meses solo por async (10 por cuenta y día, cabecera `x-Fb-Ads-Insights-Reach-Throttle`).
- **Atribución:** por defecto `7d_click` + `1d_view`. Para igualar al Administrador de anuncios usar `use_unified_attribution_setting=true`. Guardar en el ETL la ventana usada (`attribution_setting`) y no mezclar filas de distintas ventanas. `action_report_time` decide si la conversión se fecha en la impresión o en la conversión.
- **Instagram / Threads:** `since`/`until` son timestamps UNIX; los demográficos usan `timeframe` y son instantáneas, no series diarias. Page Insights guarda 2 años de datos.
- **WhatsApp:** `COST` no se devuelve si la WABA factura a través de un Solution Partner; desde el 1 oct 2026 cambian las definiciones de las categorías SERVICE y UTILITY en pricing_analytics.

**Documentación oficial consultada (Meta for Developers):**

- [Changelog de Graph API / Marketing API (versiones)](https://developers.facebook.com/docs/graph-api/changelog)
- [Ads Insights API](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights)
- [Ad Account Insights (referencia v27)](https://developers.facebook.com/docs/graph-api/reference/adaccount/insights/)
- [Ad Account Insights (referencia .md)](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-account/insights)
- [Ad Report Run Insights](https://developers.facebook.com/docs/marketing-api/reference/ad-report-run/insights/)
- [Ads Action Stats](https://developers.facebook.com/docs/marketing-api/reference/ads-action-stats/)
- [Insights Breakdowns](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/breakdowns)
- [Limits and Best Practices (async)](https://developers.facebook.com/documentation/ads-commerce/marketing-api/insights/best-practices)
- [Marketing API Rate Limiting](https://developers.facebook.com/documentation/ads-commerce/marketing-api/overview/rate-limiting)
- [Ad Account](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-account)
- [Campaign (Ad Campaign Group)](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-campaign-group)
- [Ad Set (Ad Campaign)](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-campaign)
- [Ad (Adgroup)](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/adgroup)
- [Ad Creative](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/ad-creative)
- [Custom Audience](https://developers.facebook.com/documentation/ads-commerce/marketing-api/reference/custom-audience)
- [Threads Ads Insights](https://developers.facebook.com/documentation/ads-commerce/marketing-api/ad-creative/threads-ads/insights)
- [Page Insights (guía)](https://developers.facebook.com/documentation/pages-api/platforminsights/page)
- [Page Insights (métricas)](https://developers.facebook.com/docs/graph-api/reference/insights)
- [Page Insights obsoletas](https://developers.facebook.com/documentation/pages-api/platforminsights/page/deprecated-metrics)
- [Instagram Account Insights](https://developers.facebook.com/documentation/instagram-platform/api-reference/instagram-user/insights)
- [Instagram Media Insights](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights)
- [IG User](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user)
- [IG Media](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media)
- [Business Discovery](https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery)
- [Changelog de Instagram Platform](https://developers.facebook.com/documentation/instagram-platform/changelog)
- [WhatsApp Analytics](https://developers.facebook.com/documentation/business-messaging/whatsapp/analytics)
- [WhatsApp Marketing Messages: métricas](https://developers.facebook.com/documentation/business-messaging/whatsapp/marketing-messages/view-metrics)
- [Messenger Messaging Insights](https://developers.facebook.com/documentation/business-messaging/messenger-platform/analytics/messaging-insights)
- [Threads Insights API](https://developers.facebook.com/documentation/threads/insights)

## 13. Bloques JSON para el selector de exportación

Formato: cada red es un objeto `{network, filter, inherits, fields:[{key, label_es, category, type, endpoint}]}`. El selector muestra `meta_ads_insights_common` + `meta_ad_objects` + los `fields` propios de la red. Las claves `actions:<action_type>` y `cost_per_action_type:<action_type>` son columnas aplanadas; los prefijos `user.`, `media.`, `profile.`, `mediafield.`, `waba.` indican el endpoint de origen. Los campos obsoletos están excluidos.

### `meta_ads_insights_common`

```json
[
  {"key": "account_currency", "label_es": "Moneda de la cuenta", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Estructura y fechas", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "account_name", "label_es": "Nombre de la cuenta", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "action_values", "label_es": "Valor de las acciones", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "actions", "label_es": "Acciones (por tipo; incluye leads)", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "actions_per_impression", "label_es": "Acciones por impresión", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "actions_results", "label_es": "Resultados de acciones", "category": "Métrica · Conversiones y resultados", "type": "AdsActionStats", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "activity_recency", "label_es": "Recencia de actividad", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_click_actions", "label_es": "Acciones de clic en anuncio (in-app)", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_extension_domain", "label_es": "Dominio de extensión del anuncio", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_format_asset", "label_es": "Recurso de formato de anuncio", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_id", "label_es": "ID del anuncio", "category": "Dimensión · Estructura y fechas", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_impression_actions", "label_es": "Acciones de impresión de anuncio (in-app)", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_name", "label_es": "Nombre del anuncio", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "adjusted_offline_purchase", "label_es": "Compras offline ajustadas", "category": "Métrica · Conversiones y resultados", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "adset_end", "label_es": "Fin del conjunto", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "adset_id", "label_es": "ID del conjunto de anuncios", "category": "Dimensión · Estructura y fechas", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "adset_name", "label_es": "Nombre del conjunto de anuncios", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "adset_start", "label_es": "Inicio del conjunto", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "advanced_actions_28d_view", "label_es": "Acciones avanzadas (28 días tras ver)", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "advanced_reach_1d_lookback", "label_es": "Alcance avanzado (retrospectiva 1 día)", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "advanced_reach_28d_lookback", "label_es": "Alcance avanzado (retrospectiva 28 días)", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "advanced_reach_7d_lookback", "label_es": "Alcance avanzado (retrospectiva 7 días)", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "age", "label_es": "Edad", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "age_targeting", "label_es": "Edad segmentada", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "aggregated_play_time_per_reach", "label_es": "Tiempo de reproducción agregado por alcance", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "anchor_event_attribution_setting", "label_es": "Configuración de atribución del evento ancla", "category": "Métrica · Atribución avanzada / configurables", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "anchor_events_performance_indicator", "label_es": "Indicador de rendimiento del evento ancla", "category": "Métrica · Atribución avanzada / configurables", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "app_id", "label_es": "ID de la app", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "app_store_clicks", "label_es": "Clics a la tienda de apps", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "attention_events_per_impression", "label_es": "Eventos de atención por impresión", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "attention_events_unq_per_reach", "label_es": "Eventos de atención únicos por alcance", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "attribution_setting", "label_es": "Configuración de atribución", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "auction_bid", "label_es": "Puja en subasta", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "auction_competitiveness", "label_es": "Competitividad en subasta", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "auction_max_competitor_bid", "label_es": "Puja máxima de competidores", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "average_purchases_conversion_value", "label_es": "Valor medio de conversión de compras", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "body_asset", "label_es": "Recurso de texto principal", "category": "Dimensión · Desglose / atributo", "type": "AdAssetBody", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "buying_type", "label_es": "Tipo de compra", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "call_to_action_asset", "label_es": "Recurso de llamada a la acción", "category": "Dimensión · Desglose / atributo", "type": "AdAssetCallToActionType", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "call_to_action_clicks", "label_es": "Clics en llamada a la acción", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "campaign_end", "label_es": "Fin de campaña", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "campaign_id", "label_es": "ID de campaña", "category": "Dimensión · Estructura y fechas", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "campaign_name", "label_es": "Nombre de campaña", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "campaign_start", "label_es": "Inicio de campaña", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cancel_subscription_actions", "label_es": "Suscripciones canceladas", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "canvas_avg_view_percent", "label_es": "Porcentaje medio visto de la experiencia instantánea", "category": "Métrica · Video", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "canvas_avg_view_time", "label_es": "Tiempo medio de visualización de la experiencia instantánea", "category": "Métrica · Video", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "card_views", "label_es": "Visualizaciones de tarjeta", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "catalog_segment_actions", "label_es": "Acciones de segmento de catálogo", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "catalog_segment_value", "label_es": "Valor de segmento de catálogo", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "catalog_segment_value_in_catalog_currency", "label_es": "Valor de segmento de catálogo (moneda del catálogo)", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "catalog_segment_value_mobile_purchase_roas", "label_es": "ROAS de compras móviles (segmento de catálogo)", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "catalog_segment_value_omni_purchase_roas", "label_es": "ROAS de compras omnicanal (segmento de catálogo)", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "catalog_segment_value_website_purchase_roas", "label_es": "ROAS de compras web (segmento de catálogo)", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "clicks", "label_es": "Clics (todos)", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "coarse_conversion_value", "label_es": "Valor de conversión aproximado (SKAN)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "comparison_node", "label_es": "Nodo de comparación", "category": "Dimensión · Desglose / atributo", "type": "AdsInsightsComparison", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "comscore_market", "label_es": "Mercado comScore", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conditional_time_spent_ms_over_10s_actions", "label_es": "Acciones con tiempo de atención > 10 s", "category": "Métrica · Engagement", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conditional_time_spent_ms_over_15s_actions", "label_es": "Acciones con tiempo de atención > 15 s", "category": "Métrica · Engagement", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conditional_time_spent_ms_over_2s_actions", "label_es": "Acciones con tiempo de atención > 2 s", "category": "Métrica · Engagement", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conditional_time_spent_ms_over_3s_actions", "label_es": "Acciones con tiempo de atención > 3 s", "category": "Métrica · Engagement", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conditional_time_spent_ms_over_6s_actions", "label_es": "Acciones con tiempo de atención > 6 s", "category": "Métrica · Engagement", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_attribution_action", "label_es": "Acciones con atribución configurable", "category": "Métrica · Atribución avanzada / configurables", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_attribution_actionvalue", "label_es": "Valor de acciones con atribución configurable", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_audience_overlap_reach", "label_es": "Alcance de superposición de audiencias", "category": "Métrica · Atribución avanzada / configurables", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_audience_overlap_with_conv_action", "label_es": "Superposición de audiencias: acciones de conversión", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_audience_overlap_with_conv_converters", "label_es": "Superposición de audiencias: convertidores", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_audience_overlap_with_conv_exposure_cost", "label_es": "Superposición de audiencias: costo de exposición", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_audience_overlap_with_conv_exposure_impressions", "label_es": "Superposición de audiencias: impresiones de exposición", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_audience_overlap_with_conv_exposure_reach", "label_es": "Superposición de audiencias: alcance de exposición", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_creative_format_performance_adset_count", "label_es": "Rendimiento por formato creativo: n.º de conjuntos", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_creative_format_performance_clicks", "label_es": "Rendimiento por formato creativo: clics", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_creative_format_performance_conversions", "label_es": "Rendimiento por formato creativo: conversiones", "category": "Métrica · Atribución avanzada / configurables", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_creative_format_performance_converters", "label_es": "Rendimiento por formato creativo: convertidores", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_creative_format_performance_impressions", "label_es": "Rendimiento por formato creativo: impresiones", "category": "Métrica · Atribución avanzada / configurables", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_creative_format_performance_spend", "label_es": "Rendimiento por formato creativo: gasto", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_placement_ptc_conversions", "label_es": "Ubicación (PTC): conversiones", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_placement_ptc_converters", "label_es": "Ubicación (PTC): convertidores", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_placement_ptc_reach", "label_es": "Ubicación (PTC): alcance", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_reachbyfrequency_action", "label_es": "Alcance por frecuencia: acciones", "category": "Métrica · Atribución avanzada / configurables", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_reachbyfrequency_converters_count", "label_es": "Alcance por frecuencia: n.º de convertidores", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_reachbyfrequency_impressions_cost", "label_es": "Alcance por frecuencia: costo de impresiones", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_reachbyfrequency_impressions_count", "label_es": "Alcance por frecuencia: n.º de impresiones", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "configurable_reachbyfrequency_reach", "label_es": "Alcance por frecuencia: alcance", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "contact_actions", "label_es": "Contactos", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "contact_value", "label_es": "Valor de contactos", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conversion_lead_rate", "label_es": "Tasa de leads de conversión", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conversion_leads", "label_es": "Leads de conversión", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conversion_rate_ranking", "label_es": "Ranking de tasa de conversión", "category": "Métrica · Calidad / rankings", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conversion_values", "label_es": "Valor de conversiones", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "conversions", "label_es": "Conversiones", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_app_custom_event_fb_mobile_purchase", "label_es": "Producto convertido: compras en app", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_app_custom_event_fb_mobile_purchase_value", "label_es": "Producto convertido: valor de compras en app", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_offline_purchase", "label_es": "Producto convertido: compras offline", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_offline_purchase_value", "label_es": "Producto convertido: valor de compras offline", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_omni_purchase", "label_es": "Producto convertido: compras omnicanal", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_omni_purchase_values", "label_es": "Producto convertido: valor de compras omnicanal", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_quantity", "label_es": "Producto convertido: cantidad", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_value", "label_es": "Producto convertido: valor", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_website_pixel_purchase", "label_es": "Producto convertido: compras web (píxel)", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_product_website_pixel_purchase_value", "label_es": "Producto convertido: valor de compras web (píxel)", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_app_custom_event_fb_mobile_purchase", "label_es": "Producto promocionado convertido: compras en app", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_app_custom_event_fb_mobile_purchase_value", "label_es": "Producto promocionado convertido: valor de compras en app", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_offline_purchase", "label_es": "Producto promocionado convertido: compras offline", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_offline_purchase_value", "label_es": "Producto promocionado convertido: valor de compras offline", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_omni_purchase", "label_es": "Producto promocionado convertido: compras omnicanal", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_omni_purchase_values", "label_es": "Producto promocionado convertido: valor de compras omnicanal", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_quantity", "label_es": "Producto promocionado convertido: cantidad", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_value", "label_es": "Producto promocionado convertido: valor", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_website_pixel_purchase", "label_es": "Producto promocionado convertido: compras web (píxel)", "category": "Métrica · Catálogo y productos", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "converted_promoted_product_website_pixel_purchase_value", "label_es": "Producto promocionado convertido: valor de compras web (píxel)", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_15_sec_video_view", "label_es": "Costo por reproducción de video de 15 s", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_2_sec_continuous_video_view", "label_es": "Costo por reproducción continua de 2 s", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_6_sec_video_view", "label_es": "Costo por reproducción de video de 6 s", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_action_result", "label_es": "Costo por resultado de acción", "category": "Métrica · Costo", "type": "AdsActionStats", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_action_type", "label_es": "Costo por tipo de acción (incluye CPL)", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_ad_click", "label_es": "Costo por clic en anuncio (in-app)", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_completed_video_view", "label_es": "Costo por reproducción completa", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_contact", "label_es": "Costo por contacto", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_conversion", "label_es": "Costo por conversión", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_conversion_lead", "label_es": "Costo por lead de conversión", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_customize_product", "label_es": "Costo por producto personalizado", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_dda_countby_convs", "label_es": "Costo por conversión (atribución DDA)", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_donate", "label_es": "Costo por donación", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_dwell", "label_es": "Costo por permanencia", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_dwell_3_sec", "label_es": "Costo por permanencia de 3 s", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_dwell_5_sec", "label_es": "Costo por permanencia de 5 s", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_dwell_7_sec", "label_es": "Costo por permanencia de 7 s", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_estimated_ad_recallers", "label_es": "Costo por persona que recuerda el anuncio (estimado)", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_find_location", "label_es": "Costo por búsqueda de ubicación", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_inline_link_click", "label_es": "Costo por clic en el enlace", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_inline_post_engagement", "label_es": "Costo por interacción con la publicación", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_message_delivered", "label_es": "Costo por mensaje entregado", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_mmp_credited_install", "label_es": "Costo por instalación acreditada por MMP", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_objective_result", "label_es": "Costo por resultado del objetivo", "category": "Métrica · Costo", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_one_thousand_ad_impression", "label_es": "Costo por mil impresiones (in-app)", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_outbound_click", "label_es": "Costo por clic saliente", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_result", "label_es": "Costo por resultado", "category": "Métrica · Costo", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_schedule", "label_es": "Costo por cita programada", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_start_trial", "label_es": "Costo por prueba iniciada", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_submit_application", "label_es": "Costo por solicitud enviada", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_subscribe", "label_es": "Costo por suscripción", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_thruplay", "label_es": "Costo por ThruPlay", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_total_action", "label_es": "Costo por acción total", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_unique_action_type", "label_es": "Costo por tipo de acción única", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_unique_click", "label_es": "Costo por clic único (todos)", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_unique_conversion", "label_es": "Costo por conversión única", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_unique_inline_link_click", "label_es": "Costo por clic único en el enlace", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cost_per_unique_outbound_click", "label_es": "Costo por clic saliente único", "category": "Métrica · Costo", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "country", "label_es": "País", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cpc", "label_es": "CPC (costo por clic, todos)", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cpm", "label_es": "CPM (costo por mil impresiones)", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "cpp", "label_es": "CPP (costo por mil personas alcanzadas)", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "created_time", "label_es": "Fecha de creación", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_automation_asset_id", "label_es": "ID de recurso de automatización creativa", "category": "Dimensión · Desglose / atributo", "type": "AdAssetMedia", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_diversity_data", "label_es": "Datos de diversidad creativa", "category": "Métrica · Creatividad", "type": "lista<CreativeDiversityData>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_diversity_label", "label_es": "Etiqueta de diversidad creativa", "category": "Métrica · Creatividad", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_diversity_score", "label_es": "Puntuación de diversidad creativa", "category": "Métrica · Creatividad", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_fatigue_summary", "label_es": "Resumen de fatiga creativa", "category": "Métrica · Creatividad", "type": "lista<CreativeFatigueSummary>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_fatigued_ads", "label_es": "Anuncios con fatiga creativa", "category": "Métrica · Creatividad", "type": "lista<CreativeFatiguedAds>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_fingerprint", "label_es": "Huella de la creatividad", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_format_classification", "label_es": "Clasificación de formato de creatividad", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_media_type", "label_es": "Tipo de medio de la creatividad", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "creative_relaxation_asset_type", "label_es": "Tipo de recurso de relajación creativa", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ctr", "label_es": "CTR (todos)", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "customize_product_actions", "label_es": "Productos personalizados", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "customize_product_value", "label_es": "Valor de productos personalizados", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "date_start", "label_es": "Fecha de inicio", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "date_stop", "label_es": "Fecha de fin", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dda_countby_convs", "label_es": "Conversiones (atribución DDA)", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dda_results", "label_es": "Resultados (atribución DDA)", "category": "Métrica · Atribución avanzada / configurables", "type": "lista<AdsInsightsDdaResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "deduping_1st_source_ratio", "label_es": "Proporción de deduplicación (1.ª fuente)", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "deduping_2nd_source_ratio", "label_es": "Proporción de deduplicación (2.ª fuente)", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "deduping_3rd_source_ratio", "label_es": "Proporción de deduplicación (3.ª fuente)", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "deduping_ratio", "label_es": "Proporción de deduplicación", "category": "Métrica · Atribución avanzada / configurables", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "deeplink_clicks", "label_es": "Clics en deep link", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "description_asset", "label_es": "Recurso de descripción", "category": "Dimensión · Desglose / atributo", "type": "AdAssetDescription", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "device_platform", "label_es": "Plataforma del dispositivo", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dma", "label_es": "DMA (área de mercado de EE. UU.)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "donate_actions", "label_es": "Donaciones", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "donate_value", "label_es": "Valor de donaciones", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dwell_3_sec", "label_es": "Permanencia de 3 s", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dwell_5_sec", "label_es": "Permanencia de 5 s", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dwell_7_sec", "label_es": "Permanencia de 7 s", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "dwell_rate", "label_es": "Tasa de permanencia", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "engagement_rate_ranking", "label_es": "Ranking de tasa de interacción", "category": "Métrica · Calidad / rankings", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "estimated_ad_recall_rate", "label_es": "Tasa estimada de recuerdo del anuncio", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "estimated_ad_recall_rate_lower_bound", "label_es": "Tasa estimada de recuerdo (límite inferior)", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "estimated_ad_recall_rate_upper_bound", "label_es": "Tasa estimada de recuerdo (límite superior)", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "estimated_ad_recallers", "label_es": "Personas que recuerdan el anuncio (estimado)", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "estimated_ad_recallers_lower_bound", "label_es": "Personas que recuerdan el anuncio (límite inferior)", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "estimated_ad_recallers_upper_bound", "label_es": "Personas que recuerdan el anuncio (límite superior)", "category": "Métrica · Marca (recuerdo)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "fidelity_type", "label_es": "Tipo de fidelidad (SKAN)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "find_location_actions", "label_es": "Búsquedas de ubicación", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "find_location_value", "label_es": "Valor de búsquedas de ubicación", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "flexible_format_asset_type", "label_es": "Tipo de recurso de formato flexible", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "frequency", "label_es": "Frecuencia", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "frequency_value", "label_es": "Valor de frecuencia", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "full_view_impressions", "label_es": "Impresiones de visualización completa", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "full_view_reach", "label_es": "Alcance de visualización completa", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "gen_ai_asset_type", "label_es": "Tipo de recurso de IA generativa", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "gender", "label_es": "Género", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "gender_targeting", "label_es": "Género segmentado", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "hourly_stats_aggregated_by_advertiser_time_zone", "label_es": "Hora del día (zona horaria del anunciante)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "hourly_stats_aggregated_by_audience_time_zone", "label_es": "Hora del día (zona horaria del público)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "hsid", "label_es": "HSID (SKAN)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "image_asset", "label_es": "Recurso de imagen", "category": "Dimensión · Desglose / atributo", "type": "AdAssetImage", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "impression_device", "label_es": "Dispositivo de la impresión", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "impressions", "label_es": "Impresiones", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "impressions_auto_refresh", "label_es": "Impresiones por autoactualización", "category": "Métrica · Rendimiento / alcance", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "impressions_gross", "label_es": "Impresiones brutas", "category": "Métrica · Rendimiento / alcance", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "inline_link_click_ctr", "label_es": "CTR de clics en el enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "inline_link_clicks", "label_es": "Clics en el enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "inline_post_engagement", "label_es": "Interacciones con la publicación", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "instagram_profile_follow", "label_es": "Seguimientos del perfil de Instagram", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "instagram_profile_visits", "label_es": "Visitas al perfil de Instagram", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "instagram_upcoming_event_reminders_set", "label_es": "Recordatorios de evento configurados (Instagram)", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "instant_experience_clicks_to_open", "label_es": "Clics para abrir la experiencia instantánea", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "instant_experience_clicks_to_start", "label_es": "Clics para iniciar la experiencia instantánea", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "instant_experience_outbound_clicks", "label_es": "Clics salientes de la experiencia instantánea", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "interactive_component_tap", "label_es": "Toques en componentes interactivos", "category": "Métrica · Engagement", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "is_auto_advance", "label_es": "Avance automático", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "is_conversion_id_modeled", "label_es": "ID de conversión modelado (SKAN)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "is_video", "label_es": "Es video", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "labels", "label_es": "Etiquetas", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "landing_destination", "label_es": "Destino de llegada", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "landing_page_view_actions_per_link_click", "label_es": "Acciones de vista de destino por clic en enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "landing_page_view_per_link_click", "label_es": "Vistas de página de destino por clic en enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "landing_page_view_per_purchase_rate", "label_es": "Tasa de vistas de destino por compra", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "link_clicks_per_results", "label_es": "Clics en enlace por resultado", "category": "Métrica · Clics y tráfico", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "link_url_asset", "label_es": "Recurso de URL", "category": "Dimensión · Desglose / atributo", "type": "AdAssetLinkURL", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "location", "label_es": "Ubicación geográfica", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_click_rate_benchmark", "label_es": "Referencia de tasa de clics (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_cost_per_delivered", "label_es": "Costo por mensaje de marketing entregado", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_cost_per_link_btn_click", "label_es": "Costo por clic en botón de enlace (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_delivered", "label_es": "Mensajes de marketing entregados", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_delivery_rate", "label_es": "Tasa de entrega de mensajes de marketing", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_link_btn_click_rate", "label_es": "Tasa de clics en botón de enlace (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_media_view_rate", "label_es": "Tasa de visualización de medios (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_phone_call_btn_click_rate", "label_es": "Tasa de clics en botón de llamada (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_quick_reply_btn_click_rate", "label_es": "Tasa de clics en respuesta rápida (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_read_rate", "label_es": "Tasa de lectura de mensajes de marketing", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_read_rate_benchmark", "label_es": "Referencia de tasa de lectura (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "marketing_messages_spend", "label_es": "Gasto en mensajes de marketing", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "media_asset", "label_es": "Recurso multimedia", "category": "Dimensión · Desglose / atributo", "type": "AdAssetMedia", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "media_id", "label_es": "ID del medio", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "media_type", "label_es": "Tipo de medio", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "messages_delivered", "label_es": "Mensajes entregados", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "messages_delivered_ctr", "label_es": "CTR de mensajes entregados", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "mmp_credited_install", "label_es": "Instalaciones acreditadas por MMP", "category": "Métrica · Apps / SKAdNetwork", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "mobile_app_purchase_roas", "label_es": "ROAS de compras en app móvil", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "msa_seller_budget", "label_es": "Presupuesto de vendedor (MSA)", "category": "Métrica · Costo", "type": "integer", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "msa_seller_id", "label_es": "ID de vendedor (MSA)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "msa_seller_name", "label_es": "Nombre de vendedor (MSA)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "multi_event_conversion_attribution_setting", "label_es": "Configuración de atribución multievento", "category": "Métrica · Atribución avanzada / configurables", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "newsfeed_avg_position", "label_es": "Posición media en News Feed", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "newsfeed_clicks", "label_es": "Clics en News Feed", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "newsfeed_impressions", "label_es": "Impresiones en News Feed", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "objective", "label_es": "Objetivo", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "objective_result_rate", "label_es": "Tasa de resultados del objetivo", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "objective_results", "label_es": "Resultados del objetivo", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "onsite_conversion_messaging_detected_purchase_deduped", "label_es": "Compras detectadas en mensajería (deduplicadas)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "opportunity_score_l4", "label_es": "Puntuación de oportunidad (L4)", "category": "Métrica · Calidad / rankings", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "optimization_goal", "label_es": "Meta de optimización", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "outbound_clicks", "label_es": "Clics salientes", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "outbound_clicks_ctr", "label_es": "CTR saliente", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "overlap_segment", "label_es": "Segmento de superposición", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "pa_creator_ig_handle", "label_es": "Usuario IG del creador (anuncios de socio)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "performance_indicator", "label_es": "Indicador de rendimiento", "category": "Métrica · Atribución avanzada / configurables", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "placement", "label_es": "Ubicación del anuncio", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "placement_path", "label_es": "Ruta de ubicación", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "platform_position", "label_es": "Ubicación dentro de la plataforma", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "playable_average_game_length", "label_es": "Duración media del juego (anuncio jugable)", "category": "Métrica · Video", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "playable_game_start_rate", "label_es": "Tasa de inicio de juego (anuncio jugable)", "category": "Métrica · Video", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "postback_sequence_index", "label_es": "Índice de secuencia de postback (SKAN)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "private_attribution_conversions", "label_es": "Conversiones de atribución privada", "category": "Métrica · Atribución avanzada / configurables", "type": "unsigned integer", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_brand", "label_es": "Marca del producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_brand_breakdown", "label_es": "Marca del producto (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_category", "label_es": "Categoría del producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_category_breakdown", "label_es": "Categoría del producto (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_content_id", "label_es": "ID de contenido del producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_0", "label_es": "Etiqueta personalizada de producto 0", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_0_breakdown", "label_es": "Etiqueta personalizada de producto 0 (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_1", "label_es": "Etiqueta personalizada de producto 1", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_1_breakdown", "label_es": "Etiqueta personalizada de producto 1 (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_2", "label_es": "Etiqueta personalizada de producto 2", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_2_breakdown", "label_es": "Etiqueta personalizada de producto 2 (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_3", "label_es": "Etiqueta personalizada de producto 3", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_3_breakdown", "label_es": "Etiqueta personalizada de producto 3 (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_4", "label_es": "Etiqueta personalizada de producto 4", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_label_4_breakdown", "label_es": "Etiqueta personalizada de producto 4 (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_number_0", "label_es": "Número personalizado de producto 0", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_number_1", "label_es": "Número personalizado de producto 1", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_number_2", "label_es": "Número personalizado de producto 2", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_number_3", "label_es": "Número personalizado de producto 3", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_custom_number_4", "label_es": "Número personalizado de producto 4", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_group_content_id", "label_es": "ID de contenido del grupo de productos", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_group_content_id_breakdown", "label_es": "ID de contenido del grupo de productos (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_group_retailer_id", "label_es": "ID de minorista del grupo de productos", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_id", "label_es": "ID de producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_name", "label_es": "Nombre del producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_retailer_id", "label_es": "ID de minorista del producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_set_id_breakdown", "label_es": "ID del conjunto de productos (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_vendor_id", "label_es": "ID de proveedor del producto", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_vendor_id_breakdown", "label_es": "ID de proveedor del producto (desglose)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "product_views", "label_es": "Visualizaciones de producto", "category": "Métrica · Catálogo y productos", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "promoted_product_set_result", "label_es": "Resultado del conjunto de productos promocionado", "category": "Métrica · Catálogo y productos", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "publisher_platform", "label_es": "Plataforma (red de Meta)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "purchase_per_landing_page_view", "label_es": "Compras por vista de página de destino", "category": "Métrica · Conversiones y resultados", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "purchase_roas", "label_es": "ROAS de compras", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "purchased_brand", "label_es": "Marca comprada", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "purchased_category", "label_es": "Categoría comprada", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "purchases_per_link_click", "label_es": "Compras por clic en enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "qualifying_question_qualify_answer_rate", "label_es": "Tasa de respuestas calificadas (pregunta de calificación)", "category": "Métrica · Conversiones y resultados", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "quality_ranking", "label_es": "Ranking de calidad", "category": "Métrica · Calidad / rankings", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "reach", "label_es": "Alcance", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "read_rate", "label_es": "Tasa de lectura", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "recurring_subscription_payment_actions", "label_es": "Pagos de suscripción recurrentes", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "redownload", "label_es": "Redescarga (SKAN)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "reels_trending_topic", "label_es": "Tema en tendencia de Reels", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "region", "label_es": "Región", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "result_rate", "label_es": "Tasa de resultados", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "result_values_performance_indicator", "label_es": "Indicador de rendimiento de valores de resultado", "category": "Métrica · Valor y ROAS", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "results", "label_es": "Resultados", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsInsightsResult>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "rta_ugc_topic", "label_es": "Tema UGC (RTA)", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "rule_asset", "label_es": "Recurso de regla", "category": "Dimensión · Desglose / atributo", "type": "AdAssetRule", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "rule_set_id", "label_es": "ID del conjunto de reglas", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "rule_set_name", "label_es": "Nombre del conjunto de reglas", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "schedule_actions", "label_es": "Citas programadas", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "schedule_value", "label_es": "Valor de citas programadas", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "shop_clicks", "label_es": "Clics en tienda", "category": "Métrica · Clics y tráfico", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "shops_assisted_purchases", "label_es": "Compras asistidas por Shops", "category": "Métrica · Catálogo y productos", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "skan_campaign_id", "label_es": "ID de campaña SKAN", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "skan_conversion_id", "label_es": "ID de conversión SKAN", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "skan_version", "label_es": "Versión de SKAdNetwork", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "social_spend", "label_es": "Gasto social", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "spend", "label_es": "Importe gastado", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "start_trial_actions", "label_es": "Pruebas iniciadas", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "start_trial_value", "label_es": "Valor de pruebas iniciadas", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "submit_application_actions", "label_es": "Solicitudes enviadas", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "submit_application_value", "label_es": "Valor de solicitudes enviadas", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "subscribe_actions", "label_es": "Suscripciones", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "subscribe_value", "label_es": "Valor de suscripciones", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "thumb_stops", "label_es": "Detenciones del scroll (thumb stops)", "category": "Métrica · Engagement", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "title_asset", "label_es": "Recurso de título", "category": "Dimensión · Desglose / atributo", "type": "AdAssetTitle", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "today_spend", "label_es": "Gasto de hoy", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_action_value", "label_es": "Valor total de acciones", "category": "Métrica · Valor y ROAS", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_actions", "label_es": "Acciones totales", "category": "Métrica · Conversiones y resultados", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_card_view", "label_es": "Visualizaciones totales de tarjetas", "category": "Métrica · Engagement", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_postbacks", "label_es": "Postbacks totales (SKAN)", "category": "Métrica · Apps / SKAdNetwork", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_postbacks_detailed", "label_es": "Postbacks detallados (SKAN)", "category": "Métrica · Apps / SKAdNetwork", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_postbacks_detailed_v4", "label_es": "Postbacks detallados v4 (SKAN)", "category": "Métrica · Apps / SKAdNetwork", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "total_unique_actions", "label_es": "Acciones únicas totales", "category": "Métrica · Conversiones y resultados", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_actions", "label_es": "Acciones únicas", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_clicks", "label_es": "Clics únicos (todos)", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_conversions", "label_es": "Conversiones únicas", "category": "Métrica · Conversiones y resultados", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_ctr", "label_es": "CTR único (todos)", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_impressions", "label_es": "Impresiones únicas", "category": "Métrica · Rendimiento / alcance", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_inline_link_click_ctr", "label_es": "CTR único de clics en el enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_inline_link_clicks", "label_es": "Clics únicos en el enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_link_clicks_ctr", "label_es": "CTR único de clics en enlace", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_outbound_clicks", "label_es": "Clics salientes únicos", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_outbound_clicks_ctr", "label_es": "CTR saliente único", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_video_continuous_2_sec_watched_actions", "label_es": "Reproducciones continuas de 2 s únicas", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "unique_video_view_15_sec", "label_es": "Reproducciones de 15 s únicas", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "updated_time", "label_es": "Fecha de actualización", "category": "Dimensión · Estructura y fechas", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "user_segment_key", "label_es": "Clave de segmento de usuario", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_15_sec_watched_actions", "label_es": "Reproducciones de video de 15 s", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_30_sec_watched_actions", "label_es": "Reproducciones de video de 30 s", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_6_sec_watched_actions", "label_es": "Reproducciones de video de 6 s", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_asset", "label_es": "Recurso de video", "category": "Dimensión · Desglose / atributo", "type": "AdAssetVideo", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_avg_time_watched_actions", "label_es": "Tiempo medio de reproducción del video", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_complete_watched_actions", "label_es": "Reproducciones completas de video", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_completed_view_or_15s_passed_actions", "label_es": "Reproducciones completas o de 15 s", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_continuous_2_sec_watched_actions", "label_es": "Reproducciones continuas de 2 s", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_p100_watched_actions", "label_es": "Reproducciones de video hasta el 100%", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_p25_watched_actions", "label_es": "Reproducciones de video hasta el 25%", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_p50_watched_actions", "label_es": "Reproducciones de video hasta el 50%", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_p75_watched_actions", "label_es": "Reproducciones de video hasta el 75%", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_p95_watched_actions", "label_es": "Reproducciones de video hasta el 95%", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_play_actions", "label_es": "Reproducciones de video", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_play_curve_actions", "label_es": "Curva de reproducción del video", "category": "Métrica · Video", "type": "lista<AdsHistogramStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_play_retention_0_to_15s_actions", "label_es": "Retención del video 0–15 s", "category": "Métrica · Video", "type": "lista<AdsHistogramStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_play_retention_20_to_60s_actions", "label_es": "Retención del video 20–60 s", "category": "Métrica · Video", "type": "lista<AdsHistogramStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_play_retention_graph_actions", "label_es": "Gráfico de retención del video", "category": "Métrica · Video", "type": "lista<AdsHistogramStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_thruplay_watched_actions", "label_es": "ThruPlays", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_time_watched_actions", "label_es": "Tiempo total de reproducción del video", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "video_view_per_impression", "label_es": "Reproducciones por impresión", "category": "Métrica · Video", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "website_clicks", "label_es": "Clics al sitio web", "category": "Métrica · Clics y tráfico", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "website_ctr", "label_es": "CTR del sitio web", "category": "Métrica · Clics y tráfico", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "website_purchase_roas", "label_es": "ROAS de compras en sitio web", "category": "Métrica · Valor y ROAS", "type": "lista<AdsActionStats>", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "wish_bid", "label_es": "Puja deseada", "category": "Métrica · Costo", "type": "número (cadena)", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "zip", "label_es": "Código postal", "category": "Dimensión · Desglose / atributo", "type": "texto", "endpoint": "/{act|campaign|adset|ad}/insights"},
  {"key": "ad_extension_url", "label_es": "URL de extensión del anuncio", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "affiliate_click_region", "label_es": "Región del clic de afiliado", "category": "Dimensión · Geografía", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "affiliate_link_url", "label_es": "URL de enlace de afiliado", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "breakdown_ad_objective", "label_es": "Objetivo del anuncio", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "breakdown_reporting_ad_id", "label_es": "ID de anuncio de reporte", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "crm_advertiser_l12_territory_ids", "label_es": "Territorios del anunciante (CRM)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "crm_advertiser_subvertical_id", "label_es": "Subvertical del anunciante (CRM)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "crm_advertiser_vertical_id", "label_es": "Vertical del anunciante (CRM)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "crm_ult_advertiser_id", "label_es": "Anunciante final (CRM)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "existing_post_id", "label_es": "ID de publicación existente", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "instagram_ads_follow_type", "label_es": "Tipo de seguidor (anuncios de Instagram)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "instagram_ads_instagram_media_product_type", "label_es": "Tipo de producto de medio (anuncios de Instagram)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "instagram_ads_time_since_creation_bucket", "label_es": "Antigüedad de la publicación (anuncios de Instagram)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "internal_campaign_id", "label_es": "ID interno de campaña", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "is_rendered_as_delayed_skip_ad", "label_es": "Mostrado como anuncio omitible diferido", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "mdsa_landing_destination", "label_es": "Destino de llegada (MDSA)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "media_asset_url", "label_es": "URL del recurso multimedia", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "media_creator", "label_es": "Creador del medio", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "media_destination_url", "label_es": "URL de destino del medio", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "media_format", "label_es": "Formato del medio", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "media_origin_url", "label_es": "URL de origen del medio", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "media_text_content", "label_es": "Texto del medio", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "signal_source", "label_es": "Fuente de señal", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "sot_attribution_model_type", "label_es": "Modelo de atribución (SOT)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "sot_attribution_window", "label_es": "Ventana de atribución (SOT)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "sot_channel", "label_es": "Canal (SOT)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "sot_event_type", "label_es": "Tipo de evento (SOT)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "sot_source", "label_es": "Fuente (SOT)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "user_persona_id", "label_es": "ID de persona de usuario", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "user_persona_name", "label_es": "Nombre de persona de usuario", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "mmm", "label_es": "Marketing Mix Modeling (MMM)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "place_page_id", "label_es": "ID de página de lugar", "category": "Dimensión · Geografía", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "standard_event_content_type", "label_es": "Tipo de contenido del evento estándar", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "conversion_destination", "label_es": "Destino de conversión", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "signal_source_bucket", "label_es": "Grupo de fuente de señal", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "marketing_messages_btn_name", "label_es": "Nombre del botón (mensajes de marketing)", "category": "Dimensión · Otros", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "creative_fingerprint_details", "label_es": "Detalles de huella creativa", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "creative_media_type_breakdown", "label_es": "Tipo de medio de la creatividad", "category": "Dimensión · Creatividad", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "impression_view_time_advertiser_hour_v2", "label_es": "Hora de visualización de la impresión (zona del anunciante)", "category": "Dimensión · Tiempo", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "action_device", "label_es": "Dispositivo de la conversión", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "conversion_destination", "label_es": "Destino de conversión", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "matched_persona_id", "label_es": "ID de persona coincidente", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "matched_persona_name", "label_es": "Nombre de persona coincidente", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "signal_source_bucket", "label_es": "Grupo de fuente de señal", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "standard_event_content_type", "label_es": "Tipo de contenido del evento estándar", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_canvas_component_name", "label_es": "Componente de experiencia instantánea", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_carousel_card_id", "label_es": "ID de tarjeta de carrusel", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_carousel_card_name", "label_es": "Nombre de tarjeta de carrusel", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_destination", "label_es": "Destino de la acción", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_reaction", "label_es": "Reacción", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_target_id", "label_es": "ID del destino de la acción", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_type", "label_es": "Tipo de acción", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_video_sound", "label_es": "Sonido del video (on/off)", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "action_video_type", "label_es": "Tipo de métrica de video", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "is_business_ai_assisted", "label_es": "Asistido por IA de negocio", "category": "Dimensión · Acción", "type": "string", "endpoint": "/{act}/insights (action_breakdowns)"},
  {"key": "actions:app_custom_event.fb_mobile_achievement_unlocked", "label_es": "Logros desbloqueados en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_activate_app", "label_es": "Inicios de app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_add_payment_info", "label_es": "Info de pago añadida en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_add_to_cart", "label_es": "Añadidos al carrito en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_add_to_wishlist", "label_es": "Añadidos a lista de deseos en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_complete_registration", "label_es": "Registros en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_content_view", "label_es": "Visualizaciones de contenido en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_initiated_checkout", "label_es": "Pagos iniciados en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_level_achieved", "label_es": "Niveles alcanzados en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_purchase", "label_es": "Compras en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_rate", "label_es": "Valoraciones en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_search", "label_es": "Búsquedas en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_spent_credits", "label_es": "Créditos gastados en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.fb_mobile_tutorial_completion", "label_es": "Tutoriales completados en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_custom_event.other", "label_es": "Otras acciones en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_install", "label_es": "Instalaciones de app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:app_use", "label_es": "Usos de app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:checkin", "label_es": "Check-ins", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:comment", "label_es": "Comentarios en publicación", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:credit_spent", "label_es": "Créditos gastados", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:games.plays", "label_es": "Partidas jugadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:landing_page_view", "label_es": "Vistas de página de destino", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:like", "label_es": "Me gusta de la página", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:link_click", "label_es": "Clics en el enlace", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:mobile_app_install", "label_es": "Instalaciones de app móvil", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.custom.<custom_conv_id>", "label_es": "Conversión personalizada", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_add_payment_info", "label_es": "Info de pago añadida (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_add_to_cart", "label_es": "Añadidos al carrito (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_add_to_wishlist", "label_es": "Añadidos a lista de deseos (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_complete_registration", "label_es": "Registros completados (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_custom", "label_es": "Eventos personalizados (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_initiate_checkout", "label_es": "Pagos iniciados (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_lead", "label_es": "Leads (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_purchase", "label_es": "Compras (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_search", "label_es": "Búsquedas (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:offsite_conversion.fb_pixel_view_content", "label_es": "Visualizaciones de contenido (píxel)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.flow_complete", "label_es": "Flujos completados en Facebook", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_block", "label_es": "Conversaciones de mensajería bloqueadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_conversation_started_7d", "label_es": "Conversaciones de mensajería iniciadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_first_reply", "label_es": "Nuevas conversaciones de mensajería (primera respuesta)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_user_subscribed", "label_es": "Suscripciones de mensajería", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.post_save", "label_es": "Publicaciones guardadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.purchase", "label_es": "Compras en Facebook", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:outbound_click", "label_es": "Clics salientes", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:photo_view", "label_es": "Visualizaciones de fotos de la página", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:post", "label_es": "Publicaciones compartidas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:post_reaction", "label_es": "Reacciones a la publicación", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:rsvp", "label_es": "Respuestas a eventos", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:video_view", "label_es": "Reproducciones de video de 3 s", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:contact_total", "label_es": "Contactos", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:contact_website", "label_es": "Contactos web", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:contact_mobile_app", "label_es": "Contactos en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:contact_offline", "label_es": "Contactos offline", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:customize_product_total", "label_es": "Productos personalizados", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:customize_product_website", "label_es": "Productos personalizados (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:customize_product_mobile_app", "label_es": "Productos personalizados (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:customize_product_offline", "label_es": "Productos personalizados (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:donate_total", "label_es": "Donaciones", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:donate_website", "label_es": "Donaciones web", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:donate_on_facebook", "label_es": "Donaciones en Facebook", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:donate_mobile_app", "label_es": "Donaciones en app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:donate_offline", "label_es": "Donaciones offline", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:find_location_total", "label_es": "Búsquedas de ubicación", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:find_location_website", "label_es": "Búsquedas de ubicación (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:find_location_mobile_app", "label_es": "Búsquedas de ubicación (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:find_location_offline", "label_es": "Búsquedas de ubicación (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:schedule_total", "label_es": "Citas programadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:schedule_website", "label_es": "Citas programadas (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:schedule_mobile_app", "label_es": "Citas programadas (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:schedule_offline", "label_es": "Citas programadas (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:start_trial_total", "label_es": "Pruebas iniciadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:start_trial_website", "label_es": "Pruebas iniciadas (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:start_trial_mobile_app", "label_es": "Pruebas iniciadas (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:start_trial_offline", "label_es": "Pruebas iniciadas (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:submit_application_total", "label_es": "Solicitudes enviadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:submit_application_website", "label_es": "Solicitudes enviadas (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:submit_application_mobile_app", "label_es": "Solicitudes enviadas (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:submit_application_offline", "label_es": "Solicitudes enviadas (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:submit_application_on_facebook", "label_es": "Solicitudes enviadas en Facebook", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:subscribe_total", "label_es": "Suscripciones", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:subscribe_website", "label_es": "Suscripciones (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:subscribe_mobile_app", "label_es": "Suscripciones (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:subscribe_offline", "label_es": "Suscripciones (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:recurring_subscription_payment_total", "label_es": "Pagos de suscripción recurrentes", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:recurring_subscription_payment_website", "label_es": "Pagos recurrentes (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:recurring_subscription_payment_mobile_app", "label_es": "Pagos recurrentes (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:recurring_subscription_payment_offline", "label_es": "Pagos recurrentes (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:cancel_subscription_total", "label_es": "Suscripciones canceladas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:cancel_subscription_website", "label_es": "Suscripciones canceladas (web)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:cancel_subscription_mobile_app", "label_es": "Suscripciones canceladas (app)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:cancel_subscription_offline", "label_es": "Suscripciones canceladas (offline)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:ad_click_mobile_app", "label_es": "Clics en anuncios in-app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:ad_impression_mobile_app", "label_es": "Impresiones de anuncios in-app", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:click_to_call_call_confirm", "label_es": "Confirmaciones de llamada (estimadas)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:click_to_call_native_call_placed", "label_es": "Llamadas realizadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:click_to_call_native_20s_call_connect", "label_es": "Llamadas de 20 s", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:click_to_call_native_60s_call_connect", "label_es": "Llamadas de 60 s", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:page_engagement", "label_es": "Interacción con la página (agrupada)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:post_engagement", "label_es": "Interacción con la publicación (agrupada)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.lead_grouped", "label_es": "Todos los leads en Meta (agrupado)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:lead", "label_es": "Todos los leads (en Meta + fuera de Meta)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:leadgen_grouped", "label_es": "Leads de Messenger y formularios instantáneos", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_app_install", "label_es": "Instalaciones de app (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_purchase", "label_es": "Compras (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_add_to_cart", "label_es": "Añadidos al carrito (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_complete_registration", "label_es": "Registros completados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_view_content", "label_es": "Visualizaciones de contenido (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_search", "label_es": "Búsquedas (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_initiated_checkout", "label_es": "Pagos iniciados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_achievement_unlocked", "label_es": "Logros desbloqueados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_activate_app", "label_es": "Activaciones de app (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_level_achieved", "label_es": "Niveles alcanzados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_rate", "label_es": "Valoraciones (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_spend_credits", "label_es": "Créditos gastados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_tutorial_completion", "label_es": "Tutoriales completados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:omni_custom", "label_es": "Eventos personalizados (omnicanal)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:landing_page_view", "label_es": "Costo por vistas de página de destino", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:link_click", "label_es": "Costo por clics en el enlace", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:offsite_conversion.fb_pixel_lead", "label_es": "Costo por leads (píxel)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:offsite_conversion.fb_pixel_purchase", "label_es": "Costo por compras (píxel)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:onsite_conversion.messaging_conversation_started_7d", "label_es": "Costo por conversaciones de mensajería iniciadas", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:video_view", "label_es": "Costo por reproducciones de video de 3 s", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:onsite_conversion.lead_grouped", "label_es": "Costo por todos los leads en Meta (agrupado)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:lead", "label_es": "Costo por todos los leads (en Meta + fuera de Meta)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:omni_purchase", "label_es": "Costo por compras (omnicanal)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cpl", "label_es": "CPL (costo por lead)", "category": "Métrica derivada · Costo", "type": "decimal", "endpoint": "derivada en ETL"},
  {"key": "cpa", "label_es": "CPA (costo por compra)", "category": "Métrica derivada · Costo", "type": "decimal", "endpoint": "derivada en ETL"},
  {"key": "cost_per_conversation", "label_es": "Costo por conversación iniciada", "category": "Métrica derivada · Costo", "type": "decimal", "endpoint": "derivada en ETL"},
  {"key": "roas", "label_es": "ROAS", "category": "Métrica derivada · Valor", "type": "decimal", "endpoint": "derivada en ETL"},
  {"key": "lead_conversion_rate", "label_es": "Tasa de conversión (clic → lead)", "category": "Métrica derivada · Conversiones", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "purchase_conversion_rate", "label_es": "Tasa de conversión (clic → compra)", "category": "Métrica derivada · Conversiones", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "link_ctr", "label_es": "CTR de enlace", "category": "Métrica derivada · Clics", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "link_cpc", "label_es": "CPC de enlace", "category": "Métrica derivada · Costo", "type": "decimal", "endpoint": "derivada en ETL"},
  {"key": "frequency_calc", "label_es": "Frecuencia recalculada", "category": "Métrica derivada · Rendimiento", "type": "decimal", "endpoint": "derivada en ETL"},
  {"key": "hook_rate", "label_es": "Hook rate (video)", "category": "Métrica derivada · Video", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "hold_rate", "label_es": "Hold rate (video)", "category": "Métrica derivada · Video", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "ig_engagement_rate", "label_es": "Tasa de engagement (Instagram orgánico)", "category": "Métrica derivada · Engagement", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "cpl_vs_target", "label_es": "Desviación frente al CPL objetivo", "category": "Métrica derivada · Costo", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "wa_read_rate", "label_es": "Tasa de lectura WhatsApp", "category": "Métrica derivada · Mensajería", "type": "porcentaje", "endpoint": "derivada en ETL"},
  {"key": "wa_cost_per_delivered", "label_es": "Costo por mensaje entregado (WhatsApp)", "category": "Métrica derivada · Costo", "type": "decimal", "endpoint": "derivada en ETL"}
]
```

### `meta_ad_objects`

```json
[
  {"object": "Cuenta publicitaria", "key": "id", "label_es": "ID", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "account_status", "label_es": "Estado de la cuenta", "category": "Dimensión · Estado", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "ad_account_promotable_objects", "label_es": "Anuncio cuenta promocionables objetos", "category": "Dimensión · Cuenta", "type": "AdAccountPromotableObjects", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "age", "label_es": "Antigüedad de la cuenta (días)", "category": "Dimensión · Cuenta", "type": "decimal", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "agency_client_declaration", "label_es": "Agencia cliente declaración", "category": "Dimensión · Cuenta", "type": "AgencyClientDeclaration", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "amount_spent", "label_es": "Importe gastado (histórico)", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "attribution_spec", "label_es": "Especificación de atribución", "category": "Dimensión · Cuenta", "type": "lista<AttributionSpec>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "balance", "label_es": "Saldo", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "brand_safety_content_filter_levels", "label_es": "Marca seguridad contenido filtro niveles", "category": "Dimensión · Cuenta", "type": "lista<texto>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business", "label_es": "Empresa", "category": "Dimensión · Cuenta", "type": "Business", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_city", "label_es": "Empresa ciudad", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_country_code", "label_es": "Empresa país código", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_name", "label_es": "Nombre de la empresa", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_state", "label_es": "Empresa estado", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_street", "label_es": "Empresa calle", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_street2", "label_es": "Empresa calle 2", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "business_zip", "label_es": "Empresa código postal", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "can_create_brand_lift_study", "label_es": "Puede crear marca lift estudio", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "capabilities", "label_es": "Capacidades", "category": "Dimensión · Cuenta", "type": "lista<texto>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "created_time", "label_es": "Fecha de creación", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "currency", "label_es": "Moneda", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "default_dsa_beneficiary", "label_es": "Predeterminado DSA beneficiario", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "default_dsa_payor", "label_es": "Predeterminado DSA pagador", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "direct_deals_tos_accepted", "label_es": "Directo acuerdos condiciones aceptadas", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "disable_reason", "label_es": "Desactivación motivo", "category": "Dimensión · Cuenta", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "end_advertiser", "label_es": "Fin anunciante", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "end_advertiser_name", "label_es": "Fin anunciante nombre", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "existing_customers", "label_es": "Existentes clientes", "category": "Dimensión · Cuenta", "type": "lista<texto>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "expired_funding_source_details", "label_es": "Vencida financiación fuente detalles", "category": "Dimensión · Cuenta", "type": "FundingSourceDetails", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "extended_credit_invoice_group", "label_es": "Extendido crédito factura grupo", "category": "Dimensión · Cuenta", "type": "ExtendedCreditInvoiceGroup", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "failed_delivery_checks", "label_es": "Fallidas entrega comprobaciones", "category": "Dimensión · Cuenta", "type": "lista<DeliveryCheck>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "fb_entity", "label_es": "FB entidad", "category": "Dimensión · Cuenta", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "funding_source", "label_es": "Financiación fuente", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "funding_source_details", "label_es": "Financiación fuente detalles", "category": "Dimensión · Cuenta", "type": "FundingSourceDetails", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "has_migrated_permissions", "label_es": "Tiene migrados permisos", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "has_page_authorized_adaccount", "label_es": "Tiene página autorizado cuenta publicitaria", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "io_number", "label_es": "IO número", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_attribution_spec_system_default", "label_es": "Es atribución especificación sistema predeterminado", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_direct_deals_enabled", "label_es": "Es directo acuerdos habilitado", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_in_3ds_authorization_enabled_market", "label_es": "Es en 3DS autorización habilitado mercado", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_notifications_enabled", "label_es": "Es notificaciones habilitado", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_personal", "label_es": "Es personal", "category": "Dimensión · Cuenta", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_prepay_account", "label_es": "Es prepago cuenta", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "is_tax_id_required", "label_es": "Es impuesto ID requerido", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "line_numbers", "label_es": "Línea números", "category": "Dimensión · Cuenta", "type": "lista<integer>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "marketing_messages_settings", "label_es": "Marketing mensajes configuración", "category": "Dimensión · Cuenta", "type": "AdAccountMarketingMessagesSettings", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "media_agency", "label_es": "Medio agencia", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "min_campaign_group_spend_cap", "label_es": "Mínimo campaña grupo gasto límite", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "min_daily_budget", "label_es": "Presupuesto diario mínimo", "category": "Dimensión · Presupuesto y puja", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "name", "label_es": "Nombre", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "offsite_clo_signal_status", "label_es": "Fuera de Meta CLO señal estado", "category": "Dimensión · Estado", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "offsite_pixels_tos_accepted", "label_es": "Fuera de Meta píxeles condiciones aceptadas", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "opportunity_score", "label_es": "Oportunidad puntuación", "category": "Dimensión · Cuenta", "type": "decimal", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "opportunity_score_weight", "label_es": "Oportunidad puntuación peso", "category": "Dimensión · Cuenta", "type": "integer", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "owner", "label_es": "Propietario", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "partner", "label_es": "Socio", "category": "Dimensión · Cuenta", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "rf_spec", "label_es": "RyF especificación", "category": "Dimensión · Cuenta", "type": "ReachFrequencySpec", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "show_checkout_experience", "label_es": "Mostrar pago experiencia", "category": "Dimensión · Cuenta", "type": "bool", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "spend_cap", "label_es": "Límite de gasto", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "tax_id", "label_es": "Impuesto ID", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "tax_id_status", "label_es": "Impuesto ID estado", "category": "Dimensión · Estado", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "tax_id_type", "label_es": "Impuesto ID tipo", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "timezone_id", "label_es": "Zona horaria ID", "category": "Dimensión · Cuenta", "type": "entero", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "timezone_name", "label_es": "Zona horaria", "category": "Dimensión · Cuenta", "type": "texto", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "timezone_offset_hours_utc", "label_es": "Desfase horario (UTC)", "category": "Dimensión · Cuenta", "type": "decimal", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "tos_accepted", "label_es": "Condiciones aceptadas", "category": "Dimensión · Cuenta", "type": "map<texto, entero>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "user_tasks", "label_es": "Usuario tareas", "category": "Dimensión · Cuenta", "type": "lista<texto>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Cuenta publicitaria", "key": "user_tos_accepted", "label_es": "Usuario condiciones aceptadas", "category": "Dimensión · Cuenta", "type": "map<texto, entero>", "endpoint": "GET /act_{ad_account_id}"},
  {"object": "Campaña", "key": "id", "label_es": "ID", "category": "Dimensión · Campaña", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Campaña", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "adlabels", "label_es": "Etiquetas de anuncio", "category": "Dimensión · Campaña", "type": "lista<AdLabel>", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "bid_strategy", "label_es": "Estrategia de puja", "category": "Dimensión · Presupuesto y puja", "type": "enum {LOWEST_COST_WITHOUT_CAP, LOWEST_COST_WITH_BID_CAP, COST_CAP, LOWEST_COST_WITH_MIN_RO", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "boosted_object_id", "label_es": "Promocionado objeto ID", "category": "Dimensión · Campaña", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "brand_lift_studies", "label_es": "Marca lift estudios", "category": "Dimensión · Campaña", "type": "lista<AdStudy>", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "budget_rebalance_flag", "label_es": "Presupuesto reequilibrio indicador", "category": "Dimensión · Presupuesto y puja", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "budget_remaining", "label_es": "Presupuesto restante", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "buying_type", "label_es": "Tipo de compra", "category": "Dimensión · Campaña", "type": "texto", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "campaign_group_active_time", "label_es": "Campaña grupo activo tiempo", "category": "Dimensión · Fechas", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "can_create_brand_lift_study", "label_es": "Puede crear marca lift estudio", "category": "Dimensión · Campaña", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "can_use_spend_cap", "label_es": "Puede usar gasto límite", "category": "Dimensión · Presupuesto y puja", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "configured_status", "label_es": "Estado configurado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED}", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "created_time", "label_es": "Fecha de creación", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "daily_budget", "label_es": "Presupuesto diario", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "effective_status", "label_es": "Estado efectivo", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED, IN_PROCESS, WITH_ISSUES}", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "has_secondary_skadnetwork_reporting", "label_es": "Tiene secundario SKAdNetwork informes", "category": "Dimensión · Campaña", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "is_adset_budget_sharing_enabled", "label_es": "Es conjunto de anuncios presupuesto uso compartido habilitado", "category": "Dimensión · Presupuesto y puja", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "is_budget_schedule_enabled", "label_es": "Es presupuesto citas programadas habilitado", "category": "Dimensión · Presupuesto y puja", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "is_reels_trending_ads_enabled", "label_es": "Es Reels tendencia anuncios habilitado", "category": "Dimensión · Campaña", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "is_skadnetwork_attribution", "label_es": "Es SKAdNetwork atribución", "category": "Dimensión · Campaña", "type": "bool", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "issues_info", "label_es": "Problemas de entrega", "category": "Dimensión · Campaña", "type": "lista<AdCampaignIssuesInfo>", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "last_budget_toggling_time", "label_es": "Último presupuesto alternancia tiempo", "category": "Dimensión · Presupuesto y puja", "type": "fecha-hora", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "lifetime_budget", "label_es": "Presupuesto total", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "name", "label_es": "Nombre", "category": "Dimensión · Campaña", "type": "texto", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "objective", "label_es": "Objetivo", "category": "Dimensión · Campaña", "type": "texto", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "pacing_type", "label_es": "Ritmo tipo", "category": "Dimensión · Campaña", "type": "lista<texto>", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "primary_attribution", "label_es": "Primaria atribución", "category": "Dimensión · Campaña", "type": "enum", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "promoted_object", "label_es": "Objeto promocionado", "category": "Dimensión · Campaña", "type": "AdPromotedObject", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "smart_promotion_type", "label_es": "Inteligente promoción tipo", "category": "Dimensión · Campaña", "type": "enum", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "source_campaign", "label_es": "Fuente campaña", "category": "Dimensión · Campaña", "type": "Campaign", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "source_campaign_id", "label_es": "Fuente campaña ID", "category": "Dimensión · Campaña", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "special_ad_categories", "label_es": "Categorías especiales de anuncio", "category": "Dimensión · Campaña", "type": "lista<enum>", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "special_ad_category", "label_es": "Especial anuncio categoría", "category": "Dimensión · Campaña", "type": "enum", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "special_ad_category_country", "label_es": "Especial anuncio categoría país", "category": "Dimensión · Campaña", "type": "lista<enum>", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "spend_cap", "label_es": "Límite de gasto", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "start_time", "label_es": "Fecha/hora de inicio", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "status", "label_es": "Estado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED}", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "stop_time", "label_es": "Fecha/hora de fin", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "topline_id", "label_es": "Topline ID", "category": "Dimensión · Campaña", "type": "número (cadena)", "endpoint": "GET /{campaign_id}"},
  {"object": "Campaña", "key": "updated_time", "label_es": "Fecha de actualización", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{campaign_id}"},
  {"object": "Conjunto de anuncios", "key": "id", "label_es": "ID", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "adlabels", "label_es": "Etiquetas de anuncio", "category": "Dimensión · Conjunto de anuncios", "type": "lista<AdLabel>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "ad_set_goal", "label_es": "Meta del conjunto de anuncios", "category": "Dimensión · Conjunto de anuncios", "type": "AdCampaignGoal", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "adset_schedule", "label_es": "Conjunto de anuncios citas programadas", "category": "Dimensión · Conjunto de anuncios", "type": "lista<DayPart>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "asset_feed_id", "label_es": "Recurso feed ID", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "attribution_spec", "label_es": "Especificación de atribución", "category": "Dimensión · Conjunto de anuncios", "type": "lista<AttributionSpec>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "bid_adjustments", "label_es": "Puja ajustes", "category": "Dimensión · Presupuesto y puja", "type": "AdBidAdjustments", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "bid_amount", "label_es": "Importe de puja", "category": "Dimensión · Presupuesto y puja", "type": "entero", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "bid_constraints", "label_es": "Puja restricciones", "category": "Dimensión · Presupuesto y puja", "type": "AdCampaignBidConstraint", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "bid_info", "label_es": "Puja información", "category": "Dimensión · Presupuesto y puja", "type": "map<texto, entero>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "bid_strategy", "label_es": "Estrategia de puja", "category": "Dimensión · Presupuesto y puja", "type": "enum {LOWEST_COST_WITHOUT_CAP, LOWEST_COST_WITH_BID_CAP, COST_CAP, LOWEST_COST_WITH_MIN_RO", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "billing_event", "label_es": "Evento de facturación", "category": "Dimensión · Conjunto de anuncios", "type": "enum {APP_INSTALLS, CLICKS, IMPRESSIONS, LINK_CLICKS, NONE, OFFER_CLAIMS, PAGE_LIKES, POST", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "brand_safety_config", "label_es": "Marca seguridad configuración", "category": "Dimensión · Conjunto de anuncios", "type": "BrandSafetyCampaignConfig", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "budget_remaining", "label_es": "Presupuesto restante", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "campaign", "label_es": "Campaña", "category": "Dimensión · Conjunto de anuncios", "type": "Campaign", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "campaign_active_time", "label_es": "Campaña activo tiempo", "category": "Dimensión · Fechas", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "campaign_attribution", "label_es": "Campaña atribución", "category": "Dimensión · Conjunto de anuncios", "type": "enum", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "campaign_id", "label_es": "ID de campaña", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "configured_status", "label_es": "Estado configurado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED}", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "contextual_bundling_spec", "label_es": "Contextual agrupación especificación", "category": "Dimensión · Conjunto de anuncios", "type": "ContextualBundlingSpec", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "created_time", "label_es": "Fecha de creación", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "creative_sequence", "label_es": "Creatividad secuencia", "category": "Dimensión · Conjunto de anuncios", "type": "lista<número (cadena)>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "daily_budget", "label_es": "Presupuesto diario", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "daily_min_spend_target", "label_es": "Diario mínimo gasto objetivo", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "daily_spend_cap", "label_es": "Diario gasto límite", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "destination_type", "label_es": "Tipo de destino", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "dsa_beneficiary", "label_es": "DSA beneficiario", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "dsa_payor", "label_es": "DSA pagador", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "effective_status", "label_es": "Estado efectivo", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, CAMPAIGN_PAUSED, ARCHIVED, IN_PROCESS, WITH_ISSUES}", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "end_time", "label_es": "Fecha/hora de fin", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "frequency_control_specs", "label_es": "Control de frecuencia", "category": "Dimensión · Conjunto de anuncios", "type": "lista<AdCampaignFrequencyControlSpecs>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "instagram_user_id", "label_es": "ID de usuario de Instagram", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "is_dynamic_creative", "label_es": "Es dinámico creatividad", "category": "Dimensión · Conjunto de anuncios", "type": "bool", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "is_incremental_attribution_enabled", "label_es": "Es incremental atribución habilitado", "category": "Dimensión · Conjunto de anuncios", "type": "bool", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "issues_info", "label_es": "Problemas de entrega", "category": "Dimensión · Conjunto de anuncios", "type": "lista<AdCampaignIssuesInfo>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "learning_stage_info", "label_es": "Fase de aprendizaje", "category": "Dimensión · Conjunto de anuncios", "type": "AdCampaignLearningStageInfo", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "lifetime_budget", "label_es": "Presupuesto total", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "lifetime_imps", "label_es": "Total impresiones", "category": "Dimensión · Conjunto de anuncios", "type": "entero", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "lifetime_min_spend_target", "label_es": "Total mínimo gasto objetivo", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "lifetime_spend_cap", "label_es": "Total gasto límite", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "min_budget_spend_percentage", "label_es": "Mínimo presupuesto gasto porcentaje", "category": "Dimensión · Presupuesto y puja", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "multi_optimization_goal_weight", "label_es": "Multi optimización meta peso", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "name", "label_es": "Nombre", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "optimization_goal", "label_es": "Meta de optimización", "category": "Dimensión · Conjunto de anuncios", "type": "enum {NONE, APP_INSTALLS, AD_RECALL_LIFT, ENGAGED_USERS, EVENT_RESPONSES, IMPRESSIONS, LEA", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "optimization_sub_event", "label_es": "Optimización sub evento", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "pacing_type", "label_es": "Ritmo tipo", "category": "Dimensión · Conjunto de anuncios", "type": "lista<texto>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "promoted_object", "label_es": "Objeto promocionado", "category": "Dimensión · Conjunto de anuncios", "type": "AdPromotedObject", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "recommendations", "label_es": "Recomendaciones", "category": "Dimensión · Conjunto de anuncios", "type": "lista<AdRecommendation>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "recurring_budget_semantics", "label_es": "Recurrente presupuesto semántica", "category": "Dimensión · Presupuesto y puja", "type": "bool", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "regional_regulated_categories", "label_es": "Regional regulado categorías", "category": "Dimensión · Conjunto de anuncios", "type": "lista<enum>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "regional_regulation_identities", "label_es": "Regional regulación identidades", "category": "Dimensión · Conjunto de anuncios", "type": "RegionalRegulationIdentities", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "review_feedback", "label_es": "Revisión comentarios", "category": "Dimensión · Conjunto de anuncios", "type": "texto", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "rf_prediction_id", "label_es": "RyF predicción ID", "category": "Dimensión · Conjunto de anuncios", "type": "id", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "source_adset", "label_es": "Fuente conjunto de anuncios", "category": "Dimensión · Conjunto de anuncios", "type": "AdSet", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "source_adset_id", "label_es": "Fuente conjunto de anuncios ID", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "start_time", "label_es": "Fecha/hora de inicio", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "status", "label_es": "Estado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED}", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "targeting", "label_es": "Segmentación (público configurado)", "category": "Dimensión · Audiencia / segmentación", "type": "Targeting", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "targeting_optimization_types", "label_es": "Segmentación optimización tipos", "category": "Dimensión · Conjunto de anuncios", "type": "lista<KeyValue:texto,entero>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "time_based_ad_rotation_id_blocks", "label_es": "Tiempo basado anuncio rotación ID bloques", "category": "Dimensión · Fechas", "type": "lista<lista<integer>>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "time_based_ad_rotation_intervals", "label_es": "Tiempo basado anuncio rotación intervalos", "category": "Dimensión · Fechas", "type": "lista<entero>", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "updated_time", "label_es": "Fecha de actualización", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "use_new_app_click", "label_es": "Usar nuevo clic de app", "category": "Dimensión · Conjunto de anuncios", "type": "bool", "endpoint": "GET /{adset_id}"},
  {"object": "Conjunto de anuncios", "key": "value_rule_set_id", "label_es": "Valor regla conjunto ID", "category": "Dimensión · Conjunto de anuncios", "type": "número (cadena)", "endpoint": "GET /{adset_id}"},
  {"object": "Anuncio", "key": "id", "label_es": "ID", "category": "Dimensión · Anuncio", "type": "número (cadena)", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Anuncio", "type": "número (cadena)", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "ad_active_time", "label_es": "Anuncio activo tiempo", "category": "Dimensión · Fechas", "type": "número (cadena)", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "ad_review_feedback", "label_es": "Anuncio revisión comentarios", "category": "Dimensión · Anuncio", "type": "AdgroupReviewFeedback", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "ad_schedule_end_time", "label_es": "Anuncio citas programadas fin tiempo", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "ad_schedule_start_time", "label_es": "Anuncio citas programadas inicio tiempo", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "adlabels", "label_es": "Etiquetas de anuncio", "category": "Dimensión · Anuncio", "type": "lista<AdLabel>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "adset", "label_es": "Conjunto de anuncios", "category": "Dimensión · Anuncio", "type": "AdSet", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "adset_id", "label_es": "ID del conjunto de anuncios", "category": "Dimensión · Anuncio", "type": "número (cadena)", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "bid_amount", "label_es": "Importe de puja", "category": "Dimensión · Presupuesto y puja", "type": "entero", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "bid_info", "label_es": "Puja información", "category": "Dimensión · Presupuesto y puja", "type": "map<texto, entero>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "bid_type", "label_es": "Puja tipo", "category": "Dimensión · Presupuesto y puja", "type": "enum {CPC, CPM, MULTI_PREMIUM, ABSOLUTE_OCPM, CPA}", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "campaign", "label_es": "Campaña", "category": "Dimensión · Anuncio", "type": "Campaign", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "campaign_id", "label_es": "ID de campaña", "category": "Dimensión · Anuncio", "type": "número (cadena)", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "configured_status", "label_es": "Estado configurado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED}", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "conversion_domain", "label_es": "Conversión dominio", "category": "Dimensión · Anuncio", "type": "texto", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "conversion_specs", "label_es": "Conversión especificaciones", "category": "Dimensión · Anuncio", "type": "lista<ConversionActionQuery>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "created_time", "label_es": "Fecha de creación", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "creative", "label_es": "Creatividad", "category": "Dimensión · Anuncio", "type": "AdCreative", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "creative_asset_groups_spec", "label_es": "Creatividad recurso grupos especificación", "category": "Dimensión · Anuncio", "type": "AdCreativeAssetGroupsSpec", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "demolink_hash", "label_es": "Enlace demo hash", "category": "Dimensión · Anuncio", "type": "texto", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "display_sequence", "label_es": "Visualización secuencia", "category": "Dimensión · Anuncio", "type": "entero", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "effective_status", "label_es": "Estado efectivo", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, PENDING_REVIEW, DISAPPROVED, PREAPPROVED, PENDING_BILLING_I", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "engagement_audience", "label_es": "Interacción audiencia", "category": "Dimensión · Audiencia / segmentación", "type": "bool", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "failed_delivery_checks", "label_es": "Fallidas entrega comprobaciones", "category": "Dimensión · Anuncio", "type": "lista<DeliveryCheck>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "is_autobid", "label_es": "Es puja automática", "category": "Dimensión · Presupuesto y puja", "type": "bool", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "issues_info", "label_es": "Problemas de entrega", "category": "Dimensión · Anuncio", "type": "lista<AdgroupIssuesInfo>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "last_updated_by_app_id", "label_es": "Último actualización por app ID", "category": "Dimensión · Anuncio", "type": "id", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "name", "label_es": "Nombre", "category": "Dimensión · Anuncio", "type": "texto", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "preview_shareable_link", "label_es": "Vista previa compartible enlace", "category": "Dimensión · Anuncio", "type": "texto", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "priority", "label_es": "Prioridad", "category": "Dimensión · Anuncio", "type": "entero", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "recommendations", "label_es": "Recomendaciones", "category": "Dimensión · Anuncio", "type": "lista<AdRecommendation>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "source_ad", "label_es": "Fuente anuncio", "category": "Dimensión · Anuncio", "type": "Ad", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "source_ad_id", "label_es": "Fuente anuncio ID", "category": "Dimensión · Anuncio", "type": "número (cadena)", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "special_ad_categories", "label_es": "Categorías especiales de anuncio", "category": "Dimensión · Anuncio", "type": "lista<enum>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "status", "label_es": "Estado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, PAUSED, DELETED, ARCHIVED}", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "targeting", "label_es": "Segmentación (público configurado)", "category": "Dimensión · Audiencia / segmentación", "type": "Targeting", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "tracking_and_conversion_with_defaults", "label_es": "Seguimiento y conversión con predeterminados", "category": "Dimensión · Anuncio", "type": "TrackingAndConversionWithDefaults", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "tracking_specs", "label_es": "Seguimiento especificaciones", "category": "Dimensión · Anuncio", "type": "lista<ConversionActionQuery>", "endpoint": "GET /{ad_id}"},
  {"object": "Anuncio", "key": "updated_time", "label_es": "Fecha de actualización", "category": "Dimensión · Fechas", "type": "fecha-hora", "endpoint": "GET /{ad_id}"},
  {"object": "Creatividad", "key": "id", "label_es": "ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "actor_id", "label_es": "ID del actor (página/perfil)", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "ad_disclaimer_spec", "label_es": "Anuncio aviso especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeAdDisclaimer", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "adlabels", "label_es": "Etiquetas de anuncio", "category": "Dimensión · Creatividad", "type": "lista<AdLabel>", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "applink_treatment", "label_es": "Applink tratamiento", "category": "Dimensión · Creatividad", "type": "enum", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "asset_feed_spec", "label_es": "Recurso feed especificación", "category": "Dimensión · Creatividad", "type": "AdAssetFeedSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "authorization_category", "label_es": "Autorización categoría", "category": "Dimensión · Creatividad", "type": "enum", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "body", "label_es": "Texto principal", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "branded_content", "label_es": "De marca contenido", "category": "Dimensión · Creatividad", "type": "AdCreativeBrandedContentAds", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "branded_content_sponsor_page_id", "label_es": "De marca contenido patrocinador página ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "bundle_folder_id", "label_es": "Paquete carpeta ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "call_to_action", "label_es": "Llamada a la acción", "category": "Dimensión · Creatividad", "type": "AdCreativeLinkDataCallToAction", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "call_to_action_type", "label_es": "Tipo de llamada a la acción", "category": "Dimensión · Creatividad", "type": "enum {OPEN_LINK, LIKE_PAGE, SHOP_NOW, PLAY_GAME, INSTALL_APP, USE_APP, CALL, CALL_ME, VIDE", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "categorization_criteria", "label_es": "Categorización criterios", "category": "Dimensión · Creatividad", "type": "enum", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "category_media_source", "label_es": "Categoría medio fuente", "category": "Dimensión · Creatividad", "type": "enum", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "collaborative_ads_lsb_image_bank_id", "label_es": "Colaborativos anuncios LSB imagen banco ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "contextual_multi_ads", "label_es": "Contextual multi anuncios", "category": "Dimensión · Creatividad", "type": "AdCreativeContextualMultiAds", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "creative_sourcing_spec", "label_es": "Creatividad abastecimiento especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeSourcingSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "degrees_of_freedom_spec", "label_es": "Grados de libertad especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeDegreesOfFreedomSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "destination_set_id", "label_es": "Destino conjunto ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "dynamic_ad_voice", "label_es": "Dinámico anuncio voz", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "effective_authorization_category", "label_es": "Efectivo autorización categoría", "category": "Dimensión · Creatividad", "type": "enum", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "effective_instagram_media_id", "label_es": "ID efectivo del medio de Instagram", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "effective_object_story_id", "label_es": "ID efectivo de la publicación", "category": "Dimensión · Creatividad", "type": "token with structure: Post ID", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "enable_direct_install", "label_es": "Habilitar directo instalación", "category": "Dimensión · Creatividad", "type": "bool", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "enable_launch_instant_app", "label_es": "Habilitar lanzar instantánea app", "category": "Dimensión · Creatividad", "type": "bool", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "existing_post_title", "label_es": "Existentes publicación título", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "facebook_branded_content", "label_es": "Facebook de marca contenido", "category": "Dimensión · Creatividad", "type": "AdCreativeFacebookBrandedContent", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "format_transformation_spec", "label_es": "Formato transformación especificación", "category": "Dimensión · Creatividad", "type": "lista<AdCreativeFormatTransformationSpec>", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "generative_asset_spec", "label_es": "Generativo recurso especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeGenerativeAssetSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "image_crops", "label_es": "Imagen recortes", "category": "Dimensión · Creatividad", "type": "AdsImageCrops", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "image_hash", "label_es": "Hash de imagen", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "image_url", "label_es": "URL de la imagen", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "instagram_permalink_url", "label_es": "Enlace permanente de Instagram", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "instagram_user_id", "label_es": "ID de usuario de Instagram", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "interactive_components_spec", "label_es": "Interactivo componentes especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeInteractiveComponentsSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "link_destination_display_url", "label_es": "Enlace destino visualización URL", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "link_og_id", "label_es": "Enlace OG ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "link_url", "label_es": "URL de destino", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "marketing_message_structured_spec", "label_es": "Marketing mensaje estructurada especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeMarketingMessageStructuredSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "media_sourcing_spec", "label_es": "Medio abastecimiento especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeMediaSourcingSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "messenger_sponsored_message", "label_es": "Messenger patrocinado mensaje", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "name", "label_es": "Nombre", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_id", "label_es": "ID del objeto promocionado", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_store_url", "label_es": "Objeto tienda URL", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_story_id", "label_es": "Objeto historia ID", "category": "Dimensión · Creatividad", "type": "token with structure: Post ID", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_story_spec", "label_es": "Especificación de la historia", "category": "Dimensión · Creatividad", "type": "AdCreativeObjectStorySpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_story_spec{whats_app_business_phone_number}", "label_es": "Número de WhatsApp Business de la historia", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_type", "label_es": "Objeto tipo", "category": "Dimensión · Creatividad", "type": "enum {APPLICATION, DOMAIN, EVENT, OFFER, PAGE, PHOTO, SHARE, STATUS, STORE_ITEM, VIDEO, IN", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "object_url", "label_es": "Objeto URL", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "page_welcome_message", "label_es": "Página bienvenida mensaje", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "photo_album_source_object_story_id", "label_es": "Foto álbum fuente objeto historia ID", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "place_page_set_id", "label_es": "Lugar página conjunto ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "platform_customizations", "label_es": "Plataforma personalizaciones", "category": "Dimensión · Creatividad", "type": "AdCreativePlatformCustomization", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "playable_asset_id", "label_es": "Jugable recurso ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "portrait_customizations", "label_es": "Vertical personalizaciones", "category": "Dimensión · Creatividad", "type": "AdCreativePortraitCustomizations", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "product_data", "label_es": "Producto datos", "category": "Dimensión · Creatividad", "type": "lista<AdCreativeProductData>", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "product_set_id", "label_es": "ID del conjunto de productos", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "product_suggestion_settings", "label_es": "Producto sugerencia configuración", "category": "Dimensión · Creatividad", "type": "AdCreativeProductSuggestionSettings", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "recommender_settings", "label_es": "Recomendador configuración", "category": "Dimensión · Creatividad", "type": "AdCreativeRecommenderSettings", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "referral_id", "label_es": "Referencia ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "source_facebook_post_id", "label_es": "Fuente Facebook publicación ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "source_instagram_media_id", "label_es": "Fuente Instagram medio ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "status", "label_es": "Estado", "category": "Dimensión · Estado", "type": "enum {ACTIVE, IN_PROCESS, WITH_ISSUES, DELETED}", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "template_url", "label_es": "Plantilla URL", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "template_url_spec", "label_es": "Plantilla URL especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeTemplateURLSpec", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "threads_media_id", "label_es": "ID de medio de Threads", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "threads_user_id", "label_es": "ID de usuario de Threads", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "thumbnail_id", "label_es": "Miniatura ID", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "thumbnail_url", "label_es": "URL de la miniatura", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "title", "label_es": "Título", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "url_tags", "label_es": "Parámetros UTM (url_tags)", "category": "Dimensión · Creatividad", "type": "texto", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "use_page_actor_override", "label_es": "Usar página actor sustitución", "category": "Dimensión · Creatividad", "type": "bool", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "video_id", "label_es": "ID del video", "category": "Dimensión · Creatividad", "type": "número (cadena)", "endpoint": "GET /{creative_id}"},
  {"object": "Creatividad", "key": "wamo_whatsapp_identity_spec", "label_es": "WAMO WhatsApp identidad especificación", "category": "Dimensión · Creatividad", "type": "AdCreativeWAMOWhatsAppIdentitySpec", "endpoint": "GET /{creative_id}"},
  {"object": "Público personalizado", "key": "id", "label_es": "ID", "category": "Dimensión · Audiencia", "type": "número (cadena)", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "account_id", "label_es": "ID de cuenta publicitaria", "category": "Dimensión · Audiencia", "type": "número (cadena)", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "approximate_count_lower_bound", "label_es": "Tamaño aproximado (mínimo)", "category": "Dimensión · Audiencia", "type": "integer", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "approximate_count_upper_bound", "label_es": "Tamaño aproximado (máximo)", "category": "Dimensión · Audiencia", "type": "integer", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "customer_file_source", "label_es": "Cliente archivo fuente", "category": "Dimensión · Audiencia", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "data_source", "label_es": "Fuente de datos", "category": "Dimensión · Audiencia", "type": "CustomAudienceDataSource", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "delivery_status", "label_es": "Estado de entrega", "category": "Dimensión · Estado", "type": "CustomAudienceStatus", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "description", "label_es": "Descripción", "category": "Dimensión · Audiencia", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "external_event_source", "label_es": "Externa evento fuente", "category": "Dimensión · Audiencia", "type": "AdsPixel", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "fields_violating_integrity_policy", "label_es": "Campos que infringen integridad política", "category": "Dimensión · Audiencia", "type": "lista<texto>", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "is_value_based", "label_es": "Es valor basado", "category": "Dimensión · Audiencia", "type": "bool", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "lookalike_audience_ids", "label_es": "Similar audiencia IDs", "category": "Dimensión · Audiencia / segmentación", "type": "lista<número (cadena)>", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "lookalike_spec", "label_es": "Especificación de público similar", "category": "Dimensión · Audiencia / segmentación", "type": "LookalikeSpec", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "name", "label_es": "Nombre", "category": "Dimensión · Audiencia", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "operation_status", "label_es": "Estado de operación", "category": "Dimensión · Estado", "type": "CustomAudienceStatus", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "opt_out_link", "label_es": "Exclusión voluntaria enlace", "category": "Dimensión · Audiencia", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "permission_for_actions", "label_es": "Permiso para acciones", "category": "Dimensión · Audiencia", "type": "AudiencePermissionForActions", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "pixel_id", "label_es": "ID del píxel", "category": "Dimensión · Audiencia", "type": "número (cadena)", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "retention_days", "label_es": "Días de retención", "category": "Dimensión · Audiencia", "type": "entero", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "rule", "label_es": "Regla del público", "category": "Dimensión · Audiencia / segmentación", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "rule_aggregation", "label_es": "Regla agregación", "category": "Dimensión · Audiencia", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "sharing_status", "label_es": "Uso compartido estado", "category": "Dimensión · Estado", "type": "CustomAudienceSharingStatus", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "subtype", "label_es": "Subtipo de público", "category": "Dimensión · Audiencia", "type": "texto", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "time_content_updated", "label_es": "Tiempo contenido actualización", "category": "Dimensión · Fechas", "type": "entero", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "time_created", "label_es": "Fecha de creación", "category": "Dimensión · Fechas", "type": "entero", "endpoint": "GET /{custom_audience_id}"},
  {"object": "Público personalizado", "key": "time_updated", "label_es": "Fecha de actualización", "category": "Dimensión · Fechas", "type": "entero", "endpoint": "GET /{custom_audience_id}"}
]
```

### `facebook`

```json
{"network": "facebook", "filter": {"publisher_platform": "facebook"}, "inherits": ["meta_ads_insights_common", "meta_ad_objects"], "fields": [
  {"key": "newsfeed_impressions", "label_es": "Impresiones en News Feed", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "newsfeed_clicks", "label_es": "Clics en News Feed", "category": "Métrica · Clics y tráfico", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "newsfeed_avg_position", "label_es": "Posición media en News Feed", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "page_tab_views_login_top_unique", "label_es": "Página pestaña visualizaciones con sesión principal únicos", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_tab_views_login_top", "label_es": "Página pestaña visualizaciones con sesión principal", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_tab_views_logout_top", "label_es": "Página pestaña visualizaciones sin sesión principal", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_total_actions", "label_es": "Clics en contacto y botón de acción", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_post_engagements", "label_es": "Interacciones con publicaciones", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_fan_adds_by_paid_non_paid_unique", "label_es": "Página fan altas por pagado no pagado únicos", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_lifetime_engaged_followers_unique", "label_es": "Página total con interacción seguidores únicos", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_daily_follows", "label_es": "Nuevos seguimientos diarios", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_daily_follows_unique", "label_es": "Nuevos seguidores (únicos)", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_daily_unfollows_unique", "label_es": "Dejaron de seguir (únicos)", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_follows", "label_es": "Seguidores de la página", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_media_view", "label_es": "Visualizaciones de contenido de la página", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_total_media_view_unique", "label_es": "Espectadores únicos de contenido de la página", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "post_clicks", "label_es": "Clics en la publicación", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_clicks_by_type", "label_es": "Publicación clics por tipo", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_media_view", "label_es": "Visualizaciones de la publicación", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_total_media_view_unique", "label_es": "Espectadores únicos de la publicación", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_like_total", "label_es": "Reacciones \"Me gusta\"", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_love_total", "label_es": "Reacciones \"Me encanta\"", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_wow_total", "label_es": "Reacciones \"Me asombra\"", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_haha_total", "label_es": "Reacciones \"Me divierte\"", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_sorry_total", "label_es": "Reacciones \"Me entristece\"", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_anger_total", "label_es": "Reacciones \"Me enoja\"", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_reactions_by_type_total", "label_es": "Reacciones por tipo", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "page_actions_post_reactions_like_total", "label_es": "Página acciones publicación reacciones \"Me gusta\" total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_actions_post_reactions_love_total", "label_es": "Página acciones publicación reacciones \"Me encanta\" total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_actions_post_reactions_wow_total", "label_es": "Página acciones publicación reacciones \"Me asombra\" total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_actions_post_reactions_haha_total", "label_es": "Página acciones publicación reacciones \"Me divierte\" total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_actions_post_reactions_sorry_total", "label_es": "Página acciones publicación reacciones \"Me entristece\" total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_actions_post_reactions_anger_total", "label_es": "Página acciones publicación reacciones \"Me enoja\" total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_actions_post_reactions_total", "label_es": "Página acciones publicación reacciones total", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views", "label_es": "Reproducciones de video de la página", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views_by_uploaded_hosted", "label_es": "Página video visualizaciones por subidos alojados", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views_paid", "label_es": "Página video visualizaciones pagado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views_organic", "label_es": "Página video visualizaciones orgánico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views_by_paid_non_paid", "label_es": "Página video visualizaciones por pagado no pagado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views_autoplayed", "label_es": "Página video visualizaciones reproducción automática", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_views_click_to_play", "label_es": "Página video visualizaciones clic para reproducción", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_repeat_views", "label_es": "Página video repetidas visualizaciones", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s", "label_es": "Página video completas visualizaciones 30 s", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s_paid", "label_es": "Página video completas visualizaciones 30 s pagado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s_organic", "label_es": "Página video completas visualizaciones 30 s orgánico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s_autoplayed", "label_es": "Página video completas visualizaciones 30 s reproducción automática", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s_click_to_play", "label_es": "Página video completas visualizaciones 30 s clic para reproducción", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s_unique", "label_es": "Página video completas visualizaciones 30 s únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_video_complete_views_30s_repeat_views", "label_es": "Página video completas visualizaciones 30 s repetidas visualizaciones", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "post_video_complete_views_30s_autoplayed", "label_es": "Publicación video completas visualizaciones 30 s reproducción automática", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_30s_clicked_to_play", "label_es": "Publicación video completas visualizaciones 30 s clic para reproducción", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_30s_organic", "label_es": "Publicación video completas visualizaciones 30 s orgánico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_30s_paid", "label_es": "Publicación video completas visualizaciones 30 s pagado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_30s_unique", "label_es": "Publicación video completas visualizaciones 30 s únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "page_video_view_time", "label_es": "Tiempo de reproducción de videos de la página", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_uploaded_3s_to_15s_views_rate", "label_es": "Página subidos 3 s para 15 s visualizaciones tasa", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_uploaded_views_15s_count", "label_es": "Página subidos visualizaciones 15 s conteo", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_uploaded_views_60s_excludes_shorter_unique_count_by_is_60s_returning_viewer", "label_es": "Página subidos visualizaciones 60 s excluye más corto únicos conteo por es 60 s recurrentes espectador", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_views_total", "label_es": "Visitas a la página", "category": "Métrica · Visitas", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "post_video_avg_time_watched", "label_es": "Tiempo medio de reproducción del video", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_organic", "label_es": "Publicación video completas visualizaciones orgánico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_organic_unique", "label_es": "Publicación video completas visualizaciones orgánico únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_paid", "label_es": "Publicación video completas visualizaciones pagado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_complete_views_paid_unique", "label_es": "Publicación video completas visualizaciones pagado únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_retention_graph", "label_es": "Publicación video retención gráfico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_retention_graph_clicked_to_play", "label_es": "Publicación video retención gráfico clic para reproducción", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_retention_graph_autoplayed", "label_es": "Publicación video retención gráfico reproducción automática", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_organic", "label_es": "Publicación video visualizaciones orgánico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_organic_unique", "label_es": "Publicación video visualizaciones orgánico únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_paid", "label_es": "Publicación video visualizaciones pagado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_paid_unique", "label_es": "Publicación video visualizaciones pagado únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_length", "label_es": "Publicación video duración", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views", "label_es": "Reproducciones de video de la publicación", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_autoplayed", "label_es": "Publicación video visualizaciones reproducción automática", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_clicked_to_play", "label_es": "Publicación video visualizaciones clic para reproducción", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_15s", "label_es": "Publicación video visualizaciones 15 s", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_60s_excludes_shorter", "label_es": "Publicación video visualizaciones 60 s excluye más corto", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_sound_on", "label_es": "Publicación video visualizaciones sonido en", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_view_time", "label_es": "Publicación video visualización tiempo", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_view_time_organic", "label_es": "Publicación video visualización tiempo orgánico", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_view_time_by_age_bucket_and_gender", "label_es": "Publicación video visualización tiempo por edad tramo y género", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_view_time_by_region_id", "label_es": "Publicación video visualización tiempo por región ID", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_by_distribution_type", "label_es": "Publicación video visualizaciones por distribución tipo", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_view_time_by_distribution_type", "label_es": "Publicación video visualización tiempo por distribución tipo", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_view_time_by_country_id", "label_es": "Publicación video visualización tiempo por país ID", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_live", "label_es": "Publicación video visualizaciones en vivo", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_social_actions_count_unique", "label_es": "Publicación video social acciones conteo únicos", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_live_current_viewers", "label_es": "Publicación video en vivo actuales espectadores", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_15s_to_60s_excludes_shorter_views_rate", "label_es": "Publicación video 15 s para 60 s excluye más corto visualizaciones tasa", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_views_by_live_status", "label_es": "Publicación video visualizaciones por en vivo estado", "category": "Métrica · Video", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_activity_by_action_type", "label_es": "Publicación actividad por acción tipo", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_activity_by_action_type_unique", "label_es": "Publicación actividad por acción tipo únicos", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "page_daily_video_ad_break_ad_impressions_by_crosspost_status", "label_es": "Página diario video anuncio pausa anuncio impresiones por publicación cruzada estado", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_daily_video_ad_break_cpm_by_crosspost_status", "label_es": "Página diario video anuncio pausa CPM por publicación cruzada estado", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_daily_video_ad_break_earnings_by_crosspost_status", "label_es": "Página diario video anuncio pausa ganancias por publicación cruzada estado", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "post_video_ad_break_ad_impressions", "label_es": "Publicación video anuncio pausa anuncio impresiones", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_ad_break_earnings", "label_es": "Publicación video anuncio pausa ganancias", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "post_video_ad_break_ad_cpm", "label_es": "Publicación video anuncio pausa anuncio CPM", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-post-id}/insights"},
  {"key": "creator_monetization_qualified_views", "label_es": "Visualizaciones que califican para pago", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-id} o /{post-id}/insights"},
  {"key": "content_monetization_earnings", "label_es": "Ganancias por monetización de contenido", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-id} o /{post-id}/insights"},
  {"key": "monetization_approximate_earnings", "label_es": "Ganancias aproximadas", "category": "Métrica · Monetización", "type": "number", "endpoint": "/{page-id} o /{post-id}/insights"}
]}
```

### `instagram`

```json
{"network": "instagram", "filter": {"publisher_platform": "instagram"}, "inherits": ["meta_ads_insights_common", "meta_ad_objects"], "fields": [
  {"key": "user.accounts_engaged", "label_es": "Interacciones de cuentas", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.comments", "label_es": "Comentarios", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.engaged_audience_demographics", "label_es": "Demografía de la audiencia que interactúa", "category": "Métrica · Audiencia (demografía)", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.follows_and_unfollows", "label_es": "Seguimientos y dejar de seguir", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.follower_demographics", "label_es": "Demografía de seguidores", "category": "Métrica · Audiencia (demografía)", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.likes", "label_es": "Me gusta", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.profile_links_taps", "label_es": "Toques en enlaces del perfil", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.reach", "label_es": "Alcance", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.replies", "label_es": "Respuestas (historias)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.reposts", "label_es": "Reposts", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.saves", "label_es": "Guardados", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.shares", "label_es": "Compartidos", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.total_interactions", "label_es": "Interacciones totales", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "user.views", "label_es": "Visualizaciones", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{ig-user-id}/insights"},
  {"key": "media.comments", "label_es": "Comentarios", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.crossposted_views", "label_es": "Visualizaciones cruzadas", "category": "Métrica · Video", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.facebook_views", "label_es": "Visualizaciones en Facebook", "category": "Métrica · Video", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.follows", "label_es": "Seguimientos generados", "category": "Métrica · Audiencia (seguidores)", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.ig_reels_avg_watch_time", "label_es": "Tiempo medio de reproducción (Reels)", "category": "Métrica · Video", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.ig_reels_video_view_total_time", "label_es": "Tiempo total de reproducción (Reels)", "category": "Métrica · Video", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.likes", "label_es": "Me gusta", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.link_clicks", "label_es": "Clics en enlaces (historia)", "category": "Métrica · Clics y tráfico", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.navigation", "label_es": "Navegación (historia)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.profile_activity", "label_es": "Actividad en el perfil", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.profile_visits", "label_es": "Visitas al perfil", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.reach", "label_es": "Alcance", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.reels_skip_rate", "label_es": "Tasa de salto (Reels)", "category": "Métrica · Video", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.replies", "label_es": "Respuestas (historia)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.reposts", "label_es": "Reposts", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.saved", "label_es": "Guardados", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.shares", "label_es": "Compartidos", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.total_interactions", "label_es": "Interacciones totales", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.views", "label_es": "Visualizaciones", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.total_comments", "label_es": "Comentarios totales (todas las superficies)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.total_likes", "label_es": "Me gusta totales (todas las superficies)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "media.total_views", "label_es": "Visualizaciones totales (todas las superficies)", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{ig-media-id}/insights"},
  {"key": "profile.alt_text", "label_es": "Texto alternativo", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.biography", "label_es": "Biografía", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.followers_count", "label_es": "Número de seguidores", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.follows_count", "label_es": "Cuentas seguidas", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.has_profile_pic", "label_es": "Tiene foto de perfil", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.id", "label_es": "ID de cuenta de Instagram", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.is_published", "label_es": "Publicada", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.legacy_instagram_user_id", "label_es": "ID heredado de usuario", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.media_count", "label_es": "Número de publicaciones", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.name", "label_es": "Nombre del perfil", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.profile_picture_url", "label_es": "URL de foto de perfil", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.collaborative_media_search", "label_es": "Búsqueda de medios colaborativos", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.shopping_product_tag_eligibility", "label_es": "Elegible para etiquetas de producto", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.username", "label_es": "Nombre de usuario", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "profile.website", "label_es": "Sitio web", "category": "Dimensión · Perfil", "type": "string|number", "endpoint": "/{ig-user-id}"},
  {"key": "mediafield.alt_text", "label_es": "Texto alternativo", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.boost_ads_list", "label_es": "Anuncios de promoción asociados", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.boost_eligibility_info", "label_es": "Elegibilidad para promocionar", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.caption", "label_es": "Texto de la publicación", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.comments_count", "label_es": "Número de comentarios", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.copyright_check_information.status", "label_es": "Estado de verificación de copyright", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.id", "label_es": "ID del medio", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.is_ai_generated", "label_es": "Generado con IA", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.is_comment_enabled", "label_es": "Comentarios habilitados", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.is_shared_to_feed", "label_es": "Compartido en el feed", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.legacy_instagram_media_id", "label_es": "ID heredado del medio", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.like_count", "label_es": "Número de me gusta", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.media_audio_type", "label_es": "Tipo de audio", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.media_product_type", "label_es": "Superficie (FEED, STORY, REELS, AD)", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.media_type", "label_es": "Tipo de medio (IMAGE, VIDEO, CAROUSEL_ALBUM)", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.media_url", "label_es": "URL del medio", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.owner", "label_es": "Propietario", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.permalink", "label_es": "Enlace permanente", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.shortcode", "label_es": "Código corto", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.thumbnail_url", "label_es": "URL de miniatura", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.timestamp", "label_es": "Fecha de publicación", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.username", "label_es": "Usuario", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.view_count", "label_es": "Número de visualizaciones", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.reposts_count", "label_es": "Número de reposts", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.saved_count", "label_es": "Número de guardados", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.shares_count", "label_es": "Número de compartidos", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.total_comments_count", "label_es": "Comentarios totales (todas las superficies)", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.total_like_count", "label_es": "Me gusta totales (todas las superficies)", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "mediafield.total_views_count", "label_es": "Visualizaciones totales (todas las superficies)", "category": "Dimensión · Medio", "type": "string|number", "endpoint": "/{ig-media-id}"},
  {"key": "instagram_profile_visits", "label_es": "Visitas al perfil de Instagram", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "instagram_profile_follow", "label_es": "Seguimientos del perfil de Instagram", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "instagram_upcoming_event_reminders_set", "label_es": "Recordatorios de evento configurados (Instagram)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "instagram_ads_follow_type", "label_es": "Tipo de seguidor (anuncios de Instagram)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "instagram_ads_instagram_media_product_type", "label_es": "Tipo de producto de medio (anuncios de Instagram)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "instagram_ads_time_since_creation_bucket", "label_es": "Antigüedad de la publicación (anuncios de Instagram)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"},
  {"key": "pa_creator_ig_handle", "label_es": "Usuario IG del creador (anuncios de socio)", "category": "Dimensión · Instagram", "type": "string", "endpoint": "/{act}/insights (breakdowns)"}
]}
```

### `whatsapp`

```json
{"network": "whatsapp", "filter": {"note": "anuncios con destino WhatsApp (Click-to-WhatsApp) + WhatsApp Business Account"}, "inherits": ["meta_ads_insights_common", "meta_ad_objects"], "fields": [
  {"key": "waba.sent", "label_es": "Mensajes enviados", "category": "Métrica · Mensajería", "type": "entero", "endpoint": "/{waba-id}?fields=analytics"},
  {"key": "waba.delivered", "label_es": "Mensajes entregados", "category": "Métrica · Mensajería", "type": "entero", "endpoint": "/{waba-id}?fields=analytics"},
  {"key": "waba.read", "label_es": "Mensajes leídos", "category": "Métrica · Mensajería", "type": "entero", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "waba.clicked", "label_es": "Clics en botones", "category": "Métrica · Clics y tráfico", "type": "lista {type, button_content, count}", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "waba.cost", "label_es": "Costo", "category": "Métrica · Costo", "type": "lista / decimal", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.volume", "label_es": "Volumen de mensajes", "category": "Métrica · Mensajería", "type": "entero", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.count", "label_es": "Número de llamadas", "category": "Métrica · Llamadas", "type": "entero", "endpoint": "/{waba-id}?fields=call_analytics"},
  {"key": "waba.average_duration", "label_es": "Duración media de llamada", "category": "Métrica · Llamadas", "type": "entero (s)", "endpoint": "/{waba-id}?fields=call_analytics"},
  {"key": "waba.joined", "label_es": "Participantes que se unieron", "category": "Métrica · Grupos", "type": "entero", "endpoint": "/{waba-id}?fields=group_analytics"},
  {"key": "waba.left", "label_es": "Participantes que salieron", "category": "Métrica · Grupos", "type": "entero", "endpoint": "/{waba-id}?fields=group_analytics"},
  {"key": "waba.start", "label_es": "Inicio del intervalo", "category": "Dimensión · Tiempo", "type": "UNIX timestamp", "endpoint": "/{waba-id}?fields=todas"},
  {"key": "waba.end", "label_es": "Fin del intervalo", "category": "Dimensión · Tiempo", "type": "UNIX timestamp", "endpoint": "/{waba-id}?fields=todas"},
  {"key": "waba.phone_number", "label_es": "Número de teléfono", "category": "Dimensión", "type": "texto", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.country", "label_es": "País", "category": "Dimensión · Geografía", "type": "texto", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.pricing_category", "label_es": "Categoría de precio", "category": "Dimensión", "type": "enum AUTHENTICATION, AUTHENTICATION_INTERNATIONAL, MARKETING, MARKETING_LITE, SERVICE, UTILITY, REFERRAL_CONVERSION", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.pricing_type", "label_es": "Tipo de precio", "category": "Dimensión", "type": "enum FREE_CUSTOMER_SERVICE, FREE_ENTRY_POINT, REGULAR", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.tier", "label_es": "Nivel de tarifa", "category": "Dimensión", "type": "texto", "endpoint": "/{waba-id}?fields=pricing_analytics"},
  {"key": "waba.template_id", "label_es": "ID de plantilla", "category": "Dimensión", "type": "texto", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "waba.template_group_id", "label_es": "ID de grupo de plantillas", "category": "Dimensión", "type": "texto", "endpoint": "/{waba-id}?fields=template_group_analytics"},
  {"key": "template_analytics.COST", "label_es": "Costo", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.CLICKED", "label_es": "Clics", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.DELIVERED", "label_es": "Entregados", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.READ", "label_es": "Leídos", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.SENT", "label_es": "Enviados", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_ACTIVATIONS", "label_es": "Activaciones de app", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_ADD_TO_CART", "label_es": "Añadidos al carrito (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_CHECKOUTS_INITIATED", "label_es": "Pagos iniciados (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_PURCHASES", "label_es": "Compras (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_PURCHASES_CONVERSION_VALUE", "label_es": "Valor de compras (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_ADD_TO_CART", "label_es": "Añadidos al carrito (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_CHECKOUTS_INITIATED", "label_es": "Pagos iniciados (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_PURCHASES", "label_es": "Compras (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_PURCHASES_CONVERSION_VALUE", "label_es": "Valor de compras (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_ADD_PAYMENT_INFO", "label_es": "Info de pago añadida (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_ADD_TO_WISHLIST", "label_es": "Añadidos a lista de deseos (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_COMPLETE_REGISTRATION", "label_es": "Registros completados (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_LEVEL_ACHIEVED", "label_es": "Niveles alcanzados (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_OTHER", "label_es": "Otros eventos (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_RATE", "label_es": "Valoraciones (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_SEARCH", "label_es": "Búsquedas (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_TUTORIAL_COMPLETION", "label_es": "Tutoriales completados (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.APP_VIEW_CONTENT", "label_es": "Visualizaciones de contenido (app)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_ADD_PAYMENT_INFO", "label_es": "Info de pago añadida (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_ADD_TO_WISHLIST", "label_es": "Añadidos a lista de deseos (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_COMPLETE_REGISTRATION", "label_es": "Registros completados (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_CUSTOM", "label_es": "Eventos personalizados (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_LEAD", "label_es": "Leads (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_SEARCH", "label_es": "Búsquedas (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "template_analytics.WEBSITE_VIEW_CONTENT", "label_es": "Visualizaciones de contenido (web)", "category": "Métrica · Plantillas", "type": "number", "endpoint": "/{waba-id}?fields=template_analytics"},
  {"key": "cost_per_message_delivered", "label_es": "Costo por mensaje entregado", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_click_rate_benchmark", "label_es": "Referencia de tasa de clics (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_cost_per_delivered", "label_es": "Costo por mensaje de marketing entregado", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_cost_per_link_btn_click", "label_es": "Costo por clic en botón de enlace (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_delivered", "label_es": "Mensajes de marketing entregados", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_delivery_rate", "label_es": "Tasa de entrega de mensajes de marketing", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_link_btn_click_rate", "label_es": "Tasa de clics en botón de enlace (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_media_view_rate", "label_es": "Tasa de visualización de medios (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_phone_call_btn_click_rate", "label_es": "Tasa de clics en botón de llamada (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_quick_reply_btn_click_rate", "label_es": "Tasa de clics en respuesta rápida (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_read_rate", "label_es": "Tasa de lectura de mensajes de marketing", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_read_rate_benchmark", "label_es": "Referencia de tasa de lectura (mensajes de marketing)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "texto", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_spend", "label_es": "Gasto en mensajes de marketing", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "messages_delivered", "label_es": "Mensajes entregados", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "messages_delivered_ctr", "label_es": "CTR de mensajes entregados", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "onsite_conversion_messaging_detected_purchase_deduped", "label_es": "Compras detectadas en mensajería (deduplicadas)", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "lista<AdsActionStats>", "endpoint": "/{act}/insights"},
  {"key": "read_rate", "label_es": "Tasa de lectura", "category": "Métrica · Mensajería (WhatsApp / Messenger)", "type": "número (cadena)", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_block", "label_es": "Conversaciones de mensajería bloqueadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_conversation_started_7d", "label_es": "Conversaciones de mensajería iniciadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_first_reply", "label_es": "Nuevas conversaciones de mensajería (primera respuesta)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_user_subscribed", "label_es": "Suscripciones de mensajería", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_action_type:onsite_conversion.messaging_conversation_started_7d", "label_es": "Costo por conversación iniciada", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "marketing_messages_btn_name", "label_es": "Nombre del botón (mensajes de marketing)", "category": "Dimensión · Mensajería", "type": "string", "endpoint": "/{act}/insights (breakdowns)"}
]}
```

### `messenger`

```json
{"network": "messenger", "filter": {"publisher_platform": "messenger"}, "inherits": ["meta_ads_insights_common", "meta_ad_objects"], "fields": [
  {"key": "page_messages_blocked_conversations_unique", "label_es": "Conversaciones bloqueadas", "category": "Métrica · Mensajería", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_engagement", "label_es": "Interacciones con mensajes de marketing", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_new_conversations_unique", "label_es": "Conversaciones nuevas", "category": "Métrica · Mensajería", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_order_count", "label_es": "Pedidos creados en mensajería", "category": "Métrica · Conversiones", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_paid_order_earnings", "label_es": "Ingresos por pedidos en mensajería", "category": "Métrica · Valor", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_read_ratio", "label_es": "Tasa de lectura de mensajes de marketing", "category": "Métrica · Mensajería", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_reported_conversations_unique", "label_es": "Conversaciones reportadas", "category": "Métrica · Calidad", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_sent", "label_es": "Mensajes de marketing enviados", "category": "Métrica · Mensajería", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_total_messaging_connections", "label_es": "Conexiones de mensajería totales", "category": "Métrica · Audiencia", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "page_messages_with_business_outcomes", "label_es": "Conexiones con resultado de negocio", "category": "Métrica · Conversiones", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "recurring_notifications_tokens", "label_es": "Suscripciones a mensajes de marketing", "category": "Métrica · Audiencia", "type": "number", "endpoint": "/{page-id}/insights"},
  {"key": "actions:onsite_conversion.messaging_block", "label_es": "Conversaciones de mensajería bloqueadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_conversation_started_7d", "label_es": "Conversaciones de mensajería iniciadas", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_first_reply", "label_es": "Nuevas conversaciones de mensajería (primera respuesta)", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "actions:onsite_conversion.messaging_user_subscribed", "label_es": "Suscripciones de mensajería", "category": "Métrica · Conversiones (acción)", "type": "number", "endpoint": "/{act}/insights"}
]}
```

### `audience_network`

```json
{"network": "audience_network", "filter": {"publisher_platform": "audience_network"}, "inherits": ["meta_ads_insights_common", "meta_ad_objects"], "fields": [
  {"key": "ad_impression_actions", "label_es": "Acciones de impresión de anuncio (in-app)", "category": "Métrica · Conversiones y resultados", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "ad_click_actions", "label_es": "Acciones de clic en anuncio (in-app)", "category": "Métrica · Clics y tráfico", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_ad_click", "label_es": "Costo por clic en anuncio (in-app)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"},
  {"key": "cost_per_one_thousand_ad_impression", "label_es": "Costo por mil impresiones (in-app)", "category": "Métrica · Costo", "type": "number", "endpoint": "/{act}/insights"}
]}
```

### `threads`

```json
{"network": "threads", "filter": {"publisher_platform": "threads", "platform_position": "threads_feed"}, "inherits": ["meta_ads_insights_common", "meta_ad_objects"], "fields": [
  {"key": "media.views", "label_es": "Visualizaciones de la publicación", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{threads-media-id}/insights"},
  {"key": "media.likes", "label_es": "Me gusta", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-media-id}/insights"},
  {"key": "media.replies", "label_es": "Respuestas", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-media-id}/insights"},
  {"key": "media.reposts", "label_es": "Reposts", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-media-id}/insights"},
  {"key": "media.quotes", "label_es": "Citas", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-media-id}/insights"},
  {"key": "media.shares", "label_es": "Compartidos", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-media-id}/insights"},
  {"key": "user.views", "label_es": "Visualizaciones del perfil", "category": "Métrica · Rendimiento / alcance", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.likes", "label_es": "Me gusta (cuenta)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.replies", "label_es": "Respuestas (cuenta)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.reposts", "label_es": "Reposts (cuenta)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.quotes", "label_es": "Citas (cuenta)", "category": "Métrica · Engagement", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.clicks", "label_es": "Clics en enlaces", "category": "Métrica · Clics y tráfico", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.followers_count", "label_es": "Seguidores", "category": "Métrica · Audiencia", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"},
  {"key": "user.follower_demographics", "label_es": "Demografía de seguidores", "category": "Métrica · Audiencia", "type": "number", "endpoint": "/{threads-user-id}/threads_insights"}
]}
```

