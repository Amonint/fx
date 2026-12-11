# Matriz de endpoints

Auth: los mocks no autentican; la columna indica lo que exige la API real. "Consumidor" = quién lo llama hoy en el repo.

| Red | Endpoint | Método | Auth real | Respuesta | Paginación | Consumidor |
|---|---|---|---|---|---|---|
| Meta | `/act_{id}`, `/{object-id}` | GET | token | nodo | no | `metaAdsViewModel.ts` |
| Meta | `/act_{id}/campaigns\|adsets\|ads\|adcreatives\|customaudiences` | GET | token | `{data,paging}` | cursor `after` | `metaAdsViewModel.ts` |
| Meta | `/{act\|campaign\|adset\|ad}/insights` | GET / POST | token | `{data,paging,summary}` / `{report_run_id}` | cursor `after` | `metaAdsViewModel.ts` |
| Meta | `/{report_run_id}[/insights]` | GET | token | estado / `{data}` | cursor | tests |
| Instagram | `/{ig-user-id}` | GET | token | nodo IG User | no | `instagramDashboard.mjs` |
| Instagram | `/{ig-user-id}/insights` | GET | token | `{data:[{name,values\|total_value}]}` | no | `instagramDashboard.mjs` |
| Instagram | `/{ig-user-id}/media` | GET | token | `{data,paging}` | cursor `after` | `instagramDashboard.mjs` |
| Instagram | `/{ig-media-id}`, `/{ig-media-id}/insights` | GET | token | nodo / `{data}` | no | `instagramDashboard.mjs` |
| TikTok | `/advertiser/info/`, `/campaign/get/`, `/adgroup/get/`, `/ad/get/` | GET | `Access-Token` | `{code,message,request_id,data}` | `page`,`page_size` | tests |
| TikTok | `/report/integrated/get/` | GET | `Access-Token` | `data.list[{dimensions,metrics}]` | `page`,`page_size` | tests |
| TikTok | `/report/task/create\|check\|download\|cancel/` | POST/GET | `Access-Token` | `task_id` / estado / CSV | no | tests |
| LinkedIn | `/rest/adAccounts`, `/{id}` | GET | OAuth `r_ads` | `{elements,metadata}` | `pageSize`,`pageToken` | tests |
| LinkedIn | `/rest/adAccounts/{id}/adCampaignGroups\|adCampaigns\|creatives` (+`/{id}`) | GET | OAuth | `{elements,metadata}` | `pageToken` | tests |
| LinkedIn | `/rest/adAnalytics?q=analytics\|statistics` | GET | OAuth `r_ads_reporting` | `{elements,paging}` | no | tests |
| X | `GET accounts`, `accounts/:id`, `.../campaigns\|line_items\|promoted_tweets\|funding_instruments` | GET | OAuth 1.0a | `{request,next_cursor,data}` | `cursor`,`count` | tests |
| X | `GET stats/accounts/:id` | GET | OAuth 1.0a | `{data_type,time_series_length,data}` | por ventana | tests |
| X | `POST/GET stats/jobs/accounts/:id` | POST/GET | OAuth 1.0a | job `PROCESSING` → `SUCCESS` + `url` gzip | `job_ids` | tests |

Meta e Instagram se sirven por `/api/graph/v27.0/*`. TikTok, LinkedIn y X solo existen como módulos (sin ruta HTTP todavía). Detalle de parámetros y errores: contrato de cada red. Endpoints internos de la app (no son contrato de ninguna red): `/api/instagram-dashboard`, `/api/meta-dashboard`, `/api/export`, `/api/report`.
