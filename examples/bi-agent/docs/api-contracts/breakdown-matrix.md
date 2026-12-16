# Desgloses, pivots y combinaciones válidas

| Red | Dimensión / pivot | Combinación válida | Fuente |
|---|---|---|---|
| Meta | `breakdowns`: age, gender, country, region, publisher_platform, platform_position, device_platform, impression_device; `time_increment` | solo las de `ALLOWED_BREAKDOWNS` (`src/lib/graph/catalog.mjs`) | `meta-api-endpoints.md` §5 |
| Instagram | `breakdown` de `follower_demographics`: age, gender, country, city | uno por petición, con `timeframe` | `instagram.md` |
| TikTok | dimensiones de ID (`advertiser_id`, `campaign_id`, `adgroup_id`, `ad_id`), `stat_time_day`, `country_code` | una de ID y/o una de tiempo; `country_code` solo o con ID; rango máx. 30 días con `stat_time_day` | `tiktok.md` |
| LinkedIn | `pivot` ACCOUNT, CAMPAIGN_GROUP, CAMPAIGN, CREATIVE, MEMBER_COUNTRY_V2, MEMBER_REGION_V2, MEMBER_COUNTY, MEMBER_COMPANY; `timeGranularity` ALL/DAILY/MONTHLY/YEARLY | `q=analytics` un pivot; `q=statistics` hasta 3; `MEMBER_*` solo en `analytics` y sin métricas no demográficas | `linkedin.md` |
| X | `segmentation_type` AGE, GENDER, METROS, REGIONS, PLATFORMS; `placement`; `granularity` HOUR/DAY/TOTAL | entidad × grupo de métricas (ver tabla en `x.md`); METROS/REGIONS exigen `country` | `x.md` |

El mock de cada red rechaza (4xx) las combinaciones fuera de esta tabla.
