# Instagram (orgánico) — Instagram API con Facebook Login, Graph API v27.0

Fecha de referencia del contrato: 2026-11-22. Fuente primaria: developers.facebook.com/docs/instagram-platform (IG User, IG User Insights, IG User Media, IG Media, IG Media Insights). Fuente local de campos y obsolescencias: `meta-api-endpoints.md` §8.2, §9 y §10.

Este documento cubre solo Instagram **orgánico**. Instagram Ads (`publisher_platform=instagram`) es Meta Marketing API y sigue en `meta-api-endpoints.md`; no comparte jerarquía con este contrato.

Implementación: `src/lib/mock/instagram.mjs` (datos y handler) enrutado desde `src/lib/graph/router.mjs` por `isInstagramId`. Consumidor: `src/lib/graph/instagramDashboard.mjs` → `/api/instagram-dashboard`.

## Endpoints mock

| Endpoint | Método | Respuesta | Paginación |
|---|---|---|---|
| `/{ig-user-id}?fields=` | GET | Nodo IG User: `id, username, name, followers_count, follows_count, media_count` | no |
| `/{ig-user-id}/insights` | GET | `{data:[{name, period, values\|total_value, title, description, id}]}` | no |
| `/{ig-user-id}/media?fields=` | GET | `{data:[IG Media], paging}` | cursor `after` (base64), `limit` 1–100 |
| `/{ig-media-id}?fields=` | GET | Nodo IG Media | no |
| `/{ig-media-id}/insights?metric=` | GET | `{data:[{name, period:'lifetime', values:[{value}], ...}]}` | no |

Errores: envoltorio `{error:{message,type,code,fbtrace_id}}`, código 100 para métrica retirada, parámetro faltante o campo inexistente; 803 para id inexistente; 429/code 4 con `mock_error=rate_limit`.

## Reglas de insights de cuenta

- `metric`, `period` obligatorios. `period=day` para métricas de cuenta; `lifetime` para demografía.
- `metric_type=time_series` solo para `reach`; el resto usa `total_value`.
- `since`/`until` en UNIX; por defecto el último día.
- `follower_demographics`: `breakdown` obligatorio y **uno solo** (`age`, `gender`, `country`, `city`), `timeframe` obligatorio. No se pueden cruzar dimensiones.
- Métricas retiradas que devuelven error 100: `impressions`, `plays`, `profile_views`, `follower_count`, `online_followers`, `reached_audience_demographics`, `website_clicks`, `email_contacts`.

## Campos

| Campo | Endpoint | Tipo | Nulable | Origen | Versión |
|---|---|---|---|---|---|
| `followers_count`, `follows_count`, `media_count`, `username`, `name` | IG User | int/string | no | api | v27.0 |
| `reach` | account insights | int (time_series o total_value) | no | api | v27.0 |
| `views`, `accounts_engaged`, `likes`, `comments`, `shares`, `saves`, `total_interactions`, `profile_links_taps` | account insights | int (total_value) | no | api | v27.0 |
| `follower_demographics` | account insights | `total_value.breakdowns[].results[{dimension_values, value}]` | no | api | v27.0 |
| `id, caption, media_type, media_product_type, timestamp, permalink, like_count, comments_count` | IG Media | string/int | no (en el mock) | api | v27.0 |
| `reach, views, likes, comments, shares, saved, total_interactions` | media insights | int | no | api | v27.0 |
| `engagementRate` | dashboard | number | no | **derived** (`total_interactions / reach`) | app |

Valores de `media_type`: `IMAGE`, `VIDEO`, `CAROUSEL_ALBUM`. Los reels son `VIDEO` con `media_product_type=REELS`. Género en demografía: `F`, `M`, `U`.

## Cambios frente al mock anterior

| Antes | Ahora | Motivo |
|---|---|---|
| `impressions` (cuenta y medio) | `views` | `impressions` retirada (v22.0+) |
| `plays` | `views` | `plays` retirada |
| `profile_views` | `profile_links_taps` | `profile_views` no figura en la tabla vigente |
| `follower_count` diario | `followers_count` del nodo IG User | `follower_count` no confirmada en la tabla vigente |
| `saves` en medio | `saved` | nombre oficial por medio |
| `media_type=REEL` | `VIDEO` + `media_product_type=REELS` | valor no existe en la API |
| `reached_audience_demographics` age×gender×country×city | `follower_demographics`, un breakdown por vez | la API no cruza dimensiones |

## Incertidumbres

- Lista completa de `timeframe` válidos para `follower_demographics`: el mock acepta solo `this_week` y `this_month`.
- Si `views` admite `time_series`: fuentes divergentes; el mock lo restringe a `total_value`.
- Límite máximo del rango `since`/`until`: no confirmado, el mock no lo aplica.
- Stories, lives, `profile_activity`, `navigation` y desgloses `follow_type`/`media_product_type`: no implementados.
- Los medios del mock siempre tienen todos los campos; en la API real algunos son nulables u omitidos.
