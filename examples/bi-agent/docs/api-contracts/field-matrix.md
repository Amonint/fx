# Matriz de campos (índice)

Tabla completa por red en cada contrato (sección "Tabla de campos"): [tiktok.md](tiktok.md), [linkedin.md](linkedin.md), [x.md](x.md), [instagram.md](instagram.md); Meta en `../../meta-api-endpoints.md` §4-§8. Aquí solo lo que cruza redes o lo que no es de la API.

Origen `derived` (lo calcula la app, no lo entrega la API):

| Campo | Red | Endpoint de origen | Fórmula | Versión |
|---|---|---|---|---|
| `leads` | Meta | insights `actions` | suma de action_type lead | v27.0 |
| `cpl`, `targetCpl`, `alert`, `conversionRate` | Meta | insights + `x_target_cpl` | `spend/leads`; ponderado por leads; `cpl > 1.3×target` | app |
| `x_target_cpl`, `x_inefficient` | Meta (interno del mock) | campaigns / ads | no existen en Meta | mock |
| `engagementRate` | Instagram | insights | `total_interactions / reach` | app |
| ctr, cpc, cpm (`deriveLinkedInMetrics`) | LinkedIn | adAnalytics | clicks/impressions, cost/clicks, cost/impressions×1000 | app |
| ctr, cpm (`deriveXMetrics`) | X | stats | idem; la API no los devuelve | app |
| fecha ISO y numéricos (`deriveReportRow`) | TikTok | report/integrated/get | parseo de strings de la API | app |

Nulabilidad y tipos: en cada tabla de contrato. En TikTok las métricas llegan como string y `"-"` significa sin dato; en LinkedIn los `BigDecimal` son string; en Meta los números son string.
